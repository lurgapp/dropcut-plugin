from __future__ import annotations

from pathlib import Path
from typing import Optional, Protocol

from lurgcut_schema import Clip, TimelineProject


class SubtitleRenderer(Protocol):
    """Extension point so ASS subtitles can later be swapped for Remotion/Playwright overlays."""

    def render_overlay(self, project: TimelineProject, width: int, height: int, out_dir: Path) -> Optional[Path]: ...


def _ms_to_ass_time(ms: float) -> str:
    total_cs = max(0, int(round(ms / 10.0)))
    hours = total_cs // 360000
    minutes = (total_cs % 360000) // 6000
    seconds = (total_cs % 6000) // 100
    cs = total_cs % 100
    return f"{hours}:{minutes:02d}:{seconds:02d}.{cs:02d}"


def _escape_ass_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("\n", "\\N").replace("{", "(").replace("}", ")")


def _format_highlighted_text(clip: Clip) -> str:
    data = clip.textData
    if data is None:
        return ""
    text = _escape_ass_text(data.text)
    for hw in data.highlightWords:
        word = _escape_ass_text(hw.word)
        if not word:
            continue
        # ASS uses &HBBGGRR& color syntax; default warm amber highlight
        color_tag = r"{\c&H000BB5F5&}"
        reset_tag = r"{\c&H00FFFFFF&}"
        if word in text:
            text = text.replace(word, f"{color_tag}{word}{reset_tag}", 1)
    return text


def _alignment_for_position(position: str) -> int:
    if position == "top":
        return 8
    if position == "center":
        return 5
    return 2


def build_ass_content(project: TimelineProject, width: int, height: int) -> Optional[str]:
    """Generates an ASS subtitle document from all text clips on non-hidden text tracks."""
    hidden_tracks = {t.id for t in project.tracks if t.hidden}
    text_clips = [
        c
        for c in project.clips
        if c.textData is not None and c.trackId not in hidden_tracks
    ]
    if not text_clips:
        return None

    base_font_size = max(24, int(round(min(width, height) * 0.045)))
    bold_font_size = int(round(base_font_size * 1.25))
    margin_v = max(36, int(round(height * 0.08)))

    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Default,DejaVu Sans,{base_font_size},&H00FFFFFF,&H0000FFFF,&H00101010,&H80000000,"
        f"1,0,0,0,100,100,0,0,1,3,1,2,40,40,{margin_v},1",
        f"Style: BoldDynamic,DejaVu Sans,{bold_font_size},&H00FFFFFF,&H0000FFFF,&H00000000,&H90000000,"
        f"1,0,0,0,100,100,0,0,1,4,2,2,36,36,{margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    for clip in sorted(text_clips, key=lambda c: c.startMs):
        data = clip.textData
        if data is None:
            continue
        style_name = "BoldDynamic" if data.stylePreset == "bold_dynamic_captions" else "Default"
        align = _alignment_for_position(data.position)
        start = _ms_to_ass_time(clip.startMs)
        end = _ms_to_ass_time(clip.startMs + clip.durationMs)
        formatted = _format_highlighted_text(clip)
        prefix = f"{{\\an{align}}}"
        if data.animation == "fade":
            prefix += r"{\fad(150,150)}"
        elif data.animation == "pop":
            prefix += r"{\fscx112\fscy112\t(0,120,\fscx100\fscy100)}"
        lines.append(f"Dialogue: 0,{start},{end},{style_name},,0,0,0,,{prefix}{formatted}")

    return "\n".join(lines) + "\n"


class AssSubtitleRenderer:
    """Default ASS subtitle renderer compatible with FFmpeg libass filter."""

    def render_overlay(self, project: TimelineProject, width: int, height: int, out_dir: Path) -> Optional[Path]:
        content = build_ass_content(project, width, height)
        if content is None:
            return None
        out_dir.mkdir(parents=True, exist_ok=True)
        ass_path = out_dir / "captions.ass"
        ass_path.write_text(content, encoding="utf-8")
        return ass_path
