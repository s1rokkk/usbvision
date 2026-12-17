// Vercel Serverless Function: exposes public Supabase & Telegram settings
// Keep your secrets in Vercel -> Settings -> Environment Variables, never in GitHub.

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const telegramBotUsername = (process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');

  res.status(200).json({
    dbMode: supabaseUrl && supabaseAnonKey ? 'supabase' : 'local',
    supabaseUrl: supabaseUrl || '',
    supabaseAnonKey: supabaseAnonKey || '',
    telegramBotUsername: telegramBotUsername || ''
  });
};
