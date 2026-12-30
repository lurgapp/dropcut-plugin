import type { TimelineOpInput, TimelineProject } from "@dropcut/timeline-schema";

export interface PlannedAiAction {
  summary: string;
  reason: string;
  ops: TimelineOpInput[];
}

export function planAiDirectorCommand(
  prompt: string,
  project: TimelineProject,
  context: { playheadMs: number; selectedClipId: string | null },
): PlannedAiAction {
  const q = prompt.trim().toLowerCase();
  const selectedClip = context.selectedClipId
    ? project.clips.find((c) => c.id === context.selectedClipId)
    : undefined;

  // 1. Cut silences / pauses
  if (q.includes("пауз") || q.includes("тишин") || q.includes("silence") || q.includes("pause")) {
    const match = q.match(/(\d+[.,]\d+)/);
    const thresholdSec = match ? Number(match[1]!.replace(",", ".")) : 0.25;
    const thresholdMs = Math.max(100, thresholdSec * 1000);
    const ops: TimelineOpInput[] = [];

    for (const clip of project.clips) {
      if (clip.trackId !== "V1" || !clip.assetId || clip.lockedByUser) continue;
      const asset = project.mediaAssets.find((a) => a.id === clip.assetId);
      if (!asset) continue;
      for (const s of asset.analysis.silences) {
        if (s.durationMs >= thresholdMs && s.startMs >= clip.sourceInMs && s.endMs <= clip.sourceOutMs) {
          const tlStart = clip.startMs + (s.startMs - clip.sourceInMs) / clip.speed;
          const tlEnd = clip.startMs + (s.endMs - clip.sourceInMs) / clip.speed;
          ops.push({
            type: "ripple_delete_range",
            startMs: Math.round(tlStart),
            endMs: Math.round(tlEnd),
            trackIds: ["V1", "A1"],
            reason: `вырезана пауза ${(s.durationMs / 1000).toFixed(2)}s`,
          });
        }
      }
    }

    if (ops.length > 0) {
      return {
        summary: `Найдено пауз > ${thresholdSec.toFixed(2)}с: ${ops.length}. Подготовлен ripple delete.`,
        reason: `вырезаны паузы > ${thresholdSec.toFixed(2)}s`,
        ops,
      };
    }
    return {
      summary: `Пауз длиннее ${thresholdSec.toFixed(2)}с в разблокированных клипах не найдено.`,
      reason: "нет подходящих пауз",
      ops: [],
    };
  }

  // 2. Match cut search
  if (q.includes("match cut") || q.includes("матч") || q.includes("форм")) {
    const baseClip = selectedClip ?? project.clips.find((c) => c.trackId === "V1" && !c.lockedByUser);
    if (!baseClip || !baseClip.assetId) {
      return { summary: "Выберите видеоклип на таймлайне для поиска Match Cut.", reason: "нет клипа", ops: [] };
    }
    const baseAsset = project.mediaAssets.find((a) => a.id === baseClip.assetId);
    const baseShape = baseAsset?.analysis.scenes[0]?.descriptor.shape ?? "none";
    const pairAsset = project.mediaAssets.find(
      (a) =>
        a.id !== baseClip.assetId &&
        a.type === "video" &&
        a.analysis.scenes.some((s) => s.descriptor.shape === baseShape && baseShape !== "none"),
    );

    if (pairAsset) {
      const targetMs = Math.round(baseClip.startMs + baseClip.durationMs);
      const newId = `ai_mc_${Date.now().toString(36)}`;
      return {
        summary: `Найден Match Cut по форме "${baseShape}": ${baseAsset?.id} → ${pairAsset.id}.`,
        reason: `match cut по форме ${baseShape}`,
        ops: [
          {
            type: "add_clip",
            clip: {
              id: newId,
              trackId: "V1",
              assetId: pairAsset.id,
              label: `Match Cut (${pairAsset.id})`,
              startMs: targetMs,
              durationMs: Math.min(2000, pairAsset.durationMs),
              sourceInMs: 0,
              sourceOutMs: Math.min(2000, pairAsset.durationMs),
              transform: { x: -0.02, y: 0, scale: 1.06, rotation: 0, opacity: 1, anchorX: 0.5, anchorY: 0.5 },
              transitionIn: { type: "match_cut_align", durationMs: 180 },
              aiMeta: {
                styleSource: "dynamic",
                reason: `match cut по форме ${baseShape}`,
                confidence: 0.91,
                matchCutPairId: baseClip.id,
                createdBy: "ai",
              },
            },
            reason: `match cut по форме ${baseShape}`,
          },
          {
            type: "add_marker",
            marker: {
              id: `m_mc_${Date.now().toString(36)}`,
              timeMs: targetMs,
              kind: "match_cut",
              label: "Match Cut",
              reason: `совпадение формы "${baseShape}"`,
              createdBy: "ai",
              styleSource: "dynamic",
              targetClipId: newId,
            },
          },
        ],
      };
    }
    return {
      summary: "Подходящая пара по форме не найдена. Добавьте больше проанализированных видео в Media Bin.",
      reason: "нет пары",
      ops: [],
    };
  }

  // 3. Rebuild selected clip in Dynamic style on beats
  if (q.includes("динамич") || q.includes("бит") || q.includes("dynamic") || q.includes("пересоб")) {
    const target = selectedClip ?? project.clips.find((c) => c.trackId === "V1" && !c.lockedByUser);
    if (!target) {
      return { summary: "Выберите клип на таймлайне для пересборки.", reason: "нет выделения", ops: [] };
    }
    if (target.durationMs < 900) {
      return { summary: "Выделенный клип слишком короткий для разбивки под бит.", reason: "короткий клип", ops: [] };
    }
    const midMs = Math.round(target.startMs + target.durationMs / 2);
    const secondId = `${target.id}_dyn_${Math.random().toString(36).slice(2, 5)}`;
    return {
      summary: `Пересборка "${target.label ?? target.id}" в стиле Dynamic: разрез по центру, whip-переход, speed 1.25x и акцентный зум.`,
      reason: "динамическая пересборка под бит",
      ops: [
        {
          type: "split_clip",
          clipId: target.id,
          atMs: midMs,
          newClipId: secondId,
          splitLinked: true,
          reason: "разрез под бит",
        },
        {
          type: "update_clip",
          clipId: secondId,
          patch: {
            speed: 1.25,
            transform: { ...target.transform, scale: 1.12 },
            transitionIn: { type: "whip", durationMs: 160 },
            aiMeta: {
              styleSource: "dynamic",
              reason: "динамическая пересборка: 1.25x + зум 112%",
              confidence: 0.89,
              createdBy: "ai",
            },
          },
          reason: "ускорение и зум на втором бите",
        },
        {
          type: "add_marker",
          marker: {
            id: `m_dyn_${Date.now().toString(36)}`,
            timeMs: midMs,
            kind: "beat",
            label: "Dynamic Cut",
            reason: "пересборка под бит + whoosh",
            createdBy: "ai",
            styleSource: "dynamic",
            targetClipId: secondId,
          },
        },
      ],
    };
  }

  // 4. Zoom emphasis on selected clip
  if (q.includes("зум") || q.includes("zoom") || q.includes("акцент")) {
    const target = selectedClip ?? project.clips.find((c) => c.trackId === "V1" && !c.lockedByUser);
    if (!target) {
      return { summary: "Выберите клип для акцентного зума.", reason: "нет выделения", ops: [] };
    }
    const nextScale = target.transform.scale > 1.05 ? 1.0 : 1.12;
    return {
      summary: `Акцентный зум ${Math.round(nextScale * 100)}% на "${target.label ?? target.id}".`,
      reason: `акцентный зум ${Math.round(nextScale * 100)}%`,
      ops: [
        {
          type: "update_clip",
          clipId: target.id,
          patch: {
            transform: { ...target.transform, scale: nextScale },
            aiMeta: {
              styleSource: "creator",
              reason: `акцентный зум ${Math.round(nextScale * 100)}%`,
              confidence: 0.9,
              createdBy: "ai",
            },
          },
        },
      ],
    };
  }

  // 5. Fallback: marker at playhead
  return {
    summary: `Добавлена AI-заметка на playhead ${(context.playheadMs / 1000).toFixed(1)}s: "${prompt}".`,
    reason: prompt.slice(0, 60),
    ops: [
      {
        type: "add_marker",
        marker: {
          id: `m_ai_${Date.now().toString(36)}`,
          timeMs: context.playheadMs,
          kind: "ai_note",
          label: prompt.slice(0, 24),
          reason: prompt,
          createdBy: "ai",
          styleSource: project.projectMeta.activeStyle,
          targetClipId: selectedClip?.id,
        },
      },
    ],
  };
}
