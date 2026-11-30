# Robik — Decision Log

## 2026-11-29 — Shared project record
**Decision:** Use the GitHub repository `vitakilimandjaro-png/robik-phone` as the shared source of truth for committed project code and documentation.

**Reason:** ChatGPT and Codex operate in separate workspaces. A common Git repository plus concise project documents gives both workflows a durable handoff point.

**Consequences:**
- Commit meaningful code and documentation changes to GitHub.
- Before editing, inspect the latest branch and file versions.
- Codex must fetch/pull commits into its local checkout.
- A successful GitHub read does not prove write access; verify every write by its returned commit and/or by reading the file back.

## 2026-11-29 — Local command storage
**Observation:** The current prototype stores learned rules in browser `localStorage` (`robik-rules`) and the voice toggle in `localStorage` (`robik-voice-v2`).

**Consequence:** This is device/browser-local persistence, not cross-device synchronization. A future shared-memory feature needs an explicitly designed backend or synchronization mechanism.

## 2026-11-29 — Safety and privacy principles
**Decision:** Real-world actions must pass deterministic safety checks. Camera, microphone, and household data must not be sent to third parties without explicit user consent.

## 2026-11-30 — First camera perception slice
**Decision:** Keep the existing single-page PWA and add a minimal same-origin Node.js backend using built-in Node modules. The first path is photo → Roboflow Serverless Cloud API → OpenAI Responses API → existing chat, with Roboflow detections displayed separately.

**Privacy/security:** Photos are held in memory only by the app/backend, require explicit user consent and an explicit submit action, and are not written to disk or logs. Only Roboflow detections and a user question go to OpenAI by default; forwarding the image is controlled by `OPENAI_SEND_IMAGE`. API keys remain server-side. The backend uses a password session, same-origin checks, request limits, MIME/signature validation, and no CORS.

**Boundaries:** No autonomous actions, future pet scenarios, model selection, hosting selection, paid plan, or deployment are included. Roboflow project/version, OpenAI model, account keys, and HTTPS hosting remain operator configuration.

## 2026-11-30 — Roboflow Direct Model Inference uses base64 form-urlencoded
**Context:** An earlier scaffold sent the photo as `multipart/form-data` with a field named `file`.

**Problem:** The Direct Model Inference request format used by this project is a raw base64 image in the request body with `Content-Type: application/x-www-form-urlencoded`; multipart with a `file` field is not used.

**Decision:** Use Direct Model Inference, not Workflow API, for this stage. Send the image as a raw base64 string in the request body with `Content-Type: application/x-www-form-urlencoded` and `Authorization: Bearer`. The Bearer header is the selected implementation, but hosted endpoint authentication must still be confirmed by the first real request; if rejected, check current Roboflow documentation before changing the credential transport.

**Consequences:**
- `callRoboflow` in `server/server.js` sends raw base64 instead of multipart.
- The `ROBOFLOW_MODEL_ID` validation (`slug/version`, numeric version) is kept — it matches the Direct Model Inference URL shape.
- If the user later moves to Workflow API, `ROBOFLOW_MODEL_ID` becomes insufficient — a separate `ROBOFLOW_WORKFLOW_ID` (or equivalent) would be needed, and the request body becomes JSON with `inputs.image = { type: "base64", value: "..." }`.

## 2026-11-30 — Partial results when OpenAI fails
**Context:** The initial `/api/analyze` awaited Roboflow and OpenAI in a single try/catch, so an OpenAI failure produced a `502` and discarded successful Roboflow detections.

**Decision:** Wrap only the OpenAI call in its own try/catch. On OpenAI failure, return `200` with `detections`, `interpretation: null`, and a non-empty `interpretationError`. The frontend renders detections independently of OpenAI and shows a separate bot message for the error.

**Consequence:** The user always sees what Roboflow detected, even if interpretation is temporarily unavailable (missing model, quota, outage). Roboflow failures remain `502`, because there is nothing to interpret.

## 2026-11-30 — Testability: `require.main === module`
**Context:** `node:test` needs to start and stop the server inside the test process, and to mock `global.fetch`.

**Decision:** Move `server.listen(...)` and signal handlers into `if (require.main === module) { ... }`, and add `module.exports = { server, config }` at the end of `server/server.js`.

**Consequence:** Importing `server/server.js` from `server/server.test.js` does not start the server. Running `node server/server.js` behaves exactly as before. This is the only change made for testability; no other architectural change was introduced.


## Home-LAN prototype: password authentication removed

Password/session authentication has been removed from the photo-analysis endpoint and phone UI at the user's request. The prototype is intended to run only on a trusted home Wi-Fi network. Origin validation, no-CORS behavior, request rate limiting, explicit photo consent, image size/type/signature validation, and security headers remain enabled. These controls are not authentication: any device able to reach the server on the LAN may call the analysis endpoint. Bind to the LAN interface (`HOST=0.0.0.0`) and set `APP_ORIGIN` to the laptop's exact private-LAN address and port. Do not expose the port to the public internet or configure router port forwarding.
