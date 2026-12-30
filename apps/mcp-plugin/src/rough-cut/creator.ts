import type {
  CreatorIntensity,
  MediaAsset,
  TimelineOpInput,
  TimelineProject,
} from "@dropcut/timeline-schema";
import type { RoughCutOptions } from "./dynamic.js";

interface IntensityParams {
  silenceCutThresholdMs: number;
  zoomScale: number;
  wordsPerCaption: number;
}

const INTENSITY_PRESETS: Record<CreatorIntensity, IntensityParams> = {
  calm: { silenceCutThresholdMs: 450, zoomScale: 1.06, wordsPerCaption: 3 },
  balanced: { silenceCutThresholdMs: 300, zoomScale: 1.1, wordsPerCaption: 2 },
  high_retention: { silenceCutThresholdMs: 200, zoomScale: 1.14, wordsPerCaption: 1 },
};

function computeKeepSegments(
  asset: MediaAsset,
  silenceThresholdMs: number,
): Array<{ inMs: number; outMs: number; cutSilenceMs?: number }> {
  const silences = [...asset.analysis.silences]
    .filter((s) => s.durationMs >= silenceThresholdMs)
    .sort((a, b) => a.startMs - b.startMs);

  if (silences.length === 0) {
    return [{ inMs: 0, outMs: asset.durationMs }];
  }

  const segments: Array<{ inMs: number; outMs: number; cutSilenceMs?: number }> = [];
  let cursor = 0;
  for (const s of silences) {
    const segEnd = Math.max(cursor, s.startMs + 40);
    if (segEnd - cursor >= 250) {
      segments.push({ inMs: cursor, outMs: segEnd, cutSilenceMs: Math.round(s.durationMs) });
    }
    cursor = Math.max(segEnd, s.endMs - 40);
  }
  if (asset.durationMs - cursor >= 250) {
    segments.push({ inMs: cursor, outMs: asset.durationMs });
  }
  return segments.length > 0 ? segments : [{ inMs: 0, outMs: asset.durationMs }];
}

