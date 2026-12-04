/* The prompts used to build this site with Claude Code, in order. Shown in the "Prompts" tab. */
window.MM_PROMPTS = [
  {
    title: "Initial specification",
    text: `I want a website from my Github repo that acts as a (social) media monitoring tool for UN political analysis purposes. It must do the following:

# Identifying relevant data sources per regional, local or other cases studies

* The user select one or several countries;
* When they select it, media sources are suggested to them. For example, choosing Venezuela will trigger a Semrush search where the initials of the selected country will be replaced in their relevant section of a URL (eg, Brasil yields: https://www.semrush.com/trending-websites/br/all).
* You will plug in an LLM (based on my API) that recommends other media sources beside . social media for that given country.
* The LLM will also -- based on verified sources -- give an idea of how representative a media source in a given population or to specific actors.
   * For example: specific leaders might prefer to use a specific platform.
   * Or, some social media platforms might be banned by authorities and can only be accessible to populations with VPN.
   * Or, radical political groups might be found on fringe platforms (eg Telegram, Truth Social in the US, etc).
   * All of that needs to be clarified based on verified sources.
* Based on this analysis, make clear what gaps/risks there are in excluding certain actors by chosen a given media source.

# Data collection

* Once the platform / media source is selected, you will propose a tool that collects data from that source based on this list: https://edekeulenaar.github.io/eanalytics-2026/resources/cheat-sheet.html

# The user uploads the data they collect from these external tools in the form of a spreadsheet, and then they can perform a series of analyses:

1. Early warning and/or hate speech detection. Based on a list of hate speech terms relevant to that specific context, the tool will count on relative and absolute quantities the amount of hate speech: (a) overall; (b) over time; (c) per actor.
2. Data triangulation: the user must be able to triangulate with external data. For example, one wants to qualify the leadership style of a particular actor in the dataset. They will qualify an actor based on a set of criteria they specify. For example, an actor becomes X (suspect, good, other) based on how aligned they are to UN principles, namely: https://www.un.org/en/about-us/un-charter/full-text and/or https://hr.un.org/en/un-values-and-behaviours-framework.
3. Measure the authenticity of actors based on eg a BotOrNot algorithm (this https://botornot.one/ or more reliable).
4. Look at the spread of a piece of information within and across platforms. The user selects a piece of information (a word, a URL, a post), and then the tool measures its spread over time within a given platform, or, if the dataset is cross-platform, across platforms.
5. The user can define a benchmark or parameters for risk. For example: increased risk means more hate speech over time. Make that visible.`,
  },
  { title: "Publishing", text: "Yes, publish it" },
  { title: "API key", text: "Where do I put the API token for the LLM analysis?" },
  { title: "Upload bug (with a screenshot of the data table)", text: `I want to see my CSV list here. Why is there "search engine" written all over the place?!?!?!?!?!?!?!` },
  { title: "API key help (with a screenshot of the settings dialog)", text: "Here, explain to users how they can get an API key." },
  {
    title: "Shared key and demo",
    text: `Great. We will do the following:

* Let's please place my own API key so all users can use it. Theoretically, users should be able to place their own.
* We should create a dummy/demo version where analyses are already made. My own browser contains an analysis that's made. That should be visible in every browser.`,
  },
  { title: "Rhetoric module", text: `Also change the "Hate speech" analysis module to "Rhetorics" or something more appropriate to UN lingo. That module will allow users to specify any list of keywords to examine any kind of rhetoric. Hate speech is just one use case.` },
  { title: "Demo source assessment", text: "The LLM source assessment must be ready in the demo." },
  { title: "Shared key, now", text: "You need to make sure that my API key is accessible to every single user that accesses this website, NOW." },
  {
    title: "Prompts tab and Israel demo",
    text: `Please include a tab that shows the prompts I've used to make this website.

Make sure that the demo (with source analysis, dummy datasets and analyses for Israel) IS READY FOR THE DEMO.`,
  },
  { title: "Shared key, at all times", text: "My API key still isn't available for users to use. IT NEEDS TO BE AVAILABLE AT ALL TIMES!" },
  { title: "Other AI providers", text: "Nevermind, I've just pasted my key. Also please allow other LLM models based on my other API keys for other AI companies (OpenAI, Anthropic, Mistral, DeepSeek, Grok, Gemini, etc)" },
  { title: "Demo vs. own analysis", text: "The demo mode must be set on Israel, with the source and other analyses ready. The non-demo mode can be clear and ready for custom analyses." },
  { title: "TikTok example", text: "Set the example for Israel (of choice of platforms and analysis) to TikTok." },
  { title: "Kyrgyzstan election case", text: "Let's change the case study to Kyrgryzstan's upcoming election. The analysis will now be about election-related rhetoric and delegitimisation." },
  { title: "Instagram for Kyrgyzstan", text: "Yes, use Instagram" },
  {
    title: "Presentation order: Wishlist and Prompt design",
    text: `The demo needs to be set up for a quick and simple presentation order, tab by tab.

* The first tab should be "Wishlist": the specific demands that I outlined from my prompt. Focus on methodology: representativeness, etc.
* Then the Prompt design.
* Then Sources, Collection, Rhetoric, etc.`,
  },
  { title: "Thinner demo banner (with a screenshot)", text: "Make this demo banner thinner so it doesn't take as much space." },
  {
    title: "Clean-up and triangulation (with screenshots)",
    text: `* Remove this (screenshot 1).
* Move "Analysis prompts, exactly as sent" to the bottom of the Prompt design page.
* Remove "Methodological safeguards".
* Fix messing padding.
* Make the triangulation analysis much clearer -- and ready.`,
  },
  { title: "Plain language", text: "Rename \"Analysis prompts, exactly as sent\" as Analysis prompts. Stop sounding like a fucking AI. Simple, neutral Wikipedia language." },
  { title: "Plain language, all tabs", text: "Yes, rewrite them" },
  {
    title: "Labels and gaps table",
    text: `* Rename "Leaning" as "Partisanship".
* Make "Gaps and risks of exclusion" easier to read, eg as columns
* Rename "Collection" as "Tools"
* Rename "Data" as "Upload data"`,
  },
  { title: "Gaps column name", text: "Rename \"Excluded source\" in the column as \"If you exclude...\"" },
  { title: "Data collection tools", text: "Rename \"Tools\" as \"Data collection tools\"" },
];
