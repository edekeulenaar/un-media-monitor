# Shared API key proxy

The site is public, so an API key in its code would be visible to anyone. This small Cloudflare Worker keeps the key on Cloudflare's servers and forwards requests from the site to Anthropic. Visitors can use the LLM features without a key of their own; users who paste their own key bypass the proxy.

## What it allows

- Only requests from the origins in `ALLOWED_ORIGINS` (the GitHub Pages site and localhost).
- Only `POST /v1/messages`, only the three models offered in the app, only the web search tool.
- Output capped at 32,000 tokens and 10 web searches per request.
- About `MAX_PER_HOUR` requests per visitor IP per hour (best effort).

An origin check cannot stop someone who copies the requests deliberately, so **set a monthly spend limit on the key** in the Claude Developer Platform (Settings → Limits). That limit is the real cost cap.

## Deploy (about 10 minutes, free tier is enough)

1. Create a free account at https://dash.cloudflare.com/sign-up.
2. In a terminal, from this `proxy` folder:

   ```bash
   cd proxy
   npx wrangler login
   ```

3. Store your key as a secret. Wrangler asks you to paste it; it is encrypted on Cloudflare and never written to a file:

   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```

4. Deploy:

   ```bash
   npx wrangler deploy
   ```

   Wrangler prints the Worker URL, e.g. `https://media-monitor-proxy.<your-subdomain>.workers.dev`.

5. Put that URL in `js/config.js` (`proxyUrl: "https://media-monitor-proxy.<your-subdomain>.workers.dev"`), commit and push. The settings dialog then says a shared key is available.

To change the key later, run `npx wrangler secret put ANTHROPIC_API_KEY` again. To turn the shared key off, set `proxyUrl` back to `""` or delete the Worker.
