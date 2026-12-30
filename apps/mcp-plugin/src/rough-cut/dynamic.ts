import type {
  MediaAsset,
  TimelineOpInput,
  TimelineProject,
} from "@dropcut/timeline-schema";

export interface RoughCutOptions {
  targetDurationSec?: number;
  musicAssetId?: string;
  includeCaptions?: boolean;
  includeSfxMarkers?: boolean;
}

function avgEnergy(asset: MediaAsset): number {
  const scores = asset.analysis.scenes.map((s) => s.descriptor.energyScore);
  if (scores.length === 0) return 0.5;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

function snapToBeat(targetMs: number, beatsMs: number[], toleranceMs = 80): number {
  let best = targetMs;
  let bestDist = toleranceMs;
  for (const beat of beatsMs) {
    const dist = Math.abs(beat - targetMs);
    if (dist <= bestDist) {
      bestDist = dist;
      best = beat;
    }
  }
  return Math.round(best);
}

export function buildDynamicRoughCutOps(
  project: TimelineProject,
  options: RoughCutOptions = {},
): TimelineOpInput[] {
  const videos = project.mediaAssets
    .filter((a) => a.type === "video" && a.durationMs > 250)
    .sort((a, b) => avgEnergy(b) - avgEnergy(a));

  if (videos.length === 0) return [];

  const music =
    (options.musicAssetId
      ? project.mediaAssets.find((a) => a.id === options.musicAssetId)
      : undefined) ?? project.mediaAssets.find((a) => a.type === "audio");

  const beatsMs = music?.analysis.beatsMs ?? videos[0]?.analysis.beatsMs ?? [];
  const targetMs = (options.targetDurationSec ?? 15) * 1000;
  const ops: TimelineOpInput[] = [
    {
      type: "update_meta",
      patch: { activeStyle: "dynamic" },
      reason: "activate dynamic style",
    },
  ];

  let cursorMs = 0;
  let shotIndex = 0;

  while (cursorMs < targetMs) {
    const asset = videos[shotIndex % videos.length]!;
    const isHook = shotIndex === 0;
    const isBreather = shotIndex > 0 && shotIndex % 9 === 0;
    const desiredDur = isHook ? 1200 : isBreather ? 2200 : 850;
    const rawEnd = cursorMs + desiredDur;
    const snappedEnd = beatsMs.length > 0 ? snapToBeat(rawEnd, beatsMs, 80) : rawEnd;
    const durMs = Math.max(400, Math.min(asset.durationMs, snappedEnd - cursorMs));
    if (durMs < 250) break;

    const srcIn = Math.min(
      Math.max(0, asset.durationMs - durMs),
      Math.floor(shotIndex / videos.length) * 600,
    );
    const clipId = `dyn_v_${shotIndex + 1}`;
    const reason = isHook
      ? "сильный визуальный хук в первые 1.5s"
      : isBreather
        ? "передышка 2.2s для контраста"
        : beatsMs.length > 0
          ? "склейка под бит"
          : "динамический поток";

    ops.push({
      type: "add_clip",
      clip: {
        id: clipId,
        trackId: "V1",
        assetId: asset.id,
        label: asset.id,
        startMs: cursorMs,
        durationMs: durMs,
        sourceInMs: srcIn,
        sourceOutMs: srcIn + durMs,
        speed: 1,
        transitionIn: {
          type: isHook ? "cut" : shotIndex % 3 === 0 ? "whip" : "cut",
          durationMs: isHook ? 0 : 180,
        },
        aiMeta: {
          styleSource: isBreather ? "travel" : "dynamic",
          reason,
          confidence: 0.88,
          createdBy: "ai",
        },
      },
      reason,
    });

    if (options.includeSfxMarkers !== false && (isHook || shotIndex % 4 === 0)) {
      ops.push({
        type: "add_marker",
        marker: {
          id: `dyn_m_${shotIndex + 1}`,
          timeMs: cursorMs,
          kind: isHook ? "hook" : "beat",
          label: isHook ? "Hook (riser)" : "Accent (hit/whoosh)",
          reason: isHook ? "SFX riser перед разгоном" : "SFX whoosh/hit на смене блока",
          createdBy: "ai",
          styleSource: "dynamic",
          targetClipId: clipId,
        },
        reason: isHook ? "hook marker" : "beat accent marker",
      });
    }

    cursorMs += durMs;
    shotIndex += 1;
    if (shotIndex > 80) break;
  }

  if (music && cursorMs > 0) {
    const musicDur = Math.min(music.durationMs, cursorMs);
    ops.push({
      type: "add_clip",
      clip: {
        id: "dyn_music_1",
        trackId: "A4",
        assetId: music.id,
        label: "Music Bed",
        startMs: 0,
        durationMs: musicDur,
        sourceInMs: 0,
        sourceOutMs: musicDur,
        audio: { gainDb: -4, fadeInMs: 100, fadeOutMs: 400, duckingTriggerTrackIds: ["A1"] },
        aiMeta: { styleSource: "dynamic", reason: "музыкальная ось под бит", confidence: 0.9, createdBy: "ai" },
      },
      reason: "add music bed on A4",
    });
  }

  return ops;
}
