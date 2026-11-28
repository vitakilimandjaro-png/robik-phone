# Robik — Current State

Last reviewed: 2026-11-29

## Repository snapshot
- Repository: `vitakilimandjaro-png/robik-phone`
- Branch inspected: `main`
- Latest tree commit observed during review: `f060727c6336b3156d1eddc963852f30b9c415cf`
- Files observed: `index.html`, `manifest.json`, `icon.svg`
- `index.html` blob observed: `4507f828e86d76e542593d6f43ac2e986fa68485`

## Working prototype
The page currently supports a simple text conversation, rule-based replies, teachable phrase aliases, several avatar states/actions, optional speech output, browser speech recognition where supported, and phone tilt/orientation input.

## Persistence and synchronization
- Learned commands: browser `localStorage` key `robik-rules`.
- Voice toggle: browser `localStorage` key `robik-voice-v2`.
- These settings are local to the browser profile/device. They do not create shared memory between the phone and laptop.
- GitHub commits can be shared with Codex, but the local Codex checkout needs to pull/fetch them.

## Verification boundaries
This is a preliminary inspection of the repository tree and `index.html`, not a complete security, accessibility, compatibility, or architecture audit. No runtime test suite was run as part of this review.

## GitHub write status
The connected GitHub integration could read repository metadata and files. A create-file attempt for this documentation was rejected with HTTP 403 (`Resource not accessible by integration`). Therefore no documentation file or commit has been confirmed in the repository. Do not assume the write permission issue is resolved.
