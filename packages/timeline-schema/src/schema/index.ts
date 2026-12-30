import { z } from "zod";
import { MediaAssetSchema } from "./assets.js";
import { ClipSchema } from "./clips.js";
import { CheckpointSchema, LockedRangeSchema, MarkerSchema } from "./markers.js";
import {
  ASPECT_RATIO_DIMENSIONS,
  AspectRatio,
  ProjectMetaSchema,
  SCHEMA_VERSION,
  StyleId,
} from "./meta.js";
import { OpRecordSchema, ProposalBatchSchema } from "./ops.js";
import { createDefaultTracks, TrackSchema } from "./tracks.js";

export const TimelineProjectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION).default(SCHEMA_VERSION),
  projectMeta: ProjectMetaSchema,
  mediaAssets: z.array(MediaAssetSchema).default([]),
  tracks: z.array(TrackSchema).default([]),
  clips: z.array(ClipSchema).default([]),
  markers: z.array(MarkerSchema).default([]),
  lockedRanges: z.array(LockedRangeSchema).default([]),
  checkpoints: z.array(CheckpointSchema).default([]),
  pendingProposals: z.array(ProposalBatchSchema).default([]),
  opHistory: z.array(OpRecordSchema).default([]),
  historyCursor: z.number().int().min(-1).default(-1),
});
export type TimelineProject = z.infer<typeof TimelineProjectSchema>;

export interface CreateEmptyProjectInput {
  id: string;
  name: string;
  aspectRatio?: AspectRatio;
  fps?: number;
  sampleRate?: number;
  activeStyle?: StyleId;
  now?: string;
}

export function createEmptyProject(input: CreateEmptyProjectInput): TimelineProject {
  const aspectRatio = input.aspectRatio ?? "16:9";
  const dims = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const now = input.now ?? new Date().toISOString();
  return TimelineProjectSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    projectMeta: {
      id: input.id,
      name: input.name,
      aspectRatio,
      width: dims.width,
      height: dims.height,
      fps: input.fps ?? 30,
      sampleRate: input.sampleRate ?? 48000,
      activeStyle: input.activeStyle ?? "dynamic",
      createdAt: now,
      updatedAt: now,
    },
    mediaAssets: [],
    tracks: createDefaultTracks(),
    clips: [],
    markers: [],
    lockedRanges: [],
    checkpoints: [],
    pendingProposals: [],
    opHistory: [],
    historyCursor: -1,
  });
}

export * from "./meta.js";
export * from "./assets.js";
export * from "./tracks.js";
export * from "./clips.js";
export * from "./markers.js";
export * from "./ops.js";
