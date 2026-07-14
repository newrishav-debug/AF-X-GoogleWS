# Salesforce Agentforce for Google Slides

This is a small add-on for Google Slides. Once it's installed, an **Agentforce** menu appears inside your presentation. You can open a chat panel, ask a question in plain English (for example, "show my open opportunities"), and get a live answer straight from your Salesforce data. With one click you can drop that answer - as text or a nicely formatted table - onto the current slide.

Think of it as a bridge: **your Salesforce AI agent, available right inside Slides.**

---

## What you'll need before you start

Setting this up is a one-time job. Budget about 15-20 minutes. You'll need administrator access to Salesforce for the first part.

**On the Salesforce side** (done once for your whole company):

- Agentforce turned on in your Salesforce org (this is a paid feature - check with your Salesforce account rep).
- An Agentforce agent that is built and switched **on**.
- Permission to create an External Client App in Salesforce Setup, and an **API-only** integration user for it to run as (if you don't already have one).

**On your computer / Google side** (done once per person installing it):

- A Google Workspace account that can use Google Slides.
- [Node.js](https://nodejs.org/) version 18 or newer installed (this gives you the `npm` command used below).
- Two minutes to flip one Google setting (explained in Part 2).

> Salesforce occasionally renames menus between releases. If a label below doesn't match exactly, look for the closest match in your org's current version.

---

## How setup works (the big picture)

There are three parts, and each one exists for a reason:

1. **Part 1 - Set up Salesforce.** This points the add-on at your existing agent and creates a secure "login key" so it can talk to Salesforce on its own.
2. **Part 2 - Install the add-on into Slides.** This copies the code into your own Google account in a single command - no manual copy-pasting.
3. **Part 3 - Connect and test.** This is where you paste your Salesforce keys into the add-on and confirm everything works.

```mermaid
flowchart LR
  p1["Part 1: Set up Salesforce"] --> p2["Part 2: Install add-on into Slides"]
  p2 --> p3["Part 3: Connect keys and test"]
  p3 --> done["Ask questions from inside Slides"]
```

By the end of Part 1 you'll have collected **four values** (two keys, a web address, and an ID). You'll paste those into the add-on in Part 3.

---

## Part 1 - Set up Salesforce

> This guide assumes your company already has an **active Agentforce agent** that's reachable via the Agent API. If so, you only need to grab its ID and create a login key below.

### 1.1 Find your Agent ID

*Why: the add-on needs to know which agent to talk to, and the Agent ID is what identifies it.*

- Open your agent in **Agent Builder** and copy the 18-character **Agent ID** from the page's URL (it starts with `0Xx…`). Alternatively, once the add-on is installed you can run the bundled `discoverAgents()` helper to list your agents and their IDs.

### 1.2 Create the External Client App (the "login key")

*Why: this app is the secure key the add-on uses to sign in to Salesforce automatically, without a person having to log in each time. This is the "Client Credentials" login style.*

Go to Setup -> **App Manager** -> **New External Client App** (or **New Connected App**), then:

1. **Basic Information**: give it a name (e.g. `Agentforce Slides Integration`) and a contact email.
2. **API (Enable OAuth Settings)**:
   - Enable OAuth.
   - Callback URL: any valid HTTPS address works as a placeholder (e.g. `https://login.salesforce.com/services/oauth2/callback`). This login style doesn't actually redirect, but the field is required.
   - **Selected OAuth Scopes** (add all of these - they are the permissions the key is allowed to use):
     - `api` - Manage user data via APIs
     - `chatbot_api` - Access the chatbot / Agent API
     - `sfap_api` - Access Salesforce API Platform (Agentforce)
     - `refresh_token` / `offline_access`
3. **Flow Enablement / Policies**:
   - Enable the **Client Credentials Flow**.
   - Set the **Run As** user to your integration user.
     > **Note:** this Run As user must be an **API-only** user. Its permissions decide exactly what data the agent can see, so scope it with least privilege.
4. Save, and give it a few minutes to take effect.
5. If your org restricts by IP address, relax the app's **IP relaxation** setting (or allowlist Google's Apps Script addresses) so login requests aren't blocked.

### 1.3 Collect your four values

*Why: these are the four things you'll paste into the add-on in Part 3. Grab them now while you're here.*

| Value | Where to find it |
|-------|------------------|
| **Consumer Key (Client ID)** | External Client App -> Settings -> OAuth -> Consumer Key |
| **Consumer Secret (Client Secret)** | Same screen -> reveal Consumer Secret |
| **My Domain URL** | Setup -> My Domain -> *Current My Domain URL* (`https://…my.salesforce.com`) |
| **Agent ID** | An 18-character ID starting with `0Xx…`, from the Agent Builder URL (or run the bundled `discoverAgents()` helper) |

---

## Part 2 - Install the add-on into Google Slides

*What this does: the add-on is just a bundle of files that lives inside a Google Slides presentation. This part copies those files into a presentation that belongs to you. You'll type a few commands to do the copying - no editing code, and no copy-pasting files by hand. Everything stays in your own Google and Salesforce accounts; nothing is sent to anyone else.*

You'll be typing commands into the **Terminal** app. Don't worry if you've never used it - just copy each command exactly, paste it in, and press **Enter**. Do the steps in order.

> **How to open the Terminal:** On a Mac, press `Cmd + Space`, type `Terminal`, and press Enter. On Windows, open the Start menu, type `PowerShell`, and press Enter.

### Step 1 - Turn on one Google setting (30 seconds)

Open [script.google.com/home/usersettings](https://script.google.com/home/usersettings) in your browser and switch **Google Apps Script API** to **On**. This is the switch that gives the upload command permission to work. You only ever do this once.

### Step 2 - Download the project

Copy and paste these three lines into the Terminal, one at a time, pressing Enter after each:

```bash
git clone https://github.com/newrishav-debug/AF-X-GoogleWS.git
cd AF-X-GoogleWS
npm install
```

*What just happened: you downloaded the files to your computer and installed the small helper tool that does the uploading. The last command may take a minute and print a lot of text - that's normal.*

### Step 3 - Sign in to Google

```bash
npm run login
```

*A browser window opens asking you to sign in. Use the Google account that should own the presentation, and click **Allow**. When it says you can close the tab, come back to the Terminal.*

### Step 4 - Create your presentation

Most people should pick the first option below.

**Option A - Start with a fresh presentation (recommended):**

```bash
npm run create
```

*This makes a brand-new Google Slides file for you and links it up automatically. You're done with this step.*

**Option B - Use a presentation you already have:**

Open your presentation, click **Extensions -> Apps Script -> Project Settings**, and copy the **Script ID** shown there. Then run:

```bash
cp .clasp.json.example .clasp.json
```

Open the new `.clasp.json` file in any text editor and replace `PASTE_YOUR_SCRIPT_ID_HERE` with the Script ID you copied. Save the file.

### Step 5 - Upload the add-on

```bash
npm run push
```

*This copies all the add-on files into your presentation at once.*

### Step 6 - Open your presentation

Refresh (reload) the presentation in your browser. A new **Agentforce** menu appears at the top, next to Help. That's it - the add-on is installed.

> **Where are my keys stored?** The `.clasp.json` file created above just remembers which presentation is yours. It stays on your computer and isn't shared. To get updates later, run `git pull` and then `npm run push` again.

---

## Part 3 - Connect your keys and test

*Why: the code is now installed, but it still doesn't know how to reach your Salesforce. This is where you hand it the four values from Part 1.*

1. In your presentation, click **Agentforce -> Configure Agentforce**.
2. Paste in your four values (Consumer Key, Consumer Secret, My Domain URL, Agent ID) and click **Save**.
3. Click **Agentforce -> Test Connection** to confirm the keys work.
4. Click **Agentforce -> Open Chat** and ask a sample question.

> Your keys are stored privately in the add-on's own settings (script properties named `SF_CLIENT_ID`, `SF_CLIENT_SECRET`, `SF_MY_DOMAIN_URL`, `SF_AGENT_ID`). They are **not** saved inside the slide deck and **not** committed to this project.

---

## Check that it works

- **Test Connection** succeeds -> the add-on can log in to Salesforce.
- A reply appears in the chat panel -> the agent received your question and answered.
- Clicking **+ Add to slide** places the formatted answer (text or table) onto the current slide.

---

## Troubleshooting

| What you see | Likely cause | How to fix it |
|--------------|--------------|---------------|
| `invalid_client` / `invalid_grant` when connecting | Wrong Consumer Key/Secret, or the Client Credentials flow isn't enabled | Re-check the keys; enable Client Credentials Flow and set a Run As user |
| Connection works but chat fails (401/403) | Missing `chatbot_api` / `sfap_api` scope, or the Agent API isn't enabled on the agent | Add the scopes; confirm the agent is Active and API-reachable |
| Empty or unformatted answers | The agent returned an action type the add-on doesn't format yet | Adjust the agent's topics/actions |
| Connection times out or is blocked | IP restrictions on the app | Relax the IP settings or allowlist Apps Script addresses |
| Wrong host error | Used the `lightning.force.com` address as My Domain URL | Use the `*.my.salesforce.com` address instead |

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
