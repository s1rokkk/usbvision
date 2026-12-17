// Vercel Serverless Function: Unified Neon PostgreSQL CRUD API for USBVISION
const { getSql } = require('./_db');

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch (e) { return {}; }
  }
  return req.body;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: 'DATABASE_URL_NOT_CONFIGURED' });
  }

  try {
    // GET: Return full site snapshot for initial SPA load
    if (req.method === 'GET') {
      const [settingsRows, participantsRows, newsRows, showRows, usersRows, juryRows, teleRows] =
        await Promise.all([
          sql`SELECT * FROM site_settings WHERE id = 'main' LIMIT 1`,
          sql`SELECT * FROM participants ORDER BY sort_order ASC, created_at DESC`,
          sql`SELECT * FROM news ORDER BY created_at DESC`,
          sql`SELECT * FROM show_blocks ORDER BY sort_order ASC, created_at ASC`,
          sql`SELECT * FROM usbfan_users`,
          sql`SELECT * FROM jury_votes`,
          sql`SELECT * FROM televote_votes`
        ]);

      return res.status(200).json({
        ok: true,
        settings: settingsRows[0] || null,
        participants: participantsRows,
        news: newsRows,
        showBlocks: showRows,
        users: usersRows,
        juryVotes: juryRows,
        televoteVotes: teleRows
      });
    }

    // POST: Perform action
    if (req.method === 'POST') {
      const body = parseBody(req);
      const action = String(body.action || '').trim();
      const payload = body.payload || {};

      if (action === 'save_settings') {
        const hero = JSON.stringify(payload.hero || {});
        const brand = JSON.stringify(payload.brand || {});
        const socials = JSON.stringify(payload.socials || {});
        const voting = JSON.stringify(payload.voting || {});
        const adminHash = payload.adminPasswordHash || null;

        await sql`
          INSERT INTO site_settings (id, hero, brand, socials, voting, admin_password_hash, updated_at)
          VALUES ('main', ${hero}::jsonb, ${brand}::jsonb, ${socials}::jsonb, ${voting}::jsonb, ${adminHash}, NOW())
          ON CONFLICT (id) DO UPDATE SET
            hero = EXCLUDED.hero,
            brand = EXCLUDED.brand,
            socials = EXCLUDED.socials,
            voting = EXCLUDED.voting,
            admin_password_hash = COALESCE(EXCLUDED.admin_password_hash, site_settings.admin_password_hash),
            updated_at = NOW()
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsert_participant') {
        await sql`
          INSERT INTO participants (id, country, flag, artist, song, stage, image, bio, youtube_url)
          VALUES (
            ${payload.id},
            ${payload.country || ''},
            ${payload.flag || ''},
            ${payload.artist || ''},
            ${payload.song || ''},
            ${payload.stage || 'sf1'},
            ${payload.image || ''},
            ${payload.bio || ''},
            ${payload.youtubeUrl || ''}
          )
          ON CONFLICT (id) DO UPDATE SET
            country = EXCLUDED.country,
            flag = EXCLUDED.flag,
            artist = EXCLUDED.artist,
            song = EXCLUDED.song,
            stage = EXCLUDED.stage,
            image = EXCLUDED.image,
            bio = EXCLUDED.bio,
            youtube_url = EXCLUDED.youtube_url
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'delete_participant') {
        await sql`DELETE FROM participants WHERE id = ${payload.id}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsert_news') {
        const isFeatured = !!payload.featured;
        if (isFeatured) {
          await sql`UPDATE news SET featured = FALSE WHERE featured = TRUE AND id <> ${payload.id}`;
        }
        await sql`
          INSERT INTO news (id, title, category, date_label, excerpt, body, image, featured)
          VALUES (
            ${payload.id},
            ${payload.title || ''},
            ${payload.category || 'News'},
            ${payload.dateLabel || ''},
            ${payload.excerpt || ''},
            ${payload.body || ''},
            ${payload.image || ''},
            ${isFeatured}
          )
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            category = EXCLUDED.category,
            date_label = EXCLUDED.date_label,
            excerpt = EXCLUDED.excerpt,
            body = EXCLUDED.body,
            image = EXCLUDED.image,
            featured = EXCLUDED.featured
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'delete_news') {
        await sql`DELETE FROM news WHERE id = ${payload.id}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsert_show_block') {
        await sql`
          INSERT INTO show_blocks (id, section, badge, title, subtitle, content)
          VALUES (
            ${payload.id},
            ${payload.section || 'schedule'},
            ${payload.badge || ''},
            ${payload.title || ''},
            ${payload.subtitle || ''},
            ${payload.content || ''}
          )
          ON CONFLICT (id) DO UPDATE SET
            section = EXCLUDED.section,
            badge = EXCLUDED.badge,
            title = EXCLUDED.title,
            subtitle = EXCLUDED.subtitle,
            content = EXCLUDED.content
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'delete_show_block') {
        await sql`DELETE FROM show_blocks WHERE id = ${payload.id}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsert_user') {
        const favs = JSON.stringify(Array.isArray(payload.favorites) ? payload.favorites : []);
        await sql`
          INSERT INTO usbfan_users (user_key, username, display_name, password_hash, role, auth_provider, telegram_id, photo_url, favorites)
          VALUES (
            ${payload.key},
            ${payload.username},
            ${payload.displayName || payload.username},
            ${payload.passwordHash || null},
            ${payload.role || 'fan'},
            ${payload.authProvider || 'password'},
            ${payload.telegramId || null},
            ${payload.photoUrl || ''},
            ${favs}::jsonb
          )
          ON CONFLICT (user_key) DO UPDATE SET
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            password_hash = COALESCE(EXCLUDED.password_hash, usbfan_users.password_hash),
            role = EXCLUDED.role,
            auth_provider = EXCLUDED.auth_provider,
            telegram_id = COALESCE(EXCLUDED.telegram_id, usbfan_users.telegram_id),
            photo_url = EXCLUDED.photo_url,
            favorites = EXCLUDED.favorites
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'update_favorites') {
        const favs = JSON.stringify(Array.isArray(payload.favorites) ? payload.favorites : []);
        await sql`UPDATE usbfan_users SET favorites = ${favs}::jsonb WHERE user_key = ${payload.userKey}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'save_jury_vote') {
        const pts = JSON.stringify(payload.points || {});
        await sql`
          INSERT INTO jury_votes (user_key, username, display_name, stage, points, updated_at)
          VALUES (${payload.userKey}, ${payload.username}, ${payload.displayName || payload.username}, ${payload.stage || 'all'}, ${pts}::jsonb, NOW())
          ON CONFLICT (user_key) DO UPDATE SET
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            stage = EXCLUDED.stage,
            points = EXCLUDED.points,
            updated_at = NOW()
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'save_televote') {
        const alloc = JSON.stringify(payload.allocations || {});
        await sql`
          INSERT INTO televote_votes (user_key, username, display_name, stage, allocations, updated_at)
          VALUES (${payload.userKey}, ${payload.username}, ${payload.displayName || payload.username}, ${payload.stage || 'all'}, ${alloc}::jsonb, NOW())
          ON CONFLICT (user_key) DO UPDATE SET
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            stage = EXCLUDED.stage,
            allocations = EXCLUDED.allocations,
            updated_at = NOW()
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'reset_votes') {
        await Promise.all([
          sql`DELETE FROM jury_votes`,
          sql`DELETE FROM televote_votes`
        ]);
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ ok: false, error: 'UNKNOWN_ACTION' });
    }

    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED' });
  } catch (err) {
    console.error('Neon API error:', err);
    return res.status(500).json({ ok: false, error: String(err.message || err) });
  }
};
