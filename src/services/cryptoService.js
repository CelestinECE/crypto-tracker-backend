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

// Récupérer les données d'une crypto spécifique
export const getCryptoData = async (cryptoName) => {
  try {
    const cryptoMap = {
      'bitcoin': { id: 'bitcoin', symbol: 'BTC', displayName: 'Bitcoin' },
      'ethereum': { id: 'ethereum', symbol: 'ETH', displayName: 'Ethereum' },
      'ripple': { id: 'ripple', symbol: 'XRP', displayName: 'Ripple' }
    };

    const crypto = cryptoMap[cryptoName.toLowerCase()];
    if (!crypto) {
      throw new Error(`Crypto ${cryptoName} not supported`);
    }

    const response = await axios.get(
      `${COINGECKO_API}/simple/price?ids=${crypto.id}&vs_currencies=eur,usd&include_24hr_change=true&include_24hr_vol=true`
    );

    const data = response.data[crypto.id];

    return {
      name: crypto.id,
      displayName: crypto.displayName,
      symbol: crypto.symbol,
      priceEur: data.eur,
      priceUsd: data.usd,
      change24h: data.eur_24h_change,
      volume24h: data.eur_24h_vol
    };
  } catch (error) {
    console.error(`❌ Erreur récupération ${cryptoName}:`, error.message);
    throw error;
  }
};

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
    
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      timeout: 10000
    });
    
    const html = response.data;
    const $ = cheerio.load(html);
    
    $('script, style, nav, header, footer, .advertisement, .ads').remove();
    
    let content = '';
    const articleSelectors = ['article', '[role="article"]', '.article-content', '.post-content', '.entry-content', '.content', 'main', '.main-content'];
    
    for (const selector of articleSelectors) {
      const element = $(selector);
      if (element.length > 0) {
        const paragraphs = element.find('p').map((i, el) => $(el).text().trim()).get();
        if (paragraphs.length > 0) {
          content = paragraphs.join('\n\n');
          break;
        }
      }
    }
    
    if (!content) {
      const allParagraphs = $('p').map((i, el) => $(el).text().trim()).get();
      content = allParagraphs.filter(p => p.length > 50).slice(0, 10).join('\n\n');
    }
    
    content = content.replace(/\s+/g, ' ').replace(/\n\s*\n/g, '\n\n').trim();
    
    if (content.length > 2000) {
      content = content.substring(0, 2000) + '...';
    }
    
    if (content.length < 100) {
      console.log('⚠️ Contenu trop court');
      return null;
    }
    
    console.log(`✅ Contenu extrait (${content.length} caractères)`);
    return content;
    
  } catch (error) {
    console.error('❌ Erreur extraction:', error.message);
    return null;
  }
};

// Récupérer les news crypto
export const getCryptoNews = async (cryptoName = 'BTC', useCache = true) => {
  try {
    if (useCache && isCacheValid()) {
      const cached = getCachedNews();
      if (cached && cached[cryptoName]) {
        console.log(`📦 News cache pour ${cryptoName}`);
        return cached[cryptoName].news;
      }
    }
    
    const apiKey = process.env.CRYPTOPANIC_API_KEY;
    if (!apiKey) {
      console.log('⚠️ CRYPTOPANIC_API_KEY manquant');
      return null;
    }
    
    const currencyMap = { 'bitcoin': 'BTC', 'ethereum': 'ETH', 'ripple': 'XRP' };
    const currency = currencyMap[cryptoName.toLowerCase()] || cryptoName.toUpperCase();
    
    console.log(`📡 API CryptoPanic pour ${currency}...`);
    const response = await axios.get(
      `${CRYPTOPANIC_API}/posts/?auth_token=${apiKey}&currencies=${currency}&kind=news&filter=hot`
    );
    
    if (response.data?.results?.length > 0) {
      const topNews = response.data.results[0];
      const newsData = {
        title: topNews.title,
        url: topNews.url,
        published_at: topNews.published_at,
        source: topNews.source?.title || 'Unknown',
        votes: topNews.votes || {}
      };
      
      console.log(`✅ News trouvée`);
      return newsData;
    }
    
    console.log(`❌ Aucune news`);
    return null;
  } catch (error) {
    console.error('❌ Erreur news:', error.message);
    return null;
  }
};

