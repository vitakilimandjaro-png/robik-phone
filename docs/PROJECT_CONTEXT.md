# ROBIK — Project Context

Last reviewed: 2026-11-29

## Goal
Robik is a phone-first prototype with a long-term goal of becoming a home assistant/robot. The intended direction is to combine conversation, structured household memory, perception, approved actions, smart-home integrations, and eventually a mobile robotic platform.

## Repository
- GitHub: https://github.com/vitakilimandjaro-png/robik-phone
- Default branch: `main`
- Files observed in the repository: `index.html`, `manifest.json`, `icon.svg`
- The current app is a Russian-language single-page web app. HTML, CSS, and JavaScript are currently combined in `index.html`.

## Verified current features
- Text chat with rule-based responses.
- Built-in actions: dance, freeze, sleep, wake, and simple phrase responses.
- Users can teach phrase aliases and assign an action or text reply.
- Learned rules are stored in browser `localStorage` under `robik-rules`.
- Voice output uses the browser Speech Synthesis API; its setting is stored under `robik-voice-v2`.
- Speech input uses SpeechRecognition when available. The interface offers iPhone keyboard dictation as a fallback.
- Phone orientation is read through `deviceorientation`; permission is requested on platforms that require it.
- PWA metadata is linked through `manifest.json`; the app icon is `icon.svg`.

## Current limitations
- This is a browser prototype, not yet an autonomous robot or connected smart-home system.
- Learned rules are local to a browser/device; they are not synchronized between phone and laptop.
- The inspected repository does not currently establish a backend, cloud database, authentication, shared memory, camera perception, MQTT, Home Assistant, or ROS 2 integration.
- Speech and orientation APIs vary by browser and device.
- Planned capabilities must not be described as implemented.

## Architecture principles
1. Preserve the working phone prototype while evolving it incrementally.
2. Separate memory, perception, decision-making, integrations, and UI as the project grows.
3. Put deterministic safety checks between AI suggestions and real-world actions.
4. Do not transmit camera, microphone, or household data to third parties without explicit consent.
5. Prefer local processing for routine/private tasks; use cloud AI only when useful and authorized.
6. Keep documentation current so ChatGPT and Codex can resume from the same project facts.

## Working agreement
- Inspect the latest repository state and relevant files before editing.
- Compare current versions before writing; do not overwrite changes from Codex or the user.
- Make small, reviewable commits with clear messages.
- Record meaningful decisions and update `CURRENT_STATE.md` and `TASKS.md`.
- Do not deploy or publish to a live site without explicit user approval.
- GitHub is the shared source of truth for committed files. A local Codex checkout must still fetch/pull changes; it does not update automatically.
