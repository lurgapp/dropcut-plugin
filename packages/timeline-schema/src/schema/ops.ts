import { z } from "zod";
import { MediaAssetSchema } from "./assets.js";
import { ClipObjectSchema, ClipSchema } from "./clips.js";
import { LockedRangeSchema, MarkerSchema } from "./markers.js";
import { ProjectMetaSchema } from "./meta.js";
import { TrackSchema } from "./tracks.js";

export const OpActorSchema = z.enum(["user", "ai"]);
export type OpActor = z.infer<typeof OpActorSchema>;

export const OpModeSchema = z.enum(["direct", "propose"]);
export type OpMode = z.infer<typeof OpModeSchema>;

const ClipPatchSchema = z.object({
  trackId: z.string().min(1).optional(),
  label: z.string().optional(),
  startMs: z.number().nonnegative().optional(),
  durationMs: z.number().positive().optional(),
  sourceInMs: z.number().nonnegative().optional(),
  sourceOutMs: z.number().nonnegative().optional(),
  linkedClipId: z.string().min(1).nullable().optional(),
  speed: z.number().positive().max(16).optional(),
  speedRamp: ClipObjectSchema.shape.speedRamp.optional(),
  transform: ClipObjectSchema.shape.transform.optional(),
  keyframes: ClipObjectSchema.shape.keyframes.optional(),
  transitionIn: ClipObjectSchema.shape.transitionIn.optional(),
  transitionOut: ClipObjectSchema.shape.transitionOut.optional(),
  audio: ClipObjectSchema.shape.audio.optional(),
  color: ClipObjectSchema.shape.color.optional(),
  textData: ClipObjectSchema.shape.textData.optional(),
  aiMeta: ClipObjectSchema.shape.aiMeta.optional(),
});

const TrackPatchSchema = TrackSchema.omit({ id: true }).partial();
const MetaPatchSchema = ProjectMetaSchema.omit({ id: true, createdAt: true }).partial();

export const TimelineOpSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("add_clip"), clip: ClipSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("remove_clip"), clipId: z.string().min(1), ripple: z.boolean().default(false), reason: z.string().optional() }),
  z.object({ type: z.literal("update_clip"), clipId: z.string().min(1), patch: ClipPatchSchema, reason: z.string().optional() }),
  z.object({
    type: z.literal("move_clip"),
    clipId: z.string().min(1),
    startMs: z.number().nonnegative(),
    trackId: z.string().min(1).optional(),
    moveLinked: z.boolean().default(true),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("trim_clip"),
    clipId: z.string().min(1),
    edge: z.enum(["in", "out"]),
    deltaMs: z.number(),
    trimLinked: z.boolean().default(false),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("split_clip"),
    clipId: z.string().min(1),
    atMs: z.number().nonnegative(),
    newClipId: z.string().min(1),
    newLinkedClipId: z.string().min(1).optional(),
    splitLinked: z.boolean().default(true),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("ripple_delete_range"),
    startMs: z.number().nonnegative(),
    endMs: z.number().positive(),
    trackIds: z.array(z.string().min(1)).default([]),
    reason: z.string().optional(),
  }),
  z.object({ type: z.literal("unlink_clip"), clipId: z.string().min(1), reason: z.string().optional() }),
  z.object({ type: z.literal("link_clips"), clipAId: z.string().min(1), clipBId: z.string().min(1), reason: z.string().optional() }),
  z.object({ type: z.literal("set_clip_lock"), clipId: z.string().min(1), locked: z.boolean(), reason: z.string().optional() }),
  z.object({ type: z.literal("add_track"), track: TrackSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("remove_track"), trackId: z.string().min(1), reason: z.string().optional() }),
  z.object({ type: z.literal("update_track"), trackId: z.string().min(1), patch: TrackPatchSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("set_track_lock"), trackId: z.string().min(1), locked: z.boolean(), reason: z.string().optional() }),
  z.object({ type: z.literal("add_marker"), marker: MarkerSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("remove_marker"), markerId: z.string().min(1), reason: z.string().optional() }),
  z.object({ type: z.literal("add_locked_range"), range: LockedRangeSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("remove_locked_range"), rangeId: z.string().min(1), reason: z.string().optional() }),
  z.object({ type: z.literal("add_asset"), asset: MediaAssetSchema, reason: z.string().optional() }),
  z.object({ type: z.literal("update_meta"), patch: MetaPatchSchema, reason: z.string().optional() }),
]);
export type TimelineOp = z.infer<typeof TimelineOpSchema>;
export type TimelineOpInput = z.input<typeof TimelineOpSchema>;

export const OpRecordSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().datetime(),
  actor: OpActorSchema,
  reason: z.string().min(1),
  ops: z.array(TimelineOpSchema).min(1),
  beforeSnapshotJson: z.string().min(2),
  afterSnapshotJson: z.string().min(2),
});
export type OpRecord = z.infer<typeof OpRecordSchema>;

export const ProposalStatusSchema = z.enum(["pending", "accepted", "rejected"]);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;

export const ProposalBatchSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  actor: OpActorSchema.default("ai"),
  reason: z.string().min(1),
  status: ProposalStatusSchema.default("pending"),
  ops: z.array(TimelineOpSchema).min(1),
  previewDiff: z.object({
    addedClipIds: z.array(z.string()).default([]),
    removedClipIds: z.array(z.string()).default([]),
    modifiedClipIds: z.array(z.string()).default([]),
    addedMarkerIds: z.array(z.string()).default([]),
  }).default({}),
});
export type ProposalBatch = z.infer<typeof ProposalBatchSchema>;
