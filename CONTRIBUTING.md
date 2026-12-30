# Contributing to Dropcut Studio

Thank you for your interest in contributing to **dropcut-plugin**!

## Local Setup

### Prerequisites
- Node.js >= 20 (tested with Node 22)
- Python >= 3.11 (recommended: 3.12)
- `ffmpeg` and `ffprobe` in `PATH`

### Install Dependencies
```bash
npm install
python3 -m venv .venv
.venv/bin/pip install -e "packages/timeline-schema/python[dev]" -e "apps/media-worker[dev]"
```

Optional local Whisper / librosa backends:
```bash
.venv/bin/pip install -e "apps/media-worker[analysis]"
```

### Run Builds & Tests
```bash
# Export JSON Schemas from Zod
npm run schema:export

# Build all JS/TS workspaces
npm run build

# Run TypeScript tests (timeline-schema + mcp-plugin)
npm test

# Run Python tests (Pydantic cross-validation + media-worker + FFmpeg + FastAPI)
.venv/bin/pytest -v packages/timeline-schema/tests/test_python_models.py apps/media-worker/tests
```

## Commit Style

We use [Conventional Commits](https://www.conventionalcommits.org/):
- `feat:` — new feature
- `fix:` — bug fix
- `docs:` — documentation changes
- `test:` — tests only
- `chore:` — maintenance, dependencies, tooling
- `ci:` — GitHub Actions or workflow updates

## Pull Request Rules
1. Keep changes focused and modular (target ≤ 350 lines per source file, hard limit 500 lines).
2. If you change `packages/timeline-schema/src/schema/`, regenerate the JSON schemas (`npm run schema:export`) and keep `packages/timeline-schema/python/lurgcut_schema/` in sync.
3. If you touch timeline operations (`packages/timeline-schema/src/ops/`), make sure `lockedByUser` invariants are preserved and covered by tests.
4. Ensure both `npm test` and `pytest` pass locally before opening a PR.

## Adding a Custom Editing Style Preset

1. Add a JSON profile under `packages/style-presets/<style-id>.json` following the structure of `dynamic.json`, `travel.json`, or `creator.json`.
2. Document its primary axis, rhythm rules, transitions, audio rules, and composability with other styles in `packages/style-presets/SKILL.md`.
3. Validate JSON syntax before committing:
   ```bash
   node -e "JSON.parse(require('fs').readFileSync('packages/style-presets/<style-id>.json','utf8'))"
   ```
4. If you also want automated rough-cut generation in `mcp-plugin`, add a matching builder under `apps/mcp-plugin/src/rough-cut/` and add tests in `apps/mcp-plugin/tests/rough-cut.test.ts`.
