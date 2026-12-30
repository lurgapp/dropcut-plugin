import type { Clip, OpActor, TimelineOp, TimelineProject } from "../schema/index.js";
import { OpEngineError } from "./errors.js";
import { findClip, findTrack, getClipEndMs, rangesOverlap } from "./helpers.js";

export interface LockCheckOptions {
  actor: OpActor;
  allowUnlockByAi?: boolean;
}

function assertTrackUnlocked(project: TimelineProject, trackId: string): void {
  const track = findTrack(project, trackId);
  if (track?.lockedByUser) {
    throw new OpEngineError(
      "LOCKED_TARGET",
      `Track "${trackId}" is locked by user (lockedByUser=true)`,
      trackId,
    );
  }
}

function assertRangeUnlocked(
  project: TimelineProject,
  startMs: number,
  endMs: number,
  trackId?: string,
): void {
  for (const range of project.lockedRanges) {
    if (!range.lockedByUser) continue;
    const trackMatches =
      range.trackIds.length === 0 || (trackId !== undefined && range.trackIds.includes(trackId));
    if (trackMatches && rangesOverlap(startMs, endMs, range.startMs, range.endMs)) {
      throw new OpEngineError(
        "LOCKED_TARGET",
        `Range [${startMs}, ${endMs}) overlaps locked range "${range.id}" [${range.startMs}, ${range.endMs})`,
        range.id,
      );
    }
  }
}

function assertClipUnlocked(project: TimelineProject, clip: Clip): void {
  if (clip.lockedByUser) {
    throw new OpEngineError(
      "LOCKED_TARGET",
      `Clip "${clip.id}" is locked by user (lockedByUser=true)`,
      clip.id,
    );
  }
  assertTrackUnlocked(project, clip.trackId);
  assertRangeUnlocked(project, clip.startMs, getClipEndMs(clip), clip.trackId);
}

/**
 * Verifies that an operation does not violate `lockedByUser` constraints on
 * clips, tracks, linked clips, or locked time ranges when executed by an AI actor.
 */
export function assertOpAllowedByLocks(
  project: TimelineProject,
  op: TimelineOp,
  options: LockCheckOptions,
): void {
  if (options.actor === "user") return;

  switch (op.type) {
    case "add_clip": {
      assertTrackUnlocked(project, op.clip.trackId);
      assertRangeUnlocked(
        project,
        op.clip.startMs,
        op.clip.startMs + op.clip.durationMs,
        op.clip.trackId,
      );
      return;
    }
    case "remove_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      if (op.ripple) {
        const clipEnd = getClipEndMs(clip);
        for (const other of project.clips) {
          if (other.trackId === clip.trackId && other.startMs >= clipEnd && other.lockedByUser) {
            throw new OpEngineError(
              "LOCKED_TARGET",
              `Ripple remove affects downstream locked clip "${other.id}"`,
              other.id,
            );
          }
        }
      }
      return;
    }
    case "update_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      if (op.patch.trackId && op.patch.trackId !== clip.trackId) {
        assertTrackUnlocked(project, op.patch.trackId);
      }
      const nextStart = op.patch.startMs ?? clip.startMs;
      const nextDur = op.patch.durationMs ?? clip.durationMs;
      const nextTrack = op.patch.trackId ?? clip.trackId;
      assertRangeUnlocked(project, nextStart, nextStart + nextDur, nextTrack);
      return;
    }
    case "move_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      const nextTrack = op.trackId ?? clip.trackId;
      assertTrackUnlocked(project, nextTrack);
      assertRangeUnlocked(project, op.startMs, op.startMs + clip.durationMs, nextTrack);
      if (op.moveLinked && clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked) {
          assertClipUnlocked(project, linked);
          const delta = op.startMs - clip.startMs;
          const linkedStart = Math.max(0, linked.startMs + delta);
          assertRangeUnlocked(project, linkedStart, linkedStart + linked.durationMs, linked.trackId);
        }
      }
      return;
    }
    case "trim_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      if (op.trimLinked && clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked) assertClipUnlocked(project, linked);
      }
      return;
    }
    case "split_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      if (op.splitLinked && clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked) assertClipUnlocked(project, linked);
      }
      return;
    }
    case "ripple_delete_range": {
      const targetTracks =
        op.trackIds.length > 0 ? op.trackIds : project.tracks.map((t) => t.id);
      for (const trackId of targetTracks) {
        assertTrackUnlocked(project, trackId);
        assertRangeUnlocked(project, op.startMs, op.endMs, trackId);
      }
      for (const clip of project.clips) {
        if (!targetTracks.includes(clip.trackId)) continue;
        const overlaps = rangesOverlap(clip.startMs, getClipEndMs(clip), op.startMs, op.endMs);
        const shiftsLater = clip.startMs >= op.endMs;
        if (clip.lockedByUser && (overlaps || shiftsLater)) {
          throw new OpEngineError(
            "LOCKED_TARGET",
            `Ripple delete affects locked clip "${clip.id}"`,
            clip.id,
          );
        }
      }
      return;
    }
    case "unlink_clip": {
      const clip = findClip(project, op.clipId);
      if (!clip) return;
      assertClipUnlocked(project, clip);
      if (clip.linkedClipId) {
        const linked = findClip(project, clip.linkedClipId);
        if (linked) assertClipUnlocked(project, linked);
      }
      return;
    }
    case "link_clips": {
      const a = findClip(project, op.clipAId);
      const b = findClip(project, op.clipBId);
      if (a) assertClipUnlocked(project, a);
      if (b) assertClipUnlocked(project, b);
      return;
    }
    case "remove_track":
    case "update_track": {
      assertTrackUnlocked(project, op.trackId);
      return;
    }
    case "set_clip_lock":
    case "set_track_lock":
    case "remove_locked_range": {
      if (!options.allowUnlockByAi) {
        throw new OpEngineError(
          "LOCKED_TARGET",
          `AI actor cannot execute "${op.type}" without explicit user permission`,
        );
      }
      return;
    }
    default:
      return;
  }
}
