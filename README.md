<div align="center">

# 🤝 SunoSaathi

**Clear conversations with Deaf and hard-of-hearing customers — without an interpreter.**

*आपकी बात, आपका साथ*

![Node](https://img.shields.io/badge/node-22-116d63) ![React](https://img.shields.io/badge/react-19-116d63) ![Tests](https://img.shields.io/badge/tests-16%20passing-116d63) ![Dictation](https://img.shields.io/badge/dictation-Wispr%20Flow-d29323)

<img src="docs/images/demo-split-screen.png" alt="SunoSaathi: staff desk on the left, customer's phone on the right" width="900">

</div>

---

## What it is

SunoSaathi is a conversation desk for counters, clinics, pharmacies and service desks.

1. **Staff speak** — dictating with **Wispr Flow** (or the browser microphone, or by typing).
2. The message is rewritten into **short, clear sentences** and checked so no number, dose, date or amount changes.
3. The customer **scans a QR code** and reads it, in large text, on their own phone. No app, no account.
4. The customer **replies in one tap** or a few typed words. The desk **speaks the reply aloud**.
5. Both sides leave with a **summary** to download or share on WhatsApp.

## 🎙️ Speak with Wispr Flow

Staff never have to type. They talk, and [**Wispr Flow**](https://wisprflow.ai) turns that speech into text in the message box.

| | |
|---|---|
| **What Wispr Flow does here** | Dictation for the staff side. It types what staff say into the focused message field. |
| **How SunoSaathi uses it** | Press **Dictate with Flow**, then use your Flow shortcut. The moment the transcript arrives, SunoSaathi starts a **3-second review** so staff can edit or cancel before it is sent. |
| **Hindi, English and Hinglish** | Set Flow's language to **Hinglish** for mixed speech. The staff microphone language is also selectable (`en-IN` / `hi-IN`). |
| **Setup** | Install Wispr Flow on the staff computer and sign in. Nothing to configure in SunoSaathi — there is no key and no plugin. |
| **Platforms** | Flow's published platforms are Mac, Windows, iPhone and Android. We found no Linux support, so on Linux use the fallbacks below. |

**Honest limits**

- Flow is a separate app that types into the page. SunoSaathi receives **only text** — no audio, no confidence score, no duration. The 3-second review is the safety check.
- Wispr Flow's developer API is **not being offered to new partners**, so there is no direct integration. Typing into the field is the integration, and it works the same for any dictation tool.
- Flow is for the **staff side only**. Customers type or tap quick replies.

**No Flow? Two built-in fallbacks**

- 🎤 **Microphone button** — browser speech recognition (Chrome). Staff review the transcript, then tap **Send**.
- ⌨️ **Typing** — always available.

## 📸 Screens

| Home | Staff desk — invite with QR |
|---|---|
| <img src="docs/images/home.png" width="440" alt="Home page"> | <img src="docs/images/staff-qr.png" width="440" alt="Staff desk showing the QR code"> |

| Staff — message sent, awaiting confirmation | Staff — hearing the customer's replies |
|---|---|
| <img src="docs/images/staff-sent.png" width="440" alt="Staff desk after sending"> | <img src="docs/images/staff-replies.png" width="440" alt="Staff desk with customer replies"> |

| Customer reads and confirms | Customer's summary |
|---|---|
| <img src="docs/images/customer-read.png" width="260" alt="Customer phone with the staff message and quick replies"> | <img src="docs/images/customer-summary.png" width="260" alt="Customer phone with the summary"> |

*Screens captured from a scripted run of the real app. The orange dot is the demo cursor.*

## ✨ Features

- **Numbers never change.** Amounts, doses, dates and times are checked against what the staff said. A rewrite that alters one is blocked, not sent.
- **Critical details are confirmed.** Messages containing money, a dose, a date or a time ask the customer to tap **Confirmed**. The summary flags anything unconfirmed.
- **3-second staff review** after Wispr Flow (or the microphone) delivers text — edit or cancel before it reaches the customer.
- **Short sentences.** Up to 8 words each. **"I do not understand"** resends the last message in simpler words (up to 5 words).
- **One-tap replies:** Yes · No · Please repeat · Speak slowly · How much? · I do not understand.
- **Replies are spoken aloud** at the desk, with **Play again**.
- **Hindi and English** reading language, chosen by the customer.
- **Private and short-lived.** Text only, never audio. Sessions expire after 24 hours and are purged hourly.
- **Resilient.** Reconnects automatically, deduplicates messages by ID, and keeps the last 20 messages in the browser for refreshes.

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Staff["Staff computer (browser)"]
    WF["🎙️ Wispr Flow<br/>dictation app"]
    SA["SunoSaathi staff desk<br/>React"]
    WF -- "types transcript<br/>into message box" --> SA
  end
  subgraph Cust["Customer phone (browser)"]
    CA["SunoSaathi customer view<br/>React · opened via QR"]
  end
  subgraph Server["Local backend · Node (server/)"]
    API["HTTP API<br/>/api/call/*"]
    SSE["Realtime stream<br/>Server-Sent Events"]
    H["Handlers<br/>create · join · process<br/>release · confirm · end"]
    V["Validation<br/>numbers · doses · dates"]
    ST[("Store<br/>in-memory + data.json")]
    L["LLM adapter"]
  end
  LLM["OpenAI-compatible LLM<br/>Gemini · Groq · Ollama · OpenAI"]
  SA -- "calls" --> API
  CA -- "calls" --> API
  API --> H --> V
  H --> ST
  H --> L -.-> LLM
  ST --> SSE
  SSE -- "live updates + presence" --> SA
  SSE -- "live updates + presence" --> CA
```

### One message, end to end

```mermaid
sequenceDiagram
  autonumber
  actor Staff
  participant Flow as Wispr Flow
  participant Desk as Staff desk
  participant Srv as Backend
  participant Phone as Customer phone
  Staff->>Flow: speaks (Hindi / English / Hinglish)
  Flow->>Desk: types the transcript
  Desk->>Desk: 3-second review (edit or cancel)
  Desk->>Srv: processMessage (prepare privately)
  Srv->>Srv: rewrite into short sentences, validate numbers
  Desk->>Srv: releaseMessage (after review)
  Srv-->>Phone: live update — large-text message
  Phone->>Srv: Confirmed / one-tap reply
  Srv-->>Desk: live update — reply spoken aloud
```

### Components

| Part | Where | Role |
|---|---|---|
| Staff & customer UI | `src/main.tsx` | One React app; `/staff` and `/join/<id>` pick the role. Wispr Flow, microphone and typing all feed the same message box. |
| Home page | `src/Home.tsx` | Landing page at `/`. |
| Realtime client | `src/localdb.ts`, `src/api.ts` | Subscribes to the live stream; calls the backend. Identity is one random ID per browser tab. |
| Backend | `server/index.mjs` | Dependency-free Node HTTP server: calls, SSE stream, presence, access rules. |
| Business logic | `server/handlers.mjs` | Create/join session, process/release messages, confirmations, summary. |
| Store | `server/store.mjs` | In-memory JSON tree with change notifications; persisted to `server/data.json`. |
| LLM adapter | `server/llm.mjs` | Any OpenAI-compatible endpoint. Without a key it runs in **offline demo mode**. |
| Validation | `shared/validation.mjs` | Preserves numbers, detects critical content, defines quick replies. |
| Review timing | `shared/review.mjs` | The 3-second review and cancel logic. |
| Legacy Firebase | `functions/`, `database.rules.json` | The original Cloud Functions version of the backend, kept for reference. |

### Security model

- Only the staff member and the paired customer can read a session. The server checks this on every stream subscription.
- A customer joins with a one-time **invite** (valid 10 minutes). Only its hash is stored.
- Staff messages are **prepared privately** and only published on release, so edits invalidate a pending message.
- Presence can only be written for your own ID and removes itself when the tab closes.

## 🚀 Quick start

Requires **Node 22**.

```bash
npm install
cp .env.example .env.local     # optional: add an LLM key
npm run demo                   # backend on :8787 + UI on :5173
```

Open the staff desk at **http://\<your-LAN-IP\>:5173/staff** (use the network address Vite prints, not `localhost`). The QR code encodes the address you opened, so a phone on the same Wi-Fi can scan it. For a second window on the same machine, open the join link in another tab.

Then: install **Wispr Flow**, click **Dictate with Flow**, press your Flow shortcut and speak.

### Run with Docker

```bash
cp .env.example .env           # optional: add an LLM key, change WEB_PORT
docker compose up --build      # UI + backend, no Node install needed
```

Open **http://\<your-LAN-IP\>:8080/staff**. nginx serves the UI and proxies `/api` (including the live stream) to the backend; conversations are kept in the `sunosaathi-data` volume and still expire after 24 hours. Stop with `docker compose down` (add `-v` to delete the data).

> The Docker setup has not been run yet on the author's machine (Docker was not installed). If a build step fails, please open an issue.

### Configuration (`.env.local`, or `.env` for Docker)

| Variable | Default | Purpose |
|---|---|---|
| `LLM_API_KEY` | *(empty)* | Enables real rewriting and Hindi/English translation. Leave empty for offline demo mode. |
| `LLM_BASE_URL` | Gemini OpenAI-compatible endpoint | Any OpenAI-compatible base URL. |
| `LLM_MODEL` | `gemini-2.5-flash` | Model name — change it if your provider differs. |
| `PORT` | `8787` | Backend port. |

> **Offline demo mode:** with no `LLM_API_KEY`, messages are split into short sentences but **not translated**. Numbers are still validated. Add a key (for example a free Gemini key) for real Hindi ↔ English.

## 🧪 Tests

```bash
npm test          # 16 checks: validation, review timing, backend rules, HTTP flow
npx tsc -b        # type-check
```

Server tests cover the full conversation over HTTP, participant-only access, live updates and presence cleanup. They use an injected language model, so they need no network.

## 🎬 Demo video

`video/` contains the pipeline that produced the demo: **Playwright** drives two real browsers (staff desk and phone-sized customer), **Deepgram** generates the voiceover, and **Remotion** edits it with captions.

```bash
npm run demo                              # app must be running
cd video && npm install
node record.mjs                           # record the scripted conversation
node tts.mjs                              # voiceover (needs DEEPGRAM_API_KEY in ../.env.local)
npx remotion render src/index.ts Demo out/sunosaathi-demo.mp4
```

In the recording, Wispr Flow's dictation is **simulated** — the script pastes the whole message into the box at once, which is how Flow delivers text.

## 🌐 Deployment

- **GitHub Pages** (`.github/workflows/pages.yml`) builds the static frontend at `/<repo-name>/`. Pages cannot run the Node backend, so the live site shows the **Home page**; starting a conversation needs a backend.
- **Full app:** host `server/index.mjs` on any Node host (Render, Railway, Fly.io) and point the frontend at it. The backend keeps state in memory and holds live connections, so it needs an always-on server rather than serverless functions.

## ⚠️ Limits

- Name and medicine preservation and full semantic accuracy need **bilingual human evaluation**. The validator guarantees literal numbers only; word quantities from zero to ten convert to digits.
- Speech recognition and voice quality depend on the browser and operating system. Test voice playback before use.
- Local identity is a per-tab random ID — fine for a demo, not production authentication.
- SunoSaathi **supports** a conversation. It does **not replace** a qualified interpreter where one is legally or medically required.

## 📄 More

- Requirements and flow: [`docs/requirements-and-flow.md`](docs/requirements-and-flow.md)
