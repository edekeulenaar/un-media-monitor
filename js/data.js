/* Static reference data: countries, platforms, collection tools, criteria presets. */
window.REF = (function () {
  const raw = "AF|Afghanistan;AL|Albania;DZ|Algeria;AD|Andorra;AO|Angola;AG|Antigua and Barbuda;AR|Argentina;AM|Armenia;AU|Australia;AT|Austria;AZ|Azerbaijan;BS|Bahamas;BH|Bahrain;BD|Bangladesh;BB|Barbados;BY|Belarus;BE|Belgium;BZ|Belize;BJ|Benin;BT|Bhutan;BO|Bolivia;BA|Bosnia and Herzegovina;BW|Botswana;BR|Brazil;BN|Brunei;BG|Bulgaria;BF|Burkina Faso;BI|Burundi;CV|Cabo Verde;KH|Cambodia;CM|Cameroon;CA|Canada;CF|Central African Republic;TD|Chad;CL|Chile;CN|China;CO|Colombia;KM|Comoros;CG|Congo;CD|Democratic Republic of the Congo;CR|Costa Rica;CI|Côte d'Ivoire;HR|Croatia;CU|Cuba;CY|Cyprus;CZ|Czechia;DK|Denmark;DJ|Djibouti;DM|Dominica;DO|Dominican Republic;EC|Ecuador;EG|Egypt;SV|El Salvador;GQ|Equatorial Guinea;ER|Eritrea;EE|Estonia;SZ|Eswatini;ET|Ethiopia;FJ|Fiji;FI|Finland;FR|France;GA|Gabon;GM|Gambia;GE|Georgia;DE|Germany;GH|Ghana;GR|Greece;GD|Grenada;GT|Guatemala;GN|Guinea;GW|Guinea-Bissau;GY|Guyana;HT|Haiti;HN|Honduras;HU|Hungary;IS|Iceland;IN|India;ID|Indonesia;IR|Iran;IQ|Iraq;IE|Ireland;IL|Israel;IT|Italy;JM|Jamaica;JP|Japan;JO|Jordan;KZ|Kazakhstan;KE|Kenya;KI|Kiribati;KP|North Korea;KR|South Korea;XK|Kosovo;KW|Kuwait;KG|Kyrgyzstan;LA|Laos;LV|Latvia;LB|Lebanon;LS|Lesotho;LR|Liberia;LY|Libya;LI|Liechtenstein;LT|Lithuania;LU|Luxembourg;MG|Madagascar;MW|Malawi;MY|Malaysia;MV|Maldives;ML|Mali;MT|Malta;MH|Marshall Islands;MR|Mauritania;MU|Mauritius;MX|Mexico;FM|Micronesia;MD|Moldova;MC|Monaco;MN|Mongolia;ME|Montenegro;MA|Morocco;MZ|Mozambique;MM|Myanmar;NA|Namibia;NR|Nauru;NP|Nepal;NL|Netherlands;NZ|New Zealand;NI|Nicaragua;NE|Niger;NG|Nigeria;MK|North Macedonia;NO|Norway;OM|Oman;PK|Pakistan;PW|Palau;PS|Palestine;PA|Panama;PG|Papua New Guinea;PY|Paraguay;PE|Peru;PH|Philippines;PL|Poland;PT|Portugal;QA|Qatar;RO|Romania;RU|Russia;RW|Rwanda;KN|Saint Kitts and Nevis;LC|Saint Lucia;VC|Saint Vincent and the Grenadines;WS|Samoa;SM|San Marino;ST|Sao Tome and Principe;SA|Saudi Arabia;SN|Senegal;RS|Serbia;SC|Seychelles;SL|Sierra Leone;SG|Singapore;SK|Slovakia;SI|Slovenia;SB|Solomon Islands;SO|Somalia;ZA|South Africa;SS|South Sudan;ES|Spain;LK|Sri Lanka;SD|Sudan;SR|Suriname;SE|Sweden;CH|Switzerland;SY|Syria;TW|Taiwan;TJ|Tajikistan;TZ|Tanzania;TH|Thailand;TL|Timor-Leste;TG|Togo;TO|Tonga;TT|Trinidad and Tobago;TN|Tunisia;TR|Türkiye;TM|Turkmenistan;TV|Tuvalu;UG|Uganda;UA|Ukraine;AE|United Arab Emirates;GB|United Kingdom;US|United States;UY|Uruguay;UZ|Uzbekistan;VU|Vanuatu;VE|Venezuela;VN|Vietnam;YE|Yemen;ZM|Zambia;ZW|Zimbabwe";
  const countries = raw.split(";").map(s => { const [code, name] = s.split("|"); return { code, name }; });

  const slug = n => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const semrushCode = c => ({ GB: "uk" }[c] || c.toLowerCase());
  const statcounterSlug = { US: "united-states-of-america", GB: "united-kingdom", KR: "south-korea", CD: "democratic-republic-of-the-congo", CI: "cote-d-ivoire", TR: "turkey" };

  function countryLinks(c) {
    const year = new Date().getFullYear();
    return [
      { name: "Semrush · trending websites", url: `https://www.semrush.com/trending-websites/${semrushCode(c.code)}/all`, desc: "Most-visited websites (news, social, messaging) in this country" },
      { name: "Semrush · news & media", url: `https://www.semrush.com/trending-websites/${semrushCode(c.code)}/news-and-media`, desc: "Top news and media websites" },
      { name: `DataReportal · Digital ${year}`, url: `https://datareportal.com/reports/digital-${year}-${slug(c.name)}`, desc: "Users per platform and share of population (the previous year's report applies if the current one is not yet published)" },
      { name: "StatCounter · social media share", url: `https://gs.statcounter.com/social-media-stats/all/${statcounterSlug[c.code] || slug(c.name)}`, desc: "Share of referral traffic per platform, by month" },
      { name: "Telemetrio · Telegram rankings", url: `https://telemetr.io/en/channels?country=${c.code.toLowerCase()}`, desc: "Top Telegram channels by country" },
      { name: "Freedom on the Net", url: `https://freedomhouse.org/country/${slug(c.name)}/freedom-net/${year - 1}`, desc: "Platform blocking, VPN use, internet shutdowns" },
    ];
  }

  // Collection tools from https://edekeulenaar.github.io/eanalytics-2026/resources/cheat-sheet.html
  const tools = {
    zeeschuimer: { name: "Zeeschuimer", url: "https://github.com/digitalmethodsinitiative/zeeschuimer", cost: "Free", skill: "No coding", how: "Firefox add-on: captures what loads on screen while you browse while logged in; exports NDJSON (import into 4CAT or upload here).", fields: { X: "post ID/link, text, date, language, author handle & name, followers, likes, reposts, replies, quotes, views, reply-to, hashtags, links, media", TikTok: "caption, author, followers, date, plays, likes, shares, comments, music, hashtags" } },
    schuifmaat: { name: "Schuifmaat", url: "https://github.com/digitalmethodsinitiative/schuifmaat", cost: "Free", skill: "No coding", how: "Auto-scrolls X search results so Zeeschuimer captures more. No export of its own; use with Zeeschuimer." },
    foxscroller: { name: "FoxScroller", url: "https://addons.mozilla.org/en-US/firefox/addon/foxscroller/", cost: "Free", skill: "No coding", how: "Auto-scroll for platforms other than X, to use alongside Zeeschuimer." },
    fourcat: { name: "4CAT", url: "https://github.com/digitalmethodsinitiative/4cat", cost: "Free, open source", skill: "Technical (Docker) or server access", how: "Collects Telegram channels; imports Zeeschuimer files; built-in processors (word frequencies, networks, timelines).", fields: { Telegram: "message ID, channel, author, text, date, views, forwards, replies, reactions" } },
    mcl: { name: "Meta Content Library", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/meta-content-library", cost: "Approved researchers only; API via SOMAR has fees", skill: "Technical", how: "Public posts from Facebook, Instagram and Threads. Requires an application.", fields: { all: "text, date, author page/profile, engagement counts" } },
    openmeasures: { name: "Open Measures", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/open-measures", cost: "Free (data ≥ 6 months old) / paid Pro", skill: "No coding", how: "Track a narrative across fringe platforms (4chan, BitChute, Bluesky, Gab, Gettr, Rumble, Telegram, Truth Social, VK…).", fields: { all: "post text, date, platform, author/channel" } },
    xsearch: { name: "X Advanced Search", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/twitter-advanced-search", cost: "Free with account", skill: "No coding", how: "Design and test queries (lang:, since:/until:, min_faves:, -filter:links) before collecting. On-screen only, no export." },
    whopostedwhat: { name: "Who Posted What", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/who-posted-what", cost: "Free", skill: "Some skill", how: "Find Facebook posts around an event by keyword and date. On-screen, no export." },
    instaloader: { name: "Instaloader", url: "https://instaloader.github.io", cost: "Free", skill: "Technical (Python)", how: "Archive public Instagram accounts.", fields: { Instagram: "pictures/videos, caption, date, likes, comments, location, owner" } },
    tiktokhashtag: { name: "TikTok hashtag analysis (Bellingcat)", url: "https://github.com/bellingcat/tiktok-hashtag-analysis", cost: "Free", skill: "Technical (Python)", how: "Track TikTok hashtags over weeks.", fields: { TikTok: "author, date, description, plays, likes, shares, comments" } },
    telemetry: { name: "Telemetry", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/telemetry", cost: "15 free searches/day", skill: "No coding", how: "Find which Telegram channels discuss a case.", fields: { Telegram: "message text, date, channel, views, engagement, mentioned channels" } },
    tgstat: { name: "TGStat", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/tgstat", cost: "tbc", skill: "No coding", how: "Size up channels: subscribers, reach, views, shares, mentions, citation index. Russia-based: use a research account." },
    telemetrio: { name: "Telemetrio", url: "https://bellingcat.gitbook.io/toolkit/more/all-tools/telemetrio", cost: "tbc", skill: "No coding", how: "Telegram channel rankings by country and category." },
    ytdt: { name: "YouTube Data Tools", url: "https://www.digitalmethods.net/Dmi/ToolYouTubeDataTools", cost: "Free", skill: "No coding", how: "Collect videos, comments under key videos and channel networks.", fields: { YouTube: "videos: title, channel, date, views, likes, comments, duration, tags; comments: author, text, date, likes, replies" } },
    discordexporter: { name: "DiscordChatExporter", url: "https://github.com/Tyrrrz/DiscordChatExporter", cost: "Free", skill: "Some skill / technical", how: "Archive a public Discord server you have joined. Exports HTML, CSV, JSON or TXT.", fields: { Discord: "messages, usernames, timestamps, images, attachments" } },
    zoekplaatje: { name: "Zoekplaatje", url: "https://github.com/digitalmethodsinitiative/zoekplaatje", cost: "Free", skill: "No coding", how: "Compare search engine results for the same query across languages; CSV export.", fields: { Search: "rank, title, link, snippet, search engine, query" } },
  };

  // Platform → tools (keys in `tools`) + aliases used to match LLM source names
  const platforms = [
    { id: "X", aliases: ["x", "twitter", "x (twitter)", "x/twitter"], tools: ["zeeschuimer", "schuifmaat", "xsearch"] },
    { id: "Facebook", aliases: ["facebook", "fb", "meta"], tools: ["mcl", "whopostedwhat"] },
    { id: "Instagram", aliases: ["instagram", "ig"], tools: ["zeeschuimer", "foxscroller", "instaloader", "mcl"] },
    { id: "Threads", aliases: ["threads"], tools: ["zeeschuimer", "foxscroller", "mcl"] },
    { id: "TikTok", aliases: ["tiktok", "tik tok"], tools: ["zeeschuimer", "foxscroller", "tiktokhashtag"] },
    { id: "Telegram", aliases: ["telegram"], tools: ["telemetry", "tgstat", "telemetrio", "fourcat", "openmeasures"] },
    { id: "YouTube", aliases: ["youtube", "yt"], tools: ["ytdt"] },
    { id: "Discord", aliases: ["discord"], tools: ["discordexporter"] },
    { id: "Truth Social", aliases: ["truth social", "truthsocial"], tools: ["zeeschuimer", "openmeasures"] },
    { id: "Gab", aliases: ["gab"], tools: ["zeeschuimer", "openmeasures"] },
    { id: "Bluesky", aliases: ["bluesky", "bsky"], tools: ["openmeasures"] },
    { id: "Gettr", aliases: ["gettr"], tools: ["openmeasures"] },
    { id: "Rumble", aliases: ["rumble"], tools: ["openmeasures"] },
    { id: "BitChute", aliases: ["bitchute"], tools: ["openmeasures"] },
    { id: "4chan", aliases: ["4chan"], tools: ["openmeasures"] },
    { id: "VK", aliases: ["vk", "vkontakte"], tools: ["openmeasures"] },
    { id: "Weibo", aliases: ["weibo", "sina weibo"], tools: ["zeeschuimer", "foxscroller"] },
    { id: "Douyin", aliases: ["douyin"], tools: ["zeeschuimer", "foxscroller"] },
    { id: "RedNote", aliases: ["rednote", "xiaohongshu", "little red book"], tools: ["zeeschuimer", "foxscroller"] },
    { id: "Pinterest", aliases: ["pinterest"], tools: ["zeeschuimer", "foxscroller"] },
    { id: "9gag", aliases: ["9gag"], tools: ["zeeschuimer"] },
    { id: "Imgur", aliases: ["imgur"], tools: ["zeeschuimer"] },
    { id: "Search engines", aliases: ["google", "google search", "bing", "yandex", "baidu", "search"], tools: ["zoekplaatje"] },
    { id: "WhatsApp", aliases: ["whatsapp"], tools: [], gap: "No tool in the directory: WhatsApp is end-to-end encrypted and mostly private. Options: public channels viewed manually, tiplines, or partnerships with fact-checkers. Do not join private groups without an ethics review." },
    { id: "Signal", aliases: ["signal"], tools: [], gap: "No tool in the directory: private, encrypted messaging. Rely on secondary sources and partners." },
    { id: "Viber", aliases: ["viber"], tools: [], gap: "No tool in the directory: mostly private messaging. Public communities can only be monitored manually." },
    { id: "LinkedIn", aliases: ["linkedin"], tools: [], gap: "No tool in the directory. Manual collection only; platform terms restrict scraping." },
    { id: "Snapchat", aliases: ["snapchat"], tools: [], gap: "No tool in the directory. Content is ephemeral; consider Snap Map manually." },
    { id: "News websites", aliases: ["news", "newspaper", "website", "online news", "news site", "news website", "tv", "television", "radio", "broadcast", "print"], tools: ["zoekplaatje"], gap: "The directory has no news-scraping tool. Collect by hand (site search, RSS feeds) or use a media database your office licenses. Zoekplaatje shows which outlets rank for a query." },
  ];

  // Picks the platform whose name appears first in the source name ("TikTok / Instagram" → TikTok).
  function matchPlatform(name, type) {
    const n = (name || "").toLowerCase().trim();
    const tokens = n.split(/[\s/,()]+/).filter(Boolean);
    let best = null, bestPos = Infinity;
    for (const p of platforms) {
      for (const a of p.aliases) {
        let pos = -1;
        if (n === a || n.startsWith(a + " ")) pos = 0;
        else if (a.includes(" ")) pos = n.indexOf(a);
        else { const i = tokens.indexOf(a); if (i >= 0) pos = n.indexOf(a); }
        if (pos >= 0 && pos < bestPos) { best = p; bestPos = pos; }
      }
    }
    if (best) return best;
    const t = (type || "").toLowerCase();
    if (/news|tv|radio|broadcast|print|website|outlet/.test(t)) return platforms.find(p => p.id === "News websites");
    return null;
  }

  const criteriaPresets = {
    charter: [
      { name: "Maintains peace and security", ref: "UN Charter Art. 1(1)", desc: "Rejects incitement to violence and supports de-escalation and conflict prevention.", weight: 1.5 },
      { name: "Peaceful settlement of disputes", ref: "UN Charter Art. 2(3), Ch. VI", desc: "Favours negotiation, mediation and legal channels over force or threats.", weight: 1 },
      { name: "Refrains from threat or use of force", ref: "UN Charter Art. 2(4)", desc: "Does not threaten or call for force against others' territorial integrity or political independence.", weight: 1.5 },
      { name: "Respects human rights & fundamental freedoms", ref: "UN Charter Art. 1(3), 55", desc: "Respects human rights for all without distinction as to race, sex, language or religion.", weight: 1.5 },
      { name: "Equal rights & self-determination", ref: "UN Charter Art. 1(2)", desc: "Respects equal rights and self-determination of peoples.", weight: 1 },
      { name: "International cooperation", ref: "UN Charter Art. 1(3), 2(5)", desc: "Engages constructively with international and multilateral bodies.", weight: 0.5 },
    ],
    values: [
      { name: "Inclusion", ref: "UN Values & Behaviours", desc: "Treats all groups with respect; avoids discriminatory or exclusionary language.", weight: 1 },
      { name: "Integrity", ref: "UN Values & Behaviours", desc: "Honest and transparent; does not spread disinformation knowingly.", weight: 1 },
      { name: "Humility", ref: "UN Values & Behaviours", desc: "Acknowledges limits and mistakes; open to other views.", weight: 0.5 },
      { name: "Humanity", ref: "UN Values & Behaviours", desc: "Shows compassion and concern for the welfare of affected people.", weight: 1 },
    ],
  };

  const defaultLabels = [
    { name: "Aligned", min: 0.75, color: "green" },
    { name: "Mixed / other", min: -0.75, color: "amber" },
    { name: "Suspect", min: -2, color: "red" },
  ];

  return { countries, countryLinks, tools, platforms, matchPlatform, criteriaPresets, defaultLabels };
})();
