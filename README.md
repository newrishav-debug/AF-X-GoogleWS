# Salesforce Agentforce for Google Slides

This is a small add-on for Google Slides. Once it's installed, an **Agentforce** menu appears inside your presentation. You can open a chat panel, ask a question in plain English (for example, "show my open opportunities"), and get a live answer straight from your Salesforce data. With one click you can drop that answer - as text or a nicely formatted table - onto the current slide.

Think of it as a bridge: **your Salesforce AI agent, available right inside Slides.**

This README is the single source of truth for setup: it starts with the big picture, then walks through every Salesforce and Google prerequisite, exact click paths, the four values you need, verification, and troubleshooting. It is intentionally exhaustive so that a first-time admin — or an AI coding assistant working on your behalf — can follow it end to end without guessing.

---

## How setup works (the big picture)

Setting this up is a one-time job. Plan for **~15–20 minutes** with **System Administrator** access to Salesforce. There are three parts:

1. **Part 1 - Set up Salesforce.** Point the add-on at your existing agent and create a secure "login key" so it can talk to Salesforce on its own. You'll come away with **four values** (two keys, a web address, and an ID).
2. **Part 2 - Install the add-on into Slides.** Copy the code into your own Google account with a few commands - no manual copy-pasting.
3. **Part 3 - Connect and test.** Paste your four Salesforce values into the add-on and confirm everything works.

```mermaid
flowchart LR
  p1["Part 1: Set up Salesforce"] --> p2["Part 2: Install add-on into Slides"]
  p2 --> p3["Part 3: Connect keys and test"]
  p3 --> done["Ask questions from inside Slides"]
```

> You only need to do the **Salesforce** section (Part 1) once per org. The
> **Google** section (Parts 2–3) is done once per person / per presentation.
>
> Salesforce occasionally renames Setup UI paths between releases. If a label
> below does not match exactly, look for the closest match in your org's current
> release documentation.

---

## At-a-glance checklist

**Salesforce (Part 1 — once per org)**
- [ ] Agentforce enabled in the org (correct edition + licenses)
- [ ] An **Active** Agentforce agent, reachable via the Agent API
- [ ] A dedicated, **API-only** integration / "run-as" user
- [ ] An **External Client App** (or Connected App) using the **Client Credentials** flow
- [ ] OAuth scopes added: `api`, `chatbot_api`, `sfap_api`, `refresh_token` / `offline_access`
- [ ] Four values collected: **Consumer Key**, **Consumer Secret**, **My Domain URL**, **Agent ID**

**Google (Parts 2–3 — once per person)**
- [ ] Google Workspace account with access to Google Slides
- [ ] [Node.js](https://nodejs.org/) v18+ installed (provides the `npm` command)
- [ ] **Google Apps Script API** toggled **On** in your user settings
- [ ] Add-on pushed into a presentation via `clasp` (the `npm run …` scripts)
- [ ] Four values entered via **Agentforce → Configure Agentforce**, then **Test Connection** passes

---

## Part 1 — Set up Salesforce

> This guide assumes your company already has an **active Agentforce agent**
> that's reachable via the Agent API. If so, you mostly need to grab its ID and
> create a login key. The subsections below spell out every prerequisite in case
> anything is missing.

### 1.1 Edition & licensing

- An org edition that supports **Agentforce / Einstein Generative AI** (Enterprise,
  Unlimited, or equivalent) with the required Agentforce add-on licenses /
  consumption enabled. Confirm with your Salesforce account executive — Agentforce
  is a paid capability and consumes usage credits.
- **My Domain** must be deployed (Setup → **My Domain**). Note the URL in the form
  `https://<yourdomain>.my.salesforce.com` — **not** the `*.lightning.force.com`
  URL. You will need this exact value later.

### 1.2 An active, API-reachable agent

1. In **Agent Builder**, build (or open) your agent and click **Activate**.
2. Ensure the agent is exposed to the **Agent API** connection (not only to a
   Messaging / website channel). The integration calls:
   `https://api.salesforce.com/einstein/ai-agent/v1/agents/{AgentId}/sessions`
3. Confirm the agent's topics / actions return the data you expect (e.g. querying
   Opportunities, summarizing an Account).

### 1.3 Find your Agent ID

