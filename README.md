# SunoSaathi

React + Tailwind frontend with Firebase Realtime Database, Anonymous Auth and callable Cloud Functions. Staff opens `/staff`. A customer joins using the session QR on a second device. Real conversations require Firebase and an LLM API key.

## Local setup

Requirements are Node 22, npm, a Firebase project with billing enabled for Functions, Realtime Database and Anonymous Authentication enabled, and an OpenAI API key. Use synthetic conversations during initial testing.

1. Run `npm install` in this directory and `npm install` in `functions`.
2. Copy `.env.example` to `.env.local`. Enter your Firebase web app settings. Set the database URL and region to match your project. Configure Realtime Database and Functions in Singapore (`asia-southeast1`) for this source, or change the backend region and frontend environment variable together.
3. Run `npx firebase-tools login`, then `npx firebase-tools use --add` to select your project.
4. Run `npx firebase-tools functions:secrets:set OPENAI_API_KEY`.
5. Run `npm run build`, then `npx firebase-tools deploy --only database,functions,hosting`.
6. Add the Firebase Hosting domain to Firebase Authentication authorized domains. Open the HTTPS hosting URL on staff. Select the staff reply language, test voice playback and start a conversation. Scan with the customer's normal phone camera and select a language.

`npm run dev` starts the local UI. A localhost QR cannot connect a second device. Use the HTTPS deployment for the acceptance checks. No customer app installation or visible account login is required. Wispr Flow must already be installed on the staff computer. Configure Hinglish in Flow when appropriate, tap Dictate with Flow, and use its shortcut in the focused field. Browser microphone support varies. The app receives no audio confidence or duration metadata from Flow.

## Verification

Run `npm test`, `npm run build`, and `npm --prefix functions run check`. Test with two physical devices for QR, timing, speech output, reconnection and vibration. Hindi/Indian English voices depend on the staff operating system. Test voice playback before use. Numbers in literal digit form are validated before publication. Name preservation and equivalent meaning still require bilingual evaluation and the staff review.

Staff messages are prepared privately during the three-second review. Editing invalidates the pending UI revision. Customer quick replies are fixed translations. Typed replies and simpler rewrites use separate language-model calls. Summary generation selects from the validated staff sentences to avoid inventing instructions. Both session participants can end the session. Failed summaries can be retried.

Server data expires after 24 hours and is purged hourly. Browser IndexedDB retains the last 20 messages for refresh and network interruptions. Browser speech recognition can send audio to its provider. The app itself stores text, not audio. API keys remain in server Secret Manager. Database rules deny public access and direct conversation writes.

## Remaining verification limits

This checkout needs real Firebase settings and an LLM key before end-to-end use. The literal-number validator rejects numeral changes, including conversion of `2` to `two`. Common English, Hindi and Hinglish quantity words from zero through ten can become equivalent digits. More complex written quantities, medicine/name preservation, accents and full semantic preservation need manual bilingual evaluation. Recognition quality and latency cannot be guaranteed by browser APIs. Drafts and request IDs survive refresh in sessionStorage. Offline drafts can be sent again after reconnection. Messages are deduplicated by stable request IDs. Vibration is best-effort, with a visible new-message highlight. Speech replay after a page reload is manual. The summary is an extractive instruction list.

## Browser-module build

`npm run build:browser` creates `dist/` using TypeScript and Tailwind without a bundler. It loads pinned React, Firebase and UI modules from `esm.sh` at runtime. This is an alternative for environments with compiler packages already available and no registry access. `SUNOSAATHI_TYPESCRIPT`, `SUNOSAATHI_TAILWIND` and `SUNOSAATHI_TAILWIND_ROOT` can point to existing local compiler installations. The normal Vite build bundles dependencies after installation.

The current browser-module artifact was compiled successfully. The 14 regression checks cover review timing/cancellation, quantities, authorization, private preparation, idempotent publication, critical confirmation and summary retention. Backend tests use an in-memory Database adapter. They do not exercise the Firebase SDK, security-rule emulator, actual LLM, device voices or network latency. A full Vite type-check/build and deployed two-device acceptance test remain pending because this environment denies outbound sockets and has no project credentials.
