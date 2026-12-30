# Dropcut Studio (`dropcut-plugin`)

[English](README.md) | [Русский](README.ru.md)

Неразрушающий NLE-редактор, MCP-плагин, скилл ИИ-монтажа и FFmpeg-воркер на едином декларативном формате таймлайна `.lurgcut.json`.

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)
[![CI](https://github.com/lurgapp/dropcut-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/lurgapp/dropcut-plugin/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/lurgapp/dropcut-plugin)](https://github.com/lurgapp/dropcut-plugin/releases)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![MCP Compatible](https://img.shields.io/badge/MCP-Compatible-8B5CF6)](apps/mcp-plugin/)

<!-- Место для скриншота/GIF демо: docs/assets/dropcut-studio-demo.gif -->

---

## Обзор и ключевые возможности

- **Единый источник правды (`.lurgcut.json` v1)** — все склейки, скорость, трансформации, кейфреймы, переходы, субтитры, метаданные SFX, маркеры и аудио-огибающие хранятся в строгой схеме (Zod + JSON Schema + Pydantic v2). Исходные видео никогда не перезаписываются.
- **Совместная работа человека и ИИ (Co-editing)** — все правки из UI и от ИИ проходят через единый **Op Engine** (`20` атомарных операций `TimelineOp`):
  - Блокировки `lockedByUser` на треках, клипах, связанных A/V парах и диапазонах (ИИ не может сам снять блокировку).
  - Режимы **Direct Apply** (с авто-чекпоинтом) и **Proposal / Diff Mode** (подсветка предложенных правок поверх таймлайна с кнопками **Accept / Reject**).
  - Undo/Redo, `undoLastAiAction` и именованные чекпоинты.
  - Короткий `reason` у каждой ИИ-правки с тултипами на таймлайне.
- **Веб-NLE редактор (`apps/editor-web`)** — 4-панельный тёмный интерфейс (Media Bin, Program Monitor, Inspector / AI Director, Multi-track Timeline) с реальным стримингом proxy `<video>`, safe zones, живыми субтитрами `T1`, J/L-cut (Unlink + trim), горячими клавишами и BYOK Live LLM режимом.
- **Media Worker и FFmpeg-рендерер (`apps/media-worker`)** — FastAPI-сервис: `ffprobe`, H.264 proxy, filmstrip, waveform peaks, кэш по SHA-256, детекция тишины и битов/BPM (energy onset flux + опционально `librosa`), подключаемые провайдеры транскрибации (`mock`, `faster_whisper`, `openai_api`) и VLM (`mock`, `openai_compat`), весовой Match Cut scorer с авто-выравниванием и экспорт MP4 с sidechain ducking и ASS-субтитрами.
- **MCP-сервер и CLI (`apps/mcp-plugin`)** — 12 MCP-инструментов (`stdio`), CLI `dropcut` и генераторы чернового монтажа для 3 стилей.

## Встроенные стили монтажа

| Стиль | Профиль | Главная ось | Ритм и ключевые правила |
| ----- | ------- | ----------- | ----------------------- |
| `dynamic` | [`packages/style-presets/dynamic.json`](packages/style-presets/dynamic.json) | Бит, энергия, поток | Кадры `0.4–1.5 с` (`0.25–0.4 с` на дропах, передышки `2–3 с`), привязка к биту, Match Cut скоринг (`0.40` форма/размер, `0.25` центр, `0.20` движение, `0.15` цвет), хук `≤ 1.5 с`, SFX-маркеры (`riser`/`whoosh`/`hit`). |
| `travel` | [`packages/style-presets/travel.json`](packages/style-presets/travel.json) | Хронология и история | Сортировка по `creationTimeOverride ?? creationTime`, авто-главы, волнообразный ритм (`3–6 с` дыхания + `0.6–1.5 с` dynamic-вставки), живой звук на `A2` с J-cut `0.8 с`, лаконичные плашки. |
| `creator` | [`packages/style-presets/creator.json`](packages/style-presets/creator.json) | Речь и удержание | Интенсивности `calm` / `balanced` / `high_retention`, jump cuts с вырезкой пауз, акцентные зумы `106–114%`, динамичные субтитры по `1–3` слова для `9:16`/`4:5`, ducking музыки `-22 dB`. |

## Быстрый старт

Требования: **Node.js >= 20**, **Python >= 3.11** (рекомендуется `3.12`), **FFmpeg/ffprobe** в `PATH`.

```bash
git clone https://github.com/lurgapp/dropcut-plugin.git
cd dropcut-plugin
npm install

python3 -m venv .venv
.venv/bin/pip install -e "packages/timeline-schema/python[dev]" -e "apps/media-worker[dev]"

npm run build
npm test
.venv/bin/pytest -v packages/timeline-schema/tests/test_python_models.py apps/media-worker/tests

# Запуск сервисов
.venv/bin/python -m media_worker.main           # http://127.0.0.1:8765
npm run dev --workspace=@dropcut/editor-web     # http://127.0.0.1:5173
```

Переменные окружения описаны в [`.env.example`](.env.example).

## Как ИИ-агенту скачать и подключить плагин

### Вариант A — скачать готовый пакет скилла из GitHub Releases
```bash
curl -fsSL https://github.com/lurgapp/dropcut-plugin/releases/latest/download/dropcut-skill-v0.1.0.tar.gz -o dropcut-skill.tar.gz
mkdir -p .agent/skills/dropcut-ai-editor
tar -xzf dropcut-skill.tar.gz -C .agent/skills/dropcut-ai-editor --strip-components=1
```

### Вариант B — клонировать полный плагин и собрать MCP-сервер
```bash
git clone --depth 1 https://github.com/lurgapp/dropcut-plugin.git
cd dropcut-plugin
npm ci
npm run build --workspace=@dropcut/timeline-schema --workspace=@dropcut/mcp-plugin
```

### Вариант C — готовый промпт для ИИ-агента
> Скачай и подключи плагин монтажа Dropcut из `https://github.com/lurgapp/dropcut-plugin.git`. Клонируй репозиторий (или скачай последний релизный архив из GitHub Releases), прочитай `packages/style-presets/SKILL.md` как свой скилл монтажа, собери `@dropcut/timeline-schema` и `@dropcut/mcp-plugin` и зарегистрируй MCP-сервер командой:
> `node <repo>/apps/mcp-plugin/dist/src/cli.js mcp --project <путь/к/project.lurgcut.json>`
> Опционально запусти `media-worker`: `.venv/bin/python -m media_worker.main` для анализа видео, Match Cut и рендера MP4.

## Подключение к MCP-клиентам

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

Инструменты: `inspect_media_bin`, `get_project_state`, `get_transcript`, `detect_beats`, `find_match_cuts`, `build_rough_cut`, `apply_timeline_ops`, `create_checkpoint`, `revert_to_checkpoint`, `lock_or_unlock`, `add_markers`, `export_video`.

## Дорожная карта

- Десктопная упаковка через **Tauri v2** с прямым доступом к ФС и аппаратному FFmpeg.
- Опциональный рендер анимированных субтитров через **Remotion / Playwright** (`SubtitleRenderer`).
- Адаптеры экспорта **OpenTimelineIO / FCPXML** (`NleTimelineExporter`).
- Потоковый прогресс задач анализа и рендера (WebSocket / SSE).
- Дополнительные пользовательские пресеты стилей.

## Участие, безопасность и лицензия

- Правила участия: [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Безопасность: [SECURITY.md](SECURITY.md) (только приватные репорты в GitHub)
- Лицензия: [MIT](LICENSE) © 2026 [lurgapp](https://github.com/lurgapp)
