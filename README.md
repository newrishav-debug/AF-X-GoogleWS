# Salesforce Agentforce for Google Slides

This is a small add-on for Google Slides. Once it's installed, an **Agentforce** menu appears inside your presentation. You can open a chat panel, ask a question in plain English (for example, "show my open opportunities"), and get a live answer straight from your Salesforce data. With one click you can drop that answer - as text or a nicely formatted table - onto the current slide.

Think of it as a bridge: **your Salesforce AI agent, available right inside Slides.**

---

## Full setup guide

This README is the **high-level** overview. For the complete, step-by-step
instructions - every Salesforce and Google prerequisite, exact click paths, the
four values you need, and troubleshooting - follow:

### 👉 [docs/PREREQUISITES.md](docs/PREREQUISITES.md)

That document is detailed enough for a first-time admin (or an AI coding assistant)
to follow end to end. The quick start below is just a map of what's involved.

---

## How setup works (the big picture)

Setting this up is a one-time job (about 15-20 minutes). There are three parts:

1. **Part 1 - Set up Salesforce.** Point the add-on at your existing agent and create a secure "login key" so it can talk to Salesforce on its own. You'll come away with **four values** (two keys, a web address, and an ID).
2. **Part 2 - Install the add-on into Slides.** Copy the code into your own Google account with a few commands - no manual copy-pasting.
3. **Part 3 - Connect and test.** Paste your four Salesforce values into the add-on and confirm everything works.

```mermaid
flowchart LR
  p1["Part 1: Set up Salesforce"] --> p2["Part 2: Install add-on into Slides"]
  p2 --> p3["Part 3: Connect keys and test"]
  p3 --> done["Ask questions from inside Slides"]
```

---

## Quick start

> These are the headline steps only. See **[docs/PREREQUISITES.md](docs/PREREQUISITES.md)** for the full detail behind each one.

**Part 1 - Salesforce (once per org):** Activate an Agentforce agent and copy its **Agent ID**. Create an **External Client App** using the **Client Credentials** flow (scopes `api`, `chatbot_api`, `sfap_api`, `refresh_token`) running as an API-only user. Collect four values: **Consumer Key**, **Consumer Secret**, **My Domain URL**, **Agent ID**.

**Part 2 - Install (once per person):** Turn on the [Google Apps Script API](https://script.google.com/home/usersettings), then in a terminal:

```bash
git clone https://github.com/newrishav-debug/AF-X-GoogleWS.git
cd AF-X-GoogleWS
npm install
npm run login    # sign in to the Google account that will own the deck
npm run create   # make a new presentation and link it (or use .clasp.json for an existing one)
npm run push     # upload the add-on
```

Reload the presentation - an **Agentforce** menu appears next to Help.

**Part 3 - Connect and test:** In the presentation, click **Agentforce → Configure Agentforce**, paste your four values, **Save**, then **Test Connection** and **Open Chat**.

---

## For developers (under the hood)

### Repository layout

| File | Purpose |
|------|---------|
| `appsscript.json` | Apps Script manifest (OAuth scopes, runtime, timezone). |
| `Code.gs` | Entry point. Builds the `Agentforce` menu, opens the sidebar/config dialogs, and renders the normalized content blocks onto slides (`addContentToSlide` -> `addTableBlock` / `addCardBlock` / `addSectionsBlock` / `addListBlock` / `addTextBlock`). |
| `AgentforceAPI.gs` | Agent API client. Handles Client Credentials auth, session lifecycle (`startAgentSession` / `sendAgentMessage` / `endAgentSession`), and the response normalizer (`buildContentBlocks`) that turns any response into typed content blocks (text/table/card/sections/list). |
| `SalesforceAuth.gs` | Configuration helpers (`validateConfiguration`, `setConfiguration`, `testAuthentication`, `logConfigurationStatus`). |
| `Config.html` | Modal dialog for entering Client ID, Client Secret, My Domain URL, Agent ID. |
| `Sidebar.html` | Chat UI rendered in the Slides sidebar. `renderBlocks()` renders each content block (table/card/sections/list/text); an "+ Add to slide" button pushes the results onto the slide. |
| `Data.txt` | Sample Agent API payload used during development of the parsing/formatting logic. |
| `package.json` | Local tooling: pins `clasp` and provides `login` / `create` / `push` / `pull` / `open` scripts for deployment. |
| `.clasp.json.example` | Template for `.clasp.json`; copy it and fill in your own Script ID when attaching to an existing deck. |
| `.claspignore` | Restricts `clasp push` to the Apps Script sources so repo-only files never reach the project. |

### How it works

1. User opens the chat sidebar and types a question.
2. Apps Script fetches an access token from `{myDomain}/services/oauth2/token` using Client Credentials.
3. A session is started against `https://api.salesforce.com/einstein/ai-agent/v1/agents/{agentId}/sessions` and the user's message is posted with a monotonic `sequenceId`.
4. `buildContentBlocks()` normalizes the response (from either `messages[].result[]` or top-level `data[]`) into an ordered list of typed **content blocks**, using generic, object-agnostic heuristics:
   - Multiple records → **table** (dynamic columns, alternating rows, status/stage fields colored via configurable positive/negative/neutral keyword buckets).
   - A single record → **card** (label/value pairs, with email/url/status-aware formatting).
   - A record summary (HTML) → **sections** (titles derived from the summary's own headings, not a fixed vocabulary).
   - A list of scalars → **list**; anything else → **text**.
5. The same block model drives both surfaces: `renderBlocks()` in the sidebar and the per-block renderers in `Code.gs`. Coloring/limits are tunable via `RENDER_CONFIG` (optionally overridden by a `RENDER_CONFIG` script property).
6. A click on **+ Add to slide** inserts the formatted blocks onto the currently selected slide.

### Security notes

- Every Slides request runs as the **Run As** integration user - that user's permissions are the security boundary, so scope it with least privilege.
- No credentials are hardcoded; all secrets live in Apps Script script properties at runtime and are transmitted over HTTPS using the official Agentforce Agent API.
- Data is only requested in response to a user message; there is no background sync.
- The Apps Script project requests only the minimum OAuth scopes needed (see `appsscript.json`).
- Rotate the Consumer Secret periodically and after any suspected exposure.

### Roadmap

- Linting / CI on PRs (e.g. auto-`clasp push` on release).
- Additional Agent action types (e.g. record creation, list views).

---

## License

Released under the [MIT License](LICENSE).
