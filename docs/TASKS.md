# Robik — Task Backlog

This backlog separates verified work from proposals. Priorities are provisional and should be reviewed with the user before implementation.

## Immediate handoff / repository hygiene
- [ ] Resolve GitHub integration write permission; verify by creating a small documentation commit and reading it back.
- [ ] Add these four documents to the repository root or `docs/` folder.
- [ ] Ask Codex to fetch/pull the latest `main` branch and confirm it sees the documents.
- [x] Add a short README describing how to run the phone prototype.
- [x] Update README Roboflow section to base64 form-urlencoded (Direct Model Inference).

## Understand and stabilize the current prototype
- [ ] Run the app on the target iPhone/browser and record actual compatibility.
- [ ] Test speech output, speech input fallback, orientation permission, and learned-command persistence.
- [ ] Add basic error handling and user-visible status for unavailable browser APIs.
- [ ] Decide whether learned commands should remain device-local or eventually sync across devices.

## Plan the next architecture step
- [ ] Define the first shared-memory use case before choosing a backend.
- [ ] Define data ownership, retention, export, and deletion rules for household information.
- [ ] Define a permission model for sensors, integrations, and actions.
- [ ] Keep AI-generated action proposals behind deterministic validation and user-configurable safety limits.
- [ ] If the deployment moves behind a reverse proxy, add `X-Forwarded-For` handling to `rateLimit` (currently keyed on `req.socket.remoteAddress`).

## Future capabilities — not implemented yet
- [ ] Camera-based object/situation recognition beyond the first photo slice.
- [ ] Bounding-box overlay on the preview photo.
- [ ] Smart-home integration (for example, Home Assistant or MQTT), after requirements and permissions are defined.
- [ ] Persistent shared memory across devices.
- [ ] Mobile robot platform and navigation.
- [ ] Automated deployment workflow (separate from tests).
- [ ] Workflow API support for Roboflow (only if a concrete need appears; Direct Model Inference is the current path).

## First photo perception integration — implementation scaffold
- [x] Add phone photo/gallery selection, preview, explicit consent, and analyze button.
- [x] Add minimal Node.js API, server-side Roboflow/OpenAI adapters, and unauthenticated LAN-only access.
- [x] Keep Roboflow detections separate from OpenAI interpretation; make OpenAI image forwarding configurable.
- [x] P1: Fix Roboflow request to Direct Model Inference (base64 body, `application/x-www-form-urlencoded`, Bearer auth).
- [x] P2: Return partial results when OpenAI fails; render detections independently on the frontend.
- [x] P4: Add `node:test` tests covering validation, no-password LAN access, Roboflow request format, full success, and partial-result path.
- [x] Make `server.js` importable for tests (`require.main === module`, `module.exports`), keeping `node server/server.js` behavior unchanged.
- [ ] Configure real Roboflow API key and project/version on the server.
- [ ] Configure OpenAI API key and user-selected model on the server.
- [ ] Choose HTTPS hosting/origin and deploy only after explicit approval.
- [ ] Run end-to-end tests on real apartment photos and record model quality/cost observations.
- [ ] Verify photo capture, existing chat, speech, orientation, and passwordless LAN access behavior on target phone/browser.
- [ ] Exercise the partial-result path with real keys (Roboflow OK + OpenAI intentionally failing) and record the result.

## Known non-blockers (recorded for later)
- `safeDetections` accepts both `predictions` and `outputs[].predictions`. The Direct Model Inference endpoint returns `predictions`; the `outputs` branch is a defensive fallback.
- `rateLimit` uses `req.socket.remoteAddress`, which collapses all clients behind a reverse proxy into one bucket. Fine for local run; needs proxy awareness before HTTPS hosting.
- `server/server.test.js` reads `captured.headers["Content-Type"]` as a plain property. If `server.js` later switches to `new Headers(...)`, the test must use `.get("Content-Type")`.
