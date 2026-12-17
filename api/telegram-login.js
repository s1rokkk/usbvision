// Vercel Serverless Function: Generate & Poll 6-digit Telegram Bot Login Codes (Neon PostgreSQL)
const { getSql } = require('./_db');

function randomSixDigitCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const sql = getSql();
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');

  if (!sql) {
    return res.status(200).json({
      ok: false,
      error: 'DATABASE_URL_NOT_CONFIGURED',
      botUsername: botUsername || ''
    });
  }

  try {
    // POST: Create a new 6-digit code (valid 5 min)
    if (req.method === 'POST') {
      const code = randomSixDigitCode();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      await sql`
        INSERT INTO telegram_auth_codes (code, status, expires_at)
        VALUES (${code}, 'pending', ${expiresAt})
        ON CONFLICT (code) DO UPDATE SET status = 'pending', expires_at = EXCLUDED.expires_at
      `;

      const deepLink = botUsername
        ? `https://t.me/${botUsername}?start=${code}`
        : '';

      return res.status(200).json({
        ok: true,
        code,
        botUsername: botUsername || '',
        deepLink,
        expiresAt
      });
    }

    // GET: Poll status of a 6-digit code
    if (req.method === 'GET') {
      const code = String((req.query && req.query.code) || '').replace(/\D/g, '').slice(0, 6);
      if (code.length !== 6) {
        return res.status(400).json({ ok: false, error: 'INVALID_CODE' });
      }

      const rows = await sql`SELECT * FROM telegram_auth_codes WHERE code = ${code} LIMIT 1`;
      const row = rows[0];
      if (!row) {
        return res.status(200).json({ ok: true, status: 'not_found' });
      }

      if (new Date(row.expires_at).getTime() < Date.now()) {
        return res.status(200).json({ ok: true, status: 'expired' });
      }

      if (row.status !== 'verified' || !row.telegram_id) {
        return res.status(200).json({ ok: true, status: 'pending' });
      }

      const tgUsername = (row.username || '').trim();
      const isAdmin = tgUsername.toLowerCase() === 's1rok_k';
      const userKey = isAdmin ? 's1rok_k' : `tg_${row.telegram_id}`;

      const userRows = await sql`SELECT * FROM usbfan_users WHERE user_key = ${userKey} LIMIT 1`;
      const existing = userRows[0];

      // Delete used code so it cannot be reused
      await sql`DELETE FROM telegram_auth_codes WHERE code = ${code}`.catch(() => {});

      const userObj = {
        key: userKey,
        username: tgUsername || `tg_${row.telegram_id}`,
        displayName: (existing && existing.display_name) || row.display_name || (tgUsername ? `@${tgUsername}` : 'Telegram User'),
        telegramId: String(row.telegram_id),
        photoUrl: (existing && existing.photo_url) || row.photo_url || '',
        role: isAdmin ? 'admin' : ((existing && existing.role) || 'fan'),
        authProvider: 'telegram',
        favorites: (existing && Array.isArray(existing.favorites)) ? existing.favorites : []
      };

      return res.status(200).json({
        ok: true,
        status: 'verified',
        user: userObj
      });
    }

    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED' });
  } catch (err) {
    console.error('Telegram login API error:', err);
    return res.status(500).json({ ok: false, error: String(err.message || err) });
  }
};
