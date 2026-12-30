import type { Clip, TimelineProject, Track } from "../schema/index.js";

export interface TimelineDocumentSnapshot {
  projectMeta: TimelineProject["projectMeta"];
  mediaAssets: TimelineProject["mediaAssets"];
  tracks: TimelineProject["tracks"];
  clips: TimelineProject["clips"];
  markers: TimelineProject["markers"];
  lockedRanges: TimelineProject["lockedRanges"];
}

export function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Serializes only timeline document state (excluding history, checkpoints, and
 * pending proposals) to prevent exponential snapshot nesting.
 */
export function serializeSnapshot(project: TimelineProject): string {
  const snapshot: TimelineDocumentSnapshot = {
    projectMeta: project.projectMeta,
    mediaAssets: project.mediaAssets,
    tracks: project.tracks,
    clips: project.clips,
    markers: project.markers,
    lockedRanges: project.lockedRanges,
  };
  return JSON.stringify(snapshot);
}

export function restoreSnapshot(
  project: TimelineProject,
  snapshotJson: string,
): TimelineProject {
  const parsed = JSON.parse(snapshotJson) as TimelineDocumentSnapshot;
  return {
    ...project,
    projectMeta: cloneValue(parsed.projectMeta),
    mediaAssets: cloneValue(parsed.mediaAssets),
    tracks: cloneValue(parsed.tracks),
    clips: cloneValue(parsed.clips),
    markers: cloneValue(parsed.markers),
    lockedRanges: cloneValue(parsed.lockedRanges),
  };
}

export function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function findClip(project: TimelineProject, clipId: string): Clip | undefined {
  return project.clips.find((c) => c.id === clipId);
}

export function findTrack(project: TimelineProject, trackId: string): Track | undefined {
  return project.tracks.find((t) => t.id === trackId);
}

export function getClipEndMs(clip: Clip): number {
  return clip.startMs + clip.durationMs;
}

export function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}
