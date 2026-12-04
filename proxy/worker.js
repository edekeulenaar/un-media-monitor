/* Cloudflare Worker: forwards LLM requests from the Media Monitor site to the AI providers,
   adding the shared API keys server-side so they never reach the browser.

   Secrets (set in Cloudflare, never in this file; set only the ones you have):
     ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, MISTRAL_API_KEY, DEEPSEEK_API_KEY, XAI_API_KEY
   Vars:
     ALLOWED_ORIGINS  comma-separated, e.g. "https://edekeulenaar.github.io,http://localhost:8765"
     MAX_PER_HOUR     requests per IP per hour on the shared keys, default 30

   Routes:
     GET  /providers                         which providers have a shared key
     POST /v1/messages                       Anthropic Messages API (shared key)
     POST /p/<provider>/chat/completions     OpenAI-compatible chat (openai, gemini, mistral, deepseek, xai)
   A visitor's own key may be sent in "x-user-key"; it is forwarded for that request only and never stored.
*/
const ANTHROPIC_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const MAX_TOKENS = 32000;
const MAX_SEARCHES = 10;

const PROVIDERS = {
  openai:   { secret: "OPENAI_API_KEY",   url: "https://api.openai.com/v1/chat/completions" },
  gemini:   { secret: "GEMINI_API_KEY",   url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions" },
  mistral:  { secret: "MISTRAL_API_KEY",  url: "https://api.mistral.ai/v1/chat/completions" },
  deepseek: { secret: "DEEPSEEK_API_KEY", url: "https://api.deepseek.com/chat/completions" },
  xai:      { secret: "XAI_API_KEY",      url: "https://api.x.ai/v1/chat/completions" },
};

// Best-effort per-IP limiter (per Worker instance). Provider spend limits are the real cap.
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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": reqHeaders || "content-type, anthropic-version, anthropic-beta, x-api-key, x-user-key, anthropic-dangerous-direct-browser-access",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
const err = (status, message, headers) => new Response(JSON.stringify({ type: "error", error: { type: "proxy_error", message } }), { status, headers: { ...headers, "content-type": "application/json" } });

function passthrough(upstream, h) {
  const out = new Headers(h);
  ["content-type", "request-id", "retry-after"].forEach(k => { const v = upstream.headers.get(k); if (v) out.set(k, v); });
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response("Forbidden origin", { status: 403 });
    const h = cors(origin, req.headers.get("Access-Control-Request-Headers"));
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/providers") {
      const shared = { anthropic: !!env.ANTHROPIC_API_KEY };
      Object.entries(PROVIDERS).forEach(([id, p]) => shared[id] = !!env[p.secret]);
      return new Response(JSON.stringify({ shared }), { headers: { ...h, "content-type": "application/json" } });
    }
    if (req.method !== "POST") return err(404, "Not found.", h);

    const userKey = req.headers.get("x-user-key") || "";
    if (!userKey) {
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      if (limited(ip, +(env.MAX_PER_HOUR || 30))) return err(429, "Shared key hourly limit reached. Try again later or add your own API key in settings.", h);
    }
    let body;
    try { body = await req.json(); } catch (e) { return err(400, "Invalid JSON body.", h); }

    // ---- Anthropic ----
    if (url.pathname.endsWith("/v1/messages")) {
      const key = userKey || env.ANTHROPIC_API_KEY;
      if (!key) return err(500, "No shared Anthropic key is configured.", h);
      if (!userKey && !ANTHROPIC_MODELS.includes(body.model)) return err(400, "Model not allowed on the shared key.", h);
      body.max_tokens = Math.min(+body.max_tokens || 16000, MAX_TOKENS);
      (body.tools || []).forEach(t => { if (/^web_search/.test(t.type)) t.max_uses = Math.min(+t.max_uses || 5, MAX_SEARCHES); });
      if (!userKey && (body.tools || []).some(t => !/^web_search/.test(t.type))) return err(400, "Only the web search tool is allowed on the shared key.", h);
      const fwd = new Headers({ "content-type": "application/json", "x-api-key": key, "anthropic-version": req.headers.get("anthropic-version") || "2023-06-01" });
      const beta = req.headers.get("anthropic-beta");
      if (beta) fwd.set("anthropic-beta", beta);
      return passthrough(await fetch("https://api.anthropic.com/v1/messages" + (url.search || ""), { method: "POST", headers: fwd, body: JSON.stringify(body) }), h);
    }

    // ---- OpenAI-compatible providers ----
    const m = url.pathname.match(/^\/p\/([a-z]+)\/chat\/completions$/);
    if (m && PROVIDERS[m[1]]) {
      const p = PROVIDERS[m[1]];
      const key = userKey || env[p.secret];
      if (!key) return err(400, `No shared key for ${m[1]} is configured. Add your own key in settings.`, h);
      if (typeof body.model !== "string" || !body.model) return err(400, "Missing model.", h);
      ["max_tokens", "max_completion_tokens"].forEach(k => { if (body[k] != null) body[k] = Math.min(+body[k] || 8000, MAX_TOKENS); });
      if (!userKey) {
        // keep the shared keys away from the most expensive model families
        if (/deep-research|^o\d(-|$)|gpt-[\d.]+-pro/i.test(body.model)) return err(400, "This model is not allowed on the shared key. Add your own key in settings.", h);
        delete body.tools; body.stream = false;
      }
      const up = await fetch(p.url, { method: "POST", headers: { "content-type": "application/json", "authorization": "Bearer " + key }, body: JSON.stringify(body) });
      return passthrough(up, h);
    }
    return err(404, "Unknown route.", h);
  },
};
