-- =====================================================================
-- USBVISION Song Contest — Supabase PostgreSQL Schema
-- How to run:
-- 1. Create a free project at https://supabase.com
-- 2. Open SQL Editor -> New Query
-- 3. Paste this entire file and click Run
-- 4. Copy Project URL and anon public key into Vercel Environment Variables
--    as SUPABASE_URL and SUPABASE_ANON_KEY, then Redeploy.
-- =====================================================================

-- 1. Global site settings (hero banner, logo, edition label, socials, voting config)
create table if not exists public.site_settings (
  id text primary key default 'main',
  hero jsonb not null default '{}'::jsonb,
  brand jsonb not null default '{}'::jsonb,
  socials jsonb not null default '{"telegram":"","youtube":""}'::jsonb,
  voting jsonb not null default '{"juryOpen":true,"televoteOpen":true,"showResultsPublic":true,"activeStage":"all"}'::jsonb,
  admin_password_hash text,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id, hero, brand, socials, voting)
values (
  'main',
  '{"title":"","subtitle":"","ctaText":"","ctaRoute":"participants","image":"","photoCredit":""}'::jsonb,
  '{"editionLabel":"Host City 2027","logoDataUrl":"","telegramBotUsername":""}'::jsonb,
  '{"telegram":"","youtube":""}'::jsonb,
  '{"juryOpen":true,"televoteOpen":true,"showResultsPublic":true,"activeStage":"all"}'::jsonb
)
on conflict (id) do nothing;

-- 2. Participants
create table if not exists public.participants (
  id text primary key,
  country text not null,
  flag text not null default '',
  artist text not null,
  song text not null,
  stage text not null default 'sf1',
  image text default '',
  bio text default '',
  youtube_url text default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_participants_stage on public.participants (stage);
create index if not exists idx_participants_created on public.participants (created_at desc);

-- 3. Latest News
create table if not exists public.news (
  id text primary key,
  title text not null,
  category text not null default 'News',
  date_label text not null default '',
  excerpt text default '',
  body text default '',
  image text default '',
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_news_created on public.news (created_at desc);

-- 4. Show Info blocks
create table if not exists public.show_blocks (
  id text primary key,
  section text not null default 'schedule',
  badge text default '',
  title text not null,
  subtitle text default '',
  content text default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_show_blocks_section on public.show_blocks (section);

-- 5. USBFAN Users (username/password + Telegram login)
create table if not exists public.usbfan_users (
  user_key text primary key,
  username text not null,
  display_name text default '',
  password_hash text,
  role text not null default 'fan',
  auth_provider text not null default 'password',
  telegram_id text,
  photo_url text default '',
  favorites jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_usbfan_users_telegram_id
  on public.usbfan_users (telegram_id) where telegram_id is not null;

-- 6. Jury Ballots (12, 10, 8, 7, 6, 4, 2, 1 — no 3 or 5)
create table if not exists public.jury_votes (
  user_key text primary key,
  username text not null,
  display_name text default '',
  stage text not null default 'all',
  points jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 7. Televote Ballots (8 votes across 3 countries)
create table if not exists public.televote_votes (
  user_key text primary key,
  username text not null,
  display_name text default '',
  stage text not null default 'all',
  allocations jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security (RLS)
-- Basic open policies for quick SPA setup.
-- For stricter production voting, move writes behind Vercel API Routes
-- using SUPABASE_SERVICE_ROLE_KEY and verify Telegram HMAC signatures.
-- =====================================================================

alter table public.site_settings enable row level security;
alter table public.participants enable row level security;
alter table public.news enable row level security;
alter table public.show_blocks enable row level security;
alter table public.usbfan_users enable row level security;
alter table public.jury_votes enable row level security;
alter table public.televote_votes enable row level security;

drop policy if exists "public_all_site_settings" on public.site_settings;
create policy "public_all_site_settings" on public.site_settings for all using (true) with check (true);

drop policy if exists "public_all_participants" on public.participants;
create policy "public_all_participants" on public.participants for all using (true) with check (true);

drop policy if exists "public_all_news" on public.news;
create policy "public_all_news" on public.news for all using (true) with check (true);

drop policy if exists "public_all_show_blocks" on public.show_blocks;
create policy "public_all_show_blocks" on public.show_blocks for all using (true) with check (true);

drop policy if exists "public_all_usbfan_users" on public.usbfan_users;
create policy "public_all_usbfan_users" on public.usbfan_users for all using (true) with check (true);

drop policy if exists "public_all_jury_votes" on public.jury_votes;
create policy "public_all_jury_votes" on public.jury_votes for all using (true) with check (true);

drop policy if exists "public_all_televote_votes" on public.televote_votes;
create policy "public_all_televote_votes" on public.televote_votes for all using (true) with check (true);
