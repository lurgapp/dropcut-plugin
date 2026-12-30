import type { Checkpoint, OpActor, TimelineProject } from "../schema/index.js";
import { OpEngineError } from "./errors.js";
import { cloneValue, generateId, restoreSnapshot, serializeSnapshot } from "./helpers.js";

export function undo(project: TimelineProject): TimelineProject {
  if (project.historyCursor < 0) {
    throw new OpEngineError("HISTORY_EMPTY", "Nothing to undo");
  }
  const record = project.opHistory[project.historyCursor];
  if (!record) {
    throw new OpEngineError("HISTORY_EMPTY", "History cursor points to missing record");
  }
  const restored = restoreSnapshot(cloneValue(project), record.beforeSnapshotJson);
  restored.historyCursor = project.historyCursor - 1;
  return restored;
}

export function redo(project: TimelineProject): TimelineProject {
  const nextIndex = project.historyCursor + 1;
  if (nextIndex >= project.opHistory.length) {
    throw new OpEngineError("HISTORY_EMPTY", "Nothing to redo");
  }
  const record = project.opHistory[nextIndex];
  if (!record) {
    throw new OpEngineError("HISTORY_EMPTY", "History cursor points to missing record");
  }
  const restored = restoreSnapshot(cloneValue(project), record.afterSnapshotJson);
  restored.historyCursor = nextIndex;
  return restored;
}

export function undoLastAiAction(project: TimelineProject): TimelineProject {
  for (let i = project.historyCursor; i >= 0; i -= 1) {
    const rec = project.opHistory[i];
    if (rec && rec.actor === "ai") {
      const restored = restoreSnapshot(cloneValue(project), rec.beforeSnapshotJson);
      restored.historyCursor = i - 1;
      return restored;
    }
  }
  throw new OpEngineError("HISTORY_EMPTY", "No AI action found to undo");
}

export function createCheckpoint(
  project: TimelineProject,
  label: string,
  createdBy: OpActor = "user",
  now: string = new Date().toISOString(),
): { project: TimelineProject; checkpoint: Checkpoint } {
  const next = cloneValue(project);
  const checkpoint: Checkpoint = {
    id: generateId("ckpt"),
    label,
    createdAt: now,
    createdBy,
    opIndex: next.historyCursor,
    snapshotJson: serializeSnapshot(next),
  };
  next.checkpoints.push(checkpoint);
  return { project: next, checkpoint };
}

export function revertToCheckpoint(
  project: TimelineProject,
  checkpointId: string,
): TimelineProject {
  const checkpoint = project.checkpoints.find((c) => c.id === checkpointId);
  if (!checkpoint) {
    throw new OpEngineError(
      "CHECKPOINT_NOT_FOUND",
      `Checkpoint "${checkpointId}" not found`,
      checkpointId,
    );
  }
  const restored = restoreSnapshot(cloneValue(project), checkpoint.snapshotJson);
  restored.historyCursor = Math.min(checkpoint.opIndex, restored.opHistory.length - 1);
  return restored;
}