// Analyser news avec IA
export const analyzeNewsWithAI = async (news, cryptoData) => {
  if (!news) {
    return {
      sentiment: 'neutre',
      analysis: 'Aucune news majeure disponible.',
      score: 5
    };
  }
  
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      console.log('⚠️ OPENAI_API_KEY manquant');
      return analyzeNewsSimple(news, cryptoData);
    }
    
    const prompt = `Analyse cette news crypto:

NEWS: "${news.title}"
CRYPTO: ${cryptoData.displayName}
PRIX: ${cryptoData.priceEur.toFixed(2)}€
VAR 24h: ${cryptoData.change24h.toFixed(2)}%

Réponds au format:
SENTIMENT: [POSITIF/NÉGATIF/NEUTRE]
SCORE: [1-10]
ANALYSE: [3-4 phrases]
RECOMMANDATION: [1-2 phrases]`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'Expert crypto concis.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 300
    });
    
    const response = completion.choices[0].message.content;
    
    const sentimentMatch = response.match(/SENTIMENT:\s*(POSITIF|NÉGATIF|NEUTRE)/i);
    const scoreMatch = response.match(/SCORE:\s*(\d+)/);
    const analyseMatch = response.match(/ANALYSE:\s*(.+?)(?=RECOMMANDATION:|$)/s);
    const recommendationMatch = response.match(/RECOMMANDATION:\s*(.+?)$/s);
    
    return {
      sentiment: sentimentMatch ? sentimentMatch[1].toLowerCase() : 'neutre',
      score: scoreMatch ? parseInt(scoreMatch[1]) : 5,
      analysis: analyseMatch ? analyseMatch[1].trim() : response,
      recommendation: recommendationMatch ? recommendationMatch[1].trim() : ''
    };
    
  } catch (error) {
    console.error('❌ Erreur IA:', error.message);
    return analyzeNewsSimple(news, cryptoData);
  }
};

// Analyse simple par mots-clés
const analyzeNewsSimple = (news, cryptoData) => {
  const title = news.title.toLowerCase();
  const change24h = cryptoData.change24h;
  
  const positiveKeywords = ['bullish', 'surge', 'rally', 'breakout', 'adoption', 'growth', 'gains', 'rises'];
  const negativeKeywords = ['crash', 'drop', 'falls', 'bearish', 'decline', 'ban', 'hack', 'fear'];
  
  const hasPositive = positiveKeywords.some(k => title.includes(k));
  const hasNegative = negativeKeywords.some(k => title.includes(k));
  
  if (hasPositive && change24h > 0) {
    return {
      sentiment: 'positif',
      score: 7,
      analysis: `News POSITIVE. Hausse de ${change24h.toFixed(2)}%. Dynamique haussière.`,
      recommendation: 'Momentum positif à surveiller.'
    };
  } else if (hasNegative && change24h < 0) {
    return {
      sentiment: 'négatif',
      score: 3,
      analysis: `News NÉGATIVE. Baisse de ${Math.abs(change24h).toFixed(2)}%. Prudence.`,
      recommendation: 'Attendre une stabilisation.'
    };
  }
  
  return {
    sentiment: 'neutre',
    score: 5,
    analysis: `Variation modérée (${change24h.toFixed(2)}%). Pas de signal fort.`,
    recommendation: 'Surveiller l\'évolution.'
  };
};

// Récupérer news avec analyse (alias pour compatibilité)
export const getCryptoNewsWithAnalysis = async (cryptoName) => {
  try {
    // Récupérer les données de la crypto
    const cryptoData = await getCryptoData(cryptoName.toLowerCase());
    
    // Récupérer la news
    const news = await getCryptoNews(cryptoName, true);
    
    if (!news) {
      return null;
    }
    
    // Extraire le contenu
    const articleContent = await extractArticleContent(news.url);
    
    // Analyser
    const analysis = await analyzeNewsWithAI(news, cryptoData);
    
    const result = {
      news: {
        ...news,
        content: articleContent
      },
      analysis,
      cryptoPrice: cryptoData.priceEur,
      change24h: cryptoData.change24h
    };
    
    setCachedNews(cryptoName, result);
    return result;
  } catch (error) {
    console.error(`❌ Erreur getCryptoNewsWithAnalysis:`, error.message);
    return null;
  }
};

export default {
  getCryptoData,
  getCurrentPrices,
  getCryptoNews,
  getCryptoNewsWithAnalysis,
  analyzeNewsWithAI
};
