# 🚀 Crypto Tracker Backend

Backend Node.js pour le suivi de cryptomonnaies avec notifications Telegram.

## 📋 Fonctionnalités

- ✅ Récupération automatique des prix (Bitcoin, Ethereum, Ripple)
- ✅ Base de données SQLite pour l'historique
- ✅ Notifications Telegram quotidiennes à 8h
- ✅ Alertes automatiques si variation > ±5%
- ✅ Récupération et analyse des news crypto
- ✅ Simulation "Et si..."
- ✅ API REST pour le frontend

## 🛠️ Installation

### 1. Installer les dépendances

```bash
npm install
```

### 2. Configurer les variables d'environnement

Copie le fichier `.env.example` en `.env` :

```bash
cp .env.example .env
```

Puis modifie le fichier `.env` avec tes informations.

## 🤖 Configuration Telegram

### Étape 1 : Créer ton bot

1. Ouvre Telegram et recherche **@BotFather**
2. Envoie la commande `/newbot`
3. Choisis un nom pour ton bot (ex: "Mon Crypto Tracker")
4. Choisis un username (doit finir par "bot", ex: "mycryptotracker_bot")
5. **BotFather** te donnera un **TOKEN** comme : `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`
6. **Copie ce token** dans ton fichier `.env` → `TELEGRAM_BOT_TOKEN=ton_token_ici`

### Étape 2 : Récupérer ton Chat ID

1. Lance le backend : `npm start`
2. Recherche ton bot dans Telegram (avec le username que tu as choisi)
3. Clique sur **START** ou envoie `/start`
4. Le bot te répondra avec ton **CHAT ID**
5. **Copie ce chat ID** dans ton fichier `.env` → `TELEGRAM_CHAT_ID=ton_chat_id_ici`
6. Redémarre le backend

## 🚀 Lancer le backend

### Mode normal

```bash
npm start
```

### Mode développement (avec auto-reload)

```bash
npm run dev
```

Le serveur démarre sur `http://localhost:3001`

## 📡 API Endpoints

- `GET /api/health` - Vérifier que le serveur fonctionne
- `GET /api/prices` - Récupérer les prix actuels
- `GET /api/portfolio` - Récupérer le portfolio

## ⏰ Tâches automatiques

- **Toutes les 5 minutes** : Mise à jour des prix
- **Toutes les 10 minutes** : Vérification des alertes
- **Tous les jours à 8h** : Notification quotidienne complète

## 🤖 Commandes Telegram

- `/start` - Démarrer le bot et obtenir ton Chat ID
- `/prix` - Voir les prix actuels
- `/portfolio` - Voir ton portfolio
- `/aide` - Afficher l'aide

## 📁 Structure du projet

```
backend/
├── src/
│   ├── server.js              # Point d'entrée
│   ├── database/
│   │   └── db.js             # Gestion base de données
│   └── services/
│       ├── cryptoService.js  # Récupération prix & news
│       └── telegramService.js # Notifications Telegram
├── package.json
├── .env.example
└── README.md
```

## 🐛 Résolution de problèmes

### Le bot ne répond pas

- Vérifie que le `TELEGRAM_BOT_TOKEN` est correct
- Vérifie que tu as bien fait `/start` dans Telegram
- Redémarre le backend après avoir modifié le `.env`

### Pas de notifications

- Vérifie que le `TELEGRAM_CHAT_ID` est correct
- Vérifie l'heure dans `DAILY_NOTIFICATION_TIME`
- Regarde les logs du serveur pour les erreurs

## 📝 Variables d'environnement

```env
TELEGRAM_BOT_TOKEN=ton_token_de_botfather
TELEGRAM_CHAT_ID=ton_chat_id
PORT=3001
DAILY_NOTIFICATION_TIME=08:00
ALERT_THRESHOLD=5
```

## 🎉 C'est prêt !

Ton backend est maintenant opérationnel et va :
- ✅ Surveiller les prix toutes les 5 minutes
- ✅ T'envoyer des alertes si variation > ±5%
- ✅ T'envoyer un résumé complet tous les matins à 8h

Bon trading ! 🚀💰
