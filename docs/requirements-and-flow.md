# SunoSaathi requirements and software flow

SunoSaathi connects a staff computer and a customer phone. Staff speech becomes short Hindi or English text. The customer taps or types a reply, which the staff computer reads aloud. The source code and a browser-module build are saved. Live conversations still need Firebase configuration, an LLM secret, and end-to-end testing.

# What I need from you

Complete the required rows below. Firebase web configuration can be supplied as the web app’s configuration object or saved in `sunosaathi/.env.local`. Keep the OpenAI secret in Firebase Secret Manager. Account passwords and service-account private keys should stay in your own account.

| Required input or action | What to provide or enable | Why it is needed |
| --- | --- | --- |
| Firebase project | Project ID, or confirm that a new project needs to be created | Identifies the backend and deployment destination |
| Firebase web app configuration | `apiKey`, `authDomain`, `databaseURL`, `projectId` | Connects both browser screens to the same Firebase project |
| Realtime Database | Enabled database and its exact URL | Carries messages, connection presence and confirmations |
| Database location | Existing location, or permission to use Singapore for a new database | Backend source currently uses `asia-southeast1` |
| Anonymous Authentication | Confirm that the provider is enabled | Gives each device an identity without a customer login screen |
| Firebase billing | Confirm billing is enabled for deploying Functions | Required for the chosen server deployment |
| Firebase deployment access | Sign in through the Firebase CLI on the computer used for deployment, or provide an already connected authorized deployment environment | Allows deployment of Functions, rules and hosting |
| OpenAI API access | Confirm a funded API project and create the `OPENAI_API_KEY` secret in Firebase | Powers simplification, reply expansion and summary selection |
| LLM model | Confirm the current default `gpt-4.1-mini`, or supply the accessible model ID | Determines which model processes text |
| Command network and server access | An execution environment that allows package downloads, Firebase deployment and local listening sockets | This session currently blocks outbound sockets and local servers |
| Test devices | Staff browser and operating system, customer phone and browser | Needed to verify microphone, QR joining, voice playback and vibration |
| Sample conversations | A few synthetic Hindi, English and Hinglish examples containing doses, money and dates | Needed to evaluate meaning, names and numeric preservation |

Optional inputs are a preferred public domain, logo, default staff reply language, and which setting to demonstrate first, such as a clinic or bank. The prototype can use Firebase Hosting, its current branding, and English as the staff reply default.

# Reply template

```text
Firebase project ID =
Firebase web config saved at, or configuration object =
Realtime Database URL =
Database region =
Anonymous Authentication enabled = yes / no
Firebase billing enabled = yes / no
Firebase CLI signed in on deployment computer = yes / no
OPENAI_API_KEY saved in Firebase Secret Manager = yes / no
Model ID = gpt-4.1-mini / another accessible model
Environment allows downloads and local servers = yes / no
Staff browser and operating system =
Customer phone and browser =
First demonstration setting =
Synthetic sample conversations =
```

# Software architecture graph

```mermaid
flowchart TB
  Staff[Staff browser on computer]
  Customer[Customer browser on phone]
  Auth[Firebase Anonymous Auth]
  Flow[Wispr Flow on staff computer]
  Mic[Browser microphone fallback]
  Review[Local transcript and three second review]
  Functions[Firebase Cloud Functions]
  LLM[LLM API]
  DB[Firebase Realtime Database]
  Voice[Staff browser SpeechSynthesis]
  Cache[Last 20 messages cached on each device]
  Export[Customer summary download or share]
  Staff -->|Create session and show QR| Functions
  Staff -->|QR opens join URL| Customer
  Staff --> Auth
  Customer --> Auth
  Flow -->|Finished dictated text| Review
  Mic -->|Interim and final transcript| Review
  Review -->|Prepare privately| Functions
  Review -->|Release after review| Functions
  Functions -->|Simplify or expand text| LLM
  LLM -->|Structured result| Functions
  Functions -->|Validate and publish| DB
  DB -->|Simplified text| Customer
  Customer -->|Tapped or typed reply| Functions
  DB -->|Reply sentence| Staff
  Staff --> Voice
  DB --> Cache
  Staff -->|End session| Functions
  Customer -->|End session| Functions
  Functions -->|Save instruction summary| DB
  DB --> Export
```

Each participant receives an anonymous identity. The QR includes a session ID and an invite secret. The backend pairs one customer with the staff session. Browser clients can read their paired conversation, while server functions control message publication. The OpenAI secret is used by the backend.

# Conversation sequence chart

