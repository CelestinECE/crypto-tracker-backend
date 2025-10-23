import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';

dotenv.config();

let bot = null;
let chatId = null;

// Initialiser le bot Telegram
export const initTelegramBot = () => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  chatId = process.env.TELEGRAM_CHAT_ID;
  
  if (!token) {
    console.log('⚠️ TELEGRAM_BOT_TOKEN non défini. Les notifications Telegram sont désactivées.');
    return null;
  }
  
  try {
    bot = new TelegramBot(token, { polling: true });
    
    // Commandes du bot
    bot.onText(/\/start/, (msg) => {
      const chatId = msg.chat.id;
      bot.sendMessage(
        chatId,
        `🚀 Bienvenue sur Crypto Tracker Bot !\n\n` +
        `Ton ID de chat est : ${chatId}\n\n` +
        `Copie cet ID dans ton fichier .env (TELEGRAM_CHAT_ID=${chatId})\n\n` +
        `Commandes disponibles:\n` +
        `/start - Afficher ce message\n` +
        `/prix - Voir les prix actuels\n` +
        `/portfolio - Voir ton portfolio\n` +
        `/aide - Aide`
      );
    });
    
    bot.onText(/\/prix/, async (msg) => {
      const chatId = msg.chat.id;
      const { getCurrentPrices } = await import('./cryptoService.js');
      const prices = await getCurrentPrices();
      
      let message = '💰 *Prix actuels :*\n\n';
      prices.forEach(crypto => {
        const emoji = crypto.change24h > 0 ? '📈' : '📉';
        message += `${emoji} *${crypto.displayName}* (${crypto.symbol})\n`;
        message += `Prix : ${crypto.priceEur.toFixed(2)} €\n`;
        message += `24h : ${crypto.change24h > 0 ? '+' : ''}${crypto.change24h.toFixed(2)}%\n\n`;
      });
      
      bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    });
    
    bot.onText(/\/portfolio/, async (msg) => {
      const chatId = msg.chat.id;
      const { getPortfolio } = await import('../database/db.js');
      const portfolio = getPortfolio();
      
      if (portfolio.length === 0) {
        bot.sendMessage(chatId, '📭 Ton portfolio est vide. Configure-le depuis le dashboard web !');
        return;
      }
      
      let message = '💼 *Ton Portfolio :*\n\n';
      portfolio.forEach(item => {
        message += `• ${item.crypto_name} : ${item.amount_invested} ${item.currency.toUpperCase()}\n`;
      });
      
      bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    });
    
    bot.onText(/\/aide/, (msg) => {
      const chatId = msg.chat.id;
      bot.sendMessage(
        chatId,
        `📖 *Aide Crypto Tracker*\n\n` +
        `Ce bot te permet de suivre tes cryptos (BTC, ETH, XRP).\n\n` +
        `*Fonctionnalités :*\n` +
        `• Notification quotidienne à 8h avec résumé\n` +
        `• Alertes si variation > ±5%\n` +
        `• News importantes + analyse IA\n` +
        `• Simulation "Et si..."\n\n` +
        `*Commandes :*\n` +
        `/prix - Prix actuels\n` +
        `/portfolio - Voir ton portfolio\n` +
        `/aide - Cette aide`,
        { parse_mode: 'Markdown' }
      );
    });
    
    console.log('✅ Bot Telegram initialisé');
    return bot;
  } catch (error) {
    console.error('❌ Erreur lors de l\'initialisation du bot Telegram:', error.message);
    return null;
  }
};

// Envoyer un message simple
export const sendMessage = async (message) => {
  if (!bot || !chatId) {
    console.log('⚠️ Bot Telegram non configuré. Message non envoyé:', message);
    return false;
  }
  
  try {
    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    return true;
  } catch (error) {
    console.error('❌ Erreur lors de l\'envoi du message:', error.message);
    return false;
  }
};

