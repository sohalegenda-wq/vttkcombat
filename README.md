# VTTK KOMBAT

Telegram Mini App на Cloudflare Workers + D1 + Durable Objects.

## Команды
npm install           — установить зависимости
npm run db:local      — применить миграции локально
npm run dev           — клиент (Vite, порт 5173) + отдельно `npx wrangler dev` для API
npm run db:remote     — применить миграции в облаке
npm run deploy        — собрать и выложить

## Админы
Переменная ADMINS в wrangler.jsonc: mebona,raufrauff