*Why: the add-on needs to know which agent to talk to; the Agent ID identifies it.*

- Open your agent in **Agent Builder** and copy the 18-character **Agent ID** from
  the page's URL (it starts with `0Xx…`).
- Alternatively, once the add-on is installed you can run the bundled
  `discoverAgents()` helper to list your agents and their IDs.

### 1.4 Integration ("run-as") user

The Client Credentials flow executes as a single user. Recommended:

- Create or choose a dedicated **API-only** integration user (a Salesforce license
  or Integration User license).
- Grant it: **API Enabled**, access to the objects / fields the agent reads, and
  any permission set your Agentforce agent requires.
- Because **every request runs as this user**, its profile / permission set defines
  what data the agent can see from Slides. Scope it deliberately (least privilege).

### 1.5 Create the External Client App (the "login key")

*Why: this app is the secure key the add-on uses to sign in to Salesforce
automatically, without a person logging in each time. This is the "Client
Credentials" login style.*

Setup → **App Manager** → **New External Client App** (or **New Connected App**):

1. **Basic Information**: name it (e.g. `Agentforce Slides Integration`) and add a
   contact email.
2. **API (Enable OAuth Settings)**:
   - Enable OAuth.
   - **Callback URL**: any valid HTTPS placeholder works (e.g.
     `https://login.salesforce.com/services/oauth2/callback`). The Client
     Credentials flow does not redirect, but the field is required.
   - **Selected OAuth Scopes** (add all — these are the permissions the key may use):
     - `api` — Manage user data via APIs
     - `chatbot_api` — Access the chatbot / Agent API
     - `sfap_api` — Access Salesforce API Platform (Agentforce)
     - `refresh_token` / `offline_access`
3. **Flow Enablement / Policies**:
   - Enable the **Client Credentials Flow**.
   - Set the **Run As** user to the integration user from step 1.4.
     > **Note:** this Run As user must be an **API-only** user. Its permissions
     > decide exactly what data the agent can see — scope with least privilege.
