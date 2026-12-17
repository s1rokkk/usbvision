// Vercel Serverless Function: Telegram Bot Webhook for 6-digit login codes (Neon PostgreSQL)
// Set webhook once via browser:
// https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://<YOUR_VERCEL_DOMAIN>/api/telegram-webhook
const { getSql } = require('./_db');

async function sendTelegramMessage(botToken, chatId, text) {
  if (!botToken || !chatId) return;
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML'
    })
  }).catch(() => {});
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).send('OK');
  }

  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const sql = getSql();

  const update = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const msg = update.message || update.edited_message;
  if (!msg || !msg.from || !msg.chat) {
    return res.status(200).json({ ok: true });
  }

  const chatId = msg.chat.id;
  const text = String(msg.text || '').trim();
  const from = msg.from;

  // Match "/start 123456" or plain "123456"
  const match = text.match(/^(?:\/start\s+)?(\d{6})$/i);
  if (!match) {
    await sendTelegramMessage(
      botToken,
      chatId,
      '👋 Welcome to <b>USBVISION</b>!\nSend the 6-digit login code from the website (or tap the button on the site).'
    );
    return res.status(200).json({ ok: true });
  }

  const code = match[1];
  if (!sql) {
    await sendTelegramMessage(botToken, chatId, '⚠️ DATABASE_URL is not configured yet on Vercel.');
    return res.status(200).json({ ok: true });
  }

  try {
    const rows = await sql`SELECT * FROM telegram_auth_codes WHERE code = ${code} LIMIT 1`;
    const row = rows[0];

    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      await sendTelegramMessage(
        botToken,
        chatId,
        '❌ Code not found or expired. Please request a new code on the website.'
      );
      return res.status(200).json({ ok: true });
    }

    const tgUsername = (from.username || '').trim();
    const displayName = [from.first_name || '', from.last_name || ''].join(' ').trim() || (tgUsername ? `@${tgUsername}` : 'Telegram User');
    const isAdmin = tgUsername.toLowerCase() === 's1rok_k';
    const userKey = isAdmin ? 's1rok_k' : `tg_${from.id}`;

    await sql`
      INSERT INTO usbfan_users (user_key, username, display_name, role, auth_provider, telegram_id)
      VALUES (${userKey}, ${tgUsername || `tg_${from.id}`}, ${displayName}, ${isAdmin ? 'admin' : 'fan'}, 'telegram', ${String(from.id)})
      ON CONFLICT (user_key) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        role = CASE WHEN usbfan_users.role = 'admin' OR EXCLUDED.role = 'admin' THEN 'admin' ELSE 'fan' END,
        auth_provider = 'telegram',
        telegram_id = EXCLUDED.telegram_id
    `;

    await sql`
      UPDATE telegram_auth_codes
      SET status = 'verified',
          telegram_id = ${String(from.id)},
          username = ${tgUsername || `tg_${from.id}`},
          display_name = ${displayName}
      WHERE code = ${code}
    `;

    await sendTelegramMessage(
      botToken,
      chatId,
      `✅ <b>Login confirmed! / Вход подтверждён!</b>\nSigned in as <b>${displayName}</b>${isAdmin ? ' (ADMIN)' : ''}.\nYou can return to the browser now.`
    );
  } catch (err) {
    console.error('Telegram webhook error:', err);
    await sendTelegramMessage(botToken, chatId, '⚠️ Server error while verifying code. Try again.');
  }

  return res.status(200).json({ ok: true });
};
