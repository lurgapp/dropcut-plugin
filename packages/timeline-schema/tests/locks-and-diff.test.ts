import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OpEngineError,
  acceptProposal,
  applyOp,
  applyOpsBatch,
  rejectProposal,
} from "../src/index.js";
import { FIXED_TIME, makeClip, makeSampleProject } from "./fixtures.js";

describe("Locks (lockedByUser) & AI Proposal Diff Mode", () => {
  it("blocks AI from modifying, deleting, or moving a locked clip", () => {
    let project = makeSampleProject();
    project = applyOp(
      project,
      { type: "set_clip_lock", clipId: "clip_v2", locked: true },
      { actor: "user", reason: "lock outro", now: FIXED_TIME },
    ).project;

    assert.throws(
      () => applyOp(project, { type: "remove_clip", clipId: "clip_v2", ripple: false }, { actor: "ai", reason: "ai delete" }),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );

    assert.throws(
      () => applyOp(project, { type: "update_clip", clipId: "clip_v2", patch: { speed: 2 } }, { actor: "ai", reason: "speed up" }),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );

    // User can still edit their own locked clip
    const userMoved = applyOp(
      project,
      { type: "move_clip", clipId: "clip_v2", startMs: 4200 },
      { actor: "user", reason: "manual tweak", now: FIXED_TIME },
    );
    assert.equal(userMoved.project.clips.find((c) => c.id === "clip_v2")?.startMs, 4200);
  });

  it("blocks AI from editing a locked track or adding clips to it", () => {
    let project = makeSampleProject();
    project = applyOp(
      project,
      { type: "set_track_lock", trackId: "V1", locked: true },
      { actor: "user", reason: "lock main video track", now: FIXED_TIME },
    ).project;

    assert.throws(
      () =>
        applyOp(
          project,
          { type: "add_clip", clip: makeClip({ id: "clip_new", trackId: "V1", startMs: 7000, durationMs: 1000, sourceInMs: 0, sourceOutMs: 1000 }) },
          { actor: "ai", reason: "ai insert" },
        ),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );
  });

  it("blocks AI from overlapping a lockedRange and prevents AI self-unlocking", () => {
    let project = makeSampleProject();
    project = applyOp(
      project,
      {
        type: "add_locked_range",
        range: { id: "lr_intro", startMs: 0, endMs: 1500, trackIds: ["V1"], label: "Approved Hook", lockedByUser: true },
      },
      { actor: "user", reason: "protect intro", now: FIXED_TIME },
    ).project;

    assert.throws(
      () =>
        applyOp(
          project,
          { type: "ripple_delete_range", startMs: 500, endMs: 1200, trackIds: ["V1"] },
          { actor: "ai", reason: "cut pause inside locked hook" },
        ),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );

    assert.throws(
      () =>
        applyOp(
          project,
          { type: "remove_locked_range", rangeId: "lr_intro" },
          { actor: "ai", reason: "try to unlock" },
        ),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );
  });

  it("blocks AI moving a clip when its linked clip is locked", () => {
    let project = makeSampleProject();
    project = applyOp(
      project,
      { type: "set_clip_lock", clipId: "clip_a1", locked: true },
      { actor: "user", reason: "lock dialogue", now: FIXED_TIME },
    ).project;

    assert.throws(
      () =>
        applyOp(
          project,
          { type: "move_clip", clipId: "clip_v1", startMs: 500, moveLinked: true },
          { actor: "ai", reason: "shift video+audio" },
        ),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );
  });

  it("blocks ripple remove when downstream clip on the same track is locked", () => {
    let project = makeSampleProject();
    project = applyOp(
      project,
      { type: "set_clip_lock", clipId: "clip_v2", locked: true },
      { actor: "user", reason: "lock outro", now: FIXED_TIME },
    ).project;

    assert.throws(
      () =>
        applyOp(
          project,
          { type: "remove_clip", clipId: "clip_v1", ripple: true },
          { actor: "ai", reason: "ripple remove intro" },
        ),
      (err: unknown) => err instanceof OpEngineError && err.code === "LOCKED_TARGET",
    );
  });

  it("supports Proposal / Diff mode with Accept and Reject without mutating live clips", () => {
    const project = makeSampleProject();

    const proposed = applyOpsBatch(
      project,
      [
        { type: "update_clip", clipId: "clip_v2", patch: { speed: 1.5 } },
        { type: "add_marker", marker: { id: "m_match", timeMs: 4000, kind: "match_cut", label: "Match Cut", createdBy: "ai" } },
      ],
      { actor: "ai", mode: "propose", reason: "speed ramp + match cut marker", now: FIXED_TIME },
    );

    assert.equal(proposed.mode, "propose");
    assert.equal(proposed.project.clips.find((c) => c.id === "clip_v2")?.speed, 1);
    assert.equal(proposed.project.pendingProposals.length, 1);
    assert.deepEqual(proposed.proposal?.previewDiff.modifiedClipIds, ["clip_v2"]);
    assert.deepEqual(proposed.proposal?.previewDiff.addedMarkerIds, ["m_match"]);

    // Reject path leaves project untouched
    const rejected = rejectProposal(proposed.project, proposed.proposal!.id);
    assert.equal(rejected.pendingProposals[0]?.status, "rejected");
    assert.equal(rejected.clips.find((c) => c.id === "clip_v2")?.speed, 1);

    // Accept path applies atomically and creates auto-checkpoint
    const accepted = acceptProposal(proposed.project, proposed.proposal!.id, { now: FIXED_TIME });
    assert.equal(accepted.project.pendingProposals[0]?.status, "accepted");
    assert.equal(accepted.project.clips.find((c) => c.id === "clip_v2")?.speed, 1.5);
    assert.equal(accepted.project.markers.some((m) => m.id === "m_match"), true);
    assert.equal(accepted.project.checkpoints.length, 1);
  });
});
