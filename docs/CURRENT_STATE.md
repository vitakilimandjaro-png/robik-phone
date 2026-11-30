# Robik — Current State

Last reviewed: 2026-11-30

## Repository snapshot
- Repository: `vitakilimandjaro-png/robik-phone`
- Branch inspected: `main`
- Branch at start of implementation: `main`, HEAD `ea4f93c`
- Added a dependency-free Node.js server and photo-analysis UI scaffold; these changes are uncommitted in this working copy.
- Full setup is in `README.md`; no actual provider credentials, host, or models are committed.

## Working prototype
The page currently supports a simple text conversation, rule-based replies, teachable phrase aliases, several avatar states/actions, optional speech output, browser speech recognition where supported, and phone tilt/orientation input.

## First camera perception slice (P1 + P2 applied)
The PWA has an explicit photo selection / preview / consent flow and a same-origin Node.js backend (`server/server.js`). The analysis path is:

1. Frontend sends `POST /api/analyze` with `imageDataUrl` (base64 data URL), optional question, and explicit `consent: true`.
2. Backend validates origin, request rate, explicit consent, format, size (≤ 5 MB), and MIME signature. Password sessions are removed for trusted home-LAN use.
3. Backend calls Roboflow **Direct Model Inference** at `https://serverless.roboflow.com/{project-slug}/{version}` with `Authorization: Bearer <KEY>`, `Content-Type: application/x-www-form-urlencoded`, and the raw base64 image as the request body.
4. Backend calls OpenAI Responses API. Image forwarding to OpenAI is controlled by `OPENAI_SEND_IMAGE`; default is `false`.
5. Backend returns `{ detections, interpretation, interpretationError, openAIImageEnabled }`. If OpenAI fails after Roboflow succeeded, the server still returns `200` with `interpretation: null` and a non-empty `interpretationError`. The frontend renders detections independently of OpenAI and shows a separate bot message for the interpretation error.

If Roboflow fails, the server returns `502` with a descriptive error; there is nothing to interpret.

## Automated tests
`server/server.test.js` uses only `node:test` and `node:assert/strict`. `global.fetch` is replaced with a mock router; no real network calls, no real keys. Coverage: auth-required routes, consent validation, invalid image, Roboflow request format (base64 form-urlencoded), full success, Roboflow-OK + OpenAI-fail (partial result), Roboflow fail.

To allow tests to control server lifecycle, `server/server.js` uses `if (require.main === module)` for `server.listen(...)` and exports `{ server, config }`. Normal `node server/server.js` still starts the server as before.

## Persistence and synchronization
- Learned commands: browser `localStorage` key `robik-rules`.
- Voice toggle: browser `localStorage` key `robik-voice-v2`.
- These settings are local to the browser profile/device. They do not create shared memory between the phone and laptop.
- GitHub commits can be shared with Codex, but the local Codex checkout needs to pull/fetch them.

## Verification boundaries
**No end-to-end provider test has been run.** Real Roboflow/OpenAI credentials, a selected OpenAI model, HTTPS hosting, and real apartment photos are still required. All automated tests use mocks. The claim "the integration works" is not made until a real end-to-end run is performed and its result is recorded. Roboflow Bearer authentication also remains to be confirmed by a real hosted inference request.

## GitHub write status
The connected GitHub integration could read repository metadata and files. A create-file attempt for this documentation was rejected with HTTP 403 (`Resource not accessible by integration`). Therefore no documentation file or commit has been confirmed in the repository. Do not assume the write permission issue is resolved.


**Access model update:** password/session login has been removed for the trusted home-Wi-Fi prototype. The analysis endpoint relies on Origin validation, rate limiting, explicit consent, and image validation; these do not authenticate LAN clients. Keep the service off the public internet.
