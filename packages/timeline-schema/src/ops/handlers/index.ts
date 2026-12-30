import type { TimelineOp, TimelineProject } from "../../schema/index.js";
import { applyClipOp } from "./clip-ops.js";
import { applyMetaOp } from "./meta-ops.js";
import { applyTrackOp } from "./track-ops.js";

const TRACK_OPS = new Set(["add_track", "remove_track", "update_track", "set_track_lock"]);
const META_OPS = new Set([
  "add_marker",
  "remove_marker",
  "add_locked_range",
  "remove_locked_range",
  "add_asset",
  "update_meta",
]);

export function dispatchTimelineOp(project: TimelineProject, op: TimelineOp): void {
  if (TRACK_OPS.has(op.type)) {
    applyTrackOp(project, op);
    return;
  }
  if (META_OPS.has(op.type)) {
    applyMetaOp(project, op);
    return;
  }
  applyClipOp(project, op);
}
