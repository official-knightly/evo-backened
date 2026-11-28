import express from "express";
import rateLimit from "express-rate-limit";
import dns from "node:dns/promises";
import net from "node:net";
import { readFile } from "node:fs/promises";
import { detectProvider } from "./providers.js";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const MAX_BATCH = 100;
const MAX_REDIRECTS = 12;
const TIMEOUT_MS = 10000;
const CONCURRENCY = 8;
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false }));

// Configure EVO_API_KEY in production. Keep /health public for hosting probes.
app.use("/api", (req, res, next) => {
  const expected = process.env.EVO_API_KEY;
  if (!expected) return next();
  if (req.get("authorization") !== `Bearer ${expected}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
});

function isPublicAddress(address) {
  if (net.isIP(address) === 4) {
    const [a,b] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0));
  }
  if (net.isIP(address) === 6) {
    const v = address.toLowerCase();
    return !(v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") ||
      v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") ||
      v.startsWith("feb") || v.startsWith("::ffff:") || v.startsWith("2001:db8:"));
  }
  return false;
}

async function validatePublicUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Invalid URL"); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported");
  if (url.username || url.password) throw new Error("URLs containing credentials are not allowed");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Private network destinations are not allowed");
  }
  if (net.isIP(host)) {
    if (!isPublicAddress(host)) throw new Error("Private network destinations are not allowed");
  } else {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records.length || records.some(r => !isPublicAddress(r.address))) {
      throw new Error("Destination does not resolve exclusively to public IP addresses");
    }
  }
  return url;
}

async function resolveOne(input) {
  const started = Date.now();
  const cached = cache.get(input);
  if (cached && cached.expiresAt > Date.now()) return { ...cached.value, cached: true };
  let current;
  try {
    current = await validatePublicUrl(input);
    const provider = detectProvider(current.hostname);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await validatePublicUrl(current.href);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let response;
      try {
        response = await fetch(current, {
          method: "GET", redirect: "manual", signal: controller.signal,
          headers: { "user-agent": "EvoBypass-LinkResolver/1.0", accept: "*/*" }
        });
      } finally { clearTimeout(timer); }

      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get("location");
        try { await response.body?.cancel(); } catch {}
        if (!location) {
          const value = { input, success: true, provider, finalUrl: current.href, status: response.status, hops: hop, durationMs: Date.now()-started };
          cache.set(input, { value, expiresAt: Date.now()+CACHE_TTL_MS });
          return value;
        }
        if (hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded");
        current = new URL(location, current);
        continue;
      }
      try { await response.body?.cancel(); } catch {}
      const value = { input, success: true, provider, finalUrl: current.href, status: response.status, hops: hop, durationMs: Date.now()-started };
      cache.set(input, { value, expiresAt: Date.now()+CACHE_TTL_MS });
      return value;
    }
    throw new Error("Redirect limit exceeded");
  } catch (error) {
    return { input, success: false, provider: current ? detectProvider(current.hostname) : "unknown",
      error: error.name === "AbortError" ? "Request timed out" : error.message, durationMs: Date.now()-started };
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]);
    }
  }));
  return results;
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "evo-bypass-backend" }));

// Public install URL for the Tampermonkey userscript. API calls still use /api auth.
app.get("/tampermonkey/evo-bypass.user.js", async (_req, res, next) => {
  try {
    const script = await readFile(new URL("./tampermonkey.user.js", import.meta.url), "utf8");
    res.type("application/javascript; charset=utf-8").set("Cache-Control", "no-cache").send(script);
  } catch (error) {
    next(error);
  }
});

// Dedicated Tampermonkey API. When EVO_API_KEY is configured, send it as a Bearer token.
app.post("/api/v1/tampermonkey/resolve", async (req, res) => {
  const { url } = req.body ?? {};
  if (typeof url !== "string" || !url.trim()) {
    return res.status(400).json({ success: false, error: "Provide a URL string" });
  }
  const result = await resolveOne(url.trim());
  res.json({ ...result, integration: "tampermonkey" });
});

app.post("/api/v1/tampermonkey/resolve/batch", async (req, res) => {
  const { urls } = req.body ?? {};
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_BATCH ||
      urls.some(url => typeof url !== "string" || !url.trim())) {
    return res.status(400).json({ success: false, error: `Provide an array of 1 to ${MAX_BATCH} URL strings` });
  }
  const results = await mapLimit(urls, CONCURRENCY, url => resolveOne(url.trim()));
  res.json({
    integration: "tampermonkey",
    count: results.length,
    successful: results.filter(x => x.success).length,
    failed: results.filter(x => !x.success).length,
    results
  });
});
app.get("/api/v1/providers", (_req, res) => res.json({
  providers: [
    "linkvertise", "lootlinks", "work.ink", "link-target", "boostylink", "unknown"
  ],
  note: "Provider identification is informational. Only ordinary HTTP redirects are resolved."
}));

app.post("/api/v1/resolve", async (req, res) => {
  const { url } = req.body ?? {};
  if (typeof url !== "string" || !url.trim()) return res.status(400).json({ error: "Provide a URL string" });
  res.json(await resolveOne(url.trim()));
});

app.post("/api/v1/resolve/batch", async (req, res) => {
  const { urls } = req.body ?? {};
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_BATCH ||
      urls.some(url => typeof url !== "string" || !url.trim())) {
    return res.status(400).json({ error: `Provide an array of 1 to ${MAX_BATCH} URL strings` });
  }
  const results = await mapLimit(urls, CONCURRENCY, url => resolveOne(url.trim()));
  res.json({ count: results.length, successful: results.filter(x => x.success).length, failed: results.filter(x => !x.success).length, results });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, "0.0.0.0", () => console.log(`Evo Bypass API listening on ${PORT}`));