```mermaid
sequenceDiagram
  participant S as Staff browser
  participant F as Server functions
  participant L as LLM
  participant D as Realtime Database
  participant C as Customer phone
  S->>F: Create session
  F-->>S: Session and invitation
  S-->>C: Customer scans QR
  C->>F: Select Hindi or English and join
  F->>D: Pair customer and reading language
  D-->>S: Connected when both devices are present
  D-->>C: Connected when both devices are present
  S->>S: Dictate and show final transcript
  par Prepare rewrite privately
    S->>F: Prepare this draft version
    F->>L: Simplify using selected language
    L-->>F: Short sentences
    F->>F: Validate numeric facts and sentence lengths
  and Staff review
    S->>S: Three seconds to tap Edit
  end
  alt Staff edits
    S->>S: Cancel automatic release and correct draft
    S->>F: Prepare corrected draft on Send
  else Review finishes
    S->>F: Release prepared draft
  end
  F->>D: Publish validated message once
  D-->>C: Large text and original transcript
  C->>C: New message highlight and supported vibration
  opt Critical instruction
    C->>F: Confirm this exact message
    F->>D: Save confirmation
    D-->>S: Confirmation tick
  end
  C->>F: Quick reply or typed words
  opt Typed reply
    F->>L: Expand to one polite sentence
    L-->>F: Staff-language reply
  end
  F->>D: Publish reply
  D-->>S: Reply text
  S->>S: Speak reply aloud
  C->>F: End and save summary
  F->>L: Select staff instruction references
  L-->>F: Selected references
  F->>D: Save source-based summary
  D-->>C: Numbered instructions for download or sharing
```

The rewrite and review run in parallel. The customer sees the message after both finish and staff authorizes release. The three-second review is implemented. The under-four-second speech-to-screen target and under-five-second pairing target still need device measurements.

# Behavior and component chart

| Situation | Software behavior | Current verification |
| --- | --- | --- |
| Wispr Flow dictation | Inserts finished text into the focused staff field | Integration written, actual Flow test pending |
| Browser microphone | Shows interim text and rejects a short capture or confidence below 0.6 | Code written, browser and accent tests pending |
| Missing recognition metadata | Keeps staff in manual review before Send | Code written |
| Staff taps Edit | Cancels automatic release and retains an editable draft | Regression check passes |
| Rewrite changes literal numbers | Server rejects publication and keeps the draft | Regression check passes |
| Customer taps Please repeat | Staff receives a yellow repeat banner | Code written, live sync test pending |
| Customer taps I do not understand | Sends the reply and requests a five-word rewrite of the viewed staff message | Code written, live LLM test pending |
| Customer confirms dose, amount or date | Records confirmation on the exact published message | Backend contract check passes |
| A request is retried | Reuses its request ID and avoids duplicate publication | Backend contract check passes |
| A connection drops | Reconnects through Firebase and keeps the last 20 messages in browser storage | Code written, real network-loss test pending |
| Session ends | Produces an extractive instruction summary and retains unresolved confirmation warnings | Backend contract check passes |
| Hindi or Indian English playback | Selects an available system voice in the staff reply language | Depends on installed voices and browser testing |

# Current build and local access

The project is saved at `/home/priyanshu/Documents/sunosaathi`. The browser-module artifact is in `dist`. It loads pinned React, Firebase and UI modules from `esm.sh`, so the browser needs internet access. Without Firebase configuration, it displays the setup screen. Fourteen regression checks pass using local validation, review timing and an in-memory backend adapter. The full Vite build, Firebase emulator rules, live LLM behavior and two-device flow remain unverified.

Local launch was attempted in this session. The operating system rejected the server with `listen EPERM` on `127.0.0.1:4173`. A running local preview link is therefore unavailable from this session. The preview server and command are ready for a terminal that permits listening sockets.

```bash
cd /home/priyanshu/Documents/sunosaathi
node scripts/serve.mjs
```

After the server reports successful startup, the staff address is `http://127.0.0.1:4173/staff`. This address belongs to the computer running the command. A phone needs a reachable HTTPS deployment or a properly configured shared preview. The local server includes route fallback for both `/staff` and `/join/{sessionId}`.

After Firebase web configuration is saved, rebuild so it is included in the frontend. With package installation available, use the normal build.

```bash
npm install
npm --prefix functions install
npm run build
npm run preview
```

# Deployment and final acceptance

Once the required inputs are available, the remaining work is to install dependencies, run the full build, deploy Firebase database rules and Functions, deploy the frontend, and test an actual staff computer and customer phone. The OpenAI secret is entered using `firebase functions:secrets:set OPENAI_API_KEY` in the authorized deployment terminal. The database and Functions must use matching configured locations.

| Acceptance check | Required evidence |
| --- | --- |
| QR pairing | Both physical devices show Connected, with the system connection time measured |
| Hinglish delivery | Measure from speech end and separately from final transcript to customer render |
| Numeric and name accuracy | Bilingual review of doses, currency, dates, times, names and medicine names |
| Typed reply speech | Correct staff-language sentence is displayed and spoken once |
| Recovery | Disable and restore a device connection, then check history and duplicate prevention |
| Summary export | Download the instructions and open WhatsApp sharing on the customer phone |
| Accessibility | Check large text, 48 px buttons, dark mode, focus, highlights and available vibration |

