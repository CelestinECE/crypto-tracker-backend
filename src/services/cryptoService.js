import axios from 'axios';
import OpenAI from 'openai';
import * as cheerio from 'cheerio';
import dotenv from 'dotenv';
import { savePriceHistory, getLatestPrice } from '../database/db.js';
import { getCachedNews, setCachedNews, isCacheValid } from '../cache/newsCache.js';

dotenv.config();

const COINGECKO_API = 'https://api.coingecko.com/api/v3';
const CRYPTOPANIC_API = 'https://cryptopanic.com/api/v1';

// Initialiser OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Récupérer les prix actuels des cryptos
export const getCurrentPrices = async () => {
  try {
    const response = await axios.get(
      `${COINGECKO_API}/simple/price?ids=bitcoin,ethereum,ripple&vs_currencies=eur,usd&include_24hr_change=true&include_24hr_vol=true`
    );
    
    const data = response.data;
    
    const cryptos = [
      {
        name: 'bitcoin',
        displayName: 'Bitcoin',
        symbol: 'BTC',
        priceEur: data.bitcoin.eur,
        priceUsd: data.bitcoin.usd,
        change24h: data.bitcoin.eur_24h_change,
        volume24h: data.bitcoin.eur_24h_vol
      },
      {
        name: 'ethereum',
        displayName: 'Ethereum',
        symbol: 'ETH',
        priceEur: data.ethereum.eur,
        priceUsd: data.ethereum.usd,
        change24h: data.ethereum.eur_24h_change,
        volume24h: data.ethereum.eur_24h_vol
      },
      {
        name: 'ripple',
        displayName: 'Ripple',
        symbol: 'XRP',
        priceEur: data.ripple.eur,
        priceUsd: data.ripple.usd,
        change24h: data.ripple.eur_24h_change,
        volume24h: data.ripple.eur_24h_vol
      }
    ];
    
    // Sauvegarder dans la base de données
    cryptos.forEach(crypto => {
      savePriceHistory(
        crypto.name,
        crypto.priceEur,
        crypto.priceUsd,
        crypto.change24h,
        crypto.volume24h
      );
    });
    
    return cryptos;
  } catch (error) {
    console.error('❌ Erreur lors de la récupération des prix:', error.message);
    throw error;
  }
};

// Extraire le contenu d'un article depuis son URL
export const extractArticleContent = async (url) => {
  try {
    console.log(`📄 Extraction du contenu de l'article : ${url}`);
    
    // Faire une requête pour récupérer le HTML de la page
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      },
      timeout: 10000 // 10 secondes max
    });
    
    const html = response.data;
    const $ = cheerio.load(html);
    
    // Supprimer les éléments indésirables
    $('script').remove();
    $('style').remove();
    $('nav').remove();
    $('header').remove();
    $('footer').remove();
    $('.advertisement').remove();
    $('.ads').remove();
    
    // Essayer de trouver le contenu principal de différentes façons
    let content = '';
    
    // Méthode 1 : Balises article communes
    const articleSelectors = [
      'article',
      '[role="article"]',
      '.article-content',
      '.post-content',
      '.entry-content',
      '.content',
      'main',
      '.main-content'
    ];
    
    for (const selector of articleSelectors) {
      const element = $(selector);
      if (element.length > 0) {
        // Récupérer tous les paragraphes
        const paragraphs = element.find('p').map((i, el) => $(el).text().trim()).get();
        if (paragraphs.length > 0) {
          content = paragraphs.join('\n\n');
          break;
        }
      }
    }
    
    // Si pas de contenu trouvé, prendre tous les paragraphes de la page
    if (!content) {
      const allParagraphs = $('p').map((i, el) => $(el).text().trim()).get();
      content = allParagraphs.filter(p => p.length > 50).slice(0, 10).join('\n\n');
    }
    
    // Nettoyer le contenu
    content = content
      .replace(/\s+/g, ' ') // Remplacer espaces multiples par un seul
      .replace(/\n\s*\n/g, '\n\n') // Normaliser les sauts de ligne
      .trim();
    
    // Limiter à 2000 caractères pour ne pas surcharger
    if (content.length > 2000) {
      content = content.substring(0, 2000) + '...';
    }
    
    if (content.length < 100) {
      console.log('⚠️ Contenu trop court ou vide, utilisation du résumé');
      return null;
    }
    
    console.log(`✅ Contenu extrait (${content.length} caractères)`);
    return content;
    
  } catch (error) {
    console.error('❌ Erreur lors de l\'extraction du contenu:', error.message);
    return null;
  }
};

