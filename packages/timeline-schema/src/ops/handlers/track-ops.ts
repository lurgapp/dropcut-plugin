import { TrackSchema, type TimelineOp, type TimelineProject } from "../../schema/index.js";
import { OpEngineError } from "../errors.js";
import { findTrack } from "../helpers.js";

export function applyTrackOp(project: TimelineProject, op: TimelineOp): void {
  switch (op.type) {
    case "add_track": {
      if (findTrack(project, op.track.id)) {
        throw new OpEngineError("DUPLICATE_ID", `Track "${op.track.id}" already exists`, op.track.id);
      }
      project.tracks.push(TrackSchema.parse(op.track));
      project.tracks.sort((a, b) => a.order - b.order);
      return;
    }
    case "remove_track": {
      const idx = project.tracks.findIndex((t) => t.id === op.trackId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Track "${op.trackId}" not found`, op.trackId);
      project.tracks.splice(idx, 1);
      project.clips = project.clips.filter((c) => c.trackId !== op.trackId);
      return;
    }
    case "update_track": {
      const idx = project.tracks.findIndex((t) => t.id === op.trackId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Track "${op.trackId}" not found`, op.trackId);
      project.tracks[idx] = TrackSchema.parse({ ...project.tracks[idx]!, ...op.patch });
      return;
    }
    case "set_track_lock": {
      const track = findTrack(project, op.trackId);
      if (!track) throw new OpEngineError("NOT_FOUND", `Track "${op.trackId}" not found`, op.trackId);
      track.lockedByUser = op.locked;
      return;
    }
    default:
      throw new OpEngineError("INVALID_OP", `Unsupported track op: ${op.type}`);
  }
}
