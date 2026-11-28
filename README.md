# Evo Bypass Backend

A Node.js API for resolving ordinary HTTP redirect chains from public URL shorteners. Supports single URLs and batches of up to 100 links.

## Run

```bash
npm install
npm start
```

Set `PORT` if needed. Requires Node.js 20+.

## Endpoints

- `GET /health`
- `POST /api/v1/resolve` with `{"url":"https://short.example/abc"}`
- `POST /api/v1/resolve/batch` with `{"urls":["https://short.example/a","https://short.example/b"]}`

Batch requests are processed with bounded concurrency. The API applies rate limiting, request timeouts, a redirect-hop limit, URL scheme validation, and checks DNS results for private-network destinations.

## Scope and deployment notes

This service follows standard HTTP redirects. It does not defeat CAPTCHA, login, survey, payment, paywall, or advertising/task gates, and it does not extract hidden destination links from protected pages. Those steps require the destination service's intended flow.

Before public deployment, enforce outbound network restrictions at the hosting/network layer as an additional SSRF safeguard, add authentication/API keys, and configure an appropriate per-user quota. Do not expose an unauthenticated URL-fetching service to the public internet.
