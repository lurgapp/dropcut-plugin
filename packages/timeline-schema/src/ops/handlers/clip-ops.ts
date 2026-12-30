import { ClipSchema, type Clip, type TimelineOp, type TimelineProject } from "../../schema/index.js";
import { OpEngineError } from "../errors.js";
import { cloneValue, findClip, findTrack, getClipEndMs, rangesOverlap } from "../helpers.js";

function splitSingleClip(clip: Clip, atMs: number, newClipId: string): [Clip, Clip] {
  const endMs = getClipEndMs(clip);
  if (atMs <= clip.startMs || atMs >= endMs) {
    throw new OpEngineError(
      "INVALID_OP",
      `Split point ${atMs}ms is outside clip "${clip.id}" [${clip.startMs}, ${endMs})`,
      clip.id,
    );
  }
  const leftDuration = atMs - clip.startMs;
  const rightDuration = endMs - atMs;
  const sourceSplitOffset = leftDuration * clip.speed;
  const sourceSplitMs = clip.sourceInMs + sourceSplitOffset;

  const left: Clip = ClipSchema.parse({
    ...cloneValue(clip),
    durationMs: leftDuration,
    sourceOutMs: sourceSplitMs,
    transitionOut: { type: "cut", durationMs: 0 },
  });
  const right: Clip = ClipSchema.parse({
    ...cloneValue(clip),
    id: newClipId,
    startMs: atMs,
    durationMs: rightDuration,
    sourceInMs: sourceSplitMs,
    transitionIn: { type: "cut", durationMs: 0 },
    keyframes: clip.keyframes
      .filter((k) => k.timeMs >= leftDuration)
      .map((k) => ({ ...k, timeMs: k.timeMs - leftDuration })),
  });
  left.keyframes = clip.keyframes.filter((k) => k.timeMs < leftDuration);
  return [left, right];
}

function applyTrim(clip: Clip, edge: "in" | "out", deltaMs: number): Clip {
  if (edge === "in") {
    const nextStart = clip.startMs + deltaMs;
    const nextDuration = clip.durationMs - deltaMs;
    const nextSourceIn = clip.sourceInMs + deltaMs * clip.speed;
    if (nextStart < 0 || nextDuration <= 0 || nextSourceIn < 0 || nextSourceIn > clip.sourceOutMs) {
      throw new OpEngineError("INVALID_OP", `Invalid in-edge trim delta ${deltaMs}ms on "${clip.id}"`, clip.id);
    }
    return ClipSchema.parse({ ...clip, startMs: nextStart, durationMs: nextDuration, sourceInMs: nextSourceIn });
  }
  const nextDuration = clip.durationMs + deltaMs;
  const nextSourceOut = clip.sourceOutMs + deltaMs * clip.speed;
  if (nextDuration <= 0 || nextSourceOut < clip.sourceInMs) {
    throw new OpEngineError("INVALID_OP", `Invalid out-edge trim delta ${deltaMs}ms on "${clip.id}"`, clip.id);
  }
  return ClipSchema.parse({ ...clip, durationMs: nextDuration, sourceOutMs: nextSourceOut });
}

