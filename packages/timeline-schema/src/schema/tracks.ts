import { z } from "zod";

export const TrackTypeSchema = z.enum(["video", "overlay", "text", "dialogue", "ambient", "sfx", "music"]);
export type TrackType = z.infer<typeof TrackTypeSchema>;

export const TrackSchema = z.object({
  id: z.string().min(1),
  type: TrackTypeSchema,
  name: z.string().min(1),
  order: z.number().int().nonnegative().default(0),
  muted: z.boolean().default(false),
  solo: z.boolean().default(false),
  hidden: z.boolean().default(false),
  lockedByUser: z.boolean().default(false),
  volumeDb: z.number().min(-96).max(24).default(0),
});
export type Track = z.infer<typeof TrackSchema>;

export function createDefaultTracks(): Track[] {
  return [
    { id: "V2", type: "overlay", name: "B-roll / Overlays", order: 0, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: 0 },
    { id: "V1", type: "video", name: "Main Video", order: 1, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: 0 },
    { id: "T1", type: "text", name: "Captions / Titles", order: 2, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: 0 },
    { id: "A1", type: "dialogue", name: "Dialogue / Speech", order: 3, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: 0 },
    { id: "A2", type: "ambient", name: "Ambient / Location", order: 4, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: -6 },
    { id: "A3", type: "sfx", name: "SFX", order: 5, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: -3 },
    { id: "A4", type: "music", name: "Music", order: 6, muted: false, solo: false, hidden: false, lockedByUser: false, volumeDb: -10 },
  ];
}
