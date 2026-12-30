from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional

from lurgcut_schema import MediaAsset, SceneKeyframe, VisualDescriptor

WEIGHT_SHAPE_AND_SIZE = 0.40
WEIGHT_SUBJECT_CENTER = 0.25
WEIGHT_MOTION_VECTOR = 0.20
WEIGHT_DOMINANT_COLOR = 0.15


@dataclass(frozen=True)
class TransformAlignment:
    scale: float
    x: float
    y: float


@dataclass(frozen=True)
class MatchCutCandidate:
    source_asset_id: str
    source_keyframe_id: str
    source_time_ms: float
    target_asset_id: str
    target_keyframe_id: str
    target_time_ms: float
    score: float
    breakdown: dict[str, float]
    alignment: TransformAlignment
    reason: str


def _hex_to_rgb(color: str) -> Optional[tuple[int, int, int]]:
    cleaned = color.strip().lstrip("#")
    if len(cleaned) != 6:
        return None
    try:
        return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
    except ValueError:
        return None


def _bbox_center(desc: VisualDescriptor) -> tuple[float, float]:
    if desc.subjectBBox is None:
        return (0.5, 0.5)
    b = desc.subjectBBox
    return (b.x + b.w / 2.0, b.y + b.h / 2.0)


def _score_shape_and_size(a: VisualDescriptor, b: VisualDescriptor) -> float:
    if a.shape == "none" or b.shape == "none" or a.shape != b.shape:
        return 0.0
    scale_a = a.shapeScale or (
        ((a.subjectBBox.w + a.subjectBBox.h) / 2.0) if a.subjectBBox else 0.5
    )
    scale_b = b.shapeScale or (
        ((b.subjectBBox.w + b.subjectBBox.h) / 2.0) if b.subjectBBox else 0.5
    )
    size_sim = max(0.0, 1.0 - abs(scale_a - scale_b) * 1.5)
    return round(0.6 + 0.4 * size_sim, 4)


def _score_subject_center(a: VisualDescriptor, b: VisualDescriptor) -> float:
    ax, ay = _bbox_center(a)
    bx, by = _bbox_center(b)
    dist = math.hypot(ax - bx, ay - by)
    max_dist = math.sqrt(2.0)
    return round(max(0.0, 1.0 - (dist / max_dist) * 2.0), 4)


def _score_motion_vector(a: VisualDescriptor, b: VisualDescriptor) -> float:
    if a.motionVector is None or b.motionVector is None:
        return 0.3
    ma, mb = a.motionVector, b.motionVector
    rot_score = 1.0 if ma.rotationDir == mb.rotationDir and ma.rotationDir != "none" else (
        0.5 if ma.rotationDir == "none" and mb.rotationDir == "none" else 0.0
    )
    mag_a = math.hypot(ma.dx, ma.dy)
    mag_b = math.hypot(mb.dx, mb.dy)
    if mag_a < 1e-4 or mag_b < 1e-4:
        dir_score = 0.5
    else:
        cos_sim = (ma.dx * mb.dx + ma.dy * mb.dy) / (mag_a * mag_b)
        dir_score = max(0.0, (cos_sim + 1.0) / 2.0)
    return round(0.5 * rot_score + 0.5 * dir_score, 4)


def _score_dominant_color(a: VisualDescriptor, b: VisualDescriptor) -> float:
    if not a.dominantColors or not b.dominantColors:
        return 0.3
    rgbs_a = [c for raw in a.dominantColors if (c := _hex_to_rgb(raw)) is not None]
    rgbs_b = [c for raw in b.dominantColors if (c := _hex_to_rgb(raw)) is not None]
    if not rgbs_a or not rgbs_b:
        return 0.3
    max_dist = math.sqrt(3.0 * (255.0**2))
    best_sim = 0.0
    for ca in rgbs_a:
        for cb in rgbs_b:
            dist = math.sqrt((ca[0] - cb[0]) ** 2 + (ca[1] - cb[1]) ** 2 + (ca[2] - cb[2]) ** 2)
            best_sim = max(best_sim, 1.0 - dist / max_dist)
    return round(best_sim, 4)