export function buildCreatorRoughCutOps(
  project: TimelineProject,
  intensity: CreatorIntensity = "balanced",
  options: RoughCutOptions = {},
): TimelineOpInput[] {
  const params = INTENSITY_PRESETS[intensity];
  const videos = project.mediaAssets.filter((a) => a.type === "video" && a.durationMs > 300);
  if (videos.length === 0) return [];

  const mainAsset = videos.find((a) => a.analysis.transcript.length > 0) ?? videos[0]!;
  const music =
    (options.musicAssetId
      ? project.mediaAssets.find((a) => a.id === options.musicAssetId)
      : undefined) ?? project.mediaAssets.find((a) => a.type === "audio");

  const isVertical =
    project.projectMeta.aspectRatio === "9:16" || project.projectMeta.aspectRatio === "4:5";

  const ops: TimelineOpInput[] = [
    {
      type: "update_meta",
      patch: { activeStyle: "creator", styleIntensity: intensity },
      reason: `activate creator style (${intensity})`,
    },
  ];

  const segments = computeKeepSegments(mainAsset, params.silenceCutThresholdMs);
  const targetMs = options.targetDurationSec ? options.targetDurationSec * 1000 : Infinity;
  let cursorMs = 0;

  for (let i = 0; i < segments.length && cursorMs < targetMs; i += 1) {
    const seg = segments[i]!;
    const rawDur = seg.outMs - seg.inMs;
    const durMs = Math.min(rawDur, targetMs - cursorMs);
    if (durMs < 200) break;

    const shouldZoom = i % 2 === 1;
    const vId = `crt_v_${i + 1}`;
    const aId = `crt_a_${i + 1}`;
    const reason = seg.cutSilenceMs
      ? `вырезана пауза ${(seg.cutSilenceMs / 1000).toFixed(2)}s${shouldZoom ? " + акцентный зум" : ""}`
      : shouldZoom
        ? `лёгкий зум ${Math.round(params.zoomScale * 100)}% на акценте`
        : "основной разговорный сегмент";

    ops.push({
      type: "add_clip",
      clip: {
        id: vId,
        trackId: "V1",
        assetId: mainAsset.id,
        label: `Speech ${i + 1}`,
        startMs: cursorMs,
        durationMs: durMs,
        sourceInMs: seg.inMs,
        sourceOutMs: seg.inMs + durMs,
        linkedClipId: mainAsset.hasAudio ? aId : null,
        transform: {
          scale: shouldZoom ? params.zoomScale : 1,
          x: 0,
          y: 0,
          rotation: 0,
          opacity: 1,
          anchorX: 0.5,
          anchorY: 0.45,
        },
        aiMeta: { styleSource: "creator", reason, confidence: 0.92, createdBy: "ai" },
      },
      reason,
    });

    if (mainAsset.hasAudio) {
      ops.push({
        type: "add_clip",
        clip: {
          id: aId,
          trackId: "A1",
          assetId: mainAsset.id,
          label: `Dialogue ${i + 1}`,
          startMs: cursorMs,
          durationMs: durMs,
          sourceInMs: seg.inMs,
          sourceOutMs: seg.inMs + durMs,
          linkedClipId: vId,
          audio: { gainDb: 0, fadeInMs: 25, fadeOutMs: 25, duckingTriggerTrackIds: [] },
        },
        reason: "linked dialogue A1",
      });
    }

    if (i === 0) {
      ops.push({
        type: "add_marker",
        marker: {
          id: "crt_hook",
          timeMs: 0,
          durationMs: Math.min(3000, durMs),
          kind: "hook",
          label: "Creator Hook",
          reason: "сильный тезис в первые 3–10s",
          createdBy: "ai",
          styleSource: "creator",
          targetClipId: vId,
        },
        reason: "hook marker",
      });
    }

    cursorMs += durMs;
  }

  // Generate dynamic captions on T1 for vertical formats (1–3 words per chunk)
  if (options.includeCaptions !== false && mainAsset.analysis.transcript.length > 0 && isVertical) {
    const words = mainAsset.analysis.transcript;
    const chunkSize = params.wordsPerCaption;
    for (let i = 0; i < words.length; i += chunkSize) {
      const group = words.slice(i, i + chunkSize);
      const text = group.map((w) => w.word).join(" ");
      const startMs = Math.min(cursorMs, group[0]!.startMs);
      const endMs = Math.min(cursorMs, Math.max(startMs + 250, group[group.length - 1]!.endMs));
      if (endMs <= startMs || startMs >= cursorMs) continue;
      ops.push({
        type: "add_clip",
        clip: {
          id: `crt_cap_${i}`,
          trackId: "T1",
          assetId: null,
          startMs,
          durationMs: endMs - startMs,
          sourceInMs: 0,
          sourceOutMs: 0,
          textData: {
            text,
            stylePreset: "bold_dynamic_captions",
            highlightWords: [{ word: group[group.length - 1]!.word }],
            animation: "pop",
            position: "bottom",
          },
          aiMeta: { styleSource: "creator", reason: "динамичные субтитры 1–3 слова", confidence: 0.9, createdBy: "ai" },
        },
        reason: "vertical dynamic caption",
      });
    }
  }

  if (music && cursorMs > 0) {
    const musicDur = Math.min(music.durationMs, cursorMs);
    ops.push({
      type: "add_clip",
      clip: {
        id: "crt_music_1",
        trackId: "A4",
        assetId: music.id,
        label: "Music (ducked)",
        startMs: 0,
        durationMs: musicDur,
        sourceInMs: 0,
        sourceOutMs: musicDur,
        audio: {
          gainDb: -8,
          fadeInMs: 150,
          fadeOutMs: 500,
          duckingTargetDb: -22,
          duckingTriggerTrackIds: ["A1"],
        },
        aiMeta: { styleSource: "creator", reason: "авто-ducking музыки под речь (-22 dB)", confidence: 0.94, createdBy: "ai" },
      },
      reason: "add ducked music bed",
    });
  }

  return ops;
}
