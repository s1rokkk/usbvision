-- =====================================================================
-- USBVISION Song Contest — Neon PostgreSQL Schema
-- How to run:
-- 1. Open your Neon project (or Vercel -> Storage -> Neon -> Open in Neon)
-- 2. Go to SQL Editor
-- 3. Paste this entire file and click Run
-- =====================================================================

-- 1. Global site settings (hero banner, logo, edition label, socials, voting config)
CREATE TABLE IF NOT EXISTS site_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  hero JSONB NOT NULL DEFAULT '{}'::jsonb,
  brand JSONB NOT NULL DEFAULT '{}'::jsonb,
  socials JSONB NOT NULL DEFAULT '{"telegram":"","youtube":""}'::jsonb,
  voting JSONB NOT NULL DEFAULT '{"juryOpen":true,"televoteOpen":true,"showResultsPublic":true,"activeStage":"all"}'::jsonb,
  admin_password_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO site_settings (id, hero, brand, socials, voting)
VALUES (
  'main',
  '{"title":"","subtitle":"","ctaText":"","ctaRoute":"voting","image":"","photoCredit":""}'::jsonb,
  '{"editionLabel":"Host City 2027","logoDataUrl":"","telegramBotUsername":""}'::jsonb,
  '{"telegram":"","youtube":""}'::jsonb,
  '{"juryOpen":true,"televoteOpen":true,"showResultsPublic":true,"activeStage":"all"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2. Participants
CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  country TEXT NOT NULL,
  flag TEXT NOT NULL DEFAULT '',
  artist TEXT NOT NULL,
  song TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'sf1',
  image TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  youtube_url TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_participants_stage ON participants (stage);
CREATE INDEX IF NOT EXISTS idx_participants_created ON participants (created_at DESC);

-- 3. Latest News
CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'News',
  date_label TEXT NOT NULL DEFAULT '',
  excerpt TEXT DEFAULT '',
  body TEXT DEFAULT '',
  image TEXT DEFAULT '',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_news_created ON news (created_at DESC);

-- 4. Show Info blocks
CREATE TABLE IF NOT EXISTS show_blocks (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL DEFAULT 'schedule',
  badge TEXT DEFAULT '',
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  content TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_show_blocks_section ON show_blocks (section);

-- 5. USBFAN Users (username/password + Telegram bot login)
CREATE TABLE IF NOT EXISTS usbfan_users (
  user_key TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT DEFAULT '',
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'fan',
  auth_provider TEXT NOT NULL DEFAULT 'password',
  telegram_id TEXT,
  photo_url TEXT DEFAULT '',
  favorites JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usbfan_users_telegram_id
  ON usbfan_users (telegram_id) WHERE telegram_id IS NOT NULL;

-- 6. Jury Ballots (12, 10, 8, 7, 6, 4, 2, 1 — no 3 or 5)
CREATE TABLE IF NOT EXISTS jury_votes (
  user_key TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'all',
  points JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Televote Ballots (8 votes across 3 countries)
CREATE TABLE IF NOT EXISTS televote_votes (
  user_key TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'all',
  allocations JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Temporary 6-digit codes for Telegram Bot Login (deep link ?start=CODE)
CREATE TABLE IF NOT EXISTS telegram_auth_codes (
  code TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',
  telegram_id TEXT,
  username TEXT,
  display_name TEXT,
  photo_url TEXT DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tg_auth_codes_expires ON telegram_auth_codes (expires_at);
