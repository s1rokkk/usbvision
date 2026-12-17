# USBVISION Song Contest — GitHub, Vercel, Neon PostgreSQL & Telegram Bot Login

## 1. Подключение Neon PostgreSQL на Vercel
1. Загрузите папку `usbvision/` в корень репозитория **GitHub** и подключите проект на **Vercel**.
2. В проекте на **Vercel** перейдите во вкладку **Storage → Create Database → Neon (Serverless Postgres)** (или создайте бесплатную базу на [neon.tech](https://neon.tech) и скопируйте `DATABASE_URL` в **Vercel → Settings → Environment Variables**).
3. Откройте **SQL Editor** в панели **Neon**, вставьте весь текст из файла `neon/schema.sql` и нажмите **Run**.

## 2. Вход через Telegram-бота (6-значный код + ссылка)
1. В `@BotFather` получите **токен** (`TELEGRAM_BOT_TOKEN`) и **username** без `@` (`TELEGRAM_BOT_USERNAME`).
2. Добавьте обе переменные в **Vercel → Settings → Environment Variables**.
3. Сделайте **Redeploy** в Vercel.
4. Один раз откройте в браузере (подставив свои значения):
   ```
   https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://<ВАШ_ДОМЕН>.vercel.app/api/telegram-webhook
   ```
   Ожидаемый ответ: `{"ok":true,"result":true,"description":"Webhook was set"}`.

## 3. Проверка
- Откройте `https://<ВАШ_ДОМЕН>.vercel.app/api/config` — должно быть `"dbMode": "neon"` и заполнен `telegramBotUsername`.
- Войдите под `s1rok_k` (пароль по умолчанию `admin2027`, либо через Telegram-бота с аккаунта `@s1rok_k`).
- При любом добавлении, редактировании или удалении новости/участника/баннера появится уведомление:
  - **EN:** `✓ Success! Saved successfully.`
  - **RU:** `✓ Успешно сохранено!`
