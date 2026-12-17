// Optional Vercel Serverless Function to verify Telegram Login Widget payload
// Add TELEGRAM_BOT_TOKEN in Vercel -> Settings -> Environment Variables for HMAC-SHA256 verification.
const crypto = require('crypto');

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const data = req.body || {};

  // If bot token is not configured on server yet, allow client-side login gracefully
  if (!botToken) {
    return res.status(200).json({ ok: true, verified: false, user: data });
  }

  const { hash, ...rest } = data;
  if (!hash || !rest.id) {
    return res.status(400).json({ ok: false, error: 'Missing Telegram auth payload' });
  }

  const checkString = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');

  if (computed !== hash) {
    return res.status(401).json({ ok: false, error: 'Invalid Telegram signature' });
  }

  return res.status(200).json({ ok: true, verified: true, user: rest });
};
