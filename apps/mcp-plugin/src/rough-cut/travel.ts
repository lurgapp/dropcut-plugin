import type {
  MediaAsset,
  TimelineOpInput,
  TimelineProject,
} from "@dropcut/timeline-schema";
import type { RoughCutOptions } from "./dynamic.js";

function assetTimestamp(asset: MediaAsset): number {
  const raw = asset.creationTimeOverride ?? asset.creationTime;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isDynamicBlockAsset(asset: MediaAsset): boolean {
  const tags = asset.analysis.scenes.flatMap((s) => s.tags.map((t) => t.toLowerCase()));
  const triggers = ["road", "transport", "food", "detail", "motion", "train", "car"];
  return tags.some((t) => triggers.includes(t));
}

function chapterLabel(index: number, total: number): string {
  if (index === 0) return "Сборы / Дорога";
  if (index === total - 1 && total >= 3) return "Возвращение";
  if (index === Math.floor(total / 2) && total >= 3) return "Кульминация";
  return `День ${index}`;
}

export function buildTravelRoughCutOps(
  project: TimelineProject,
  options: RoughCutOptions = {},
): TimelineOpInput[] {
  const videos = project.mediaAssets
    .filter((a) => a.type === "video" && a.durationMs > 400)
    .sort((a, b) => assetTimestamp(a) - assetTimestamp(b));

  if (videos.length === 0) return [];

  const targetMs = options.targetDurationSec ? options.targetDurationSec * 1000 : Infinity;
  const ops: TimelineOpInput[] = [
    {
      type: "update_meta",
      patch: { activeStyle: "travel" },
      reason: "activate travel style",
    },
  ];

  let cursorMs = 0;
  const jCutOverlapMs = 800;

  for (let i = 0; i < videos.length && cursorMs < targetMs; i += 1) {
    const asset = videos[i]!;
    const dynamicBlock = isDynamicBlockAsset(asset);
    const maxShot = dynamicBlock ? 1500 : 4500;
    const minShot = dynamicBlock ? 600 : 2500;
    const durMs = Math.max(
      Math.min(minShot, asset.durationMs),
      Math.min(maxShot, asset.durationMs, targetMs - cursorMs),
    );
    const vClipId = `trv_v_${i + 1}`;
    const aClipId = `trv_a_${i + 1}`;
    const styleSource = dynamicBlock ? "dynamic" : "travel";
    const reason = dynamicBlock
      ? "travel + вставка dynamic (дорога/движение/детали)"
      : "хронологический кадр с дыханием";

    ops.push({
      type: "add_clip",
      clip: {
        id: vClipId,
        trackId: "V1",
        assetId: asset.id,
        label: asset.id,
        startMs: cursorMs,
        durationMs: durMs,
        sourceInMs: 0,
        sourceOutMs: durMs,
        transitionIn: {
          type: i === 0 ? "cut" : dynamicBlock ? "cut" : "crossfade",
          durationMs: i === 0 || dynamicBlock ? 0 : 450,
        },
        aiMeta: { styleSource, reason, confidence: 0.87, createdBy: "ai" },
      },
      reason,
    });

    // Preserve live location sound on A2 with J-cut overlap on subsequent scenes
    if (asset.hasAudio) {
      const aStart = i > 0 ? Math.max(0, cursorMs - jCutOverlapMs) : cursorMs;
      const aDur = Math.min(asset.durationMs, durMs + (cursorMs - aStart));
      ops.push({
        type: "add_clip",
        clip: {
          id: aClipId,
          trackId: "A2",
          assetId: asset.id,
          label: `Ambient ${i + 1}`,
          startMs: aStart,
          durationMs: aDur,
          sourceInMs: 0,
          sourceOutMs: aDur,
          audio: { gainDb: -6, fadeInMs: 250, fadeOutMs: 250, duckingTriggerTrackIds: ["A1"] },
          aiMeta: {
            styleSource: "travel",
            reason: i > 0 ? "J-cut 0.8s (живой звук локации)" : "живой звук локации на A2",
            confidence: 0.9,
            createdBy: "ai",
          },
        },
        reason: i > 0 ? "J-cut 0.8s" : "ambient A2",
      });
    }

    // Add chapter markers + minimal location card on T1
    const label = chapterLabel(i, videos.length);
    ops.push({
      type: "add_marker",
      marker: {
        id: `trv_ch_${i + 1}`,
        timeMs: cursorMs,
        kind: "chapter",
        label,
        reason: "авто-глава по хронологии",
        createdBy: "ai",
        styleSource: "travel",
        targetClipId: vClipId,
      },
      reason: `chapter marker: ${label}`,
    });

    if (options.includeCaptions !== false && (i === 0 || !dynamicBlock)) {
      ops.push({
        type: "add_clip",
        clip: {
          id: `trv_t_${i + 1}`,
          trackId: "T1",
          assetId: null,
          startMs: cursorMs + 150,
          durationMs: Math.min(2200, durMs),
          sourceInMs: 0,
          sourceOutMs: 0,
          textData: {
            text: label,
            stylePreset: "minimal_location_card",
            animation: "fade",
            position: "bottom",
          },
          aiMeta: { styleSource: "travel", reason: "лаконичная сюжетная плашка", confidence: 0.85, createdBy: "ai" },
        },
        reason: "travel location card",
      });
    }

    cursorMs += durMs;
  }

  return ops;
}
