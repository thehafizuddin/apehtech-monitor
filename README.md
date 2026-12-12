# Apehtech Monitor

Dashboard untuk memantau status website, hosting, langganan, notifikasi dan kerja secara langsung.

## Teknologi
- Frontend statik (HTML/CSS/JS vanilla, tanpa build step)
- Cloudflare Pages Functions (API read-only)
- Supabase (PostgreSQL + PostgREST)

## Struktur
- `public/` — aset statik (frontend)
- `functions/api/` — Cloudflare Pages Functions (endpoint API)

## Endpoint API
- `GET /api/stats` — senarai website + status, latency, SSL, uptime, sparkline
- `GET /api/syarikat` — senarai syarikat
- `GET /api/hosting` — platform hosting + domain
- `GET /api/langganan` — langganan
- `GET /api/notifikasi` — notifikasi
- `GET /api/todos` — kerja/todos

## Pemboleh ubah persekitaran (env)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_KEY`

## Deploy
```
npm install
npm run deploy
```
