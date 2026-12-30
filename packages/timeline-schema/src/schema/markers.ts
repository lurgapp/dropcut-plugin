import { z } from "zod";
import { StyleIdSchema } from "./meta.js";

export const MarkerKindSchema = z.enum([
  "chapter",
  "hook",
  "beat",
  "downbeat",
  "match_cut",
  "ai_note",
  "user_note",
  "j_cut",
  "l_cut",
]);
export type MarkerKind = z.infer<typeof MarkerKindSchema>;

export const MarkerSchema = z.object({
  id: z.string().min(1),
  timeMs: z.number().nonnegative(),
  durationMs: z.number().nonnegative().optional(),
  kind: MarkerKindSchema.default("user_note"),
  label: z.string().min(1),
  reason: z.string().optional(),
  color: z.string().optional(),
  createdBy: z.enum(["user", "ai"]).default("user"),
  styleSource: StyleIdSchema.optional(),
  targetClipId: z.string().optional(),
});
export type Marker = z.infer<typeof MarkerSchema>;

export const LockedRangeSchema = z
  .object({
    id: z.string().min(1),
    startMs: z.number().nonnegative(),
    endMs: z.number().positive(),
    trackIds: z.array(z.string().min(1)).default([]),
    label: z.string().optional(),
    lockedByUser: z.boolean().default(true),
  })
  .refine((range) => range.endMs > range.startMs, {
    message: "lockedRange.endMs must be > startMs",
    path: ["endMs"],
  });
export type LockedRange = z.infer<typeof LockedRangeSchema>;

export const CheckpointSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  createdAt: z.string().datetime(),
  createdBy: z.enum(["user", "ai"]).default("user"),
  opIndex: z.number().int().min(-1),
  snapshotJson: z.string().min(2),
});
export type Checkpoint = z.infer<typeof CheckpointSchema>;
