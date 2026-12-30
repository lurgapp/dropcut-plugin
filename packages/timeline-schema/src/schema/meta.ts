import { z } from "zod";

export const SCHEMA_VERSION = "1.0.0" as const;

export const AspectRatioSchema = z.enum(["16:9", "9:16", "4:5", "1:1"]);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const StyleIdSchema = z.enum(["dynamic", "travel", "creator"]);
export type StyleId = z.infer<typeof StyleIdSchema>;

export const CreatorIntensitySchema = z.enum(["calm", "balanced", "high_retention"]);
export type CreatorIntensity = z.infer<typeof CreatorIntensitySchema>;

export const ASPECT_RATIO_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
};

export const ProjectMetaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  aspectRatio: AspectRatioSchema.default("16:9"),
  width: z.number().int().positive().default(1920),
  height: z.number().int().positive().default(1080),
  fps: z.number().positive().max(240).default(30),
  sampleRate: z.number().int().positive().default(48000),
  activeStyle: StyleIdSchema.default("dynamic"),
  styleIntensity: CreatorIntensitySchema.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;
