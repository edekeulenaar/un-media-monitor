/* UI wiring. Depends on REF (data.js), STORE (store.js), AN (analysis.js), LLM (llm.js, loaded as module). */
(function () {
  const st = STORE.state;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtN = n => (n == null || isNaN(n)) ? "–" : Number(n).toLocaleString();
  const fmtP = x => (x == null || isNaN(x)) ? "–" : (x * 100).toFixed(1) + "%";
  const fmtD = t => t == null ? "–" : new Date(t).toISOString().slice(0, 16).replace("T", " ");
  const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : null;

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, 3000);
  }
  function setStatus(el, msg, err) { el.innerHTML = msg; el.classList.toggle("err", !!err); }
  const spin = msg => `<span class="spinner"></span>${esc(msg)}`;

  function download(name, content, type = "text/csv") {
    const blob = new Blob([content], { type: type + ";charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toCSV(rows, cols) {
    const q = v => { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
    return [cols.map(c => q(c.label || c.key)).join(","), ...rows.map(r => cols.map(c => q(c.csv ? c.csv(r) : r[c.key])).join(","))].join("\n");
  }

  // Sortable table. cols: [{key,label,num,render(r),sort(r)}]
  function table(el, rows, cols, opts = {}) {
    let sortKey = opts.sortKey, dir = opts.dir || -1;
    const limit = opts.limit || 500;
    function draw() {
      let data = rows.slice();
      if (sortKey) {
        const c = cols.find(c => c.key === sortKey);
        const val = r => c.sort ? c.sort(r) : r[c.key];
        data.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
      }
      const more = data.length > limit ? `<p class="muted small">Showing ${limit} of ${fmtN(data.length)} rows. Export for the full list.</p>` : "";
      el.innerHTML = `<table><thead><tr>${cols.map(c => `<th data-k="${c.key}" class="${c.num ? "num" : ""}">${esc(c.label)}${sortKey === c.key ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>${data.slice(0, limit).map((r, i) => `<tr>${cols.map(c => `<td class="${c.num ? "num" : ""}">${c.render ? c.render(r, i) : esc(r[c.key])}</td>`).join("")}</tr>`).join("")}</tbody></table>${more}`;
      $$("th", el).forEach(th => th.onclick = () => { const k = th.dataset.k; if (sortKey === k) dir = -dir; else { sortKey = k; dir = -1; } draw(); });
      if (opts.after) opts.after(el);
    }
    draw();
  }

  // ---------- charts ----------
  const charts = {};
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  const PALETTE = ["#1a5fb4", "#c64600", "#2a9d8f", "#8e44ad", "#d4a017", "#c0392b", "#16a085", "#7f8c8d", "#e67e22", "#2c3e50"];
  function chart(id, config) {
    if (charts[id]) charts[id].destroy();
    const canvas = document.getElementById(id);
    if (!canvas || !window.Chart) return;
    Chart.defaults.color = cssVar("--muted");
    Chart.defaults.borderColor = cssVar("--border");
    Chart.defaults.font.family = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false } }, config.options || {});
    charts[id] = new Chart(canvas, config);
  }

  // ---------- tabs ----------
  function showTab(name) {
    $$("#steps button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
    $$(".panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + name));
    try { history.replaceState(null, "", "#" + name); } catch (e) {}
    if (name === "collect") renderCollection();
    if (name === "triangulate") renderActors();
    if (name === "risk") renderIndicators();
    if (name === "prompts") renderAnalysisPrompts();
    window.scrollTo({ top: 0 });
  }
  $$("#steps button").forEach(b => b.onclick = () => showTab(b.dataset.tab));

  // ---------- settings ----------
  const dlg = $("#settings");
  const PROV = STORE.PROVIDERS;
  const SHARED = !!(window.MM_CONFIG && window.MM_CONFIG.proxyUrl);
  const PROXY_URL = SHARED ? window.MM_CONFIG.proxyUrl.replace(/\/+$/, "") : "";
  let sharedAvail = { anthropic: SHARED }; // which providers have a shared key on the proxy
  if (SHARED) fetch(PROXY_URL + "/providers").then(r => r.ok ? r.json() : null).then(j => { if (j && j.shared) sharedAvail = j.shared; }).catch(() => {});
  $("#provider").innerHTML = Object.entries(PROV).map(([id, p]) => `<option value="${id}">${esc(p.label)}</option>`).join("");
  let draft = null; // edits in the open dialog, per provider
  function showProvider(id) {
    const p = PROV[id], shared = SHARED && !!sharedAvail[id];
    $("#modelList").innerHTML = p.models.map(m => `<option value="${esc(m)}">`).join("");
    $("#model").value = draft.models[id] || p.models[0];
    $("#apiKey").value = draft.keys[id] || "";
    $("#apiKey").placeholder = p.keyHint || "paste key";
    $("#keyLabel").textContent = `Your ${p.label} API key`;
    $("#keyOptional").hidden = !shared;
    const st = $("#providerStatus");
    st.textContent = shared ? "A shared key is available for this provider, so it works without a key of your own (hourly limit applies). Add your own key to skip the limit."
      : (id !== "anthropic" && !SHARED) ? "This provider needs the site's proxy, which is not configured."
      : "No shared key for this provider: add your own key below.";
    st.style.background = shared ? "var(--green-soft)" : "var(--amber-soft)";
    st.style.color = shared ? "var(--green)" : "var(--amber)";
    $("#noSearchNote").hidden = !!p.search;
    $("#keyhelpAnthropic").hidden = id !== "anthropic";
    $("#keyhelpOther").hidden = id === "anthropic";
    $$("#keyhelpOther .provName").forEach(e => e.textContent = p.label);
    $("#keyLink").href = p.keyUrl;
    $("#maxSearches").disabled = !p.search;
  }
  function keepDraft() {
    const id = $("#provider").dataset.cur;
    if (!id) return;
    draft.keys[id] = $("#apiKey").value.trim();
    draft.models[id] = $("#model").value.trim() || PROV[id].models[0];
  }
  $("#provider").onchange = () => { keepDraft(); $("#provider").dataset.cur = $("#provider").value; showProvider($("#provider").value); };
  $("#openSettings").onclick = () => {
    draft = { keys: { ...STORE.settings.keys }, models: { ...STORE.settings.models } };
    $("#provider").value = STORE.provider();
    $("#provider").dataset.cur = STORE.provider();
    showProvider(STORE.provider());
    $("#maxSearches").value = STORE.settings.maxSearches;
    $("#rememberKey").checked = STORE.settings.remember;
    dlg.showModal();
  };
  $("#saveSettings").onclick = () => {
    keepDraft();
    STORE.settings.provider = $("#provider").value;
    STORE.settings.keys = draft.keys;
    STORE.settings.models = draft.models;
    STORE.settings.maxSearches = +$("#maxSearches").value || 8;
    STORE.settings.remember = $("#rememberKey").checked;
    STORE.saveSettings();
    toast(`Settings saved · ${PROV[STORE.provider()].label}, ${STORE.modelFor()}`);
  };
  function needLLM() {
    if (!window.LLM) { toast("The LLM module is still loading or could not load. Check your connection."); return false; }
    const id = STORE.provider();
    if (id !== "anthropic" && !SHARED) { $("#openSettings").click(); toast("This provider needs the site's proxy."); return false; }
    if (!STORE.keyFor() && !(SHARED && sharedAvail[id])) { $("#openSettings").click(); toast(`Add a ${PROV[id].label} API key, or pick a provider with a shared key`); return false; }
    return true;
  }

  // =====================================================================
  // 1. SOURCES
  // =====================================================================
  const cs = $("#countrySearch"), cr = $("#countryResults");
  let hl = 0;
  function renderCountryResults() {
    const q = cs.value.trim().toLowerCase();
    if (!q) { cr.hidden = true; return; }
    const list = REF.countries.filter(c => (c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q) && !st.countries.some(x => x.code === c.code)).slice(0, 12);
    hl = 0;
    cr.innerHTML = list.map((c, i) => `<li data-code="${c.code}" class="${i === 0 ? "hl" : ""}">${esc(c.name)} <span class="muted small">${c.code}</span></li>`).join("") || `<li class="muted">No match</li>`;
    cr.hidden = false;
    $$("li[data-code]", cr).forEach(li => li.onmousedown = e => { e.preventDefault(); addCountry(li.dataset.code); });
  }
  cs.oninput = renderCountryResults;
  cs.onkeydown = e => {
    const items = $$("li[data-code]", cr);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; items.forEach((li, i) => li.classList.toggle("hl", i === hl)); }
    if (e.key === "Enter" && items[hl]) { e.preventDefault(); addCountry(items[hl].dataset.code); }
    if (e.key === "Escape") cr.hidden = true;
  };
  cs.onblur = () => setTimeout(() => cr.hidden = true, 150);
  function addCountry(code) {
    const c = REF.countries.find(x => x.code === code);
    if (c && !st.countries.some(x => x.code === code)) st.countries.push(c);
    cs.value = ""; cr.hidden = true; STORE.save(); renderCountries();
  }
  function renderCountries() {
    $("#countryChips").innerHTML = st.countries.map(c => `<span class="chip">${esc(c.name)} <button data-code="${c.code}" aria-label="Remove ${esc(c.name)}">×</button></span>`).join("") || `<span class="muted small">No country selected yet.</span>`;
    $$("#countryChips button").forEach(b => b.onclick = () => { st.countries = st.countries.filter(c => c.code !== b.dataset.code); STORE.save(); renderCountries(); });
    $("#countryLinks").innerHTML = st.countries.map(c => `
      <div class="card"><h3>${esc(c.name)} · audience data</h3>
      <div class="linkgrid">${REF.countryLinks(c).map(l => `<a class="linkcard" href="${esc(l.url)}" target="_blank" rel="noopener"><b>${esc(l.name)} ↗</b><span>${esc(l.desc)}</span></a>`).join("")}</div></div>`).join("");
    renderAssessments();
  }
  $("#caseFocus").value = st.caseFocus || "";
  $("#caseFocus").onchange = e => { st.caseFocus = e.target.value; STORE.save(); };

  $("#runSources").onclick = async () => {
    if (!st.countries.length) return toast("Select at least one country");
    if (!needLLM()) return;
    const btn = $("#runSources"), stEl = $("#sourcesStatus");
    btn.disabled = true;
    for (const c of st.countries) {
      try {
        setStatus(stEl, spin(`${c.name}: starting…`));
        const res = await LLM.assessSources(c, st.caseFocus, m => setStatus(stEl, spin(`${c.name}: ${m}`)));
        st.assessments[c.code] = res; STORE.save(); renderAssessments();
      } catch (e) {
        setStatus(stEl, `${c.name}: ${esc(e.message || e)}`, true); btn.disabled = false; return;
      }
    }
    setStatus(stEl, "Done. Tick the sources you want to monitor, then go to step 2.");
    btn.disabled = false;
  };

  const accessTag = a => ({ open: ["ok", "Open"], restricted: ["warn", "Restricted"], blocked: ["bad", "Blocked"], vpn_only: ["bad", "VPN only"], unknown: ["unv", "Access unknown"] }[a] || ["unv", a || "Access unknown"]);
  const repTag = r => ({ high: "ok", medium: "warn", low: "bad" }[r] || "unv");

  function renderAssessments() {
    const out = $("#sourcesResults");
    const codes = st.countries.map(c => c.code).filter(c => st.assessments[c]);
    out.innerHTML = codes.map(code => {
      const a = st.assessments[code];
      const srcs = a.sources || [];
      return `<div class="card">
        <div class="row between wrap"><h3>${esc(a.country || code)} · media landscape</h3><span class="muted small">${esc(a.as_of ? "Data as of " + a.as_of + " · " : "")}${a._model ? esc(a._model) + " · " : ""}${a._date ? new Date(a._date).toLocaleDateString() : ""}</span></div>
        ${a._nosearch ? `<p class="small" style="background:var(--amber-soft);color:var(--amber);padding:8px 10px;border-radius:8px">Made without live web search (${esc(a._model || "non-Anthropic model")}): claims come from the model's training data and are all marked unverified. Re-run with an Anthropic model for cited, current evidence.</p>` : ""}
        <p>${esc(a.summary || "")}</p>
        <div class="source-grid">${srcs.map((s, i) => {
          const [ac, al] = accessTag(s.access);
          const checked = st.selectedSources.some(x => x.country === code && x.name === s.name);
          const ev = (s.evidence || []).map(e => `<li>${e.verified === false ? '<span class="tag unv">unverified</span>' : ""}${esc(e.claim)} ${safeUrl(e.source_url) ? `<a href="${esc(e.source_url)}" target="_blank" rel="noopener">[source]</a>` : ""}</li>`).join("");
          return `<article class="source">
            <header><div><h4>${safeUrl(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</h4><div class="meta">${esc(s.type || "")}</div></div>
            <label class="check small"><input type="checkbox" data-code="${code}" data-i="${i}" ${checked ? "checked" : ""}> Monitor</label></header>
            <div><span class="tag ${repTag(s.representativeness)}">Representativeness: ${esc(s.representativeness || "?")}</span><span class="tag ${ac}">${esc(al)}</span></div>
            <dl>
              ${s.reach ? `<dt>Reach</dt><dd>${esc(s.reach)}</dd>` : ""}
              ${s.audience ? `<dt>Audience</dt><dd>${esc(s.audience)}</dd>` : ""}
              ${(s.key_actors || []).length ? `<dt>Actors</dt><dd>${esc(s.key_actors.join("; "))}</dd>` : ""}
              ${s.access_notes ? `<dt>Access</dt><dd>${esc(s.access_notes)}</dd>` : ""}
              ${s.leaning ? `<dt>Leaning</dt><dd>${esc(s.leaning)}</dd>` : ""}
              ${s.monitoring_value ? `<dt>Value</dt><dd>${esc(s.monitoring_value)}</dd>` : ""}
            </dl>
            ${ev ? `<details><summary>Evidence (${(s.evidence || []).length})</summary><ul class="evidence">${ev}</ul></details>` : ""}
          </article>`;
        }).join("")}</div>
        ${(a.gaps || []).length ? `<h3 class="mt">Gaps and risks of exclusion</h3>${a.gaps.map(g => `<div class="gap ${g.severity === "high" ? "high" : ""}"><b>If you leave out ${esc(g.if_excluded)} <span class="tag ${g.severity === "high" ? "bad" : g.severity === "low" ? "ok" : "warn"}">${esc(g.severity || "")}</span></b>You miss: ${esc(g.missed_actors)}<br>Risk: ${esc(g.risk)}</div>`).join("")}` : ""}
        ${(a.cross_cutting_risks || []).length ? `<h3 class="mt">Cross-cutting risks</h3><ul>${a.cross_cutting_risks.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
        <div id="selgap-${code}"></div>
        ${(a._sources || []).length ? `<details><summary>All web sources consulted (${a._sources.length})</summary><ul class="evidence">${a._sources.map(s => safeUrl(s.url) ? `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>` : "").join("")}</ul></details>` : ""}
        <p class="disclaimer">AI-generated first assessment based on web search. Check the cited sources before relying on it. Reach figures and access conditions change quickly.</p>
      </div>`;
    }).join("");
    $$('input[type=checkbox][data-code]', out).forEach(cb => cb.onchange = () => {
      const a = st.assessments[cb.dataset.code], s = a.sources[+cb.dataset.i];
      st.selectedSources = st.selectedSources.filter(x => !(x.country === cb.dataset.code && x.name === s.name));
      if (cb.checked) st.selectedSources.push({ country: cb.dataset.code, name: s.name, type: s.type });
      STORE.save(); renderSelectionGaps();
    });
    renderSelectionGaps();
  }

  // Shows which gaps are open given the current selection
  function renderSelectionGaps() {
    st.countries.forEach(c => {
      const a = st.assessments[c.code], el = document.getElementById("selgap-" + c.code);
      if (!a || !el) return;
      const sel = st.selectedSources.filter(x => x.country === c.code).map(x => x.name.toLowerCase());
      if (!sel.length) { el.innerHTML = ""; return; }
      const open = (a.gaps || []).filter(g => !sel.some(n => (g.if_excluded || "").toLowerCase().includes(n) || n.includes((g.if_excluded || "").toLowerCase())));
      const notSel = (a.sources || []).filter(s => !sel.includes(s.name.toLowerCase()));
      const missedActors = [...new Set(notSel.flatMap(s => s.key_actors || []))];
      el.innerHTML = `<div class="card" style="background:var(--surface2)"><h3>Your selection (${sel.length} sources)</h3>
        ${open.length ? `<p><b>${open.length} gap(s) stay open:</b> ${open.map(g => `${esc(g.if_excluded)} (${esc(g.severity || "?")})`).join(", ")}.</p>` : `<p>All listed gaps are covered by your selection.</p>`}
        ${missedActors.length ? `<p class="small"><b>Actors linked only to sources you did not select:</b> ${esc(missedActors.slice(0, 20).join("; "))}</p>` : ""}
      </div>`;
    });
  }

  // =====================================================================
  // 2. COLLECTION
  // =====================================================================
  function platformsInUse() {
    const ids = new Map();
    st.selectedSources.forEach(s => {
      const p = REF.matchPlatform(s.name, s.type);
      const id = p ? p.id : "News websites";
      if (!ids.has(id)) ids.set(id, []);
      ids.get(id).push(s.name);
    });
    st.extraPlatforms.forEach(id => { if (!ids.has(id)) ids.set(id, []); });
    return ids;
  }
  const addSel = $("#addPlatform");
  addSel.innerHTML = REF.platforms.map(p => `<option>${esc(p.id)}</option>`).join("");
  $("#platformList").innerHTML = REF.platforms.map(p => `<option value="${esc(p.id)}">`).join("");
  $("#addPlatformBtn").onclick = () => { if (!st.extraPlatforms.includes(addSel.value)) st.extraPlatforms.push(addSel.value); STORE.save(); renderCollection(); };

  function renderCollection() {
    const used = platformsInUse();
    $("#platformChips").innerHTML = [...used.keys()].map(id => `<span class="chip">${esc(id)}${used.get(id).length ? ` <span class="small">(${esc(used.get(id).slice(0, 3).join(", "))}${used.get(id).length > 3 ? "…" : ""})</span>` : ""} <button data-id="${esc(id)}" aria-label="Remove">×</button></span>`).join("") || `<span class="muted small">Nothing selected. Tick sources in step 1 or add a platform.</span>`;
    $$("#platformChips button").forEach(b => b.onclick = () => {
      const id = b.dataset.id;
      st.extraPlatforms = st.extraPlatforms.filter(x => x !== id);
      st.selectedSources = st.selectedSources.filter(s => { const p = REF.matchPlatform(s.name, s.type); return (p ? p.id : "News websites") !== id; });
      STORE.save(); renderCollection(); renderAssessments();
    });
    $("#toolResults").innerHTML = [...used.keys()].map(id => {
      const p = REF.platforms.find(x => x.id === id) || { id, tools: [] };
      const tools = p.tools.map(k => REF.tools[k]).filter(Boolean);
      return `<div class="card"><h3>${esc(id)}</h3>
        ${p.gap ? `<div class="nogap">${esc(p.gap)}</div>` : ""}
        ${tools.map(t => {
          const fields = t.fields ? (t.fields[id] || t.fields.all || Object.values(t.fields)[0]) : null;
          return `<div class="tool"><h4><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.name)} ↗</a></h4>
            <div><span class="tag">${esc(t.cost)}</span><span class="tag">${esc(t.skill)}</span></div>
            <p class="small">${esc(t.how)}</p>${fields ? `<div class="fields">Export fields: ${esc(fields)}</div>` : ""}</div>`;
        }).join("")}
        ${!tools.length && !p.gap ? `<p class="muted">No tool listed for this platform in the directory.</p>` : ""}
      </div>`;
    }).join("") + (used.size ? `<div class="card small muted">After collecting, upload the export in step 3. Exports usually include text, date, author and engagement columns, which you map once on upload. Collect only public data, follow platform terms and your office's data protection rules, and do not collect private messages.</div>` : "");
  }

  // =====================================================================
  // 3. DATA
  // =====================================================================
  // Column detection. `names` are exact header names (case/separator-insensitive), in order of preference;
  // `re` is a looser fallback; `not` excludes look-alike columns; `check` validates sample values.
  const norm = c => String(c).split(".").pop().toLowerCase().replace(/[\s_\-]/g, "");
  const BOOLISH = /^(true|false|yes|no|0|1|none|null|nan|)$/i;
  const FIELDS = [
    { k: "text", label: "Text / content", names: ["body", "text", "fulltext", "content", "message", "posttext", "tweettext", "videotitle", "title", "caption", "description", "comment", "commenttext", "textdisplay", "textoriginal"], re: /text|body|content|message|title/, not: /url|link|id$|count|lang|avatar|thumbnail|quote|label|category/, check: "text" },
    { k: "text2", label: "Extra text (appended, e.g. description)", names: ["videodescription", "description"], re: null, check: "text", optional: true },
    { k: "date", label: "Date / timestamp", names: ["timestamp", "date", "createdat", "publishedat", "publishedatsql", "datetime", "time", "postdate", "createtime", "dateutc", "published", "created"], re: /date|time|published|created/, not: /unix|account|user|author|update|edit/, check: "date" },
    { k: "author", label: "Author / account", names: ["author", "username", "screenname", "handle", "authorname", "channeltitle", "channelname", "channel", "account", "user", "authorusername", "owner", "uploader", "from", "authordisplayname"], re: /author|user|handle|channel|account/, not: /id$|url|link|avatar|banner|bio|location|followers|following|likes|videos|fullname|verified|created|thumbnail/, check: "text" },
    { k: "platform", label: "Platform", names: ["platform", "network", "datasource"], re: null },
    { k: "url", label: "Post URL", names: ["link", "url", "postlink", "permalink", "posturl", "tweeturl", "tiktokurl", "videourl", "weblink"], re: /url|link/, not: /avatar|banner|thumbnail|music|image|author|profile|collected|video_url$|videourl_?raw/ },
    { k: "links", label: "Links in post", names: ["urls", "links", "expandedurls", "outlinks"], re: null },
    { k: "likes", label: "Likes / reactions", names: ["likes", "likecount", "favoritecount", "favourites", "reactions", "diggcount", "hearts", "votes"], re: /like|favou?rite|reaction/, not: /author|dislike/ },
    { k: "shares", label: "Shares / reposts", names: ["shares", "sharecount", "retweetcount", "retweets", "reposts", "forwards"], re: /share|retweet|repost|forward/, not: /author|is/ },
    { k: "replies", label: "Replies / comments", names: ["replies", "replycount", "comments", "commentcount"], re: /repl|comment/, not: /author|is|replied|replyto|text/ },
    { k: "views", label: "Views / plays", names: ["views", "viewcount", "plays", "playcount", "impressioncount", "impressions"], re: /view|play|impression/, not: /author/ },
    { k: "followers", label: "Author followers", names: ["followers", "authorfollowers", "followerscount", "subscribers", "subscribercount", "fans"], re: /follower|subscriber/ },
    { k: "following", label: "Author following", names: ["following", "authorfollowing", "friendscount", "followingcount"], re: /following|friends/ },
    { k: "accountCreated", label: "Account creation date", names: ["accountcreated", "accountcreatedat", "usercreatedat", "authorcreatedat", "joined"], re: /(user|account|author).*created|joined/, check: "date" },
    { k: "isRepost", label: "Is repost (true/false)", names: ["isretweet", "isrepost", "retweeted", "isforward"], re: null },
  ];
  let pending = null;

  function flatten(o, prefix = "", out = {}, depth = 0) {
    for (const [k, v] of Object.entries(o || {})) {
      const key = prefix ? prefix + "." + k : k;
      if (v && typeof v === "object" && !Array.isArray(v) && depth < 3) flatten(v, key, out, depth + 1);
      else out[key] = Array.isArray(v) ? v.map(x => typeof x === "object" ? (x && (x.url || x.expanded_url || x.text || x.name)) || JSON.stringify(x) : x).join(" ") : v;
    }
    return out;
  }

  async function parseFile(file) {
    const name = file.name.toLowerCase();
    if (/\.(xlsx|xls)$/.test(name)) {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    }
    const text = (await file.text()).replace(/^﻿/, "");
    if (/\.(ndjson|jsonl)$/.test(name) || (/\.json$/.test(name) && /^\s*\{[^\n]*\}\s*\n\s*\{/.test(text))) {
      return text.split(/\r?\n/).filter(l => l.trim()).map(l => { try { return flatten(JSON.parse(l)); } catch (e) { return null; } }).filter(Boolean);
    }
    if (/\.json$/.test(name)) {
      let j = JSON.parse(text);
      if (!Array.isArray(j)) j = j.data || j.items || j.posts || j.messages || Object.values(j).find(Array.isArray) || [j];
      return j.map(x => flatten(x));
    }
    return new Promise((res, rej) => Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false, complete: r => res(r.data), error: rej }));
  }

  // Does this column's content fit the field?
  function columnFits(recs, col, check) {
    if (!check) return true;
    const vals = recs.slice(0, 100).map(r => r[col]).filter(v => v != null && String(v).trim() !== "");
    if (!vals.length) return false;
    if (check === "date") return vals.filter(v => AN.parseDate(v) != null).length / vals.length >= 0.6;
    // text: mostly non-boolean, non-numeric strings
    const ok = vals.filter(v => !BOOLISH.test(String(v).trim()) && isNaN(Number(String(v).trim()))).length;
    return ok / vals.length >= 0.6;
  }
  function avgLen(recs, col) {
    const vals = recs.slice(0, 100).map(r => String(r[col] ?? ""));
    return vals.reduce((s, v) => s + v.length, 0) / (vals.length || 1);
  }

  function guessMapping(cols, recs) {
    const m = {}, used = new Set();
    const byNorm = {}; cols.forEach(c => { const n = norm(c); if (!(n in byNorm)) byNorm[n] = c; });
    FIELDS.forEach(f => {
      let pick = null;
      for (const n of f.names) {
        const c = byNorm[n];
        if (c && !used.has(c) && columnFits(recs, c, f.check)) { pick = c; break; }
      }
      if (!pick && f.re && !f.optional) {
        pick = cols.find(c => !used.has(c) && f.re.test(norm(c)) && !(f.not && f.not.test(c.toLowerCase().replace(/\s/g, ""))) && columnFits(recs, c, f.check));
      }
      if (pick) { m[f.k] = pick; used.add(pick); }
    });
    // Last resort for text: the unmapped column with the longest strings
    if (!m.text) {
      const cand = cols.filter(c => !used.has(c) && columnFits(recs, c, "text") && !/url|link|http/i.test(c)).sort((a, b) => avgLen(recs, b) - avgLen(recs, a))[0];
      if (cand) m.text = cand;
    }
    // Zeeschuimer raw NDJSON (X)
    if (cols.includes("data.legacy.full_text")) m.text = "data.legacy.full_text";
    if (cols.includes("data.legacy.created_at")) m.date = "data.legacy.created_at";
    if (cols.includes("data.core.user_results.result.legacy.screen_name")) m.author = "data.core.user_results.result.legacy.screen_name";
    return m;
  }

  // Platform from known export formats; never from loose filename words.
  function detectPlatform(fileName, cols) {
    const fn = fileName.toLowerCase(), n = new Set(cols.map(norm));
    const zs = fn.match(/zeeschuimer-export-([a-z0-9.-]+?)(?:-\d{4}|\.)/);
    const domains = { "twitter.com": "X", "x.com": "X", "tiktok.com": "TikTok", "instagram.com": "Instagram", "threads.net": "Threads", "threads.com": "Threads", "truthsocial.com": "Truth Social", "gab.com": "Gab", "pinterest.com": "Pinterest", "9gag.com": "9gag", "imgur.com": "Imgur", "douyin.com": "Douyin", "xiaohongshu.com": "RedNote", "weibo.com": "Weibo", "linkedin.com": "LinkedIn" };
    if (zs) for (const [d, p] of Object.entries(domains)) if (zs[1].includes(d.split(".")[0])) return p;
    if (n.has("videoid") || n.has("channelid") || n.has("authorchannelid") || /^videolist_|^comments_|^channels_/.test(fn)) return "YouTube";
    if (n.has("tiktokurl") || (n.has("musicname") && n.has("plays"))) return "TikTok";
    if (n.has("retweetcount") || n.has("isretweet") || n.has("quotecount")) return "X";
    if (n.has("forwards") && (n.has("channel") || n.has("chat"))) return "Telegram";
    // Whole-word platform names in the filename (long names only, to avoid false hits)
    const words = fn.split(/[^a-z0-9]+/);
    if (words.includes("yt")) return "YouTube";
    if (words.includes("tg")) return "Telegram";
    for (const p of ["youtube", "telegram", "facebook", "instagram", "tiktok", "twitter", "discord", "bluesky", "threads", "weibo", "rumble", "gettr"]) {
      if (words.includes(p)) return REF.platforms.find(x => x.id.toLowerCase() === p)?.id || (p === "twitter" ? "X" : p);
    }
    return "";
  }

  $("#fileInput").onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const recs = await parseFile(file);
      if (!recs.length) return toast("No rows found in that file");
      const cols = [...new Set(recs.slice(0, 200).flatMap(r => Object.keys(r)))].filter(c => c !== "");
      pending = { name: file.name, recs, cols, map: guessMapping(cols, recs) };
      $("#filePlatform").value = detectPlatform(file.name, cols);
      renderMapping();
    } catch (err) { toast("Could not read file: " + err.message); }
  };
  function renderMapping() {
    $("#mappingBox").hidden = false;
    const sample = c => { if (!c) return ""; const v = pending.recs.find(r => r[c] != null && String(r[c]).trim() !== ""); return v ? String(v[c]).slice(0, 70) : ""; };
    $("#mappingGrid").innerHTML = FIELDS.map(f => `<label>${esc(f.label)}<select data-k="${f.k}"><option value="">—</option>${pending.cols.map(c => `<option ${pending.map[f.k] === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select><span class="small" data-sample="${f.k}" style="color:var(--text);opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sample(pending.map[f.k]))}</span></label>`).join("") +
      `<p class="small muted" style="grid-column:1/-1">${fmtN(pending.recs.length)} rows, ${pending.cols.length} columns in <b>${esc(pending.name)}</b>. The grey line under each field shows a sample value; check it before adding.</p>`;
    $$("#mappingGrid select").forEach(s => s.onchange = () => { pending.map[s.dataset.k] = s.value; $(`[data-sample="${s.dataset.k}"]`).textContent = sample(s.value); });
  }
  $("#cancelFileBtn").onclick = () => { pending = null; $("#mappingBox").hidden = true; $("#fileInput").value = ""; $("#filePlatform").value = ""; };
  $("#addFileBtn").onclick = () => {
    if (!pending) return;
    const m = pending.map, filePlat = $("#filePlatform").value.trim();
    if (!m.text) return toast("Map at least the text column");
    const num = v => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[, ]/g, "")); return isNaN(n) ? null : n; };
    const base = st.rows.length;
    const rows = pending.recs.map((r, i) => ({
      id: base + i,
      text: [m.text && r[m.text] != null ? String(r[m.text]) : "", m.text2 && r[m.text2] ? String(r[m.text2]) : ""].filter(Boolean).join("\n"),
      date: m.date ? AN.parseDate(r[m.date]) : null,
      author: m.author ? String(r[m.author] ?? "").replace(/^@/, "").trim() : "",
      platform: (m.platform && r[m.platform]) ? String(r[m.platform]) : filePlat,
      url: m.url ? String(r[m.url] ?? "") : "",
      links: m.links ? String(r[m.links] ?? "") : "",
      likes: m.likes ? num(r[m.likes]) : null,
      shares: m.shares ? num(r[m.shares]) : null,
      replies: m.replies ? num(r[m.replies]) : null,
      views: m.views ? num(r[m.views]) : null,
      followers: m.followers ? num(r[m.followers]) : null,
      following: m.following ? num(r[m.following]) : null,
      accountCreated: m.accountCreated ? AN.parseDate(r[m.accountCreated]) : null,
      isRepost: m.isRepost ? /^(true|1|yes)$/i.test(String(r[m.isRepost])) : false,
      file: pending.name,
    }));
    st.rows.push(...rows);
    st.files.push({ name: pending.name, platform: filePlat || "(from column)", count: rows.length, dated: rows.filter(r => r.date != null).length });
    pending = null; $("#mappingBox").hidden = true; $("#fileInput").value = ""; $("#filePlatform").value = "";
    renderDataset(); toast(`${fmtN(rows.length)} rows added`);
  };

  $("#loadSample").onclick = async () => {
    try {
      const txt = await (await fetch("sample/sample_posts.csv")).text();
      const recs = await new Promise(res => Papa.parse(txt, { header: true, skipEmptyLines: true, complete: r => res(r.data) }));
      pending = { name: "sample_posts.csv", recs, cols: Object.keys(recs[0]), map: guessMapping(Object.keys(recs[0]), recs) };
      renderMapping(); $("#addFileBtn").click();
      if (!st.lexicon) { st.lexicon = await (await fetch("sample/sample_lexicon.txt")).text(); $("#lexicon").value = st.lexicon; STORE.save(); }
      if (!st.spreadQuery) { $("#spreadQuery").value = "https://example-news.org/article/dam-sabotage"; $("#spreadMode").value = "url"; }
    } catch (e) { toast("Could not load the sample (open the site over http, not as a local file)"); }
  };

  function renderDataset() {
    const rows = st.rows;
    const dated = rows.filter(r => r.date != null);
    const minD = dated.length ? Math.min(...dated.map(r => r.date)) : null, maxD = dated.length ? Math.max(...dated.map(r => r.date)) : null;
    const plats = [...new Set(rows.map(r => r.platform).filter(Boolean))];
    $("#datasetSummary").innerHTML = rows.length ? [
      ["Posts", fmtN(rows.length)], ["Actors", fmtN(new Set(rows.map(r => r.author).filter(Boolean)).size)],
      ["Platforms", plats.length ? plats.join(", ") : "–"], ["Dated posts", fmtP(dated.length / rows.length)],
      ["From", minD ? fmtD(minD).slice(0, 10) : "–"], ["To", maxD ? fmtD(maxD).slice(0, 10) : "–"],
    ].map(([k, v]) => `<div class="kpi"><div class="v" style="font-size:${String(v).length > 12 ? "1rem" : "1.5rem"}">${esc(v)}</div><div class="k">${k}</div></div>`).join("") : `<p class="muted">No data yet.</p>`;
    $("#datasetFiles").innerHTML = st.files.length ? `<p class="small muted">Files: ${st.files.map(f => `${esc(f.name)} (${esc(f.platform)}, ${fmtN(f.count)} rows${f.dated < f.count ? `, ${fmtN(f.count - f.dated)} without a readable date` : ""})`).join(" · ")}</p>` : "";
    if (rows.length) table($("#datasetPreview"), rows.slice(0, 100), [
      { key: "date", label: "Date", render: r => fmtD(r.date), sort: r => r.date || 0 },
      { key: "platform", label: "Platform" }, { key: "author", label: "Author" },
      { key: "text", label: "Text", render: r => `<div class="clip">${esc(r.text)}</div>` },
      { key: "likes", label: "Likes", num: true, render: r => fmtN(r.likes) },
      { key: "shares", label: "Shares", num: true, render: r => fmtN(r.shares) },
    ], { limit: 100 });
    else $("#datasetPreview").innerHTML = "";
  }
  $("#clearData").onclick = () => { if (!confirm("Remove all uploaded data from this session?")) return; st.rows = []; st.files = []; st.botResults = null; renderDataset(); };
  $("#exportData").onclick = () => {
    if (!st.rows.length) return;
    download("dataset.csv", toCSV(st.rows, ["date", "platform", "author", "text", "url", "likes", "shares", "replies", "views", "followers", "following", "accountCreated", "isRepost", "file"].map(k => ({ key: k, csv: (k === "date" || k === "accountCreated") ? (r => r[k] ? new Date(r[k]).toISOString() : "") : undefined }))));
  };
  const needData = () => { if (!st.rows.length) { toast("Upload data in step 3 first"); return false; } return true; };

  // =====================================================================
  // 4a. RHETORIC (keyword lexicon; hate speech is one use case)
  // =====================================================================
  $("#lexicon").value = st.lexicon || "";
  $("#lexicon").onchange = e => { st.lexicon = e.target.value; STORE.save(); };
  $("#rhetoricFocus").value = st.rhetoricFocus || "";
  $("#rhetoricFocus").onchange = e => { st.rhetoricFocus = e.target.value; STORE.save(); };
  $("#rhetoricPreset").onchange = e => { if (e.target.value) { $("#rhetoricFocus").value = st.rhetoricFocus = e.target.value; STORE.save(); } e.target.value = ""; };
  const focusLabel = () => (st.rhetoricFocus || "").trim();
  $("#lexiconFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let lines;
    if (/\.xlsx?$/i.test(f.name)) {
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      lines = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }).filter(r => r[0]).map(r => r.slice(0, 3).join(", "));
    } else lines = (await f.text()).split(/\r?\n/);
    const lx = $("#lexicon"); lx.value = (lx.value.trim() ? lx.value.trim() + "\n" : "") + lines.filter(l => l.trim()).join("\n");
    st.lexicon = lx.value; STORE.save(); toast(`${lines.length} lines added`);
  };
  $("#suggestLexicon").onclick = async () => {
    if (!st.countries.length) return toast("Select a country in step 1 first");
    if (!needLLM()) return;
    const b = $("#suggestLexicon"), s = $("#lexiconStatus"); b.disabled = true;
    try {
      if (!focusLabel()) { setStatus(s, "Say what you are tracking first (choose a use case or describe it).", true); b.disabled = false; $("#rhetoricFocus").focus(); return; }
      const res = await LLM.suggestLexicon(st.countries, st.caseFocus, focusLabel(), m => setStatus(s, spin(m)));
      const lines = (res.terms || []).map(t => `${t.term}, ${t.category || "uncategorised"}, ${t.weight || 1}`);
      const lx = $("#lexicon"); lx.value = (lx.value.trim() ? lx.value.trim() + "\n" : "") + "# LLM-suggested — review before use\n" + lines.join("\n");
      st.lexicon = lx.value; STORE.save();
      setStatus(s, `<b>${lines.length} terms added. Review them before use.</b> ${esc(res.notes || "")}<details><summary>Glosses and sources</summary><ul class="evidence">${(res.terms || []).map(t => `<li><b>${esc(t.term)}</b> (${esc(t.language || "")}): ${esc(t.meaning || "")} ${safeUrl(t.source_url) ? `<a href="${esc(t.source_url)}" target="_blank" rel="noopener">[source]</a>` : '<span class="tag unv">no source</span>'}</li>`).join("")}</ul></details>`);
    } catch (e) { setStatus(s, esc(e.message), true); }
    b.disabled = false;
  };

  function highlight(text, lex) {
    let h = esc(text);
    lex.forEach(l => { const re = new RegExp(l.re.source, "giu"); h = h.replace(re, m => `<mark>${m}</mark>`); });
    return h;
  }

  $("#runHate").onclick = () => {
    if (!needData()) return;
    const lex = AN.compileLexicon($("#lexicon").value, $("#hateWholeWord").checked);
    if (!lex.length) return toast("Add lexicon terms first");
    const gran = $("#hateGranularity").value, weighted = $("#hateWeighted").checked, minPosts = +$("#hateMinPosts").value || 1;
    const res = AN.hateAnalysis(st.rows, lex, { gran });
    st.hateResult = res;
    const actorsWithHate = res.actors.filter(a => a.hate > 0).length;
    $("#hateResults").innerHTML = `
      <div class="card"><h3>Overall${focusLabel() ? ": " + esc(focusLabel()) : ""}</h3><div class="kpis">
        <div class="kpi"><div class="v">${fmtN(res.total)}</div><div class="k">Posts analysed</div></div>
        <div class="kpi amber"><div class="v">${fmtN(res.hatePosts)}</div><div class="k">Posts matching the lexicon</div></div>
        <div class="kpi amber"><div class="v">${fmtP(res.share)}</div><div class="k">Share of all posts</div></div>
        <div class="kpi"><div class="v">${fmtN(actorsWithHate)}</div><div class="k">Actors with ≥1 match</div></div>
        ${weighted ? `<div class="kpi amber"><div class="v">${(res.total ? res.totalScore / res.total * 1000 : 0).toFixed(1)}</div><div class="k">Intensity per 1,000 posts</div></div>` : ""}
      </div>
      ${res.platforms.length > 1 ? `<div class="table-wrap" id="hatePlat"></div>` : ""}
      </div>
      <div class="card"><h3>Over time</h3><div class="chartbox"><canvas id="hateChart"></canvas></div></div>
      <div class="grid2">
        <div class="card"><div class="row between"><h3>Per actor</h3><button class="btn ghost sm" id="expHateActors">Export</button></div><div class="table-wrap" id="hateActors" style="max-height:480px"></div></div>
        <div class="card"><h3>Terms</h3><div class="table-wrap" id="hateTerms" style="max-height:480px"></div></div>
      </div>
      <div class="card"><div class="row between"><h3>Matched posts</h3><button class="btn ghost sm" id="expHatePosts">Export</button></div><p class="small muted">Read these to spot false positives (quotes, counter-speech, other meanings).</p><div class="table-wrap" id="hatePosts" style="max-height:520px"></div></div>`;
    if (res.platforms.length > 1) table($("#hatePlat"), res.platforms, [
      { key: "platform", label: "Platform" }, { key: "posts", label: "Posts", num: true, render: r => fmtN(r.posts) },
      { key: "hate", label: "Matches", num: true, render: r => fmtN(r.hate) }, { key: "share", label: "Share", num: true, render: r => fmtP(r.share) }], { sortKey: "share" });
    chart("hateChart", {
      data: { labels: res.periods.map(p => p.key), datasets: [
        { type: "bar", label: weighted ? "Intensity score" : "Posts matching the lexicon", data: res.periods.map(p => weighted ? p.score : p.hate), backgroundColor: "#c6460099", yAxisID: "y" },
        { type: "line", label: "Share of posts (%)", data: res.periods.map(p => +(p.share * 100).toFixed(2)), borderColor: "#1a5fb4", backgroundColor: "#1a5fb4", yAxisID: "y1", tension: .25, pointRadius: 2 },
        { type: "line", label: "All posts", data: res.periods.map(p => p.posts), borderColor: "#7f8c8d", borderDash: [4, 4], pointRadius: 0, yAxisID: "y", hidden: true },
      ] },
      options: { scales: { y: { beginAtZero: true, title: { display: true, text: "Count" } }, y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "%" } } } },
    });
    const actorRows = res.actors.filter(a => a.posts >= minPosts);
    const acCols = [
      { key: "author", label: "Actor" }, { key: "platform", label: "Platform" },
      { key: "posts", label: "Posts", num: true }, { key: "hate", label: "Matches", num: true },
      { key: "share", label: "Share", num: true, render: r => `<div class="row" style="justify-content:flex-end">${fmtP(r.share)}<span class="bar risk" style="width:60px"><i style="width:${r.share * 100}%"></i></span></div>`, csv: r => (r.share * 100).toFixed(2) },
      ...(weighted ? [{ key: "score", label: "Intensity", num: true, render: r => r.score.toFixed(1) }] : []),
      { key: "topTerms", label: "Top terms" },
    ];
    table($("#hateActors"), actorRows, acCols, { sortKey: "hate" });
    $("#expHateActors").onclick = () => download("hate_by_actor.csv", toCSV(actorRows, acCols));
    table($("#hateTerms"), res.terms, [{ key: "term", label: "Term" }, { key: "cat", label: "Category" }, { key: "posts", label: "Posts", num: true }, { key: "mentions", label: "Mentions", num: true }], { sortKey: "posts" });
    const mp = res.matched.map(m => ({ ...m.r, terms: m.hits.map(h => h.term).join(", "), score: m.hits.reduce((s, h) => s + h.weight * h.n, 0) }));
    table($("#hatePosts"), mp, [
      { key: "date", label: "Date", render: r => fmtD(r.date), sort: r => r.date || 0 }, { key: "platform", label: "Platform" }, { key: "author", label: "Actor" },
      { key: "text", label: "Text", render: r => `<div class="clip">${highlight(r.text, lex)}</div>` }, { key: "terms", label: "Terms" },
      { key: "url", label: "", render: r => safeUrl(r.url) ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">↗</a>` : "" },
    ], { sortKey: "date", limit: 300 });
    $("#expHatePosts").onclick = () => download("hate_matched_posts.csv", toCSV(mp, [{ key: "date", csv: r => r.date ? new Date(r.date).toISOString() : "" }, { key: "platform" }, { key: "author" }, { key: "text" }, { key: "terms" }, { key: "score" }, { key: "url" }]));
  };

  // =====================================================================
  // 4b. TRIANGULATION
  // =====================================================================
  function renderCriteria() {
    $("#criteriaList").innerHTML = st.criteria.map((c, i) => `<div class="criterion">
      <input type="text" data-i="${i}" data-f="name" value="${esc(c.name)}" placeholder="Criterion">
      <input type="number" data-i="${i}" data-f="weight" value="${c.weight}" step="0.5" min="0" title="Weight">
      <button class="iconbtn" data-del="${i}" title="Remove">×</button>
      <textarea rows="2" data-i="${i}" data-f="desc" placeholder="What counts as aligned / contrary? Reference (e.g. Charter article)">${esc(c.desc)}${c.ref ? "" : ""}</textarea>
    </div>`).join("") || `<p class="muted small">No criteria yet. Load a preset or add your own.</p>`;
    $$("#criteriaList [data-f]").forEach(el => el.onchange = () => { const c = st.criteria[+el.dataset.i]; c[el.dataset.f] = el.dataset.f === "weight" ? +el.value : el.value; STORE.save(); renderActors(); });
    $$("#criteriaList [data-del]").forEach(b => b.onclick = () => { st.criteria.splice(+b.dataset.del, 1); STORE.save(); renderCriteria(); renderActors(); });
  }
  $("#criteriaPreset").onchange = e => {
    const v = e.target.value; if (!v) return;
    const add = v === "both" ? [...REF.criteriaPresets.charter, ...REF.criteriaPresets.values] : REF.criteriaPresets[v];
    if (st.criteria.length && !confirm("Replace the current criteria? Existing scores are kept by position.")) { e.target.value = ""; return; }
    st.criteria = add.map(c => ({ ...c, desc: `${c.desc} (${c.ref})` }));
    e.target.value = ""; STORE.save(); renderCriteria(); renderActors();
  };
  $("#addCriterion").onclick = () => { st.criteria.push({ name: "New criterion", desc: "", weight: 1 }); STORE.save(); renderCriteria(); };

  function renderLabels() {
    st.labels.sort((a, b) => b.min - a.min);
    $("#labelList").innerHTML = st.labels.map((l, i) => `<div class="label-row">
      <input type="text" data-i="${i}" data-f="name" value="${esc(l.name)}">
      <select data-i="${i}" data-f="color">${["green", "amber", "red", "na"].map(c => `<option ${l.color === c ? "selected" : ""} value="${c}">${c === "na" ? "grey" : c}</option>`).join("")}</select>
      <input type="number" data-i="${i}" data-f="min" value="${l.min}" step="0.25" min="-2" max="2" title="Minimum score">
      <button class="iconbtn" data-del="${i}">×</button></div>`).join("");
    $$("#labelList [data-f]").forEach(el => el.onchange = () => { const l = st.labels[+el.dataset.i]; l[el.dataset.f] = el.dataset.f === "min" ? +el.value : el.value; STORE.save(); renderLabels(); renderActors(); });
    $$("#labelList [data-del]").forEach(b => b.onclick = () => { st.labels.splice(+b.dataset.del, 1); STORE.save(); renderLabels(); renderActors(); });
  }
  $("#addLabel").onclick = () => { st.labels.push({ name: "New label", min: 0, color: "na" }); STORE.save(); renderLabels(); };

  $("#externalFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const recs = await parseFile(f);
    const cols = Object.keys(recs[0] || {});
    const key = cols.find(c => /^(actor|author|account|user(name)?|handle|name)$/i.test(c)) || cols[0];
    st.external = {};
    recs.forEach(r => { const k = String(r[key] || "").replace(/^@/, "").trim().toLowerCase(); if (k) { const o = { ...r }; delete o[key]; st.external[k] = o; } });
    $("#externalStatus").textContent = `${Object.keys(st.external).length} actors loaded, matched on column “${key}”.`;
    renderActors();
  };

  function actorScore(a) {
    const s = st.actorScores[a] || {};
    let sw = 0, sum = 0, n = 0;
    st.criteria.forEach((c, i) => { const v = s.scores ? s.scores[i] : null; if (v != null && v !== "") { sum += (+v) * (c.weight || 1); sw += (c.weight || 1); n++; } });
    return n ? { score: sum / sw, n } : { score: null, n: 0 };
  }
  function actorLabel(a) {
    const s = st.actorScores[a] || {};
    if (s.override) return st.labels.find(l => l.name === s.override) || { name: s.override, color: "na" };
    const { score } = actorScore(a);
    if (score == null) return null;
    return st.labels.slice().sort((x, y) => y.min - x.min).find(l => score >= l.min) || st.labels[st.labels.length - 1];
  }

  function renderActors() {
    renderCriteria(); renderLabels();
    const el = $("#actorTable");
    renderTriResults();
    if (!st.rows.length) { el.innerHTML = `<p class="muted">Upload data in step 3 to list actors.</p>`; return; }
    const counts = {};
    st.rows.forEach(r => { if (!r.author) return; const c = counts[r.author] || (counts[r.author] = { author: r.author, posts: 0, hate: 0, platforms: new Set() }); c.posts++; if (r._hate) c.hate++; c.platforms.add(r.platform); });
    let list = Object.values(counts).sort((a, b) => b.posts - a.posts);
    const f = $("#actorFilter").value.trim().toLowerCase();
    if (f) list = list.filter(a => a.author.toLowerCase().includes(f));
    const top = $("#actorTop").value; if (top !== "all") list = list.slice(0, +top);
    const extCols = [...new Set(Object.values(st.external).flatMap(o => Object.keys(o)))].slice(0, 4);
    const scoreOpts = v => `<option value="">–</option>${[2, 1, 0, -1, -2].map(n => `<option value="${n}" ${String(v) === String(n) ? "selected" : ""}>${n > 0 ? "+" + n : n}</option>`).join("")}`;
    const bot = st.botResults ? Object.fromEntries(st.botResults.accounts.map(a => [a.author, a.score])) : {};
    el.innerHTML = `<table><thead><tr><th><input type="checkbox" id="selAllActors" title="Select all"></th><th>Actor</th><th class="num">Posts</th>${st.hateResult ? '<th class="num">Lexicon %</th>' : ""}${st.botResults ? '<th class="num">Bot score</th>' : ""}${extCols.map(c => `<th>${esc(c)}</th>`).join("")}${st.criteria.map((c, i) => `<th title="${esc(c.desc)}">${esc(c.name.length > 18 ? c.name.slice(0, 17) + "…" : c.name)}</th>`).join("")}<th class="num">Score</th><th>Label</th><th>Override</th><th>Notes</th></tr></thead><tbody>
      ${list.map(a => {
        const s = st.actorScores[a.author] || {};
        const ext = st.external[a.author.toLowerCase()] || {};
        const { score } = actorScore(a.author), lab = actorLabel(a.author);
        return `<tr data-a="${esc(a.author)}"><td><input type="checkbox" class="selActor"></td>
          <td><b>${esc(a.author)}</b><div class="small muted">${esc([...a.platforms].filter(Boolean).join(", "))}</div></td>
          <td class="num">${a.posts}</td>
          ${st.hateResult ? `<td class="num">${fmtP(a.hate / a.posts)}</td>` : ""}
          ${st.botResults ? `<td class="num">${bot[a.author] != null ? bot[a.author].toFixed(2) : "–"}</td>` : ""}
          ${extCols.map(c => `<td class="small">${esc(ext[c] ?? "")}</td>`).join("")}
          ${st.criteria.map((c, i) => `<td><select class="score-sel" data-ci="${i}">${scoreOpts(s.scores ? s.scores[i] : "")}</select></td>`).join("")}
          <td class="num">${score == null ? "–" : score.toFixed(2)}</td>
          <td>${lab ? `<span class="status-pill ${lab.color}">${esc(lab.name)}</span>` : "–"}</td>
          <td><select class="score-sel ovr" style="width:100px!important"><option value="">auto</option>${st.labels.map(l => `<option ${s.override === l.name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></td>
          <td style="min-width:220px">${s.llm ? `<details><summary>LLM (${esc(s.llm.confidence || "?")} confidence)</summary><p class="small">${esc(s.llm.justification || "")}</p><ul class="evidence">${(s.llm.evidence || []).map(e => `<li>${e.verified === false ? '<span class="tag unv">unverified</span>' : ""}${esc(e.claim)} ${safeUrl(e.source) ? `<a href="${esc(e.source)}" target="_blank" rel="noopener">[source]</a>` : `<span class="muted">${esc(e.source || "")}</span>`}</li>`).join("")}</ul></details>` : ""}
            <input type="text" class="note" value="${esc(s.notes || "")}" placeholder="Analyst notes"></td></tr>`;
      }).join("")}</tbody></table>`;
    const get = a => st.actorScores[a] || (st.actorScores[a] = { scores: {} });
    $$("tr[data-a]", el).forEach(tr => {
      const a = tr.dataset.a;
      $$("select[data-ci]", tr).forEach(s => s.onchange = () => { const o = get(a); o.scores = o.scores || {}; o.scores[s.dataset.ci] = s.value === "" ? null : +s.value; STORE.save(); renderActors(); });
      $(".ovr", tr).onchange = e => { get(a).override = e.target.value; STORE.save(); renderActors(); };
      $(".note", tr).onchange = e => { get(a).notes = e.target.value; STORE.save(); };
    });
    $("#selAllActors").onchange = e => $$(".selActor", el).forEach(c => c.checked = e.target.checked);
  }
  // ---------- triangulation: result overview ----------
  const shortName = c => c.short || (c.name.length > 22 ? c.name.split(/[ &]+/).slice(0, 2).join(" ") : c.name);
  function cellStyle(v) {
    if (v == null || v === "") return "";
    const a = 0.12 + Math.abs(v) / 2 * 0.5;
    return v > 0 ? `background:rgba(31,122,77,${a})` : v < 0 ? `background:rgba(190,45,45,${a})` : "background:var(--surface2)";
  }
  function renderTriResults() {
    const labs = st.labels.slice().sort((x, y) => y.min - x.min);
    $("#triSteps").innerHTML = [
      ["1", "Criteria", `${st.criteria.length} criteria from the UN Charter and the UN Values &amp; Behaviours Framework, each with a weight.`],
      ["2", "Score", "Each actor gets −2 (clearly contrary) to +2 (clearly aligned) per criterion, from their posts, external data and analyst judgement (or an LLM draft)."],
      ["3", "Combine", "Weighted average of the criterion scores, from −2 to +2."],
      ["4", "Label", labs.map((l, i) => `<span class="status-pill ${l.color}">${esc(l.name)}</span> ${i < labs.length - 1 ? "≥ " + (+l.min).toFixed(2) : "below"}`).join(" ")],
    ].map(([n, t, d]) => `<div class="tri-step"><div class="n">${n}</div><div><b>${t}</b><div class="small muted">${d}</div></div></div>`).join("");
    const authors = [...new Set(st.rows.map(r => r.author).filter(Boolean))];
    const posts = {}, hate = {};
    st.rows.forEach(r => { if (!r.author) return; posts[r.author] = (posts[r.author] || 0) + 1; if (r._hate) hate[r.author] = (hate[r.author] || 0) + 1; });
    const scored = authors.filter(a => actorScore(a).score != null || (st.actorScores[a] || {}).override)
      .map(a => ({ a, sc: actorScore(a).score, lab: actorLabel(a), s: st.actorScores[a] || {} }))
      .sort((x, y) => (y.sc ?? -9) - (x.sc ?? -9));
    $("#triCoverage").textContent = authors.length ? `${scored.length} of ${authors.length} actors scored` : "";
    if (!scored.length) {
      $("#triMethod").open = true;
      $("#triSummary").innerHTML = "";
      $("#triHeatmap").innerHTML = `<p class="muted">No actors scored yet. ${st.rows.length ? "Score them in the table below, or let the LLM draft scores." : "Upload data in step 3 first."}</p>`;
      return;
    }
    $("#triSummary").innerHTML = labs.map(l => `<div class="kpi ${l.color}"><div class="v">${scored.filter(x => x.lab && x.lab.name === l.name).length}</div><div class="k">${esc(l.name)}</div></div>`).join("")
      + (authors.length > scored.length ? `<div class="kpi"><div class="v">${authors.length - scored.length}</div><div class="k">Not scored</div></div>` : "");
    const thr = +($("#botThreshold") ? $("#botThreshold").value : 0.6) || 0.6;
    const bot = st.botResults ? Object.fromEntries(st.botResults.accounts.map(x => [x.author, x.score])) : {};
    $("#triHeatmap").innerHTML = `<table class="heatmap"><thead><tr><th>Actor</th>${st.criteria.map(c => `<th class="hc" title="${esc(c.name + ": " + (c.desc || ""))}">${esc(shortName(c))}${(c.weight || 1) !== 1 ? `<div class="small muted">×${c.weight}</div>` : ""}</th>`).join("")}<th class="num">Score</th><th>Label</th>${st.hateResult ? '<th class="num">Lexicon</th>' : ""}<th>Rationale</th></tr></thead><tbody>
      ${scored.map(x => `<tr><td><b>${esc(x.a)}</b>${bot[x.a] != null && bot[x.a] >= thr ? ' <span class="tag warn" title="Flagged in 4c · Authenticity">likely automated</span>' : ""}<div class="small muted">${posts[x.a] || 0} posts</div></td>
        ${st.criteria.map((c, i) => { const v = x.s.scores ? x.s.scores[i] : null; return `<td class="hcell" style="${cellStyle(v)}">${v == null || v === "" ? '<span class="muted">·</span>' : v > 0 ? "+" + v : v}</td>`; }).join("")}
        <td class="num"><b>${x.sc == null ? "–" : (x.sc > 0 ? "+" : "") + x.sc.toFixed(2)}</b></td>
        <td>${x.lab ? `<span class="status-pill ${x.lab.color}">${esc(x.lab.name)}</span>${x.s.override ? ' <span class="small muted">(override)</span>' : ""}` : "–"}</td>
        ${st.hateResult ? `<td class="num">${fmtP((hate[x.a] || 0) / (posts[x.a] || 1))}</td>` : ""}
        <td class="small rationale">${esc(x.s.notes || "")}${x.s.llm ? `<details><summary>LLM draft (${esc(x.s.llm.confidence || "?")} confidence)</summary><p>${esc(x.s.llm.justification || "")}</p><ul class="evidence">${(x.s.llm.evidence || []).slice(0, 5).map(e => `<li>${e.verified === false ? '<span class="tag unv">unverified</span>' : ""}${esc(e.claim)}${e.source && !safeUrl(e.source) ? ` <span class="muted">(${esc(e.source)})</span>` : ""}</li>`).join("")}</ul></details>` : ""}</td></tr>`).join("")}
      </tbody></table>
      <p class="muted small">Cells: green = aligned, red = contrary, darker = stronger; · = not enough evidence. Scores are analyst judgements on the evidence in the dataset, to be reviewed, not findings.</p>`;
  }

  $("#actorFilter").oninput = () => renderActors();
  $("#actorTop").onchange = () => renderActors();

  $("#llmAssessActors").onclick = async () => {
    if (!st.criteria.length) return toast("Define criteria first");
    const sel = $$("#actorTable tr[data-a]").filter(tr => $(".selActor", tr).checked).map(tr => tr.dataset.a);
    if (!sel.length) return toast("Tick the actors to assess");
    if (!needLLM()) return;
    const useSearch = confirm(`Send up to 40 posts per actor for ${sel.length} actor(s) to the LLM.\n\nOK = also search the web for public actors' records (slower, cited)\nCancel = assess from posts only`);
    const s = $("#triStatus"), b = $("#llmAssessActors"); b.disabled = true;
    for (const a of sel) {
      try {
        const posts = st.rows.filter(r => r.author === a);
        const res = await LLM.assessActor(a, posts, st.criteria, st.external[a.toLowerCase()], useSearch, m => setStatus(s, spin(`${a}: ${m}`)));
        const o = st.actorScores[a] || (st.actorScores[a] = { scores: {} });
        o.scores = o.scores || {};
        Object.entries(res.scores || {}).forEach(([k, v]) => { if (v != null && o.scores[k] == null) o.scores[k] = Math.max(-2, Math.min(2, Math.round(+v))); });
        o.llm = { justification: res.justification, evidence: res.evidence, confidence: res.confidence, type: res.actor_type };
        STORE.save(); renderActors();
      } catch (e) { setStatus(s, `${esc(a)}: ${esc(e.message)}`, true); b.disabled = false; return; }
    }
    setStatus(s, "Done. LLM scores fill only empty cells, so your own scores are kept. Review each assessment.");
    b.disabled = false;
  };
  $("#exportActors").onclick = () => {
    const actors = [...new Set(st.rows.map(r => r.author).filter(Boolean))];
    const rows = actors.map(a => { const s = st.actorScores[a] || {}; const sc = actorScore(a); const l = actorLabel(a); const o = { actor: a, posts: st.rows.filter(r => r.author === a).length, score: sc.score == null ? "" : sc.score.toFixed(2), label: l ? l.name : "", notes: s.notes || "", llm_justification: s.llm ? s.llm.justification : "" }; st.criteria.forEach((c, i) => o[c.name] = s.scores && s.scores[i] != null ? s.scores[i] : ""); return o; });
    const cols = ["actor", "posts", ...st.criteria.map(c => c.name), "score", "label", "notes", "llm_justification"].map(k => ({ key: k }));
    download("actor_triangulation.csv", toCSV(rows, cols));
  };

  // =====================================================================
  // 4c. AUTHENTICITY
  // =====================================================================
  if (!st.botWeights) st.botWeights = Object.fromEntries(AN.botFeatures.map(f => [f.id, f.w]));
  function renderBotWeights() {
    if (!st.botWeights) st.botWeights = Object.fromEntries(AN.botFeatures.map(f => [f.id, f.w]));
    $("#botWeights").innerHTML = AN.botFeatures.map(f => `<label>${esc(f.label)}<input type="number" step="0.25" min="0" data-w="${f.id}" value="${st.botWeights[f.id] ?? f.w}"></label>`).join("");
    $$("#botWeights input").forEach(i => i.onchange = () => { st.botWeights[i.dataset.w] = +i.value; STORE.save(); });
  }

  $("#runAuth").onclick = () => {
    if (!needData()) return;
    const thr = +$("#botThreshold").value;
    const res = AN.botScores(st.rows, st.botWeights, { window: +$("#coordWindow").value, minAccounts: +$("#coordMin").value });
    res.threshold = thr; st.botResults = res;
    const flagged = res.accounts.filter(a => a.score >= thr);
    const flaggedPosts = flagged.reduce((s, a) => s + a.posts, 0);
    const hist = new Array(10).fill(0); res.accounts.forEach(a => hist[Math.min(9, Math.floor(a.score * 10))]++);
    $("#authResults").innerHTML = `
      <div class="card"><div class="kpis">
        <div class="kpi"><div class="v">${fmtN(res.accounts.length)}</div><div class="k">Accounts scored</div></div>
        <div class="kpi red"><div class="v">${fmtN(flagged.length)}</div><div class="k">Flagged (score ≥ ${thr})</div></div>
        <div class="kpi amber"><div class="v">${fmtP(st.rows.length ? flaggedPosts / st.rows.length : 0)}</div><div class="k">Share of posts by flagged accounts</div></div>
        <div class="kpi"><div class="v">${fmtN(res.clusters.length)}</div><div class="k">Coordinated clusters</div></div>
      </div><div class="chartbox" style="height:220px"><canvas id="botHist"></canvas></div></div>
      <div class="card"><div class="row between"><h3>Accounts</h3><button class="btn ghost sm" id="expBots">Export</button></div>
        <p class="small muted">Feature values run from 0 (human-like) to 1 (automation-like). Coverage is the number of features the data allowed (more is more reliable). Add follower, following and account-creation columns for better scores.</p>
        <div class="table-wrap" id="botTable" style="max-height:560px"></div></div>
      <div class="card"><h3>Coordinated posting</h3><p class="small muted">Identical text (ignoring links, punctuation and case) posted by several accounts within the time window.</p><div class="table-wrap" id="coordTable" style="max-height:480px"></div></div>
      <p class="disclaimer">Heuristic signals only. Bot detection tools, including Botometer and BotOrNot-type classifiers, have documented false positive rates; organisations, news outlets and very active humans often score high. Check flagged accounts by hand (profile, history, reverse image search) before calling any account inauthentic.</p>`;
    chart("botHist", { type: "bar", data: { labels: hist.map((_, i) => `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`), datasets: [{ label: "Accounts", data: hist, backgroundColor: hist.map((_, i) => i / 10 >= thr ? "#c0392b" : "#1a5fb4") }] }, options: { plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: "Automation score" } } } } });
    const fb = (v) => v == null ? '<span class="muted">–</span>' : `<span class="bar ${v > .6 ? "risk" : ""}" style="width:44px;display:inline-block" title="${v.toFixed(2)}"><i style="width:${v * 100}%"></i></span>`;
    const cols = [
      { key: "author", label: "Account" }, { key: "platform", label: "Platform" }, { key: "posts", label: "Posts", num: true },
      { key: "score", label: "Score", num: true, render: r => `<span class="status-pill ${r.score >= thr ? "red" : r.score >= thr * .75 ? "amber" : "green"}">${r.score.toFixed(2)}</span>`, csv: r => r.score.toFixed(3) },
      { key: "coverage", label: "Coverage", num: true, render: r => `${r.coverage}/9` },
      ...AN.botFeatures.map(f => ({ key: f.id, label: f.label.split(" ")[0] + (f.label.split(" ")[1] ? " " + f.label.split(" ")[1] : ""), render: r => fb(r.features[f.id]), sort: r => r.features[f.id] ?? -1, csv: r => r.features[f.id] != null ? r.features[f.id].toFixed(3) : "" })),
      { key: "rate", label: "Posts/day", num: true, render: r => r.features._rate != null ? r.features._rate.toFixed(1) : "–", sort: r => r.features._rate || 0, csv: r => r.features._rate },
    ];
    table($("#botTable"), res.accounts, cols, { sortKey: "score" });
    $("#expBots").onclick = () => download("authenticity_scores.csv", toCSV(res.accounts, cols));
    table($("#coordTable"), res.clusters, [
      { key: "accounts", label: "Accounts", num: true, render: r => r.accounts.length, sort: r => r.accounts.length },
      { key: "start", label: "Window", render: r => `${fmtD(r.start)} → ${fmtD(r.end).slice(11)}` },
      { key: "platforms", label: "Platforms", render: r => esc(r.platforms.join(", ")) },
      { key: "text", label: "Text", render: r => `<div class="clip">${esc(r.text)}</div>` },
      { key: "who", label: "Who", render: r => `<div class="clip small">${esc(r.accounts.join(", "))}</div>` },
    ], { sortKey: "accounts" });
  };

  // =====================================================================
  // 4d. SPREAD
  // =====================================================================
  $("#spreadQuery").value = st.spreadQuery || "";
  $("#spreadQuery").onchange = e => { st.spreadQuery = e.target.value; STORE.save(); };
  $("#spreadQuery").onkeydown = e => { if (e.key === "Enter") $("#runSpread").click(); };
  $("#runSpread").onclick = () => {
    if (!needData()) return;
    const q = $("#spreadQuery").value.trim(); if (!q) return toast("Enter something to track");
    st.spreadQuery = q; STORE.save();
    const mode = /^https?:\/\//i.test(q) && $("#spreadMode").value === "contains" ? "url" : $("#spreadMode").value;
    $("#spreadMode").value = mode;
    const res = AN.spread(st.rows, q, mode, $("#spreadGran").value);
    if (!res.hits.length) { $("#spreadResults").innerHTML = `<div class="card"><p>No posts match “${esc(q)}”. Try “Contains” or a shorter phrase.</p></div>`; return; }
    const span = res.dated.length > 1 ? (res.dated[res.dated.length - 1].date - res.dated[0].date) / 3600000 : 0;
    $("#spreadResults").innerHTML = `
      <div class="card"><div class="kpis">
        <div class="kpi"><div class="v">${fmtN(res.hits.length)}</div><div class="k">Matching posts</div></div>
        <div class="kpi"><div class="v">${fmtN(res.accounts)}</div><div class="k">Accounts</div></div>
        <div class="kpi"><div class="v">${fmtN(res.platforms.length)}</div><div class="k">Platforms</div></div>
        <div class="kpi"><div class="v">${fmtN(res.engagement)}</div><div class="k">Engagement (likes + shares + replies)</div></div>
        ${res.views ? `<div class="kpi"><div class="v">${fmtN(res.views)}</div><div class="k">Views</div></div>` : ""}
        <div class="kpi"><div class="v">${span < 48 ? span.toFixed(1) + " h" : (span / 24).toFixed(1) + " d"}</div><div class="k">First to last post</div></div>
        ${res.half && res.t0 ? `<div class="kpi"><div class="v">${((res.half - res.t0) / 3600000).toFixed(1)} h</div><div class="k">Time to 50% of posts</div></div>` : ""}
      </div>
      <div class="row"><label class="check small"><input type="checkbox" id="spreadCum" checked> Cumulative</label></div>
      <div class="chartbox"><canvas id="spreadChart"></canvas></div></div>
      ${res.platforms.length > 1 ? `<div class="card"><h3>Cross-platform path</h3><p class="small muted">The order in which the item reached each platform, and the lag after its first appearance.</p><div class="table-wrap" id="spreadPath"></div></div>` : ""}
      <div class="grid2">
        <div class="card"><h3>Top amplifiers</h3><div class="table-wrap" id="spreadAmp" style="max-height:440px"></div></div>
        <div class="card"><div class="row between"><h3>Posts</h3><button class="btn ghost sm" id="expSpread">Export</button></div><div class="table-wrap" id="spreadPosts" style="max-height:440px"></div></div>
      </div>`;
    const draw = () => {
      const cum = $("#spreadCum").checked;
      chart("spreadChart", { type: "line", data: { labels: res.keys, datasets: res.platforms.map((p, i) => { let acc = 0; return { label: p, data: res.keys.map(k => cum ? (acc += res.series[p][k]) : res.series[p][k]), borderColor: PALETTE[i % PALETTE.length], backgroundColor: PALETTE[i % PALETTE.length] + "33", fill: false, tension: .2, pointRadius: 2, stepped: cum ? "before" : false }; }) }, options: { scales: { y: { beginAtZero: true, title: { display: true, text: cum ? "Cumulative posts" : "Posts" } } } } });
    };
    draw(); $("#spreadCum").onchange = draw;
    if (res.platforms.length > 1) table($("#spreadPath"), res.firstSeen, [
      { key: "platform", label: "Platform" }, { key: "first", label: "First seen", render: r => fmtD(r.first) },
      { key: "lagHours", label: "Lag", num: true, render: r => r.lagHours == null ? "–" : r.lagHours === 0 ? "origin" : `+${r.lagHours < 48 ? r.lagHours.toFixed(1) + " h" : (r.lagHours / 24).toFixed(1) + " d"}` },
      { key: "firstAuthor", label: "First poster", render: r => safeUrl(r.firstUrl) ? `<a href="${esc(r.firstUrl)}" target="_blank" rel="noopener">${esc(r.firstAuthor)}</a>` : esc(r.firstAuthor) },
      { key: "posts", label: "Posts", num: true }, { key: "accounts", label: "Accounts", num: true },
    ], { sortKey: "first", dir: 1 });
    const flagged = st.botResults ? new Set(st.botResults.accounts.filter(a => a.score >= st.botResults.threshold).map(a => a.author)) : null;
    table($("#spreadAmp"), res.amplifiers, [
      { key: "author", label: "Account", render: r => esc(r.author) + (flagged && flagged.has(r.author) ? ' <span class="tag bad">flagged</span>' : "") },
      { key: "platform", label: "Platform" }, { key: "posts", label: "Posts", num: true }, { key: "engagement", label: "Engagement", num: true, render: r => fmtN(r.engagement) },
      { key: "first", label: "First post", render: r => fmtD(r.first), sort: r => r.first || 0 },
    ], { sortKey: "posts" });
    const pc = [{ key: "date", label: "Date", render: r => fmtD(r.date), sort: r => r.date || 0, csv: r => r.date ? new Date(r.date).toISOString() : "" }, { key: "platform", label: "Platform" }, { key: "author", label: "Account" }, { key: "text", label: "Text", render: r => `<div class="clip">${esc(r.text)}</div>` }, { key: "url", label: "", render: r => safeUrl(r.url) ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">↗</a>` : "" }];
    table($("#spreadPosts"), res.hits, pc, { sortKey: "date", dir: 1 });
    $("#expSpread").onclick = () => download("spread_posts.csv", toCSV(res.hits, pc));
  };

  // =====================================================================
  // 4e. RISK
  // =====================================================================
  const defaultIndicators = () => [
    { name: "Lexicon share rising (e.g. hate speech)", metric: "hate_share", rule: "change", baseline: 4, amber: 25, red: 50 },
    { name: "Lexicon share level", metric: "hate_share", rule: "above", baseline: 4, amber: 5, red: 10 },
    { name: "Lexicon matches trending up", metric: "hate_count", rule: "trend", baseline: 4, amber: 10, red: 25 },
    { name: "Inauthentic amplification", metric: "bot_share", rule: "above", baseline: 4, amber: 10, red: 20 },
  ];
  if (!st.indicators) st.indicators = defaultIndicators();
  const ruleHelp = { above: "Value above threshold (% metrics in percent)", change: "% change vs average of previous N periods", trend: "Slope over last N periods, % of mean per period" };
  function renderIndicators() {
    $("#indicatorList").innerHTML = `<div class="indicator small muted" style="border:0;padding-bottom:0"><span>Name</span><span>Metric</span><span>Rule</span><span>Amber ≥</span><span>Red ≥</span><span></span></div>` + st.indicators.map((ind, i) => `<div class="indicator">
      <input type="text" data-i="${i}" data-f="name" value="${esc(ind.name)}">
      <select data-i="${i}" data-f="metric">${Object.entries(AN.riskMetrics).map(([k, m]) => `<option value="${k}" ${ind.metric === k ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select>
      <div class="row"><select data-i="${i}" data-f="rule" title="${esc(ruleHelp[ind.rule])}">${Object.entries({ above: "Above threshold", change: "Change vs baseline", trend: "Rising trend" }).map(([k, l]) => `<option value="${k}" ${ind.rule === k ? "selected" : ""}>${l}</option>`).join("")}</select>${ind.rule !== "above" ? `<input type="number" data-i="${i}" data-f="baseline" value="${ind.baseline}" min="1" style="width:52px" title="N periods">` : ""}</div>
      <input type="number" data-i="${i}" data-f="amber" value="${ind.amber}" step="any">
      <input type="number" data-i="${i}" data-f="red" value="${ind.red}" step="any">
      <button class="iconbtn" data-del="${i}">×</button></div>`).join("") +
      `<p class="small muted">Above threshold: the value itself, with % metrics in percent (10 = 10%). Change vs baseline: % change against the average of the previous N periods. Rising trend: slope over the last N periods as a % of the mean per period. Bot share needs the Authenticity tab to be run; spread count uses the query in the Spread tab.</p>`;
    $$("#indicatorList [data-f]").forEach(el => el.onchange = () => { const ind = st.indicators[+el.dataset.i]; ind[el.dataset.f] = el.type === "number" ? +el.value : el.value; STORE.save(); if (el.dataset.f === "rule") renderIndicators(); });
    $$("#indicatorList [data-del]").forEach(b => b.onclick = () => { st.indicators.splice(+b.dataset.del, 1); STORE.save(); renderIndicators(); });
  }
  $("#addIndicator").onclick = () => { st.indicators.push({ name: "New indicator", metric: "volume", rule: "change", baseline: 4, amber: 50, red: 100 }); STORE.save(); renderIndicators(); };

  $("#runRisk").onclick = () => {
    if (!needData()) return;
    const gran = $("#riskGran").value;
    const lex = AN.compileLexicon(st.lexicon || $("#lexicon").value, $("#hateWholeWord").checked);
    const flagged = st.botResults ? new Set(st.botResults.accounts.filter(a => a.score >= st.botResults.threshold).map(a => a.author)) : null;
    const spreadMatch = st.spreadQuery ? AN.makeMatcher(st.spreadQuery, $("#spreadMode").value) : null;
    const ctx = { lex, flagged, spreadMatch };
    const results = st.indicators.map(ind => {
      const missing = (ind.metric.startsWith("hate") && !lex.length) ? "Add a lexicon in the Rhetoric tab." : (ind.metric === "bot_share" && !flagged) ? "Run the Authenticity tab first." : (ind.metric === "spread_count" && !spreadMatch) ? "Set a query in the Spread tab first." : null;
      if (missing) return { ind, missing };
      const ev = AN.evaluate(AN.metricSeries(st.rows, ind.metric, gran, ctx), ind);
      return { ind, ev, last: ev[ev.length - 1] };
    });
    const order = { red: 3, amber: 2, green: 1, na: 0 };
    const worst = results.reduce((w, r) => r.last && order[r.last.status] > order[w] ? r.last.status : w, "na");
    const label = { red: "High risk", amber: "Elevated", green: "Normal", na: "Not enough data" };
    $("#riskResults").innerHTML = `<div class="card"><div class="row between wrap"><h3>Overall status, latest period</h3><span class="status-pill ${worst}" style="font-size:1rem;padding:4px 14px">${label[worst]}</span></div>
      <div class="kpis">${results.map(r => `<div class="kpi ${r.last ? r.last.status : ""}"><div class="v" style="font-size:1.1rem">${r.missing ? "–" : label[r.last.status]}</div><div class="k">${esc(r.ind.name)}</div></div>`).join("")}</div>
      <p class="small muted">The latest period may be incomplete if collection ended mid-${gran}.</p></div>` +
      results.map((r, i) => {
        if (r.missing) return `<div class="card"><h3>${esc(r.ind.name)}</h3><p class="muted">${esc(r.missing)}</p></div>`;
        const m = AN.riskMetrics[r.ind.metric];
        const meas = r.last.measure;
        const measTxt = meas == null ? "not enough history" : r.ind.rule === "above" ? m.fmt(r.last.value) : `${meas === Infinity ? "new (baseline 0)" : (meas >= 0 ? "+" : "") + meas.toFixed(1) + "%"}`;
        const history = r.ev.filter(p => p.status !== "na");
        const counts = { red: history.filter(p => p.status === "red").length, amber: history.filter(p => p.status === "amber").length };
        return `<div class="card"><div class="row between wrap"><h3>${esc(r.ind.name)}</h3><span class="status-pill ${r.last.status}">${label[r.last.status]}</span></div>
          <p class="small">${esc(m.label)} · ${esc(ruleHelp[r.ind.rule])}${r.ind.rule !== "above" ? ` (N = ${r.ind.baseline})` : ""}. Latest ${esc(r.last.key)}: value <b>${m.fmt(r.last.value)}</b>, measure <b>${esc(measTxt)}</b> (amber ≥ ${r.ind.amber}, red ≥ ${r.ind.red}). Earlier periods: ${counts.red} red, ${counts.amber} amber.</p>
          <div class="chartbox" style="height:240px"><canvas id="riskChart${i}"></canvas></div></div>`;
      }).join("");
    const col = { red: "#c0392b", amber: "#d4a017", green: "#2a9d8f", na: "#7f8c8d" };
    results.forEach((r, i) => {
      if (r.missing) return;
      const m = AN.riskMetrics[r.ind.metric];
      const ys = r.ev.map(p => m.pct ? +(p.value * 100).toFixed(2) : +p.value.toFixed(2));
      const ds = [{ type: "line", label: m.label, data: ys, borderColor: "#1a5fb4", pointBackgroundColor: r.ev.map(p => col[p.status]), pointBorderColor: r.ev.map(p => col[p.status]), pointRadius: 5, tension: .2 }];
      if (r.ind.rule === "above") {
        ds.push({ type: "line", label: "Amber", data: ys.map(() => r.ind.amber), borderColor: col.amber, borderDash: [6, 4], pointRadius: 0 });
        ds.push({ type: "line", label: "Red", data: ys.map(() => r.ind.red), borderColor: col.red, borderDash: [6, 4], pointRadius: 0 });
      } else if (r.ind.rule === "change") {
        ds.push({ type: "line", label: "Baseline", data: r.ev.map(p => p.baseline == null ? null : m.pct ? +(p.baseline * 100).toFixed(2) : +p.baseline.toFixed(2)), borderColor: "#7f8c8d", borderDash: [4, 4], pointRadius: 0 });
        ds.push({ type: "line", label: "Red line", data: r.ev.map(p => p.baseline == null ? null : (m.pct ? p.baseline * 100 : p.baseline) * (1 + r.ind.red / 100)), borderColor: col.red, borderDash: [6, 4], pointRadius: 0 });
      }
      chart("riskChart" + i, { data: { labels: r.ev.map(p => p.key), datasets: ds }, options: { plugins: { tooltip: { callbacks: { afterBody: items => { const p = r.ev[items[0].dataIndex]; return p.measure == null ? "" : `Status: ${p.status}${r.ind.rule !== "above" ? ` (${p.measure === Infinity ? "new" : p.measure.toFixed(1) + "%"})` : ""}`; } } } }, scales: { y: { beginAtZero: true } } } });
    });
  };

  // ---------- analysis options (saved with the project) ----------
  const UI_FIELDS = ["hateGranularity", "hateWeighted", "hateWholeWord", "hateMinPosts", "botThreshold", "coordWindow", "coordMin", "spreadMode", "spreadGran", "riskGran"];
  function collectUI() {
    st.ui = st.ui || {};
    UI_FIELDS.forEach(id => { const el = document.getElementById(id); if (el) st.ui[id] = el.type === "checkbox" ? el.checked : el.value; });
  }
  function applyUI() {
    UI_FIELDS.forEach(id => { const el = document.getElementById(id); const v = (st.ui || {})[id]; if (el && v != null) { if (el.type === "checkbox") el.checked = !!v; else el.value = v; } });
  }
  UI_FIELDS.forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("change", () => { collectUI(); STORE.save(); }); });

  // Re-render every tab from state, then rerun the analyses the state has inputs for.
  function refreshAll(runAnalyses) {
    $("#caseFocus").value = st.caseFocus || "";
    $("#lexicon").value = st.lexicon || "";
    $("#spreadQuery").value = st.spreadQuery || "";
    $("#rhetoricFocus").value = st.rhetoricFocus || "";
    if (!st.indicators) st.indicators = defaultIndicators();
    if (!st.labels || !st.labels.length) st.labels = REF.defaultLabels.slice();
    st.criteria = st.criteria || []; st.actorScores = st.actorScores || {}; st.external = st.external || {};
    st.assessments = st.assessments || {}; st.selectedSources = st.selectedSources || []; st.extraPlatforms = st.extraPlatforms || []; st.countries = st.countries || [];
    renderBotWeights(); applyUI();
    ["#hateResults", "#authResults", "#spreadResults", "#riskResults", "#sourcesResults"].forEach(s => $(s).innerHTML = "");
    st.hateResult = null; st.botResults = null;
    renderCountries(); renderDataset(); renderCriteria(); renderLabels(); renderIndicators(); renderCollection();
    if (runAnalyses && st.rows.length) {
      if ((st.lexicon || "").trim()) $("#runHate").click();
      $("#runAuth").click();
      if ((st.spreadQuery || "").trim()) $("#runSpread").click();
      $("#runRisk").click();
      renderActors();
    }
  }

  // ---------- project import/export ----------
  $("#exportProject").onclick = () => {
    collectUI();
    const withData = st.rows.length ? confirm(`Include the dataset (${fmtN(st.rows.length)} posts) in the export?\n\nOK = yes, the file recreates the full analysis (needed for a demo)\nCancel = settings, lexicon, criteria, scores and LLM assessments only`) : false;
    download(withData ? "media-monitor-project-with-data.json" : "media-monitor-project.json", STORE.exportProject(withData), "application/json");
  };
  $("#importProject").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { STORE.importProject(await f.text()); refreshAll(true); toast("Project imported"); }
    catch (err) { toast("Invalid project file"); }
    e.target.value = "";
  };

  // ---------- demo mode ----------
  async function startDemo() {
    const banner = document.createElement("div");
    banner.className = "demo-banner";
    banner.innerHTML = `<span class="demo-line"><b>Demo</b> · loading…</span> <a href="./" class="btn sm">Exit demo</a>`;
    document.body.insertBefore(banner, document.body.firstChild);
    try {
      const res = await fetch("demo/project.json", { cache: "no-store" });
      if (!res.ok) throw new Error("not found");
      const proj = await res.json();
      STORE.loadDemo(proj);
      const short = proj.demoShort || "finished example analysis";
      banner.innerHTML = `<span class="demo-line"><b>Demo</b> · ${esc(short)} · changes are not saved</span>`
        + (proj.demoNote ? `<button class="btn ghost sm" id="demoInfo" title="About this demo">ⓘ About</button>` : "")
        + ` <a href="./" class="btn sm">Exit demo</a>`
        + (proj.demoNote ? `<div class="demo-note" hidden>${esc(proj.demoNote)}</div>` : "");
      const info = banner.querySelector("#demoInfo");
      if (info) info.onclick = () => { const n = banner.querySelector(".demo-note"); n.hidden = !n.hidden; };
      refreshAll(true);
      renderAnalysisPrompts();
    } catch (err) {
      console.error(err);
      banner.innerHTML = `<span>${err.message === "not found" ? "No demo project is published yet." : "The demo could not be loaded: " + esc(err.message)}</span> <a href="./" class="btn sm">Back</a>`;
    }
  }
  $("#newAnalysis").onclick = () => {
    if (STORE.isDemo()) { location.href = "./"; return; }
    if (!confirm("Start a new, empty analysis?\n\nThis clears the countries, assessments, lexicon, criteria, scores and data saved in this browser. Export the project first if you want to keep it. Your API key and settings stay.")) return;
    STORE.clearProject(); location.href = "./";
  };
  $("#openDemo").onclick = () => { location.href = "?demo#wishlist"; };

  // ---------- prompts tab ----------
  $("#promptList").innerHTML = (window.MM_PROMPTS || []).map((p, i) => `<li class="card"><div class="row between"><h3>${i + 1}. ${esc(p.title)}</h3><button class="btn ghost sm" data-copy="${i}">Copy</button></div><pre class="prompt">${esc(p.text)}</pre></li>`).join("");
  $$("#promptList [data-copy]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(window.MM_PROMPTS[+b.dataset.copy].text); toast("Prompt copied"); } catch (e) { toast("Copy failed"); } });

  // ---------- prompt design: analysis prompts ----------
  function renderAnalysisPrompts() {
    const box = $("#analysisPrompts");
    if (!window.LLM || !window.LLM.promptExamples) { box.innerHTML = `<p class="muted">Loading…</p>`; return; }
    const st = STORE.state, c = st.countries && st.countries[0];
    $("#promptCtx").textContent = c ? `(filled in with this project: ${c.name}${st.caseFocus ? ", " + st.caseFocus.split(":")[0] : ""})` : "(placeholders in {braces} are filled in when the tool runs)";
    box.innerHTML = window.LLM.promptExamples().map(p => `<details class="card prompt-card">
      <summary><b>${esc(p.title)}</b> <span class="tag">${esc(p.step)}</span> <span class="tag ${p.search === true ? "ok" : ""}">${p.search === true ? "web search" : "web search optional"}</span></summary>
      <h4>System prompt</h4><pre class="prompt">${esc(p.system)}</pre>
      <h4>User prompt</h4><pre class="prompt">${esc(p.prompt)}</pre>
    </details>`).join("") + `<details class="card prompt-card"><summary><b>Extra instruction for providers without web search</b> <span class="tag warn">OpenAI · Gemini · Mistral · DeepSeek · xAI</span></summary><pre class="prompt">${esc(window.LLM.noSearchNote || "")}</pre></details>`;
  }
  window.addEventListener("llm-ready", renderAnalysisPrompts);

  // ---------- presentation flow ----------
  document.addEventListener("click", e => {
    const g = e.target.closest("[data-goto]");
    if (g) { e.preventDefault(); showTab(g.dataset.goto); }
  });
  const order = $$("#steps button").map(b => ({ tab: b.dataset.tab, label: b.textContent }));
  order.forEach((o, i) => {
    const panel = document.getElementById("tab-" + o.tab);
    if (!panel) return;
    const nav = document.createElement("div");
    nav.className = "step-nav";
    const prev = order[i - 1], next = order[i + 1];
    nav.innerHTML = (prev ? `<button class="btn ghost" data-goto="${prev.tab}">← ${esc(prev.label)}</button>` : "<span></span>")
      + (next ? `<button class="btn primary" data-goto="${next.tab}">Next: ${esc(next.label)} →</button>` : "");
    panel.appendChild(nav);
  });

  // ---------- init ----------
  renderBotWeights(); applyUI();
  renderCountries(); renderDataset(); renderCriteria(); renderLabels();
  if (new URLSearchParams(location.search).has("demo")) { $("#openDemo").hidden = true; $("#newAnalysis").textContent = "＋ Start your own analysis"; startDemo(); }
  const h = location.hash.slice(1);
  if (h && document.getElementById("tab-" + h)) showTab(h);
  else if (STORE.isDemo() || new URLSearchParams(location.search).has("demo")) showTab("wishlist");
})();
