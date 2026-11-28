# Evo Bypass Backend

Node.js API for identifying known shortener hosts (including BoostyLink) and resolving ordinary public HTTP redirect chains. Supports single URLs and batches of up to 100 links.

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
- `GET /api/v1/providers` — known host labels, including `boostylink` for `boostylink.com`.
- `POST /api/v1/resolve` — body: `{"url":"https://short.example/abc"}`.
- `POST /api/v1/resolve/batch` — body: `{"urls":["https://short.example/a","https://short.example/b"]}` (maximum 100).

Batch work is limited to 8 concurrent requests. Successful results are cached in memory for 5 minutes. The service applies rate limits, timeouts, a 12-hop redirect limit, URL validation, and DNS checks against private-network destinations.

## Important scope

Provider labels do not mean a provider-specific gate has been bypassed. This service follows standard HTTP redirects only. It does not defeat CAPTCHAs, login, surveys, payment/paywall, advertising/task gates, or extract hidden destinations from protected pages. Use only with links you are authorized to access.

For production, add network-level egress controls and durable storage/queueing before handling untrusted high-volume traffic. DNS validation alone is not a complete defense against DNS rebinding.

## Tampermonkey integration

The backend now serves an installable userscript and dedicated endpoints. This integration is part of **this backend repository**; it does not require changing the Evo Bypass frontend repository.

### Install the userscript

Open this URL in a browser with Tampermonkey installed:

`https://evo-backened.onrender.com/tampermonkey/evo-bypass.user.js`

Install it in Tampermonkey. It adds an **Evo resolve** button beside recognized shortener links and a **Resolve this page with Evo** button on recognized provider pages. The userscript calls the backend with Tampermonkey's `GM_xmlhttpRequest` permission.

If `EVO_API_KEY` is configured on Render, use the Tampermonkey menu command **Set Evo Bypass API key** to save the same key in Tampermonkey's private script storage. Do not publish the key or put it in a website's frontend code. If no API key is configured on Render, leave the key blank.

### Tampermonkey API endpoints

- `POST /api/v1/tampermonkey/resolve` — body: `{"url":"https://short.example/abc"}`.
- `POST /api/v1/tampermonkey/resolve/batch` — body: `{"urls":["https://short.example/a","https://short.example/b"]}` (maximum 100).
- `GET /tampermonkey/evo-bypass.user.js` — installable userscript.
- Both API endpoints use the same optional `EVO_API_KEY` Bearer authentication and global API rate limit.

The userscript recognizes `boostylink.com` (BoostyLink) alongside the other listed provider domains. The userscript only identifies the listed provider domains and submits URLs to the backend. It does not automate or defeat CAPTCHAs, login pages, surveys, ad/task gates, payment gates, or other access controls. Resolution still depends on ordinary HTTP redirects being exposed by the target.