4. **Save**, and allow a few minutes for the app to propagate.
5. If your org restricts by IP address, relax the app's **IP relaxation** setting
   (or allowlist Google's Apps Script egress ranges) so token requests aren't
   blocked.

### 1.6 Collect your four values

*Why: these are the four things you'll paste into the add-on in Part 3. Grab them
now while you're in Setup.*

| Value | Where to find it |
|-------|------------------|
| **Consumer Key (Client ID)** | External Client App → Settings → OAuth → Consumer Key |
| **Consumer Secret (Client Secret)** | Same screen → reveal Consumer Secret |
| **My Domain URL** | Setup → My Domain → *Current My Domain URL* (`https://…my.salesforce.com`) |
| **Agent ID** | 18-char ID starting `0Xx…`, from the Agent Builder URL (or run `discoverAgents()`) |

---

## Part 2 — Install the add-on into Google Slides

*What this does: the add-on is a bundle of files that lives inside a Google Slides
presentation. This part copies those files into a presentation that belongs to you
using [`clasp`](https://github.com/google/clasp) (wrapped in simple `npm run …`
commands) — no manual copy-pasting. Everything stays in your own Google and
Salesforce accounts; nothing is sent anywhere else.*

You'll type commands into the **Terminal** app. If you've never used it, just copy
each command exactly, paste it in, and press **Enter**. Do the steps in order.

> **How to open the Terminal:** On a Mac, press `Cmd + Space`, type `Terminal`, and
> press Enter. On Windows, open the Start menu, type `PowerShell`, and press Enter.

### Prerequisite: Node.js

Confirm [Node.js](https://nodejs.org/) **v18 or newer** is installed:

```bash
node --version
```

If the command isn't found or the version is below 18, install the latest LTS from
[nodejs.org](https://nodejs.org/) and reopen the Terminal.

### Step 1 — Turn on one Google setting (30 seconds)

Open [script.google.com/home/usersettings](https://script.google.com/home/usersettings)
and switch **Google Apps Script API** to **On**. This is the switch that lets the
upload command work. You only do this once, ever.

### Step 2 — Download the project

Paste these three lines into the Terminal, one at a time, pressing Enter after each:

```bash
git clone https://github.com/newrishav-debug/AF-X-GoogleWS.git
cd AF-X-GoogleWS
npm install
```

*What happened: you downloaded the files and installed the small helper tool
(`clasp`) that does the uploading. `npm install` may take a minute and print a lot
of text — that's normal.*

### Step 3 — Sign in to Google

```bash
npm run login
```

*A browser window opens asking you to sign in. Use the Google account that should
**own** the presentation, and click **Allow**. When it says you can close the tab,
return to the Terminal.*

### Step 4 — Create your presentation

Most people should pick Option A.

**Option A — Start with a fresh presentation (recommended):**

```bash
npm run create
```

*This makes a brand-new Google Slides file and links it automatically. Done.*

**Option B — Use a presentation you already have:**

Open your presentation → **Extensions → Apps Script → Project Settings**, and copy
the **Script ID**. Then run:

```bash
cp .clasp.json.example .clasp.json
```

Open the new `.clasp.json` in any text editor, replace `PASTE_YOUR_SCRIPT_ID_HERE`
with the Script ID you copied, and save.

### Step 5 — Upload the add-on

```bash
npm run push
```

*This copies all the add-on files into your presentation at once.*

### Step 6 — Open your presentation

Reload the presentation in your browser. A new **Agentforce** menu appears at the
top, next to Help. The add-on is now installed.

> **Where are my keys stored?** The `.clasp.json` file created above just remembers
> which presentation is yours. It stays on your computer and isn't shared. To get
> updates later, run `git pull` and then `npm run push` again.

---

## Part 3 — Connect your keys and test

*Why: the code is installed, but it doesn't yet know how to reach your Salesforce.
This is where you hand it the four values from Part 1.*

1. In your presentation, click **Agentforce → Configure Agentforce**.
2. Paste your four values (Consumer Key, Consumer Secret, My Domain URL, Agent ID)
   and click **Save**.
3. Click **Agentforce → Test Connection** to confirm the keys work.
4. Click **Agentforce → Open Chat** and ask a sample question.

> Your keys are stored privately in the add-on's own settings (script properties
> named `SF_CLIENT_ID`, `SF_CLIENT_SECRET`, `SF_MY_DOMAIN_URL`, `SF_AGENT_ID`).
> They are **not** saved inside the slide deck and **not** committed to source
> control.

---

## Part 4 — Verify it works

- **Test Connection** succeeds → token exchange with
  `{MyDomain}/services/oauth2/token` is working.
- A reply appears in the chat panel → the Agent API session started against
  `api.salesforce.com` and the agent responded.
- Clicking **+ Add to slide** places the formatted answer (text or table) onto the
  current slide.

---

## Part 5 — Troubleshooting

| What you see | Likely cause | How to fix it |
|--------------|--------------|---------------|
| `invalid_client` / `invalid_grant` when connecting | Wrong Consumer Key/Secret, or Client Credentials flow not enabled | Re-check the keys; enable Client Credentials Flow and set a Run As user |
| Connection works but chat fails (401/403) | Missing `chatbot_api` / `sfap_api` scope, or Agent API not enabled on the agent | Add the scopes; confirm the agent is Active and API-reachable |
| Empty or unformatted answers | Agent returned an action type the add-on doesn't format yet | Adjust the agent's topics / actions |
| Token request times out / blocked | IP restrictions on the app | Relax IP settings or allowlist Apps Script egress |
| Wrong host error | Used the `lightning.force.com` address as My Domain URL | Use the `*.my.salesforce.com` address instead |
| `npm run push` fails with an API error | Google Apps Script API not turned on | Complete Step 1 of Part 2 above and retry |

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

- Every Slides request runs as the **Run As** integration user — that user's
  permissions are the security boundary. Use least privilege.
- No credentials are hardcoded; all secrets live in Apps Script **script
  properties** at runtime and are transmitted over HTTPS via the official
  Agentforce Agent API.
- Data is fetched only in response to a user message; there is no background sync.
- The Apps Script project requests only the minimum OAuth scopes needed (see
  `appsscript.json`).
- Rotate the Consumer Secret periodically and after any suspected exposure.

### Roadmap

- Linting / CI on PRs (e.g. auto-`clasp push` on release).
- Additional Agent action types (e.g. record creation, list views).

---

## License

Released under the [MIT License](LICENSE).