def compute_alignment_transform(
    source: VisualDescriptor,
    target: VisualDescriptor,
    max_scale_adjust: float = 1.18,
    max_translate_norm: float = 0.12,
) -> TransformAlignment:
    """Computes subtle scale/x/y alignment so target matches source subject position and size."""
    sx, sy = _bbox_center(source)
    tx, ty = _bbox_center(target)
    dx = max(-max_translate_norm, min(max_translate_norm, sx - tx))
    dy = max(-max_translate_norm, min(max_translate_norm, sy - ty))

    scale_src = source.shapeScale or 0.5
    scale_tgt = target.shapeScale or 0.5
    raw_scale = scale_src / max(scale_tgt, 0.1)
    scale = max(1.0 / max_scale_adjust, min(max_scale_adjust, raw_scale))
    return TransformAlignment(scale=round(scale, 3), x=round(dx, 3), y=round(dy, 3))


def score_visual_pair(source: VisualDescriptor, target: VisualDescriptor) -> tuple[float, dict[str, float]]:
    shape_s = _score_shape_and_size(source, target)
    center_s = _score_subject_center(source, target)
    motion_s = _score_motion_vector(source, target)
    color_s = _score_dominant_color(source, target)

    total = (
        WEIGHT_SHAPE_AND_SIZE * shape_s
        + WEIGHT_SUBJECT_CENTER * center_s
        + WEIGHT_MOTION_VECTOR * motion_s
        + WEIGHT_DOMINANT_COLOR * color_s
    )
    return round(total, 4), {
        "shapeAndSize": shape_s,
        "subjectCenter": center_s,
        "motionVector": motion_s,
        "dominantColor": color_s,
    }


def _build_reason(source: VisualDescriptor, target: VisualDescriptor, breakdown: dict[str, float]) -> str:
    parts: list[str] = []
    if breakdown["shapeAndSize"] >= 0.6 and source.shape != "none":
        parts.append(f"форма {source.shape}")
    if breakdown["subjectCenter"] >= 0.7:
        parts.append("объект в центре")
    if breakdown["motionVector"] >= 0.75:
        parts.append("вектор движения")
    if breakdown["dominantColor"] >= 0.75:
        parts.append("палитра")
    return "match cut: " + (", ".join(parts) if parts else "композиция")


def find_match_cuts(
    assets: list[MediaAsset],
    min_score: float = 0.65,
    source_asset_id: Optional[str] = None,
    limit: int = 10,
) -> list[MatchCutCandidate]:
    """Finds top-scoring Match Cut pairs across distinct media assets."""
    keyframes: list[tuple[str, SceneKeyframe]] = []
    for asset in assets:
        for kf in asset.analysis.keyframes:
            keyframes.append((asset.id, kf))

    candidates: list[MatchCutCandidate] = []
    for i, (src_id, src_kf) in enumerate(keyframes):
        if source_asset_id and src_id != source_asset_id:
            continue
        start_j = 0 if source_asset_id else i + 1
        for tgt_id, tgt_kf in keyframes[start_j:]:
            if src_id == tgt_id:
                continue
            score, breakdown = score_visual_pair(src_kf.descriptor, tgt_kf.descriptor)
            if score < min_score:
                continue
            alignment = compute_alignment_transform(src_kf.descriptor, tgt_kf.descriptor)
            candidates.append(
                MatchCutCandidate(
                    source_asset_id=src_id,
                    source_keyframe_id=src_kf.id,
                    source_time_ms=src_kf.timeMs,
                    target_asset_id=tgt_id,
                    target_keyframe_id=tgt_kf.id,
                    target_time_ms=tgt_kf.timeMs,
                    score=score,
                    breakdown=breakdown,
                    alignment=alignment,
                    reason=_build_reason(src_kf.descriptor, tgt_kf.descriptor, breakdown),
                )
            )
    candidates.sort(key=lambda c: c.score, reverse=True)
    return candidates[:limit]
