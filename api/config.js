// Vercel Serverless Function: public runtime configuration
const { getDatabaseUrl } = require('./_db');

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const hasDb = !!getDatabaseUrl();
  const telegramBotUsername = (process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');

  res.status(200).json({
    dbMode: hasDb ? 'neon' : 'local',
    telegramBotUsername: telegramBotUsername || ''
  });
};
