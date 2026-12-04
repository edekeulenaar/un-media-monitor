/* Pure analysis functions. No DOM access here. */
window.AN = (function () {
  const DAY = 86400000;

  // ---------- helpers ----------
  function parseDate(v) {
    if (v == null || v === "") return null;
    if (v instanceof Date) return isNaN(v) ? null : v.getTime();
    if (typeof v === "number") {
      if (v > 1e12) return v;                 // ms
      if (v > 1e9) return v * 1000;           // unix seconds
      if (v > 20000 && v < 80000) return Math.round((v - 25569) * DAY); // Excel serial
      return null;
    }
    const s = String(v).trim();
    if (/^\d{10}$/.test(s)) return +s * 1000;
    if (/^\d{13}$/.test(s)) return +s;
    // dd/mm/yyyy or dd-mm-yyyy (assume day first when first part > 12)
    const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      let [_, a, b, y, hh, mm, ss] = m;
      let d = +a, mo = +b;
      if (+a <= 12 && +b > 12) { d = +b; mo = +a; }
      return Date.UTC(+y, mo - 1, d, +(hh || 0), +(mm || 0), +(ss || 0));
    }
    const t = Date.parse(s);
    return isNaN(t) ? null : t;
  }

  function bucketKey(ts, gran) {
    const d = new Date(ts);
    const y = d.getUTCFullYear(), mo = d.getUTCMonth(), da = d.getUTCDate();
    const pad = n => String(n).padStart(2, "0");
    if (gran === "hour") return `${y}-${pad(mo + 1)}-${pad(da)} ${pad(d.getUTCHours())}:00`;
    if (gran === "day") return `${y}-${pad(mo + 1)}-${pad(da)}`;
    if (gran === "month") return `${y}-${pad(mo + 1)}`;
    // ISO week starting Monday
    const wd = (d.getUTCDay() + 6) % 7;
    const mon = new Date(Date.UTC(y, mo, da - wd));
    return `${mon.getUTCFullYear()}-${pad(mon.getUTCMonth() + 1)}-${pad(mon.getUTCDate())} (wk)`;
  }
  function bucketStart(ts, gran) {
    const d = new Date(ts);
    const y = d.getUTCFullYear(), mo = d.getUTCMonth(), da = d.getUTCDate();
    if (gran === "hour") return Date.UTC(y, mo, da, d.getUTCHours());
    if (gran === "day") return Date.UTC(y, mo, da);
    if (gran === "month") return Date.UTC(y, mo, 1);
    const wd = (d.getUTCDay() + 6) % 7;
    return Date.UTC(y, mo, da - wd);
  }
  function nextBucket(ts, gran) {
    const d = new Date(ts);
    if (gran === "hour") return ts + 3600000;
    if (gran === "day") return ts + DAY;
    if (gran === "week") return ts + 7 * DAY;
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  // Continuous list of bucket keys covering the dataset (fills empty periods with 0)
  function timeline(rows, gran) {
    const ts = rows.map(r => r.date).filter(t => t != null);
    if (!ts.length) return [];
    let min = Infinity, max = -Infinity;
    for (const t of ts) { if (t < min) min = t; if (t > max) max = t; }
    const out = [];
    let cur = bucketStart(min, gran), guard = 0;
    while (cur <= max && guard++ < 5000) { out.push(bucketKey(cur, gran)); cur = nextBucket(cur, gran); }
    return out;
  }

  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normText = s => (s || "").toLowerCase().normalize("NFKC").replace(/https?:\/\/\S+/g, "").replace(/[@#]\w+/g, m => m).replace(/[^\p{L}\p{N}@#\s]/gu, " ").replace(/\s+/g, " ").trim();

  // ---------- lexicon / rhetoric (internal names say 'hate' for backward compatibility) ----------
  function compileLexicon(text, wholeWord) {
    const out = [];
    (text || "").split(/\r?\n/).forEach(line => {
      line = line.trim();
      if (!line || line.startsWith("#")) return;
      const parts = line.split(/[,;\t]/).map(s => s.trim());
      const term = parts[0];
      if (!term) return;
      const cat = parts[1] || "uncategorised";
      const weight = parseFloat(parts[2]) || 1;
      let pat = term.split("*").map(escRe).join("[\\p{L}\\p{N}_]*");
      pat = pat.replace(/\s+/g, "\\s+");
      const re = wholeWord
        ? new RegExp(`(?<![\\p{L}\\p{N}_])${pat}(?![\\p{L}\\p{N}_])`, "giu")
        : new RegExp(pat, "giu");
      out.push({ term, cat, weight, re });
    });
    return out;
  }

  function matchPost(text, lex) {
    const hits = [];
    if (!text) return hits;
    for (const l of lex) {
      l.re.lastIndex = 0;
      const m = text.match(l.re);
      if (m) hits.push({ term: l.term, cat: l.cat, weight: l.weight, n: m.length });
    }
    return hits;
  }

  function hateAnalysis(rows, lex, opts) {
    const gran = opts.gran || "week";
    const keys = timeline(rows, gran);
    const byPeriod = {}; keys.forEach(k => byPeriod[k] = { posts: 0, hate: 0, score: 0 });
    const byActor = {}, byTerm = {}, byCat = {}, byPlatform = {};
    const matched = [];
    let hatePosts = 0, totalScore = 0;
    for (const r of rows) {
      const hits = matchPost(r.text, lex);
      const isHate = hits.length > 0;
      const score = hits.reduce((s, h) => s + h.weight * h.n, 0);
      r._hate = isHate; r._hateScore = score;
      if (isHate) { hatePosts++; totalScore += score; matched.push({ r, hits }); }
      if (r.date != null) {
        const k = bucketKey(r.date, gran);
        const p = byPeriod[k] || (byPeriod[k] = { posts: 0, hate: 0, score: 0 });
        p.posts++; if (isHate) { p.hate++; p.score += score; }
      }
      const a = r.author || "(unknown)";
      const ac = byActor[a] || (byActor[a] = { author: a, platform: new Set(), posts: 0, hate: 0, score: 0, terms: {} });
      ac.posts++; ac.platform.add(r.platform || "");
      if (isHate) { ac.hate++; ac.score += score; hits.forEach(h => ac.terms[h.term] = (ac.terms[h.term] || 0) + h.n); }
      const pl = r.platform || "(unspecified)";
      const pp = byPlatform[pl] || (byPlatform[pl] = { posts: 0, hate: 0 });
      pp.posts++; if (isHate) pp.hate++;
      hits.forEach(h => {
        const t = byTerm[h.term] || (byTerm[h.term] = { term: h.term, cat: h.cat, mentions: 0, posts: 0 });
        t.mentions += h.n; t.posts++;
        byCat[h.cat] = (byCat[h.cat] || 0) + 1;
      });
    }
    const periods = Object.keys(byPeriod).sort().map(k => ({ key: k, ...byPeriod[k], share: byPeriod[k].posts ? byPeriod[k].hate / byPeriod[k].posts : 0 }));
    const actors = Object.values(byActor).map(a => ({ ...a, platform: [...a.platform].filter(Boolean).join(", "), share: a.posts ? a.hate / a.posts : 0, topTerms: Object.entries(a.terms).sort((x, y) => y[1] - x[1]).slice(0, 4).map(e => e[0]).join(", ") }));
    return {
      total: rows.length, hatePosts, share: rows.length ? hatePosts / rows.length : 0, totalScore,
      periods, actors, terms: Object.values(byTerm).sort((a, b) => b.posts - a.posts), cats: byCat,
      platforms: Object.entries(byPlatform).map(([k, v]) => ({ platform: k, ...v, share: v.posts ? v.hate / v.posts : 0 })),
      matched,
    };
  }

  // ---------- authenticity ----------
  const botFeatures = [
    { id: "rate", label: "High posting rate", w: 1 },
    { id: "regularity", label: "Regular intervals", w: 1 },
    { id: "hours", label: "Round-the-clock activity", w: 0.75 },
    { id: "duplicates", label: "Repeated own content", w: 1 },
    { id: "repost", label: "Mostly reposts", w: 0.5 },
    { id: "age", label: "New account", w: 1 },
    { id: "ratio", label: "Follows ≫ followers", w: 0.75 },
    { id: "handle", label: "Auto-generated handle", w: 0.5 },
    { id: "coordination", label: "Coordinated posting", w: 1.5 },
  ];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  function coordination(rows, windowMin, minAccounts) {
    const groups = {};
    for (const r of rows) {
      if (!r.text || r.date == null || !r.author) continue;
      const n = normText(r.text);
      if (n.split(" ").length < 4) continue; // ignore very short texts
      (groups[n] || (groups[n] = [])).push(r);
    }
    const clusters = [];
    const win = windowMin * 60000;
    for (const [text, list] of Object.entries(groups)) {
      if (list.length < minAccounts) continue;
      list.sort((a, b) => a.date - b.date);
      let i = 0;
      while (i < list.length) {
        let j = i;
        while (j + 1 < list.length && list[j + 1].date - list[i].date <= win) j++;
        const slice = list.slice(i, j + 1);
        const accounts = [...new Set(slice.map(r => r.author))];
        if (accounts.length >= minAccounts) {
          clusters.push({ text: slice[0].text, accounts, posts: slice.length, start: slice[0].date, end: slice[slice.length - 1].date, platforms: [...new Set(slice.map(r => r.platform).filter(Boolean))] });
          i = j + 1;
        } else i++;
      }
    }
    return clusters.sort((a, b) => b.accounts.length - a.accounts.length);
  }

  function botScores(rows, weights, opts) {
    const clusters = coordination(rows, opts.window || 10, opts.minAccounts || 3);
    const coordCount = {};
    clusters.forEach(c => c.accounts.forEach(a => coordCount[a] = (coordCount[a] || 0) + 1));
    const byAuthor = {};
    for (const r of rows) { if (!r.author) continue; (byAuthor[r.author] || (byAuthor[r.author] = [])).push(r); }
    const out = [];
    for (const [author, list] of Object.entries(byAuthor)) {
      const f = {};
      const dated = list.filter(r => r.date != null).sort((a, b) => a.date - b.date);
      if (dated.length >= 3) {
        const span = Math.max((dated[dated.length - 1].date - dated[0].date) / DAY, 1);
        const rate = dated.length / span;
        f.rate = clamp(Math.log10(Math.max(rate, 1)) / Math.log10(72)); // 1/day→0, 72/day→1
        f._rate = rate;
      }
      if (dated.length >= 5) {
        const gaps = [];
        for (let i = 1; i < dated.length; i++) gaps.push(dated[i].date - dated[i - 1].date);
        const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
        const sd = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length);
        const cv = mean ? sd / mean : 0;
        f.regularity = clamp(1 - cv);
      }
      if (dated.length >= 10) {
        const h = new Array(24).fill(0);
        dated.forEach(r => h[new Date(r.date).getUTCHours()]++);
        let H = 0; h.forEach(c => { if (c) { const p = c / dated.length; H -= p * Math.log(p); } });
        f.hours = clamp((H / Math.log(24) - 0.75) / 0.25);
      }
      const texts = list.map(r => normText(r.text)).filter(t => t.length > 10);
      if (texts.length >= 3) {
        const cnt = {}; texts.forEach(t => cnt[t] = (cnt[t] || 0) + 1);
        const dup = texts.filter(t => cnt[t] > 1).length;
        f.duplicates = dup / texts.length;
      }
      if (list.length >= 3) {
        const rp = list.filter(r => r.isRepost || /^rt @/i.test(r.text || "")).length;
        f.repost = clamp((rp / list.length - 0.5) / 0.5);
      }
      const created = list.map(r => r.accountCreated).find(v => v != null);
      if (created != null) {
        const ref = dated.length ? dated[dated.length - 1].date : Date.now();
        const ageDays = Math.max((ref - created) / DAY, 0);
        f.age = clamp(1 - Math.log10(Math.max(ageDays, 1) / 30 + 1) / Math.log10(13)); // 0d→1, ~1y→0
        f._age = Math.round(ageDays);
      }
      const fol = list.map(r => r.followers).find(v => v != null);
      const fng = list.map(r => r.following).find(v => v != null);
      if (fol != null && fng != null) f.ratio = clamp(Math.log10((fng + 1) / (fol + 1)) / 2);
      if (fol != null) f._followers = fol;
      f.handle = /\d{6,}$/.test(author) || /^[a-z]+_?[a-z]*\d{4,}$/i.test(author) || /^[a-z0-9]{15,}$/i.test(author) && /\d/.test(author) ? 1 : 0;
      f.coordination = coordCount[author] ? clamp(0.6 + 0.2 * (coordCount[author] - 1)) : 0;

      let sw = 0, s = 0, used = [];
      botFeatures.forEach(bf => {
        const w = weights[bf.id] ?? bf.w;
        if (f[bf.id] != null && w > 0) { s += w * f[bf.id]; sw += w; used.push(bf.id); }
      });
      const score = sw ? s / sw : 0;
      out.push({ author, platform: [...new Set(list.map(r => r.platform).filter(Boolean))].join(", "), posts: list.length, score, features: f, coverage: used.length, coord: coordCount[author] || 0 });
    }
    out.sort((a, b) => b.score - a.score);
    return { accounts: out, clusters };
  }

  // ---------- spread ----------
  function normUrl(u) {
    try {
      const x = new URL(u.trim().startsWith("http") ? u.trim() : "https://" + u.trim());
      [...x.searchParams.keys()].forEach(k => { if (/^(utm_|fbclid|gclid|s$|t$|ref)/.test(k)) x.searchParams.delete(k); });
      const q = x.searchParams.toString();
      return (x.hostname.replace(/^www\.|^m\.|^mobile\./, "") + x.pathname.replace(/\/$/, "") + (q ? "?" + q : "")).toLowerCase();
    } catch (e) { return u.toLowerCase(); }
  }
  function wordSet(s) { return new Set(normText(s).split(" ").filter(w => w.length > 2)); }

  function makeMatcher(query, mode) {
    const q = query.trim();
    if (!q) return () => false;
    if (mode === "url") {
      const nq = normUrl(q);
      return r => {
        const urls = ((r.text || "") + " " + (r.url || "") + " " + (r.links || "")).match(/(https?:\/\/[^\s"'<>]+|(?:www\.)?[a-z0-9-]+\.[a-z]{2,}\/[^\s"'<>]*)/gi) || [];
        return urls.some(u => normUrl(u).startsWith(nq));
      };
    }
    if (mode === "fuzzy") {
      const qs = wordSet(q);
      if (!qs.size) return () => false;
      return r => { const ws = wordSet(r.text); let inter = 0; qs.forEach(w => { if (ws.has(w)) inter++; }); return inter / qs.size >= 0.6; };
    }
    if (mode === "word") {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_])${escRe(q).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}_])`, "iu");
      return r => re.test(r.text || "");
    }
    const lq = q.toLowerCase();
    return r => (r.text || "").toLowerCase().includes(lq) || (r.url || "").toLowerCase().includes(lq);
  }

  function spread(rows, query, mode, gran) {
    const match = makeMatcher(query, mode);
    const hits = rows.filter(match);
    const dated = hits.filter(r => r.date != null).sort((a, b) => a.date - b.date);
    const platforms = [...new Set(hits.map(r => r.platform || "(unspecified)"))];
    const keys = timeline(dated, gran);
    const series = {};
    platforms.forEach(p => { series[p] = {}; keys.forEach(k => series[p][k] = 0); });
    dated.forEach(r => { series[r.platform || "(unspecified)"][bucketKey(r.date, gran)]++; });
    const firstSeen = platforms.map(p => {
      const f = dated.find(r => (r.platform || "(unspecified)") === p);
      return { platform: p, first: f ? f.date : null, firstAuthor: f ? f.author : "", firstUrl: f ? f.url : "", posts: hits.filter(r => (r.platform || "(unspecified)") === p).length, accounts: new Set(hits.filter(r => (r.platform || "(unspecified)") === p).map(r => r.author)).size };
    }).sort((a, b) => (a.first ?? Infinity) - (b.first ?? Infinity));
    const t0 = firstSeen[0] && firstSeen[0].first;
    firstSeen.forEach(f => f.lagHours = f.first != null && t0 != null ? (f.first - t0) / 3600000 : null);
    const amp = {};
    hits.forEach(r => {
      const a = r.author || "(unknown)";
      const o = amp[a] || (amp[a] = { author: a, platform: r.platform || "", posts: 0, engagement: 0, first: r.date });
      o.posts++; o.engagement += (r.likes || 0) + (r.shares || 0) + (r.replies || 0);
      if (r.date != null && (o.first == null || r.date < o.first)) o.first = r.date;
    });
    const engagement = hits.reduce((s, r) => s + (r.likes || 0) + (r.shares || 0) + (r.replies || 0), 0);
    const views = hits.reduce((s, r) => s + (r.views || 0), 0);
    // time to reach 50% / 90% of total
    let half = null, ninety = null;
    dated.forEach((r, i) => {
      if (half == null && i + 1 >= dated.length * 0.5) half = r.date;
      if (ninety == null && i + 1 >= dated.length * 0.9) ninety = r.date;
    });
    return { hits, dated, keys, series, platforms, firstSeen, amplifiers: Object.values(amp).sort((a, b) => b.posts - a.posts || b.engagement - a.engagement), engagement, views, accounts: new Set(hits.map(r => r.author)).size, t0, half, ninety };
  }

  // ---------- risk ----------
  const riskMetrics = {
    volume: { label: "Post volume", fmt: v => Math.round(v) },
    hate_count: { label: "Posts matching the lexicon (count)", fmt: v => Math.round(v) },
    hate_share: { label: "Lexicon matches, share of posts (%)", fmt: v => (v * 100).toFixed(1) + "%", pct: true },
    hate_severity: { label: "Lexicon intensity per 1,000 posts", fmt: v => v.toFixed(1) },
    hate_actors: { label: "Actors using lexicon terms", fmt: v => Math.round(v) },
    bot_share: { label: "Share of posts by flagged accounts (%)", fmt: v => (v * 100).toFixed(1) + "%", pct: true },
    spread_count: { label: "Posts matching the spread query", fmt: v => Math.round(v) },
  };

  function metricSeries(rows, metric, gran, ctx) {
    const keys = timeline(rows, gran);
    const agg = {}; keys.forEach(k => agg[k] = { n: 0, hate: 0, score: 0, actors: new Set(), bot: 0, spread: 0 });
    for (const r of rows) {
      if (r.date == null) continue;
      const a = agg[bucketKey(r.date, gran)];
      if (!a) continue;
      a.n++;
      if (ctx.lex && ctx.lex.length) {
        const hits = matchPost(r.text, ctx.lex);
        if (hits.length) { a.hate++; a.score += hits.reduce((s, h) => s + h.weight * h.n, 0); a.actors.add(r.author); }
      }
      if (ctx.flagged && ctx.flagged.has(r.author)) a.bot++;
      if (ctx.spreadMatch && ctx.spreadMatch(r)) a.spread++;
    }
    return keys.map(k => {
      const a = agg[k];
      let v = 0;
      switch (metric) {
        case "volume": v = a.n; break;
        case "hate_count": v = a.hate; break;
        case "hate_share": v = a.n ? a.hate / a.n : 0; break;
        case "hate_severity": v = a.n ? a.score / a.n * 1000 : 0; break;
        case "hate_actors": v = a.actors.size; break;
        case "bot_share": v = a.n ? a.bot / a.n : 0; break;
        case "spread_count": v = a.spread; break;
      }
      return { key: k, value: v, n: a.n };
    });
  }

  // Evaluate status per period. Returns [{key,value,measure,status}]
  function evaluate(series, ind) {
    const N = Math.max(1, +ind.baseline || 4);
    const amber = +ind.amber, red = +ind.red;
    const pct = riskMetrics[ind.metric] && riskMetrics[ind.metric].pct;
    return series.map((p, i) => {
      let measure = null;
      if (ind.rule === "above") {
        measure = pct ? p.value * 100 : p.value;
      } else if (ind.rule === "change") {
        const prev = series.slice(Math.max(0, i - N), i);
        if (prev.length) {
          const base = prev.reduce((s, x) => s + x.value, 0) / prev.length;
          measure = base > 0 ? (p.value - base) / base * 100 : (p.value > 0 ? Infinity : 0);
          p.baseline = base;
        }
      } else if (ind.rule === "trend") {
        const win = series.slice(Math.max(0, i - N + 1), i + 1);
        if (win.length >= 3) {
          const xs = win.map((_, j) => j), ys = win.map(x => x.value);
          const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, y) => s + y, 0) / ys.length;
          let num = 0, den = 0; xs.forEach((x, j) => { num += (x - mx) * (ys[j] - my); den += (x - mx) ** 2; });
          const slope = den ? num / den : 0;
          measure = my > 0 ? slope / my * 100 : 0; // % of mean per period
        }
      }
      let status = "na";
      if (measure != null) status = measure >= red ? "red" : measure >= amber ? "amber" : "green";
      if (p.n === 0 && ind.metric !== "volume") status = measure == null ? "na" : status;
      return { ...p, measure, status };
    });
  }

  return { parseDate, bucketKey, timeline, compileLexicon, matchPost, hateAnalysis, botFeatures, botScores, coordination, spread, makeMatcher, normUrl, riskMetrics, metricSeries, evaluate };
})();
