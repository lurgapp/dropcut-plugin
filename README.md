# Dropcut Studio (`dropcut-plugin`)

[English](README.md) | [Русский](README.ru.md)

AI-assisted non-destructive NLE editor, MCP plugin, editing skill, and FFmpeg render worker built around a single `.lurgcut.json` timeline format.

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)
[![CI](https://github.com/lurgapp/dropcut-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/lurgapp/dropcut-plugin/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/lurgapp/dropcut-plugin)](https://github.com/lurgapp/dropcut-plugin/releases)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![MCP Compatible](https://img.shields.io/badge/MCP-Compatible-8B5CF6)](apps/mcp-plugin/)

<!-- Add demo screenshot or GIF here: docs/assets/dropcut-studio-demo.gif -->

---

## Overview & Key Features

- **Non-Destructive Timeline JSON (`.lurgcut.json` v1)** — All cuts, speed ramps, transforms, keyframes, transitions, captions, SFX metadata, markers, and audio envelopes live in a strict declarative file validated by Zod, JSON Schema, and Pydantic v2. Source video files are never modified.
- **Human + AI Co-editing** — Every UI edit and AI edit passes through the same **Op Engine** (`20` atomic `TimelineOp` actions) with:
  - `lockedByUser` protection on tracks, clips, linked A/V pairs, and locked time ranges (AI cannot self-unlock).
  - **Direct Apply** (auto-creates a checkpoint first) and **Proposal / Diff Mode** (highlights proposed changes on the timeline for **Accept / Reject**).
  - Undo/Redo, `undoLastAiAction`, and named checkpoints.
  - Short `reason` metadata stored per edit and surfaced as timeline tooltips.
- **Browser NLE Editor (`apps/editor-web`)** — Minimal dark four-panel workspace (Media Bin, Program Monitor, Inspector / AI Director, Multi-track Timeline) with real HTTP Range proxy `<video>` playback, safe zones, live `T1` caption overlay, J/L-cut unlink & trim handles, keyboard shortcuts, and BYOK Live LLM mode.
- **Media Worker & Deterministic FFmpeg Render (`apps/media-worker`)** — FastAPI worker for `ffprobe`, H.264 proxy generation, filmstrip thumbnails, waveform peaks, SHA-256 disk caching, silence & beat/BPM detection (energy onset flux + optional `librosa`), pluggable transcription (`mock`, `faster_whisper`, `openai_api`), VLM keyframe tagging (`mock`, `openai_compat`), weighted Match Cut scoring with auto-alignment, and MP4 rendering with sidechain music ducking and ASS subtitles.
- **MCP Server & CLI (`apps/mcp-plugin`)** — Connects AI agents over `stdio` MCP or shell CLI with 12 tools and algorithmic rough-cut builders for all 3 styles.

## Built-in Editing Styles

| Style | Profile | Primary Axis | Rhythm & Key Mechanics |
| ----- | ------- | ------------ | ---------------------- |
| `dynamic` | [`packages/style-presets/dynamic.json`](packages/style-presets/dynamic.json) | Beat, energy, flow | `0.4–1.5s` shots (`0.25–0.4s` on drops, `2–3s` breathers), beat snapping, Match Cut scorer (`0.40` shape/size, `0.25` center, `0.20` motion, `0.15` color), hook `≤ 1.5s`, SFX markers (`riser`/`whoosh`/`hit`). |
| `travel` | [`packages/style-presets/travel.json`](packages/style-presets/travel.json) | Chronology & story | Sorted by `creationTimeOverride ?? creationTime`, auto chapter markers, wave rhythm (`3–6s` breathing + `0.6–1.5s` dynamic inserts on road/food/details), `A2` live ambient with `0.8s` J-cuts, minimal location cards. |
| `creator` | [`packages/style-presets/creator.json`](packages/style-presets/creator.json) | Speech & retention | `calm` / `balanced` / `high_retention` intensities, silence-cut jump cuts, alternating emphasis zooms (`106–114%`), dynamic `1–3` word captions for `9:16`/`4:5`, music ducking (`-22 dB` target). |

## Architecture

```text
AI Agent / SKILL.md ──▶ MCP Plugin (stdio / CLI) ──┐
                                                   ├──▶ Timeline Op Engine (.lurgcut.json v1)
Human (editor-web)  ──▶ React + Zustand NLE UI  ───┘         │
                                                             ▼
                                                   Media Worker (FastAPI)
                                          ffprobe · proxy · beats · Match Cut · FFmpeg
```

```text
dropcut-plugin/
├── packages/
│   ├── timeline-schema/   # Zod schema v1, Op Engine, JSON Schema, Pydantic v2 mirror
│   └── style-presets/     # SKILL.md + dynamic.json, travel.json, creator.json
├── apps/
│   ├── editor-web/        # 4-panel React + TypeScript + Tailwind + Zustand NLE UI
│   ├── media-worker/      # Python FastAPI analysis, Match Cut, streaming, FFmpeg export
│   └── mcp-plugin/        # MCP stdio server, CLI (`dropcut`), rough-cut generators
├── assets/sfx/            # Metadata-only SFX catalog (no unverified audio binaries)
└── examples/              # Guide to generating a lightweight demo project
```

## Prerequisites

- **Node.js** `>= 20` (tested on Node 22)
- **Python** `>= 3.11` (recommended `3.12`)
- **FFmpeg & ffprobe** available in `PATH`

## Quick Start

```bash
# 1. Clone and install dependencies
git clone https://github.com/lurgapp/dropcut-plugin.git
cd dropcut-plugin
npm install

# 2. Set up Python environment for media-worker & Pydantic models
python3 -m venv .venv
.venv/bin/pip install -e "packages/timeline-schema/python[dev]" -e "apps/media-worker[dev]"
# Optional local Whisper & librosa:
# .venv/bin/pip install -e "apps/media-worker[analysis]"

# 3. Build TypeScript packages & run tests
npm run build
npm test
.venv/bin/pytest -v packages/timeline-schema/tests/test_python_models.py apps/media-worker/tests

# 4. Run local services
.venv/bin/python -m media_worker.main           # http://127.0.0.1:8765
npm run dev --workspace=@dropcut/editor-web     # http://127.0.0.1:5173
```

Optional environment variables are documented in [`.env.example`](.env.example).

## How AI Agents Download & Install This Plugin

Give your AI agent either the **skill archive** (lightweight editing rules + presets) or the **full repository** (skill + MCP server + CLI + media worker).

### Option A — Download the Skill Pack from GitHub Releases
```bash
# Latest release tarball (contains SKILL.md, style presets, JSON schemas, SFX catalog)
curl -fsSL https://github.com/lurgapp/dropcut-plugin/releases/latest/download/dropcut-skill-v0.1.0.tar.gz -o dropcut-skill.tar.gz
mkdir -p .agent/skills/dropcut-ai-editor
tar -xzf dropcut-skill.tar.gz -C .agent/skills/dropcut-ai-editor --strip-components=1
```

### Option B — Clone Full Plugin + Build MCP Server
```bash
git clone --depth 1 https://github.com/lurgapp/dropcut-plugin.git
cd dropcut-plugin
npm ci
npm run build --workspace=@dropcut/timeline-schema --workspace=@dropcut/mcp-plugin
```

### Option C — Copy-Paste Prompt for an AI Agent
> Download and install the Dropcut editing plugin from `https://github.com/lurgapp/dropcut-plugin.git`. Clone the repo (or download the latest release archive from GitHub Releases), read `packages/style-presets/SKILL.md` as your editing skill, build `@dropcut/timeline-schema` and `@dropcut/mcp-plugin`, and register the MCP server command:
> `node <repo>/apps/mcp-plugin/dist/src/cli.js mcp --project <path/to/project.lurgcut.json>`
> Optional: start the media worker with `.venv/bin/python -m media_worker.main` for real `ffprobe`/proxy/Match Cut analysis and MP4 rendering.

## Agent & MCP Integration

Add this entry to any MCP-compatible client config (adjust absolute paths):

```json
{
  "mcpServers": {
    "dropcut-studio": {
      "command": "node",
      "args": [
        "/path/to/dropcut-plugin/apps/mcp-plugin/dist/src/cli.js",
        "mcp",
        "--project",
        "/path/to/project.lurgcut.json",
        "--worker",
        "http://127.0.0.1:8765"
      ]
    }
  }
}
```

### Available MCP Tools
`inspect_media_bin`, `get_project_state`, `get_transcript`, `detect_beats`, `find_match_cuts`, `build_rough_cut`, `apply_timeline_ops`, `create_checkpoint`, `revert_to_checkpoint`, `lock_or_unlock`, `add_markers`, `export_video`.

### CLI Usage
```bash
node apps/mcp-plugin/dist/src/cli.js init --project demo.lurgcut.json --name "Demo" --aspect 9:16 --style creator
node apps/mcp-plugin/dist/src/cli.js inspect --project demo.lurgcut.json --folder /path/to/videos
node apps/mcp-plugin/dist/src/cli.js rough-cut --project demo.lurgcut.json --style creator --intensity balanced --mode propose
node apps/mcp-plugin/dist/src/cli.js state --project demo.lurgcut.json
node apps/mcp-plugin/dist/src/cli.js export --project demo.lurgcut.json --out out.mp4 --preset reels_1080x1920
```

## Adding Custom Styles

See [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-custom-editing-style-preset) — drop a new JSON profile into `packages/style-presets/`, document composition rules in `SKILL.md`, and optionally add a rough-cut builder under `apps/mcp-plugin/src/rough-cut/`.

## Roadmap

- Desktop packaging via **Tauri v2** for direct filesystem and hardware-accelerated FFmpeg access.
- Optional **Remotion / Playwright** animated caption & motion-graphics overlay renderer implementing the `SubtitleRenderer` protocol.
- **OpenTimelineIO / FCPXML** interchange adapters implementing `NleTimelineExporter`.
- Real-time **WebSocket/SSE** progress streaming for long analysis and render jobs.
- Community-contributed style presets.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please report security issues privately via GitHub Private Vulnerability Reporting. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 [lurgapp](https://github.com/lurgapp)
