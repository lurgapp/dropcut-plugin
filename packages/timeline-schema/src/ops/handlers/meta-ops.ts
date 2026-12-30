import {
  LockedRangeSchema,
  MarkerSchema,
  MediaAssetSchema,
  ProjectMetaSchema,
  type TimelineOp,
  type TimelineProject,
} from "../../schema/index.js";
import { OpEngineError } from "../errors.js";

export function applyMetaOp(project: TimelineProject, op: TimelineOp): void {
  switch (op.type) {
    case "add_marker": {
      if (project.markers.some((m) => m.id === op.marker.id)) {
        throw new OpEngineError("DUPLICATE_ID", `Marker "${op.marker.id}" already exists`, op.marker.id);
      }
      project.markers.push(MarkerSchema.parse(op.marker));
      project.markers.sort((a, b) => a.timeMs - b.timeMs);
      return;
    }
    case "remove_marker": {
      const idx = project.markers.findIndex((m) => m.id === op.markerId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Marker "${op.markerId}" not found`, op.markerId);
      project.markers.splice(idx, 1);
      return;
    }
    case "add_locked_range": {
      if (project.lockedRanges.some((r) => r.id === op.range.id)) {
        throw new OpEngineError("DUPLICATE_ID", `Locked range "${op.range.id}" already exists`, op.range.id);
      }
      project.lockedRanges.push(LockedRangeSchema.parse(op.range));
      return;
    }
    case "remove_locked_range": {
      const idx = project.lockedRanges.findIndex((r) => r.id === op.rangeId);
      if (idx === -1) throw new OpEngineError("NOT_FOUND", `Locked range "${op.rangeId}" not found`, op.rangeId);
      project.lockedRanges.splice(idx, 1);
      return;
    }
    case "add_asset": {
      if (project.mediaAssets.some((a) => a.id === op.asset.id)) {
        throw new OpEngineError("DUPLICATE_ID", `Asset "${op.asset.id}" already exists`, op.asset.id);
      }
      project.mediaAssets.push(MediaAssetSchema.parse(op.asset));
      return;
    }
    case "update_meta": {
      project.projectMeta = ProjectMetaSchema.parse({
        ...project.projectMeta,
        ...op.patch,
      });
      return;
    }
    default:
      throw new OpEngineError("INVALID_OP", `Unsupported meta op: ${op.type}`);
  }
}
