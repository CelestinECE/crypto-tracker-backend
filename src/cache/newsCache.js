// Système de cache pour les news du jour
// Permet de garder la même news pour Telegram et le Dashboard

const newsCache = {
  bitcoin: null,
  ethereum: null,
  ripple: null,
  lastUpdate: null
};

// Vérifier si le cache est encore valide (même jour)
export const isCacheValid = () => {
  if (!newsCache.lastUpdate) return false;
  
  const now = new Date();
  const lastUpdate = new Date(newsCache.lastUpdate);
  
  // Cache valide si c'est le même jour
  return (
    now.getFullYear() === lastUpdate.getFullYear() &&
    now.getMonth() === lastUpdate.getMonth() &&
    now.getDate() === lastUpdate.getDate()
  );
};

// Récupérer les news du cache
export const getCachedNews = () => {
  if (!isCacheValid()) return null;
  return newsCache;
};

// Sauvegarder les news dans le cache
export const setCachedNews = (cryptoName, newsData) => {
  newsCache[cryptoName] = newsData;
  newsCache.lastUpdate = new Date().toISOString();
};

// Effacer le cache (nouveau jour)
export const clearCache = () => {
  newsCache.bitcoin = null;
  newsCache.ethereum = null;
  newsCache.ripple = null;
  newsCache.lastUpdate = null;
};

export default {
  getCachedNews,
  setCachedNews,
  isCacheValid,
  clearCache
};