// Récupérer les news crypto des dernières 24h avec CACHE
export const getCryptoNews = async (cryptoName = 'BTC', useCache = true) => {
  try {
    // Vérifier le cache en premier si demandé
    if (useCache && isCacheValid()) {
      const cached = getCachedNews();
      if (cached && cached[cryptoName]) {
        console.log(`📦 News depuis le cache pour ${cryptoName}`);
        return cached[cryptoName].news;
      }
    }
    
    const apiKey = process.env.CRYPTOPANIC_API_KEY;
    
    if (!apiKey) {
      console.log('⚠️ CRYPTOPANIC_API_KEY non défini');
      return null;
    }
    
    // Mapping des noms
    const currencyMap = {
      'bitcoin': 'BTC',
      'ethereum': 'ETH',
      'ripple': 'XRP'
    };
    
    const currency = currencyMap[cryptoName.toLowerCase()] || cryptoName.toUpperCase();
    
    console.log(`📡 Appel API CryptoPanic pour ${currency}...`);
    const response = await axios.get(
      `${CRYPTOPANIC_API}/posts/?auth_token=${apiKey}&currencies=${currency}&kind=news&filter=hot`
    );
    
    if (response.data && response.data.results && response.data.results.length > 0) {
      // Retourner la news la plus importante (la première)
      const topNews = response.data.results[0];
      const newsData = {
        title: topNews.title,
        url: topNews.url,
        published_at: topNews.published_at,
        source: topNews.source?.title || 'Unknown',
        votes: topNews.votes || {}
      };
      
      console.log(`✅ News trouvée pour ${cryptoName}: ${newsData.title.substring(0, 50)}...`);
      return newsData;
    }
    
    console.log(`❌ Aucune news trouvée pour ${cryptoName}`);
    return null;
  } catch (error) {
    console.error('❌ Erreur lors de la récupération des news:', error.message);
    return null;
  }
};

// Récupérer les news avec analyse et CACHE
export const getNewsWithAnalysis = async (cryptoName, cryptoData, useCache = true) => {
  try {
    // Vérifier le cache
    if (useCache && isCacheValid()) {
      const cached = getCachedNews();
      if (cached && cached[cryptoName]) {
        console.log(`📦 News + Analyse depuis le cache pour ${cryptoName}`);
        return cached[cryptoName];
      }
    }
    
    // Récupérer la news
    const news = await getCryptoNews(cryptoName, false);
    
    if (!news) {
      return null;
    }
    
    // Extraire le contenu de l'article
    console.log(`📋 Extraction du contenu pour ${cryptoName}...`);
    const articleContent = await extractArticleContent(news.url);
    
    // Faire l'analyse IA
    console.log(`🤖 Analyse IA pour ${cryptoName}...`);
    const analysis = await analyzeNewsWithAI(news, cryptoData);
    
    const result = {
      news: {
        ...news,
        content: articleContent // Ajouter le contenu extrait
      },
      analysis,
      cryptoPrice: cryptoData.priceEur,
      change24h: cryptoData.change24h
    };
    
    // Mettre en cache
    setCachedNews(cryptoName, result);
    console.log(`💾 News mise en cache pour ${cryptoName}`);
    
    return result;
  } catch (error) {
    console.error(`❌ Erreur getNewsWithAnalysis pour ${cryptoName}:`, error.message);
    return null;
  }
};

// Analyser l'impact d'une news avec OpenAI
export const analyzeNewsWithAI = async (news, cryptoData) => {
  if (!news) {
    return {
      sentiment: 'neutre',
      analysis: 'Aucune news majeure disponible dans les dernières 24h.',
      score: 5
    };
  }
  
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    
    if (!apiKey) {
      console.log('⚠️ OPENAI_API_KEY non défini, utilisation de l\'analyse simple');
      return analyzeNewsSimple(news, cryptoData);
    }
    
    const prompt = `Tu es un expert en analyse crypto. Analyse cette news et son impact sur ${cryptoData.displayName}.

NEWS: "${news.title}"
SOURCE: ${news.source}

CONTEXTE MARCHÉ:
- Prix actuel: ${cryptoData.priceEur.toFixed(2)}€
- Variation 24h: ${cryptoData.change24h.toFixed(2)}%

CONSIGNES:
1. Détermine si cette news est POSITIVE, NÉGATIVE ou NEUTRE pour ${cryptoData.displayName}
2. Explique pourquoi en 3-4 phrases maximum (style direct, pas de formalités)
3. Donne une recommandation pratique pour un investisseur
4. Note le sentiment de 1 (très négatif) à 10 (très positif)

Format de réponse (respecte exactement ce format):
SENTIMENT: [POSITIF/NÉGATIF/NEUTRE]
SCORE: [1-10]
ANALYSE: [ton analyse en 3-4 phrases max]
RECOMMANDATION: [conseil pratique en 1-2 phrases]`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'Tu es un analyste crypto expert. Sois concis, direct et pratique.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.7,
      max_tokens: 300
    });
    
    const response = completion.choices[0].message.content;
    
    // Parser la réponse
    const sentimentMatch = response.match(/SENTIMENT:\s*(POSITIF|NÉGATIF|NEUTRE)/i);
    const scoreMatch = response.match(/SCORE:\s*(\d+)/);
    const analyseMatch = response.match(/ANALYSE:\s*(.+?)(?=RECOMMANDATION:|$)/s);
    const recommendationMatch = response.match(/RECOMMANDATION:\s*(.+?)$/s);
    
    const sentiment = sentimentMatch ? sentimentMatch[1].toLowerCase() : 'neutre';
    const score = scoreMatch ? parseInt(scoreMatch[1]) : 5;
    const analysis = analyseMatch ? analyseMatch[1].trim() : response;
    const recommendation = recommendationMatch ? recommendationMatch[1].trim() : '';
    
    return {
      sentiment,
      score,
      analysis,
      recommendation
    };
    
  } catch (error) {
    console.error('❌ Erreur lors de l\'analyse IA:', error.message);
    // Fallback sur l'analyse simple
    return analyzeNewsSimple(news, cryptoData);
  }
};

