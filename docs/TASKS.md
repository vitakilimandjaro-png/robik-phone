# Robik — Task Backlog

This backlog separates verified work from proposals. Priorities are provisional and should be reviewed with the user before implementation.

## Immediate handoff / repository hygiene
- [ ] Resolve GitHub integration write permission; verify by creating a small documentation commit and reading it back.
- [ ] Add these four documents to the repository root or `docs/` folder.
- [ ] Ask Codex to fetch/pull the latest `main` branch and confirm it sees the documents.
- [ ] Add a short README describing how to run the phone prototype.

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

## Future capabilities — not implemented yet
- [ ] Camera-based object/situation recognition.
- [ ] Smart-home integration (for example, Home Assistant or MQTT), after requirements and permissions are defined.
- [ ] Persistent shared memory across devices.
- [ ] Mobile robot platform and navigation.
- [ ] Automated test suite and deployment workflow.
