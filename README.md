# USBVISION Song Contest — GitHub, Vercel & Supabase

Официальный сайт песенного конкурса **USBVISION** с подключением бесплатной базы данных **Supabase (PostgreSQL)**.

---

## 1. Создание базы данных в Supabase (бесплатно)

1. Перейдите на [supabase.com](https://supabase.com) и создайте новый проект (Free tier).
2. В меню слева откройте **SQL Editor → New Query**.
3. Откройте файл `supabase/schema.sql`, вставьте весь код в редактор и нажмите **Run**.
   Создадутся таблицы: `site_settings`, `participants`, `news`, `show_blocks`, `usbfan_users`, `jury_votes`, `televote_votes`.
4. Откройте **Project Settings → API** и скопируйте:
   - **Project URL** (например, `https://xxxx.supabase.co`)
   - **anon public key**

---

## 2. Деплой на GitHub и Vercel

1. Загрузите содержимое папки `usbvision/` в корень вашего репозитория на **GitHub**.
2. В панели [vercel.com](https://vercel.com) откройте проект (или создайте новый → **Framework Preset: Other**).
3. Перейдите в **Settings → Environment Variables** и добавьте переменные:
   - `SUPABASE_URL` — ваш Project URL из Supabase
   - `SUPABASE_ANON_KEY` — ваш `anon public key` из Supabase
   - *(опционально)* `TELEGRAM_BOT_USERNAME` — username Telegram-бота без `@`
   - *(опционально)* `TELEGRAM_BOT_TOKEN` — токен бота для HMAC-SHA256 проверки входа Telegram
4. Сделайте **Redeploy** в Vercel.

Сайт автоматически опросит `/api/config` и переключится с `localStorage` на **Supabase PostgreSQL**.

### Доступ администратора
- **Логин:** `s1rok_k`
- **Пароль по умолчанию:** `admin2027` *(рекомендуется сменить в Admin Settings)*
- При входе через Telegram с аккаунта `@s1rok_k` права админа выдаются автоматически.

---

## Примечание по безопасности продакшена
В `supabase/schema.sql` для быстрого запуска включены открытые RLS-политики (`using (true) with check (true)`). Когда конкурс выйдет на большую аудиторию, рекомендуется перенести операции записи (голосование и админку) в отдельные Vercel API Routes (`/api/...`) с использованием `SUPABASE_SERVICE_ROLE_KEY`.
