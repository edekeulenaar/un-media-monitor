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
    criteria: [],
    labels: REF.defaultLabels.slice(),
    actorScores: {},        // author -> {scores:{critIdx:n}, notes, llm:{...}, override}
    external: {},           // author(lower) -> {col:val}
    botWeights: null,
    botResults: null,
    spreadQuery: "",
    indicators: null,
  };

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage full or blocked */ } }
  function safeDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  const persisted = ["countries", "caseFocus", "assessments", "selectedSources", "extraPlatforms", "lexicon", "criteria", "labels", "actorScores", "botWeights", "spreadQuery", "indicators"];

  function save() {
    const o = {};
    persisted.forEach(k => o[k] = state[k]);
    safeSet(KEY, JSON.stringify(o));
  }
  function load() {
    const s = safeGet(KEY);
    if (!s) return;
    try { Object.assign(state, JSON.parse(s)); } catch (e) {}
  }
  function exportProject() {
    const o = {};
    persisted.forEach(k => o[k] = state[k]);
    return JSON.stringify(o, null, 2);
  }
  function importProject(json) {
    const o = JSON.parse(json);
    persisted.forEach(k => { if (k in o) state[k] = o[k]; });
    save();
  }

  const settings = { apiKey: "", model: "claude-opus-5-5", maxSearches: 8, remember: true };
  function loadSettings() {
    const s = safeGet(SKEY);
    if (s) try { Object.assign(settings, JSON.parse(s)); } catch (e) {}
  }
  function saveSettings() {
    const copy = Object.assign({}, settings);
    if (!copy.remember) copy.apiKey = "";
    safeSet(SKEY, JSON.stringify(copy));
  }

  load(); loadSettings();
  return { state, save, exportProject, importProject, settings, saveSettings, safeDel };
})();
