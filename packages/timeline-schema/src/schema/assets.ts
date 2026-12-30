import { z } from "zod";

export const TranscriptWordSchema = z.object({
  word: z.string(),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});
export type TranscriptWord = z.infer<typeof TranscriptWordSchema>;

export const SilenceIntervalSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  peakDb: z.number().optional(),
});
export type SilenceInterval = z.infer<typeof SilenceIntervalSchema>;

export const ShapeDescriptorSchema = z.enum(["circle", "line", "rect", "none"]);
export type ShapeDescriptor = z.infer<typeof ShapeDescriptorSchema>;

export const CameraShotSchema = z.enum(["wide", "medium", "closeup", "detail"]);
export type CameraShot = z.infer<typeof CameraShotSchema>;

export const RotationDirectionSchema = z.enum(["cw", "ccw", "none"]);
export type RotationDirection = z.infer<typeof RotationDirectionSchema>;

export const SubjectBBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
});
export type SubjectBBox = z.infer<typeof SubjectBBoxSchema>;

export const MotionVectorSchema = z.object({
  dx: z.number().min(-1).max(1),
  dy: z.number().min(-1).max(1),
  rotationDir: RotationDirectionSchema.default("none"),
});
export type MotionVector = z.infer<typeof MotionVectorSchema>;

export const VisualDescriptorSchema = z.object({
  shape: ShapeDescriptorSchema.default("none"),
  shapeScale: z.number().min(0).max(1).optional(),
  dominantColors: z.array(z.string().min(1)).default([]),
  subjectBBox: SubjectBBoxSchema.optional(),
  motionVector: MotionVectorSchema.optional(),
  cameraShot: CameraShotSchema.default("medium"),
  energyScore: z.number().min(0).max(1).default(0.5),
  description: z.string().default(""),
  tags: z.array(z.string()).default([]),
});
export type VisualDescriptor = z.infer<typeof VisualDescriptorSchema>;

export const SceneKeyframeSchema = z.object({
  id: z.string().min(1),
  timeMs: z.number().nonnegative(),
  thumbnailPath: z.string().optional(),
  descriptor: VisualDescriptorSchema,
});
export type SceneKeyframe = z.infer<typeof SceneKeyframeSchema>;

export const SceneSegmentSchema = z.object({
  id: z.string().min(1),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  tags: z.array(z.string()).default([]),
  descriptor: VisualDescriptorSchema,
});
export type SceneSegment = z.infer<typeof SceneSegmentSchema>;

export const MediaAnalysisSchema = z.object({
  analyzedAt: z.string().datetime().optional(),
  transcript: z.array(TranscriptWordSchema).default([]),
  silences: z.array(SilenceIntervalSchema).default([]),
  beatsMs: z.array(z.number().nonnegative()).default([]),
  downbeatsMs: z.array(z.number().nonnegative()).default([]),
  bpm: z.number().positive().optional(),
  scenes: z.array(SceneSegmentSchema).default([]),
  keyframes: z.array(SceneKeyframeSchema).default([]),
});
export type MediaAnalysis = z.infer<typeof MediaAnalysisSchema>;

export const MediaAssetTypeSchema = z.enum(["video", "audio", "image", "sfx"]);
export type MediaAssetType = z.infer<typeof MediaAssetTypeSchema>;

export const MediaAssetSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  proxyPath: z.string().optional(),
  type: MediaAssetTypeSchema.default("video"),
  contentHash: z.string().optional(),
  durationMs: z.number().nonnegative(),
  width: z.number().int().nonnegative().default(0),
  height: z.number().int().nonnegative().default(0),
  fps: z.number().nonnegative().default(0),
  hasAudio: z.boolean().default(false),
  creationTime: z.string().datetime().optional(),
  creationTimeOverride: z.string().datetime().optional(),
  colorTag: z.string().optional(),
  waveformPeaks: z.array(z.number().min(-1).max(1)).default([]),
  thumbnailStrip: z.array(z.string()).default([]),
  analysis: MediaAnalysisSchema.default({}),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;
