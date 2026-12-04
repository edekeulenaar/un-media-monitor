# Media Monitor

A static, browser-only tool for (social) media monitoring in political analysis. It runs on GitHub Pages with no backend and no build step.

## Workflow

1. **Sources.** Pick one or more countries. You get direct links to Semrush trending websites (`semrush.com/trending-websites/<cc>/all`), DataReportal, StatCounter, Telemetrio and Freedom on the Net. With an Anthropic API key, the LLM runs a cited web search per country. It reports reach, representativeness, which actors prefer each source, access restrictions (blocked, VPN-only) and what you miss by leaving each source out. Tick the sources you will monitor to see which gaps stay open.
2. **Collection.** Selected sources are matched to tools from the [E-Analytics methods & tool directory](https://edekeulenaar.github.io/eanalytics-2026/resources/cheat-sheet.html), with cost, skill level and expected export fields. Platforms the directory does not cover (WhatsApp, news sites…) are flagged.
3. **Data.** Upload CSV, XLSX, JSON or NDJSON (Zeeschuimer) exports, one file per platform if needed. Columns are auto-mapped, and you can correct the mapping.
4. **Analyses**
   - **Rhetoric & narrative monitoring:** track any rhetoric with your own keyword lexicon (wildcards, categories, intensity weights): hate speech and incitement, disinformation narratives, anti-UN sentiment, election rhetoric, gendered attacks, peace messaging. Absolute and relative counts overall, over time and per actor, plus the matched posts for checking false positives. The LLM can suggest a cited, context-specific starter lexicon for the chosen use case.
   - **Triangulation:** score actors against your own criteria, with presets for UN Charter principles and the UN Values & Behaviours Framework. Labels come from score thresholds. You can join external data and ask for an LLM first assessment with evidence, which only fills cells you left empty.
   - **Authenticity:** a transparent BotOrNot-style heuristic (posting rate, regularity, 24-hour activity, duplicates, reposts, account age, follower ratio, handle pattern) plus detection of coordinated identical posting.
   - **Spread:** trace a word, hashtag, URL (normalised) or similar post text over time and across platforms: first appearance per platform, lag, and top amplifiers.
   - **Risk:** user-defined indicators (above threshold, change vs baseline, rising trend) with amber/red levels and an overall status for the latest period.

## Privacy

Uploaded data stays in the browser tab. Only text you explicitly send to the LLM leaves the browser: country names, the case focus, and post samples when you run an actor assessment. Project settings (lexicon, criteria, scores, benchmarks) are saved in `localStorage` and can be exported as JSON.

## LLM

Users can paste their own Anthropic key (sent directly to Anthropic from the browser), or use a shared key through the proxy in [`proxy/`](proxy/README.md) if `js/config.js` sets `proxyUrl`. Never put a key in the site's code. The app uses the official SDK, the web search tool for cited answers, and server-side refusal fallback. The default model is `claude-opus-5-5`; Sonnet 5.5 and Haiku 5.5 can be chosen in settings. Use a key with a spending limit.

## Demo

`?demo` (the **View demo** button) loads `demo/project.json`, shows the saved LLM source assessments, reruns every analysis and shows the results without saving anything to the visitor's browser. To publish your own analysis as the demo: click **Export project** in the footer, choose to include the dataset, and replace `demo/project.json` with the exported file.

## Run locally

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765 and click **Load sample dataset** (a synthetic, fictional dataset) to try every analysis.