// Envoyer la notification quotidienne complète
export const sendDailyNotification = async (cryptosData, portfolio) => {
  if (!bot || !chatId) {
    console.log('⚠️ Bot Telegram non configuré. Notification quotidienne non envoyée.');
    return false;
  }
  
  try {
    const { getNewsWithAnalysis, calculateWhatIfSimulation } = await import('./cryptoService.js');
    
    let message = `🌅 *Bonjour ! Voici ton résumé crypto du jour*\n\n`;
    message += `📅 ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}\n\n`;
    message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    
    // Prix des cryptos
    message += `💰 *PRIX ACTUELS*\n\n`;
    
    for (const crypto of cryptosData) {
      const emoji = crypto.change24h > 0 ? '📈' : '📉';
      message += `${emoji} *${crypto.displayName}* (${crypto.symbol})\n`;
      message += `Prix : ${crypto.priceEur.toFixed(2)} € | ${crypto.priceUsd.toFixed(2)} $\n`;
      message += `24h : ${crypto.change24h > 0 ? '+' : ''}${crypto.change24h.toFixed(2)}%\n`;
      
      // Alerte si variation importante
      if (Math.abs(crypto.change24h) >= 5) {
        message += `⚠️ *Variation importante !*\n`;
      }
      message += `\n`;
    }
    
    message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    
    // Portfolio
    if (portfolio && portfolio.length > 0) {
      message += `💼 *TON PORTFOLIO*\n\n`;
      let totalValue = 0;
      
      portfolio.forEach(item => {
        const crypto = cryptosData.find(c => c.name === item.crypto_name);
        if (crypto) {
          const value = item.amount_invested;
          totalValue += value;
          message += `• ${crypto.displayName} : ${value.toFixed(2)} ${item.currency.toUpperCase()}\n`;
        }
      });
      
      message += `\n💰 *Valeur totale : ${totalValue.toFixed(2)} €*\n\n`;
      message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    }
    
    // News + Analyse IA pour Bitcoin (avec CACHE pour garantir la même news)
    const btcData = cryptosData.find(c => c.name === 'bitcoin');
    if (btcData) {
      message += `📰 *NEWS BITCOIN (24h)*\n\n`;
      const newsData = await getNewsWithAnalysis('bitcoin', btcData, true); // useCache = true
      
      if (newsData && newsData.news) {
        message += `📌 *${newsData.news.title}*\n`;
        message += `🔗 ${newsData.news.url}\n\n`;
        
        // Analyse IA
        message += `🤖 *Analyse IA (GPT-4) :*\n`;
        
        // Emoji sentiment
        let sentimentEmoji = '⚪';
        if (newsData.analysis.sentiment === 'positif') sentimentEmoji = '🟢';
        else if (newsData.analysis.sentiment === 'négatif') sentimentEmoji = '🔴';
        else if (newsData.analysis.sentiment === 'mitigé') sentimentEmoji = '🟡';
        
        message += `${sentimentEmoji} Sentiment : *${newsData.analysis.sentiment.toUpperCase()}* (${newsData.analysis.score}/10)\n\n`;
        message += `${newsData.analysis.analysis}\n\n`;
        
        if (newsData.analysis.recommendation) {
          message += `💡 *Recommandation :*\n${newsData.analysis.recommendation}\n\n`;
        }
      } else {
        message += `Aucune news majeure dans les dernières 24h.\n\n`;
      }
      
      message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    }
    
    // Simulation "Et si..." pour le portfolio
    if (portfolio && portfolio.length > 0) {
      message += `🔮 *SIMULATION "ET SI..."*\n\n`;
      
      portfolio.forEach(item => {
        const crypto = cryptosData.find(c => c.name === item.crypto_name);
        if (crypto && item.amount_invested > 0) {
          const simulation = calculateWhatIfSimulation(crypto, item.amount_invested);
          message += `*${crypto.displayName}* :\n`;
          message += `${simulation.message}\n\n`;
        }
      });
      
      message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    }
    
    message += `✨ *Bonne journée et bon trading !*`;
    
    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    console.log('✅ Notification quotidienne envoyée avec analyse IA (même news que le dashboard)');
    return true;
  } catch (error) {
    console.error('❌ Erreur lors de l\'envoi de la notification quotidienne:', error.message);
    return false;
  }
};

// Envoyer une alerte de variation importante
export const sendAlert = async (cryptoData, alertType) => {
  if (!bot || !chatId) {
    console.log('⚠️ Bot Telegram non configuré. Alerte non envoyée.');
    return false;
  }
  
  try {
    const emoji = alertType === 'hausse' ? '🚀' : '📉';
    const color = alertType === 'hausse' ? '🟢' : '🔴';
    
    let message = `${emoji} *ALERTE ${alertType.toUpperCase()} !* ${emoji}\n\n`;
    message += `${color} *${cryptoData.displayName}* (${cryptoData.symbol})\n\n`;
    message += `Prix actuel : ${cryptoData.priceEur.toFixed(2)} €\n`;
    message += `Variation 24h : ${cryptoData.change24h > 0 ? '+' : ''}${cryptoData.change24h.toFixed(2)}%\n\n`;
    
    if (alertType === 'hausse') {
      message += `📈 Le prix a fortement augmenté ! C'est peut-être un bon moment pour considérer une prise de profit partielle.\n\n`;
      message += `💡 *Conseil :* Surveille si la hausse se confirme dans les prochaines heures avant de prendre une décision.`;
    } else {
      message += `📉 Le prix a fortement baissé ! Cela pourrait être une opportunité d'achat si tu penses à une correction.\n\n`;
      message += `💡 *Conseil :* Attends de voir si le prix se stabilise avant d'investir davantage.`;
    }
    
    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    console.log(`✅ Alerte ${alertType} envoyée pour ${cryptoData.displayName}`);
    return true;
  } catch (error) {
    console.error('❌ Erreur lors de l\'envoi de l\'alerte:', error.message);
    return false;
  }
};

export default {
  initTelegramBot,
  sendMessage,
  sendDailyNotification,
  sendAlert
};
