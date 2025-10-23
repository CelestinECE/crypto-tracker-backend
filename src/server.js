import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import dotenv from 'dotenv';
import TelegramBot from 'node-telegram-bot-api';
import { getCryptoData, getCryptoNewsWithAnalysis } from './services/cryptoService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialiser le bot Telegram
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: false });
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

// Route de test
app.get('/', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Crypto Tracker API is running',
    timestamp: new Date().toISOString()
  });
});

// Endpoint de ping pour garder le serveur éveillé
app.get('/ping', (req, res) => {
  console.log('🏓 Ping reçu - Serveur éveillé');
  res.json({ 
    status: 'alive', 
    message: 'Pong! Server is awake',
    timestamp: new Date().toISOString()
  });
});

// Route pour récupérer les données crypto
app.get('/api/crypto/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const data = await getCryptoData(name);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Route pour récupérer les news avec analyse IA
app.get('/api/news/:crypto', async (req, res) => {
  try {
    const { crypto } = req.params;
    const newsWithAnalysis = await getCryptoNewsWithAnalysis(crypto.toUpperCase());
    
    if (!newsWithAnalysis) {
      return res.status(404).json({ 
        error: 'Aucune news majeure trouvée pour le moment' 
      });
    }
    
    res.json(newsWithAnalysis);
  } catch (error) {
    console.error('Erreur API news:', error);
    res.status(500).json({ error: error.message });
  }
});

// Fonction pour envoyer la notification Telegram
async function sendDailyNotification() {
  try {
    console.log('📢 Envoi de la notification quotidienne...');

    // Récupérer les données des 3 cryptos
    const [btcData, ethData, xrpData] = await Promise.all([
      getCryptoData('bitcoin'),
      getCryptoData('ethereum'),
      getCryptoData('ripple')
    ]);

    // Récupérer une news avec analyse IA pour Bitcoin
    const newsWithAnalysis = await getCryptoNewsWithAnalysis('BTC');

    // Formater le message
    let message = `🌅 *Bonjour ! Voici ton résumé crypto du jour*\n\n`;
    
    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `💰 *PRIX ACTUELS*\n`;
    message += `━━━━━━━━━━━━━━━━━━━━\n\n`;

    message += `₿ *Bitcoin (BTC)*\n`;
    message += `Prix: ${btcData.priceEur.toLocaleString('fr-FR')} €\n`;
    message += `Variation 24h: ${btcData.change24h >= 0 ? '📈' : '📉'} ${btcData.change24h.toFixed(2)}%\n\n`;

    message += `Ξ *Ethereum (ETH)*\n`;
    message += `Prix: ${ethData.priceEur.toLocaleString('fr-FR')} €\n`;
    message += `Variation 24h: ${ethData.change24h >= 0 ? '📈' : '📉'} ${ethData.change24h.toFixed(2)}%\n\n`;

    message += `✕ *Ripple (XRP)*\n`;
    message += `Prix: ${xrpData.priceEur.toLocaleString('fr-FR')} €\n`;
    message += `Variation 24h: ${xrpData.change24h >= 0 ? '📈' : '📉'} ${xrpData.change24h.toFixed(2)}%\n\n`;

    // Ajouter la news et l'analyse IA si disponible
    if (newsWithAnalysis) {
      message += `━━━━━━━━━━━━━━━━━━━━\n`;
      message += `📰 *NEWS DU JOUR*\n`;
      message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
      message += `*${newsWithAnalysis.news.title}*\n\n`;
      message += `🤖 *Analyse IA:*\n${newsWithAnalysis.analysis}\n\n`;
      message += `🔗 [Lire l'article](${newsWithAnalysis.news.url})\n\n`;
    }

    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `Bonne journée ! 🚀`;

    // Envoyer le message
    await bot.sendMessage(CHAT_ID, message, { 
      parse_mode: 'Markdown',
      disable_web_page_preview: true 
    });

    console.log('✅ Notification envoyée avec succès !');
  } catch (error) {
    console.error('❌ Erreur lors de l\'envoi de la notification:', error);
  }
}

// Planifier la notification quotidienne à 8h00 (heure de Paris)
cron.schedule('0 0 8 * * *', () => {
  console.log('⏰ Déclenchement du cron job à 8h00');
  sendDailyNotification();
}, {
  timezone: "Europe/Paris"
});

console.log('⏰ Notification quotidienne programmée pour 8h00 (heure de Paris)');

// Route pour tester la notification manuellement
app.get('/api/test-notification', async (req, res) => {
  try {
    await sendDailyNotification();
    res.json({ success: true, message: 'Notification envoyée !' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Démarrer le serveur
app.listen(PORT, () => {
  console.log(`🚀 Serveur démarré sur le port ${PORT}`);
  console.log(`📡 API disponible sur http://localhost:${PORT}`);
});
