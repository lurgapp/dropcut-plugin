from __future__ import annotations

from lurgcut_schema import (
    MediaAnalysis,
    MediaAsset,
    MotionVector,
    SceneKeyframe,
    SubjectBBox,
    VisualDescriptor,
)

from media_worker.analysis import find_match_cuts, score_visual_pair


def test_match_cut_high_vs_low_score() -> None:
    wheel = VisualDescriptor(
        shape="circle",
        shapeScale=0.40,
        dominantColors=["#1E293B", "#F59E0B"],
        subjectBBox=SubjectBBox(x=0.30, y=0.30, w=0.40, h=0.40),
        motionVector=MotionVector(dx=0.2, dy=0.0, rotationDir="cw"),
        cameraShot="closeup",
        energyScore=0.85,
        description="Spinning bicycle wheel",
    )
    ball = VisualDescriptor(
        shape="circle",
        shapeScale=0.45,
        dominantColors=["#0F172A", "#FBBF24"],
        subjectBBox=SubjectBBox(x=0.26, y=0.29, w=0.45, h=0.45),
        motionVector=MotionVector(dx=0.18, dy=0.02, rotationDir="cw"),
        cameraShot="closeup",
        energyScore=0.82,
        description="Spinning basketball",
    )
    building = VisualDescriptor(
        shape="rect",
        shapeScale=0.75,
        dominantColors=["#0284C7", "#E2E8F0"],
        subjectBBox=SubjectBBox(x=0.05, y=0.10, w=0.50, h=0.80),
        motionVector=MotionVector(dx=-0.5, dy=0.0, rotationDir="ccw"),
        cameraShot="wide",
        energyScore=0.25,
        description="Wide shot of glass tower",
    )

    good_score, breakdown = score_visual_pair(wheel, ball)
    bad_score, _ = score_visual_pair(wheel, building)

    assert good_score >= 0.85
    assert breakdown["shapeAndSize"] >= 0.9
    assert bad_score < 0.35


def test_find_match_cuts_returns_alignment() -> None:
    a = MediaAsset(
        id="asset_a",
        path="/tmp/a.mp4",
        durationMs=2000,
        analysis=MediaAnalysis(
            keyframes=[
                SceneKeyframe(
                    id="kf_a",
                    timeMs=500,
                    descriptor=VisualDescriptor(
                        shape="circle",
                        shapeScale=0.40,
                        dominantColors=["#F59E0B"],
                        subjectBBox=SubjectBBox(x=0.30, y=0.30, w=0.40, h=0.40),
                        motionVector=MotionVector(dx=0.1, dy=0.0, rotationDir="cw"),
                    ),
                )
            ]
        ),
    )
    b = MediaAsset(
        id="asset_b",
        path="/tmp/b.mp4",
        durationMs=2000,
        analysis=MediaAnalysis(
            keyframes=[
                SceneKeyframe(
                    id="kf_b",
                    timeMs=700,
                    descriptor=VisualDescriptor(
                        shape="circle",
                        shapeScale=0.36,
                        dominantColors=["#F59E0B"],
                        subjectBBox=SubjectBBox(x=0.36, y=0.32, w=0.36, h=0.36),
                        motionVector=MotionVector(dx=0.1, dy=0.0, rotationDir="cw"),
                    ),
                )
            ]
        ),
    )

    candidates = find_match_cuts([a, b], min_score=0.65)
    assert len(candidates) == 1
    cand = candidates[0]
    assert cand.source_asset_id == "asset_a"
    assert cand.target_asset_id == "asset_b"
    assert cand.score >= 0.85
    assert 0.95 <= cand.alignment.scale <= 1.18
    assert cand.alignment.x < 0.0  # nudges target left toward source center
    assert "circle" in cand.reason