export function applyClipOp(project: TimelineProject, op: TimelineOp): void {
  switch (op.type) {
    case "add_clip": {
      if (findClip(project, op.clip.id)) {
        throw new OpEngineError("DUPLICATE_ID", `Clip "${op.clip.id}" already exists`, op.clip.id);
      }
      if (!findTrack(project, op.clip.trackId)) {
        throw new OpEngineError("NOT_FOUND", `Track "${op.clip.trackId}" not found`, op.clip.trackId);
      }
      const validated = ClipSchema.parse(op.clip);
      project.clips.push(validated);
      return;
    }
    case "remove_clip": {
      const idx = project.clips.findIndex((c) => c.id === op.clipId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      const removed = project.clips[idx]!;
      project.clips.splice(idx, 1);
      if (removed.linkedClipId) {
        const linked = findClip(project, removed.linkedClipId);
        if (linked && linked.linkedClipId === removed.id) linked.linkedClipId = null;
      }
      if (op.ripple) {
        const end = getClipEndMs(removed);
        for (const clip of project.clips) {
          if (clip.trackId === removed.trackId && clip.startMs >= end) {
            clip.startMs = Math.max(0, clip.startMs - removed.durationMs);
          }
        }
      }
      return;
    }
    case "update_clip": {
      const idx = project.clips.findIndex((c) => c.id === op.clipId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      const current = project.clips[idx]!;
      if (op.patch.trackId && !findTrack(project, op.patch.trackId)) {
        throw new OpEngineError("NOT_FOUND", `Track "${op.patch.trackId}" not found`, op.patch.trackId);
      }
      project.clips[idx] = ClipSchema.parse({ ...current, ...op.patch });
      return;
    }
    case "move_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      const targetTrack = op.trackId ?? clip.trackId;
      if (!findTrack(project, targetTrack)) {
        throw new OpEngineError("NOT_FOUND", `Track "${targetTrack}" not found`, targetTrack);
      }
      const deltaMs = op.startMs - clip.startMs;
      clip.startMs = op.startMs;
      clip.trackId = targetTrack;
      if (op.moveLinked && clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked) linked.startMs = Math.max(0, linked.startMs + deltaMs);
      }
      return;
    }
    case "trim_clip": {
      const idx = project.clips.findIndex((c) => c.id === op.clipId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      const current = project.clips[idx]!;
      project.clips[idx] = applyTrim(current, op.edge, op.deltaMs);
      if (op.trimLinked && current.linkedClipId) {
        const lIdx = project.clips.findIndex((c) => c.id === current.linkedClipId);
        if (lIdx !== -1) project.clips[lIdx] = applyTrim(project.clips[lIdx]!, op.edge, op.deltaMs);
      }
      return;
    }
    case "split_clip": {
      const idx = project.clips.findIndex((c) => c.id === op.clipId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      if (findClip(project, op.newClipId)) {
        throw new OpEngineError("DUPLICATE_ID", `Clip "${op.newClipId}" already exists`, op.newClipId);
      }
      const current = project.clips[idx]!;
      const [left, right] = splitSingleClip(current, op.atMs, op.newClipId);
      project.clips[idx] = left;
      project.clips.push(right);

      if (op.splitLinked && current.linkedClipId) {
        const lIdx = project.clips.findIndex((c) => c.id === current.linkedClipId);
        if (lIdx !== -1) {
          const linked = project.clips[lIdx]!;
          const newLinkedId = op.newLinkedClipId ?? `${op.newClipId}_lnk`;
          if (findClip(project, newLinkedId)) {
            throw new OpEngineError("DUPLICATE_ID", `Clip "${newLinkedId}" already exists`, newLinkedId);
          }
          const [lLeft, lRight] = splitSingleClip(linked, op.atMs, newLinkedId);
          lLeft.linkedClipId = left.id;
          left.linkedClipId = lLeft.id;
          lRight.linkedClipId = right.id;
          right.linkedClipId = lRight.id;
          project.clips[lIdx] = lLeft;
          project.clips.push(lRight);
        }
      } else {
        right.linkedClipId = null;
      }
      return;
    }
    case "ripple_delete_range": {
      if (op.endMs <= op.startMs) {
        throw new OpEngineError("INVALID_OP", "ripple_delete_range requires endMs > startMs");
      }
      const gapMs = op.endMs - op.startMs;
      const targets = new Set(op.trackIds.length > 0 ? op.trackIds : project.tracks.map((t) => t.id));
      const nextClips: Clip[] = [];
      for (const clip of project.clips) {
        if (!targets.has(clip.trackId)) {
          nextClips.push(clip);
          continue;
        }
        const endMs = getClipEndMs(clip);
        if (endMs <= op.startMs) {
          nextClips.push(clip);
        } else if (clip.startMs >= op.endMs) {
          nextClips.push({ ...clip, startMs: clip.startMs - gapMs });
        } else if (rangesOverlap(clip.startMs, endMs, op.startMs, op.endMs)) {
          if (clip.startMs < op.startMs && endMs > op.endMs) {
            const leftDur = op.startMs - clip.startMs;
            const rightDur = endMs - op.endMs;
            nextClips.push(ClipSchema.parse({
              ...clip,
              durationMs: leftDur,
              sourceOutMs: clip.sourceInMs + leftDur * clip.speed,
            }));
            nextClips.push(ClipSchema.parse({
              ...clip,
              id: `${clip.id}_r`,
              startMs: op.startMs,
              durationMs: rightDur,
              sourceInMs: clip.sourceInMs + (op.endMs - clip.startMs) * clip.speed,
              linkedClipId: null,
            }));
          } else if (clip.startMs < op.startMs) {
            const dur = op.startMs - clip.startMs;
            nextClips.push(ClipSchema.parse({
              ...clip,
              durationMs: dur,
              sourceOutMs: clip.sourceInMs + dur * clip.speed,
            }));
          } else if (endMs > op.endMs) {
            const cutStart = op.endMs - clip.startMs;
            const dur = endMs - op.endMs;
            nextClips.push(ClipSchema.parse({
              ...clip,
              startMs: op.startMs,
              durationMs: dur,
              sourceInMs: clip.sourceInMs + cutStart * clip.speed,
            }));
          }
        }
      }
      project.clips = nextClips;
      return;
    }
    case "unlink_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      if (clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked && linked.linkedClipId === clip.id) linked.linkedClipId = null;
        clip.linkedClipId = null;
      }
      return;
    }
    case "link_clips": {
      const a = findClip(project, op.clipAId);
      const b = findClip(project, op.clipBId);
      if (!a) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipAId}" not found`, op.clipAId);
      if (!b) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipBId}" not found`, op.clipBId);
      if (a.id === b.id) throw new OpEngineError("INVALID_OP", "Cannot link a clip to itself", a.id);
      a.linkedClipId = b.id;
      b.linkedClipId = a.id;
      return;
    }
    case "set_clip_lock": {
      const clip = findClip(project, op.clipId);
      if (!clip) throw new OpEngineError("NOT_FOUND", `Clip "${op.clipId}" not found`, op.clipId);
      clip.lockedByUser = op.locked;
      return;
    }
    default:
      throw new OpEngineError("INVALID_OP", `Unsupported clip op: ${op.type}`);
  }
}
