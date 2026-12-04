/* Cloudflare Worker: forwards Messages API requests from the Media Monitor site to Anthropic,
   adding the shared API key server-side so it never reaches the browser.

   Secrets / vars (set in Cloudflare, never in this file):
     ANTHROPIC_API_KEY  (secret)  your key
     ALLOWED_ORIGINS    (var)     comma-separated, e.g. "https://edekeulenaar.github.io,http://localhost:8765"
     MAX_PER_HOUR       (var)     requests per IP per hour, default 30
*/
const ALLOWED_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const MAX_TOKENS = 32000;
const MAX_SEARCHES = 10;

// Best-effort per-IP limiter (per Worker instance). Your Anthropic spend limit is the real cap.
const hits = new Map();
function limited(ip, max) {
  const now = Date.now(), hour = 3600000;
  const list = (hits.get(ip) || []).filter(t => now - t < hour);
  if (list.length >= max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function cors(origin, reqHeaders) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": reqHeaders || "content-type, anthropic-version, anthropic-beta, x-api-key, anthropic-dangerous-direct-browser-access",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
const json = (status, obj, headers) => new Response(JSON.stringify({ type: "error", error: { type: "proxy_error", message: obj } }), { status, headers: { ...headers, "content-type": "application/json" } });

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response("Forbidden origin", { status: 403 });
    const h = cors(origin, req.headers.get("Access-Control-Request-Headers"));
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });

    const url = new URL(req.url);
    if (req.method !== "POST" || !url.pathname.endsWith("/v1/messages")) return json(404, "Only POST /v1/messages is supported.", h);
    if (!env.ANTHROPIC_API_KEY) return json(500, "The shared key is not configured on the proxy.", h);

    const ip = req.headers.get("CF-Connecting-IP") || "unknown";
    if (limited(ip, +(env.MAX_PER_HOUR || 30))) return json(429, "Shared key hourly limit reached. Try again later or add your own API key in settings.", h);

    let body;
    try { body = await req.json(); } catch (e) { return json(400, "Invalid JSON body.", h); }
    if (!ALLOWED_MODELS.includes(body.model)) return json(400, "Model not allowed on the shared key.", h);
    body.max_tokens = Math.min(+body.max_tokens || 16000, MAX_TOKENS);
    (body.tools || []).forEach(t => { if (/^web_search/.test(t.type)) t.max_uses = Math.min(+t.max_uses || 5, MAX_SEARCHES); });
    if ((body.tools || []).some(t => !/^web_search/.test(t.type))) return json(400, "Only the web search tool is allowed on the shared key.", h);

    const fwd = new Headers({
      "content-type": "application/json",
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": req.headers.get("anthropic-version") || "2023-06-01",
    });
    const beta = req.headers.get("anthropic-beta");
    if (beta) fwd.set("anthropic-beta", beta);
    const qs = url.search || "";
    const upstream = await fetch("https://api.anthropic.com/v1/messages" + qs, { method: "POST", headers: fwd, body: JSON.stringify(body) });

    const out = new Headers(h);
    ["content-type", "request-id", "retry-after"].forEach(k => { const v = upstream.headers.get(k); if (v) out.set(k, v); });
    return new Response(upstream.body, { status: upstream.status, headers: out });
  },
};
