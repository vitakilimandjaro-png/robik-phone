# ROBIK — Project Context

Last reviewed: 2026-11-30

## Goal
Robik is a phone-first prototype with a long-term goal of becoming a home assistant/robot. The intended direction is to combine conversation, structured household memory, perception, approved actions, smart-home integrations, and eventually a mobile robotic platform.

## Repository
- GitHub: https://github.com/vitakilimandjaro-png/robik-phone
- Default branch: `main`
- Core app files include `index.html`, `manifest.json`, and `icon.svg`; the photo-analysis backend and tests live under `server/`.
- The current app is a Russian-language single-page web app. HTML, CSS, and browser JavaScript are currently combined in `index.html`.

## Verified current features
- Text chat with rule-based responses.
- Built-in actions: dance, freeze, sleep, wake, and simple phrase responses.
- Users can teach phrase aliases and assign an action or text reply.
- Learned rules are stored in browser `localStorage` under `robik-rules`.
- Voice output uses the browser Speech Synthesis API; its setting is stored under `robik-voice-v2`.
- Speech input uses SpeechRecognition when available. The interface offers iPhone keyboard dictation as a fallback.
- Phone orientation is read through `deviceorientation`; permission is requested on platforms that require it.
- PWA metadata is linked through `manifest.json`; the app icon is `icon.svg`.
- The PWA has an explicit photo selection/preview/consent flow. The browser sends a photo only after the user presses the analysis button. OpenAI image forwarding is controlled by `OPENAI_SEND_IMAGE` and defaults to off.
- Partial results: if Roboflow succeeds and OpenAI fails, the server returns `200` with Roboflow detections and an `interpretationError`. The frontend renders detections independently of OpenAI.
- Automated tests exist for the backend (`server/server.test.js`, `node:test`, mocks only, no real keys).

## Current limitations
- This is a browser prototype, not yet an autonomous robot or connected smart-home system.
- Learned rules are local to a browser/device; they are not synchronized between phone and laptop.
- Roboflow integration uses Direct Model Inference (base64 form-urlencoded). Workflow API is not implemented. Real Roboflow/OpenAI keys, a selected model, HTTPS hosting, and real apartment photos have **not** been used for an end-to-end test yet. Hosted Bearer authentication remains to be verified by a real request.
- The backend uses Node built-ins only and runs on Node.js 18+ (`fetch` and `AbortSignal.timeout`).
- Speech and orientation APIs vary by browser and device.
- Planned capabilities must not be described as implemented.

## Architecture principles
1. Preserve the working phone prototype while evolving it incrementally.
2. Separate memory, perception, decision-making, integrations, and UI as the project grows.
3. Put deterministic safety checks between AI suggestions and real-world actions.
4. Do not transmit camera, microphone, or household data to third parties without explicit consent.
5. Use cloud AI only when useful and explicitly authorized for this first perception phase; local models are out of scope.
6. Keep documentation current so ChatGPT and Codex can resume from the same project facts.

## Working agreement
- Inspect the latest repository state and relevant files before editing.
- Compare current versions before writing; do not overwrite changes from Codex or the user.
- Make small, reviewable commits with clear messages.
- Record meaningful decisions and update `CURRENT_STATE.md` and `TASKS.md`.
- Do not deploy or publish to a live site without explicit user approval.
- GitHub is the shared source of truth for committed files. A local Codex checkout must still fetch/pull changes; it does not update automatically.
- Do not claim that external API integration works until a real request with real keys has been executed and its result recorded (without secrets).


**Access model update:** password/session login has been removed for the trusted home-Wi-Fi prototype. The analysis endpoint relies on Origin validation, rate limiting, explicit consent, and image validation; these do not authenticate LAN clients. Keep the service off the public internet.
