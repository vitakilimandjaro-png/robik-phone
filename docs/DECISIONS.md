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
