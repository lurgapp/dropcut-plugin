import {
  TimelineOpSchema,
  TimelineProjectSchema,
  type OpActor,
  type OpMode,
  type OpRecord,
  type ProposalBatch,
  type TimelineOp,
  type TimelineOpInput,
  type TimelineProject,
} from "../schema/index.js";
import { OpEngineError } from "./errors.js";
import { dispatchTimelineOp } from "./handlers/index.js";
import { cloneValue, generateId, restoreSnapshot, serializeSnapshot } from "./helpers.js";
import { createCheckpoint } from "./history.js";
import { assertOpAllowedByLocks } from "./locks.js";

export interface ApplyOpsOptions {
  actor: OpActor;
  mode?: OpMode;
  reason: string;
  allowUnlockByAi?: boolean;
  autoCheckpoint?: boolean;
  checkpointLabel?: string;
  now?: string;
}

export interface ApplyOpsResult {
  project: TimelineProject;
  mode: OpMode;
  record?: OpRecord;
  proposal?: ProposalBatch;
}

function computePreviewDiff(before: TimelineProject, after: TimelineProject) {
  const beforeClips = new Map(before.clips.map((c) => [c.id, JSON.stringify(c)]));
  const afterClips = new Map(after.clips.map((c) => [c.id, JSON.stringify(c)]));
  const beforeMarkers = new Set(before.markers.map((m) => m.id));

  const addedClipIds: string[] = [];
  const removedClipIds: string[] = [];
  const modifiedClipIds: string[] = [];

  for (const [id, serialized] of afterClips) {
    const prev = beforeClips.get(id);
    if (prev === undefined) {
      addedClipIds.push(id);
    } else if (prev !== serialized) {
      modifiedClipIds.push(id);
    }
  }
  for (const id of beforeClips.keys()) {
    if (!afterClips.has(id)) {
      removedClipIds.push(id);
    }
  }
  const addedMarkerIds = after.markers
    .filter((m) => !beforeMarkers.has(m.id))
    .map((m) => m.id);

  return { addedClipIds, removedClipIds, modifiedClipIds, addedMarkerIds };
}

function executeOpsOnClone(
  project: TimelineProject,
  ops: TimelineOpInput[],
  actor: OpActor,
  allowUnlockByAi: boolean,
): { working: TimelineProject; parsedOps: TimelineOp[] } {
  if (ops.length === 0) {
    throw new OpEngineError("INVALID_OP", "Operation batch cannot be empty");
  }
  const working = cloneValue(project);
  const parsedOps: TimelineOp[] = [];
  for (const rawOp of ops) {
    const parsed = TimelineOpSchema.safeParse(rawOp);
    if (!parsed.success) {
      throw new OpEngineError(
        "VALIDATION_FAILED",
        `Invalid operation schema: ${parsed.error.message}`,
        undefined,
        { issues: parsed.error.issues },
      );
    }
    const op = parsed.data;
    parsedOps.push(op);
    assertOpAllowedByLocks(working, op, { actor, allowUnlockByAi });
    dispatchTimelineOp(working, op);
  }
  return { working, parsedOps };
}

