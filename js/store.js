/* App state with localStorage persistence (config only; the dataset lives in memory + IndexedDB-free sessionless). */
window.STORE = (function () {
  const KEY = "mm.project.v1";
  const SKEY = "mm.settings.v1";

  const state = {
    countries: [],          // [{code,name}]
    caseFocus: "",
    assessments: {},        // code -> LLM result
    selectedSources: [],    // [{name, platform, country}]
    extraPlatforms: [],     // platform ids added manually
    rows: [],               // normalized dataset rows
    files: [],              // [{name, platform, count}]
    lexicon: "",
    rhetoricFocus: "",      // what the lexicon tracks (hate speech, disinformation, peace messaging…)
    criteria: [],
    labels: REF.defaultLabels.slice(),
    actorScores: {},        // author -> {scores:{critIdx:n}, notes, llm:{...}, override}
    external: {},           // author(lower) -> {col:val}
    botWeights: null,
    botResults: null,
    spreadQuery: "",
    indicators: null,
    ui: {},                 // analysis options (time units, thresholds, spread mode)
  };

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage full or blocked */ } }
  function safeDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  const persisted = ["countries", "caseFocus", "assessments", "selectedSources", "extraPlatforms", "lexicon", "rhetoricFocus", "criteria", "labels", "actorScores", "external", "botWeights", "spreadQuery", "indicators", "ui"];
  let demo = false;

  function save() {
    if (demo) return; // demo mode never overwrites the visitor's own saved project
    const o = {};
    persisted.forEach(k => o[k] = state[k]);
    safeSet(KEY, JSON.stringify(o));
  }
  function load() {
    const s = safeGet(KEY);
    if (!s) return;
    try { Object.assign(state, JSON.parse(s)); } catch (e) {}
  }
  // includeData adds the uploaded posts so the whole analysis can be rebuilt elsewhere
  function exportProject(includeData) {
    const o = { format: "media-monitor-project", version: 2, exported: new Date().toISOString() };
    persisted.forEach(k => o[k] = state[k]);
    if (includeData) { o.rows = state.rows.map(r => { const c = Object.assign({}, r); Object.keys(c).forEach(k => { if (k.startsWith("_") || c[k] === null || c[k] === "" || c[k] === false) delete c[k]; }); return c; }); o.files = state.files; }
    return JSON.stringify(o);
  }
  function applyProject(o) {
    persisted.forEach(k => { if (k in o) state[k] = o[k]; });
    if (Array.isArray(o.rows)) { state.rows = o.rows.map((r, i) => Object.assign({ id: i, text: "", author: "", platform: "", url: "", date: null }, r)); state.files = o.files || []; }
  }
  function importProject(json) {
    const o = JSON.parse(json);
    applyProject(o);
    save();
    return o;
  }
  function loadDemo(o) { demo = true; applyProject(o); }
  const isDemo = () => demo;
  function clearProject() { safeDel(KEY); }

  // LLM providers. Non-Anthropic providers go through the proxy's OpenAI-compatible route.
  const PROVIDERS = {
    anthropic: { label: "Anthropic (Claude)", models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"], keyHint: "sk-ant-…", keyUrl: "https://platform.claude.com/settings/keys", search: true },
    openai:    { label: "OpenAI (GPT)", models: ["gpt-5", "gpt-5-mini"], keyHint: "sk-…", keyUrl: "https://platform.openai.com/api-keys" },
    gemini:    { label: "Google (Gemini)", models: ["gemini-2.5-pro", "gemini-2.5-flash"], keyHint: "AIza…", keyUrl: "https://aistudio.google.com/apikey" },
    mistral:   { label: "Mistral", models: ["mistral-large-latest", "mistral-medium-latest"], keyHint: "", keyUrl: "https://console.mistral.ai/api-keys" },
    deepseek:  { label: "DeepSeek", models: ["deepseek-chat", "deepseek-reasoner"], keyHint: "sk-…", keyUrl: "https://platform.deepseek.com/api_keys" },
    xai:       { label: "xAI (Grok)", models: ["grok-4", "grok-3-mini"], keyHint: "xai-…", keyUrl: "https://console.x.ai/" },
  };
  const settings = { provider: "anthropic", keys: {}, models: {}, maxSearches: 8, remember: true };
  function loadSettings() {
    const s = safeGet(SKEY);
    if (s) try { Object.assign(settings, JSON.parse(s)); } catch (e) {}
    // older settings had a single Anthropic key and model
    if (settings.apiKey) { settings.keys.anthropic = settings.keys.anthropic || settings.apiKey; delete settings.apiKey; }
    if (settings.model) { settings.models.anthropic = settings.models.anthropic || settings.model; delete settings.model; }
    if (!PROVIDERS[settings.provider]) settings.provider = "anthropic";
  }
  function saveSettings() {
    const copy = JSON.parse(JSON.stringify(settings));
    if (!copy.remember) copy.keys = {};
    safeSet(SKEY, JSON.stringify(copy));
  }
  const provider = () => settings.provider;
  const modelFor = (p = settings.provider) => settings.models[p] || PROVIDERS[p].models[0];
  const keyFor = (p = settings.provider) => settings.keys[p] || "";

  load(); loadSettings();
  return { state, save, exportProject, importProject, loadDemo, isDemo, clearProject, settings, saveSettings, safeDel, PROVIDERS, provider, modelFor, keyFor };
})();
