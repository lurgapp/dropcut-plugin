# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, use **GitHub Private Vulnerability Reporting**:
- Open a private advisory at [https://github.com/lurgapp/dropcut-plugin/security/advisories/new](https://github.com/lurgapp/dropcut-plugin/security/advisories/new).

Please include:
- A clear description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof of concept
- Affected version / component (`editor-web`, `media-worker`, `mcp-plugin`, `timeline-schema`, or `style-presets`)

## Security Notes for Self-Hosters
- `media-worker` binds to `127.0.0.1:8765` by default for local single-user workflows. Do **not** expose `media-worker` directly to the public internet without adding authentication, TLS, and strict path allowlisting around `GET /media/file` and `POST /inspect-folder`.
- Never commit `.env` files, API keys (`OPENAI_API_KEY`, `DROPCUT_LLM_API_KEY`, `DROPCUT_VLM_API_KEY`), or private media paths to version control.