export function applyOpsBatch(
  project: TimelineProject,
  ops: TimelineOpInput[],
  options: ApplyOpsOptions,
): ApplyOpsResult {
  const mode: OpMode = options.mode ?? "direct";
  const now = options.now ?? new Date().toISOString();
  const allowUnlockByAi = options.allowUnlockByAi ?? false;

  const { working: afterDraft, parsedOps } = executeOpsOnClone(
    project,
    ops,
    options.actor,
    allowUnlockByAi,
  );

  if (mode === "propose") {
    const proposal: ProposalBatch = {
      id: generateId("prop"),
      createdAt: now,
      actor: options.actor,
      reason: options.reason,
      status: "pending",
      ops: cloneValue(parsedOps),
      previewDiff: computePreviewDiff(project, afterDraft),
    };
    const nextProject: TimelineProject = {
      ...cloneValue(project),
      pendingProposals: [...cloneValue(project.pendingProposals), proposal],
    };
    return { project: nextProject, mode: "propose", proposal };
  }

  let base = cloneValue(project);
  if (options.autoCheckpoint ?? options.actor === "ai") {
    base = createCheckpoint(
      base,
      options.checkpointLabel ?? `Before ${options.actor}: ${options.reason}`,
      options.actor,
      now,
    ).project;
  }

  const beforeSnapshotJson = serializeSnapshot(base);
  afterDraft.projectMeta.updatedAt = now;
  const validated = TimelineProjectSchema.parse({
    ...afterDraft,
    checkpoints: base.checkpoints,
    pendingProposals: base.pendingProposals,
    opHistory: base.opHistory.slice(0, base.historyCursor + 1),
    historyCursor: base.historyCursor,
  });
  const afterSnapshotJson = serializeSnapshot(validated);

  const record: OpRecord = {
    id: generateId("op"),
    timestamp: now,
    actor: options.actor,
    reason: options.reason,
    ops: cloneValue(parsedOps),
    beforeSnapshotJson,
    afterSnapshotJson,
  };

  validated.opHistory.push(record);
  validated.historyCursor = validated.opHistory.length - 1;

  return { project: validated, mode: "direct", record };
}

export function applyOp(
  project: TimelineProject,
  op: TimelineOpInput,
  options: Omit<ApplyOpsOptions, "reason"> & { reason?: string },
): ApplyOpsResult {
  const reason = options.reason ?? op.reason ?? op.type;
  return applyOpsBatch(project, [op], { ...options, reason });
}

export function acceptProposal(
  project: TimelineProject,
  proposalId: string,
  options?: { allowUnlockByAi?: boolean; autoCheckpoint?: boolean; now?: string },
): ApplyOpsResult {
  const proposal = project.pendingProposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") {
    throw new OpEngineError(
      "PROPOSAL_NOT_FOUND",
      `Pending proposal "${proposalId}" not found`,
      proposalId,
    );
  }
  const now = options?.now ?? new Date().toISOString();
  const applied = applyOpsBatch(project, proposal.ops, {
    actor: proposal.actor,
    mode: "direct",
    reason: `Accepted proposal: ${proposal.reason}`,
    allowUnlockByAi: options?.allowUnlockByAi,
    autoCheckpoint: options?.autoCheckpoint ?? true,
    now,
  });
  applied.project.pendingProposals = applied.project.pendingProposals.map((p) =>
    p.id === proposalId ? { ...p, status: "accepted" } : p,
  );
  return applied;
}

export function rejectProposal(
  project: TimelineProject,
  proposalId: string,
): TimelineProject {
  const proposal = project.pendingProposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") {
    throw new OpEngineError(
      "PROPOSAL_NOT_FOUND",
      `Pending proposal "${proposalId}" not found`,
      proposalId,
    );
  }
  const next = cloneValue(project);
  next.pendingProposals = next.pendingProposals.map((p) =>
    p.id === proposalId ? { ...p, status: "rejected" } : p,
  );
  return next;
}

export function previewProposal(
  project: TimelineProject,
  proposalId: string,
  allowUnlockByAi = false,
): TimelineProject {
  const proposal = project.pendingProposals.find((p) => p.id === proposalId);
  if (!proposal) {
    throw new OpEngineError(
      "PROPOSAL_NOT_FOUND",
      `Proposal "${proposalId}" not found`,
      proposalId,
    );
  }
  return executeOpsOnClone(project, proposal.ops, proposal.actor, allowUnlockByAi).working;
}

/**
 * Convenience helper to restore a project back to a snapshot inside an op record
 * without losing history (used internally by history helpers if needed).
 */
export function restoreFromRecord(
  project: TimelineProject,
  record: OpRecord,
  side: "before" | "after",
): TimelineProject {
  const json = side === "before" ? record.beforeSnapshotJson : record.afterSnapshotJson;
  return restoreSnapshot(project, json);
}