// Analyse simple par mots-clés (fallback)
const analyzeNewsSimple = (news, cryptoData) => {
  const title = news.title.toLowerCase();
  const change24h = cryptoData.change24h;
  
  // Mots-clés positifs
  const positiveKeywords = ['bullish', 'surge', 'rally', 'breakout', 'adoption', 'partnership', 
                            'growth', 'upgrade', 'positive', 'gains', 'rises', 'breaks', 'soars',
                            'milestone', 'record', 'breakthrough'];
  
  // Mots-clés négatifs
  const negativeKeywords = ['crash', 'drop', 'falls', 'bearish', 'selloff', 'decline', 
                            'regulation', 'ban', 'hack', 'scam', 'fear', 'plunges', 'tumbles',
                            'warning', 'risk', 'concern'];
  
  const hasPositive = positiveKeywords.some(keyword => title.includes(keyword));
  const hasNegative = negativeKeywords.some(keyword => title.includes(keyword));
  
  let sentiment = 'neutre';
  let analysis = '';
  let score = 5;
  
  if (hasPositive && change24h > 0) {
    sentiment = 'positif';
    score = 7;
    analysis = `Cette news est POSITIVE pour ${cryptoData.displayName}. Le marché réagit bien avec une hausse de ${change24h.toFixed(2)}% en 24h. Les indicateurs suggèrent une dynamique haussière.`;
  } else if (hasNegative && change24h < 0) {
    sentiment = 'négatif';
    score = 3;
    analysis = `Cette news est NÉGATIVE pour ${cryptoData.displayName}. Le prix baisse de ${Math.abs(change24h).toFixed(2)}% en 24h. Prudence recommandée.`;
  } else if (hasPositive && change24h < 0) {
    sentiment = 'mitigé';
    score = 5;
    analysis = `News positive mais le prix baisse (${change24h.toFixed(2)}%). Le marché ne suit pas encore. Cela peut être temporaire.`;
  } else {
    sentiment = 'neutre';
    score = 5;
    analysis = `News neutre avec une variation modérée (${change24h.toFixed(2)}%). Pas de signal fort pour le moment.`;
  }
  
  return {
    sentiment,
    score,
    analysis,
    recommendation: 'Continuez à surveiller l\'évolution du marché.'
  };
};

// Calculer la simulation "Et si..."
export const calculateWhatIfSimulation = (cryptoData, portfolioAmount) => {
  const currentPrice = cryptoData.priceEur;
  const change24h = cryptoData.change24h;
  
  // Calculer le prix d'hier
  const yesterdayPrice = currentPrice / (1 + (change24h / 100));
  
  // Calculer combien on aurait eu si on avait vendu hier
  const currentValue = portfolioAmount;
  const yesterdayValue = (portfolioAmount / currentPrice) * yesterdayPrice;
  const difference = currentValue - yesterdayValue;
  
  let message = '';
  
  if (difference > 0) {
    message = `💰 Si tu avais vendu hier, tu aurais PERDU ${Math.abs(difference).toFixed(2)}€. En gardant, tu as gagné cette différence !`;
  } else if (difference < 0) {
    message = `⚠️ Si tu avais vendu hier, tu aurais GAGNÉ ${Math.abs(difference).toFixed(2)}€. Opportunité manquée en gardant.`;
  } else {
    message = `➡️ Pas de différence significative entre hier et aujourd'hui.`;
  }
  
  return {
    currentValue: currentValue.toFixed(2),
    yesterdayValue: yesterdayValue.toFixed(2),
    difference: difference.toFixed(2),
    message
  };
};

// Détecter si alerte nécessaire (variation > seuil)
export const checkAlertNeeded = (cryptoData, threshold = 5) => {
  const change24h = Math.abs(cryptoData.change24h);
  
  if (change24h >= threshold) {
    const direction = cryptoData.change24h > 0 ? 'hausse' : 'baisse';
    return {
      needsAlert: true,
      alertType: direction,
      message: `🚨 ALERTE ${direction.toUpperCase()} sur ${cryptoData.displayName} : ${cryptoData.change24h.toFixed(2)}% en 24h !`
    };
  }
  
  return {
    needsAlert: false
  };
};

export default {
  getCurrentPrices,
  getCryptoNews,
  getNewsWithAnalysis,
  analyzeNewsWithAI,
  calculateWhatIfSimulation,
  checkAlertNeeded
};
