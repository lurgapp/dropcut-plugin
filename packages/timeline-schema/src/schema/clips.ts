import { z } from "zod";
import { StyleIdSchema } from "./meta.js";

export const EasingSchema = z.enum(["linear", "easeInOut", "spring", "bezier"]);
export type Easing = z.infer<typeof EasingSchema>;

export const BezierControlPointsSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export type BezierControlPoints = z.infer<typeof BezierControlPointsSchema>;

export const TransformStateSchema = z.object({
  x: z.number().default(0),
  y: z.number().default(0),
  scale: z.number().positive().default(1),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  anchorX: z.number().min(0).max(1).default(0.5),
  anchorY: z.number().min(0).max(1).default(0.5),
});
export type TransformState = z.infer<typeof TransformStateSchema>;

export const KeyframePropertySchema = z.enum([
  "x",
  "y",
  "scale",
  "rotation",
  "opacity",
  "volumeDb",
  "speed",
]);
export type KeyframeProperty = z.infer<typeof KeyframePropertySchema>;

export const ClipKeyframeSchema = z.object({
  id: z.string().min(1),
  timeMs: z.number().nonnegative(),
  property: KeyframePropertySchema,
  value: z.number(),
  easing: EasingSchema.default("easeInOut"),
  bezier: BezierControlPointsSchema.optional(),
});
export type ClipKeyframe = z.infer<typeof ClipKeyframeSchema>;

export const SpeedRampPointSchema = z.object({
  timeMs: z.number().nonnegative(),
  speed: z.number().positive().max(16),
  easing: EasingSchema.default("easeInOut"),
});
export type SpeedRampPoint = z.infer<typeof SpeedRampPointSchema>;

export const TransitionTypeSchema = z.enum([
  "cut",
  "crossfade",
  "zoom",
  "whip",
  "match_cut_align",
]);
export type TransitionType = z.infer<typeof TransitionTypeSchema>;

export const TransitionSpecSchema = z.object({
  type: TransitionTypeSchema.default("cut"),
  durationMs: z.number().nonnegative().default(0),
  direction: z.enum(["left", "right", "up", "down", "in", "out"]).optional(),
});
export type TransitionSpec = z.infer<typeof TransitionSpecSchema>;

export const ClipAudioSchema = z.object({
  gainDb: z.number().min(-96).max(24).default(0),
  fadeInMs: z.number().nonnegative().default(0),
  fadeOutMs: z.number().nonnegative().default(0),
  duckingTargetDb: z.number().min(-60).max(0).optional(),
  duckingTriggerTrackIds: z.array(z.string()).default([]),
});
export type ClipAudio = z.infer<typeof ClipAudioSchema>;

export const ClipColorSchema = z.object({
  exposure: z.number().min(-4).max(4).default(0),
  contrast: z.number().min(-1).max(1).default(0),
  saturation: z.number().min(-1).max(1).default(0),
  temperature: z.number().min(-1).max(1).default(0),
});
export type ClipColor = z.infer<typeof ClipColorSchema>;

export const TextAnimationSchema = z.enum(["none", "pop", "fade", "slide_up", "typewriter"]);
export type TextAnimation = z.infer<typeof TextAnimationSchema>;

export const TextHighlightWordSchema = z.object({
  word: z.string(),
  startOffsetMs: z.number().nonnegative().optional(),
  endOffsetMs: z.number().nonnegative().optional(),
  color: z.string().optional(),
});
export type TextHighlightWord = z.infer<typeof TextHighlightWordSchema>;

export const ClipTextDataSchema = z.object({
  text: z.string(),
  stylePreset: z.string().default("clean_lower_third"),
  highlightWords: z.array(TextHighlightWordSchema).default([]),
  animation: TextAnimationSchema.default("none"),
  position: z.enum(["top", "center", "bottom"]).default("bottom"),
  subtitleMeta: z.string().optional(),
});
export type ClipTextData = z.infer<typeof ClipTextDataSchema>;

export const ClipAiMetaSchema = z.object({
  styleSource: StyleIdSchema.optional(),
  reason: z.string().min(1),
  confidence: z.number().min(0).max(1).default(0.8),
  matchCutPairId: z.string().optional(),
  createdBy: z.enum(["user", "ai"]).default("ai"),
  createdAt: z.string().datetime().optional(),
});
export type ClipAiMeta = z.infer<typeof ClipAiMetaSchema>;

export const ClipObjectSchema = z.object({
    id: z.string().min(1),
    trackId: z.string().min(1),
    assetId: z.string().min(1).nullable().default(null),
    label: z.string().optional(),
    startMs: z.number().nonnegative(),
    durationMs: z.number().positive(),
    sourceInMs: z.number().nonnegative().default(0),
    sourceOutMs: z.number().nonnegative().default(0),
    linkedClipId: z.string().min(1).nullable().default(null),
    speed: z.number().positive().max(16).default(1),
    speedRamp: z.array(SpeedRampPointSchema).default([]),
    transform: TransformStateSchema.default({}),
    keyframes: z.array(ClipKeyframeSchema).default([]),
    transitionIn: TransitionSpecSchema.default({}),
    transitionOut: TransitionSpecSchema.default({}),
    audio: ClipAudioSchema.default({}),
    color: ClipColorSchema.optional(),
    textData: ClipTextDataSchema.optional(),
    lockedByUser: z.boolean().default(false),
    aiMeta: ClipAiMetaSchema.optional(),
});

export const ClipSchema = ClipObjectSchema.refine(
  (clip) => clip.sourceOutMs >= clip.sourceInMs,
  {
    message: "sourceOutMs must be >= sourceInMs",
    path: ["sourceOutMs"],
  },
);
export type Clip = z.infer<typeof ClipSchema>;
