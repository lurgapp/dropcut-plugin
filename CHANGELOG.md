# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-30

### Added
- **Timeline Schema & Op Engine (`packages/timeline-schema`)**:
  - Strict Zod schema v1 for `.lurgcut.json` projects (`projectMeta`, `mediaAssets`, `tracks`, `clips`, `markers`, `lockedRanges`, `checkpoints`, `pendingProposals`, `opHistory`).
  - JSON Schema exports (`lurgcut.v1.schema.json`, `timeline-op.v1.schema.json`).
  - Mirror Pydantic v2 package (`lurgcut-schema`) with cross-validation tests against the TypeScript fixture.
  - Atomic Op Engine with 20 operations, `lockedByUser` enforcement (track, clip, linked clip, locked ranges, anti-self-unlock for AI), Undo/Redo, `undoLastAiAction`, checkpoints, and `direct` / `propose` Diff mode.
- **AI Editing Skill & Presets (`packages/style-presets`)**:
  - Modular `SKILL.md` with composition rules between styles.
  - Three built-in style profiles: `dynamic.json`, `travel.json`, and `creator.json`.
  - Metadata-only SFX catalog (`assets/sfx/catalog.json`, no bundled unverified audio binaries).
- **Media Worker (`apps/media-worker`)**:
  - FastAPI service with `ffprobe` metadata extraction, H.264 proxy video generation, filmstrip thumbnails, and mono WAV waveform peaks with SHA-256 disk caching.
  - Silence and beat/downbeat/BPM detection (RMS energy onset flux with optional `librosa` backend).
  - Pluggable transcription (`mock`, `faster_whisper`, `openai_api`) and VLM keyframe tagging (`mock`, `openai_compat`).
  - Weighted Match Cut scorer with automatic `scale`/`x`/`y` alignment.
  - Deterministic FFmpeg renderer from `.lurgcut.json` (cuts, speed, `atempo`, sidechain music ducking under speech, ASS subtitles with keyword highlighting, export presets).
  - Media streaming endpoint (`GET /media/file` with HTTP Range support) and BYOK LLM planner endpoint (`POST /ai/plan`).
- **MCP Plugin & CLI (`apps/mcp-plugin`)**:
  - MCP `stdio` server and `dropcut` CLI exposing 12 tools (`inspect_media_bin`, `get_project_state`, `get_transcript`, `detect_beats`, `find_match_cuts`, `build_rough_cut`, `apply_timeline_ops`, `create_checkpoint`, `revert_to_checkpoint`, `lock_or_unlock`, `add_markers`, `export_video`).
  - Algorithmic rough-cut generators for `dynamic`, `travel` (chronology + chapters + J-cut `0.8s`), and `creator` (`calm` / `balanced` / `high_retention` intensities).
- **NLE Web Editor (`apps/editor-web`)**:
  - Four-panel resizable dark workspace (Media Bin, Program Monitor, Inspector / AI Director, Multi-track Timeline).
  - Real proxy `<video>` playback synced to the timeline with safe zones, live `T1` caption overlay, keyboard shortcuts, J/L-cut unlink & trim handles, AI reason markers, `Lock for AI` striping, Diff/Proposal overlay (`Accept` / `Reject`), local folder scanning via `media-worker`, and BYOK Live LLM mode.
