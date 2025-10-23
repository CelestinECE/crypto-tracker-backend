import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Créer la base de données
const db = new Database(join(__dirname, '../../crypto_tracker.db'));

// Activer les clés étrangères
db.pragma('foreign_keys = ON');

// Créer les tables
const initDB = () => {
  // Table pour stocker les prix historiques
  db.exec(`
    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crypto_name TEXT NOT NULL,
      price_eur REAL NOT NULL,
      price_usd REAL NOT NULL,
      change_24h REAL NOT NULL,
      volume_24h REAL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Table pour les alertes envoyées (éviter les doublons)
  db.exec(`
    CREATE TABLE IF NOT EXISTS alerts_sent (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crypto_name TEXT NOT NULL,
      alert_type TEXT NOT NULL,
      price REAL NOT NULL,
      change_percent REAL NOT NULL,
      sent_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Table pour le portfolio de l'utilisateur
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_portfolio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crypto_name TEXT UNIQUE NOT NULL,
      amount_invested REAL NOT NULL,
      currency TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Table pour les notifications quotidiennes
  db.exec(`
    CREATE TABLE IF NOT EXISTS daily_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_date DATE NOT NULL,
      btc_price REAL,
      eth_price REAL,
      xrp_price REAL,
      portfolio_value REAL,
      sent_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log('✅ Base de données initialisée');
};

// Fonctions pour interagir avec la base de données

// Sauvegarder un prix
const savePriceHistory = (cryptoName, priceEur, priceUsd, change24h, volume24h) => {
  const stmt = db.prepare(`
    INSERT INTO price_history (crypto_name, price_eur, price_usd, change_24h, volume_24h)
    VALUES (?, ?, ?, ?, ?)
  `);
  return stmt.run(cryptoName, priceEur, priceUsd, change24h, volume24h);
};

// Récupérer l'historique des prix
const getPriceHistory = (cryptoName, limit = 100) => {
  const stmt = db.prepare(`
    SELECT * FROM price_history 
    WHERE crypto_name = ? 
    ORDER BY timestamp DESC 
    LIMIT ?
  `);
  return stmt.all(cryptoName, limit);
};

// Récupérer le dernier prix enregistré
const getLatestPrice = (cryptoName) => {
  const stmt = db.prepare(`
    SELECT * FROM price_history 
    WHERE crypto_name = ? 
    ORDER BY timestamp DESC 
    LIMIT 1
  `);
  return stmt.get(cryptoName);
};

// Récupérer les prix d'hier (24h avant)
const getYesterdayPrice = (cryptoName) => {
  const stmt = db.prepare(`
    SELECT * FROM price_history 
    WHERE crypto_name = ? 
    AND timestamp <= datetime('now', '-24 hours')
    ORDER BY timestamp DESC 
    LIMIT 1
  `);
  return stmt.get(cryptoName);
};

// Enregistrer une alerte envoyée
const saveAlertSent = (cryptoName, alertType, price, changePercent) => {
  const stmt = db.prepare(`
    INSERT INTO alerts_sent (crypto_name, alert_type, price, change_percent)
    VALUES (?, ?, ?, ?)
  `);
  return stmt.run(cryptoName, alertType, price, changePercent);
};

// Vérifier si une alerte a déjà été envoyée dans les dernières heures
const wasAlertSentRecently = (cryptoName, alertType, hours = 2) => {
  const stmt = db.prepare(`
    SELECT * FROM alerts_sent 
    WHERE crypto_name = ? 
    AND alert_type = ?
    AND sent_at >= datetime('now', '-${hours} hours')
    LIMIT 1
  `);
  return stmt.get(cryptoName, alertType) !== undefined;
};

// Sauvegarder/Mettre à jour le portfolio
const updatePortfolio = (cryptoName, amountInvested, currency) => {
  const stmt = db.prepare(`
    INSERT INTO user_portfolio (crypto_name, amount_invested, currency, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(crypto_name) 
    DO UPDATE SET 
      amount_invested = ?,
      currency = ?,
      updated_at = CURRENT_TIMESTAMP
  `);
  return stmt.run(cryptoName, amountInvested, currency, amountInvested, currency);
};

// Récupérer le portfolio
const getPortfolio = () => {
  const stmt = db.prepare(`SELECT * FROM user_portfolio`);
  return stmt.all();
};

// Enregistrer une notification quotidienne
const saveDailyNotification = (date, btcPrice, ethPrice, xrpPrice, portfolioValue) => {
  const stmt = db.prepare(`
    INSERT INTO daily_notifications (notification_date, btc_price, eth_price, xrp_price, portfolio_value)
    VALUES (?, ?, ?, ?, ?)
  `);
  return stmt.run(date, btcPrice, ethPrice, xrpPrice, portfolioValue);
};

// Vérifier si notification quotidienne déjà envoyée aujourd'hui
const wasDailyNotificationSent = (date) => {
  const stmt = db.prepare(`
    SELECT * FROM daily_notifications 
    WHERE notification_date = ?
    LIMIT 1
  `);
  return stmt.get(date) !== undefined;
};

// Récupérer les stats des 7 derniers jours
const getWeekStats = (cryptoName) => {
  const stmt = db.prepare(`
    SELECT 
      DATE(timestamp) as date,
      AVG(price_eur) as avg_price,
      MIN(price_eur) as min_price,
      MAX(price_eur) as max_price
    FROM price_history
    WHERE crypto_name = ?
    AND timestamp >= datetime('now', '-7 days')
    GROUP BY DATE(timestamp)
    ORDER BY date DESC
  `);
  return stmt.all(cryptoName);
};

export {
  db,
  initDB,
  savePriceHistory,
  getPriceHistory,
  getLatestPrice,
  getYesterdayPrice,
  saveAlertSent,
  wasAlertSentRecently,
  updatePortfolio,
  getPortfolio,
  saveDailyNotification,
  wasDailyNotificationSent,
  getWeekStats
};
