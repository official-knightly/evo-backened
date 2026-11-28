# Evo Bypass Backend

Node.js API for identifying known shortener hosts and resolving ordinary public HTTP redirect chains. Supports single URLs and batches of up to 100 links.

## Deploy on Render

1. Push this repository to GitHub (branch: `main`).
2. Sign in at https://render.com and choose **New → Web Service**.
3. Connect `official-knightly/evo-backened`.
4. Set **Runtime** to Node, **Build Command** to `npm install`, and **Start Command** to `npm start`.
5. Choose the Free instance for initial testing (it may sleep when idle).
6. Add environment variable `EVO_API_KEY` with a long random secret. Keep it private.
7. Click **Create Web Service** and wait for the deploy to finish.
8. Copy the Render URL, then test `https://YOUR-SERVICE.onrender.com/health`.

Use the API key in requests as `Authorization: Bearer YOUR_KEY`. Do not put the key in public frontend JavaScript; proxy requests through a trusted backend if the frontend is public.

## Local run

Requires Node.js 20+.

```bash
npm install
npm test
npm start
```

## API

- `GET /health` — public health check.
- `GET /api/v1/providers` — known host labels.
- `POST /api/v1/resolve` — body: `{"url":"https://short.example/abc"}`.
- `POST /api/v1/resolve/batch` — body: `{"urls":["https://short.example/a","https://short.example/b"]}` (maximum 100).

Batch work is limited to 8 concurrent requests. Successful results are cached in memory for 5 minutes. The service applies rate limits, timeouts, a 12-hop redirect limit, URL validation, and DNS checks against private-network destinations.

## Important scope

Provider labels do not mean a provider-specific gate has been bypassed. This service follows standard HTTP redirects only. It does not defeat CAPTCHAs, login, surveys, payment/paywall, advertising/task gates, or extract hidden destinations from protected pages. Use only with links you are authorized to access.

For production, add network-level egress controls and durable storage/queueing before handling untrusted high-volume traffic. DNS validation alone is not a complete defense against DNS rebinding.
