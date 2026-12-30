## Summary
<!-- Briefly explain what this PR changes and why. -->

## Checklist
- [ ] All relevant builds and tests pass (`npm run build && npm test` and `.venv/bin/pytest`).
- [ ] Source files stay modular and clean (target ≤ 350 lines, hard ceiling 500 lines).
- [ ] If `packages/timeline-schema/src/schema/` changed: regenerated JSON Schemas (`npm run schema:export`) and synced Pydantic v2 models (`packages/timeline-schema/python/lurgcut_schema/`).
- [ ] If timeline operations (`packages/timeline-schema/src/ops/`) changed: verified `lockedByUser` invariants (track, clip, linked clip, locked ranges, no AI self-unlock) and added/updated tests.
- [ ] Documentation (`README.md`, `README.ru.md`, `SKILL.md`, `CHANGELOG.md`) updated where applicable.
- [ ] No secrets, API keys, personal paths, or heavy media binaries included.
