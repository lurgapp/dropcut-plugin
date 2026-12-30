import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyOp,
  applyOpsBatch,
  createCheckpoint,
  redo,
  revertToCheckpoint,
  undo,
  undoLastAiAction,
} from "../src/index.js";
import { FIXED_TIME, makeClip, makeSampleProject } from "./fixtures.js";

describe("Op Engine — Editing, J/L-cuts, Ripple Delete, Undo/Redo & Checkpoints", () => {
  it("adds, updates, moves, and removes clips while maintaining history", () => {
    let project = makeSampleProject();

    const added = applyOp(
      project,
      { type: "add_clip", clip: makeClip({ id: "clip_sfx", trackId: "A3", startMs: 1200, durationMs: 320, sourceInMs: 0, sourceOutMs: 320 }) },
      { actor: "user", reason: "add whoosh SFX", now: FIXED_TIME },
    );
    project = added.project;
    assert.equal(project.clips.length, 4);
    assert.equal(project.historyCursor, 0);

    const moved = applyOp(
      project,
      { type: "move_clip", clipId: "clip_sfx", startMs: 1500 },
      { actor: "user", reason: "align whoosh to cut", now: FIXED_TIME },
    );
    project = moved.project;
    assert.equal(project.clips.find((c) => c.id === "clip_sfx")?.startMs, 1500);

    project = undo(project);
    assert.equal(project.clips.find((c) => c.id === "clip_sfx")?.startMs, 1200);

    project = redo(project);
    assert.equal(project.clips.find((c) => c.id === "clip_sfx")?.startMs, 1500);

    const removed = applyOp(
      project,
      { type: "remove_clip", clipId: "clip_sfx", ripple: false },
      { actor: "user", reason: "remove sfx", now: FIXED_TIME },
    );
    assert.equal(removed.project.clips.length, 3);
  });

  it("supports splitting linked V1/A1 clips and unlinking for J-cut/L-cut", () => {
    let project = makeSampleProject();

    // Split linked pair at 2000ms
    const split = applyOp(
      project,
      {
        type: "split_clip",
        clipId: "clip_v1",
        atMs: 2000,
        newClipId: "clip_v1_b",
        newLinkedClipId: "clip_a1_b",
        splitLinked: true,
      },
      { actor: "user", reason: "split at beat", now: FIXED_TIME },
    );
    project = split.project;
    const v1Left = project.clips.find((c) => c.id === "clip_v1")!;
    const v1Right = project.clips.find((c) => c.id === "clip_v1_b")!;
    const a1Right = project.clips.find((c) => c.id === "clip_a1_b")!;
    assert.equal(v1Left.durationMs, 2000);
    assert.equal(v1Right.startMs, 2000);
    assert.equal(v1Right.linkedClipId, "clip_a1_b");
    assert.equal(a1Right.linkedClipId, "clip_v1_b");

    // Unlink and extend audio in-edge earlier for a J-cut (0.8s overlap)
    project = applyOp(project, { type: "unlink_clip", clipId: "clip_v1_b" }, { actor: "user", reason: "unlink for J-cut", now: FIXED_TIME }).project;
    project = applyOp(
      project,
      { type: "trim_clip", clipId: "clip_a1_b", edge: "in", deltaMs: -800, trimLinked: false },
      { actor: "ai", reason: "J-cut 0.8s", now: FIXED_TIME },
    ).project;

    const jCutAudio = project.clips.find((c) => c.id === "clip_a1_b")!;
    const videoUnmoved = project.clips.find((c) => c.id === "clip_v1_b")!;
    assert.equal(jCutAudio.startMs, 1200);
    assert.equal(jCutAudio.durationMs, 2800);
    assert.equal(videoUnmoved.startMs, 2000);
  });

  it("ripple deletes a silence range across tracks and shifts downstream clips", () => {
    const project = makeSampleProject();
    const res = applyOp(
      project,
      { type: "ripple_delete_range", startMs: 1000, endMs: 1500, trackIds: ["V1", "A1"] },
      { actor: "ai", reason: "вырезана пауза 0.5s", now: FIXED_TIME },
    );
    const v1Left = res.project.clips.find((c) => c.id === "clip_v1")!;
    const v1Right = res.project.clips.find((c) => c.id === "clip_v1_r")!;
    const v2 = res.project.clips.find((c) => c.id === "clip_v2")!;
    assert.equal(v1Left.durationMs, 1000);
    assert.equal(v1Right.startMs, 1000);
    assert.equal(v1Right.durationMs, 2500);
    assert.equal(v2.startMs, 3500);
  });

  it("creates checkpoints, reverts, and supports undoLastAiAction", () => {
    let project = makeSampleProject();
    const ck = createCheckpoint(project, "Manual baseline", "user", FIXED_TIME);
    project = ck.project;

    // User edit
    project = applyOp(
      project,
      { type: "update_meta", patch: { name: "Renamed By User" } },
      { actor: "user", reason: "rename", now: FIXED_TIME },
    ).project;

    // AI edit (auto-checkpoint created by default)
    project = applyOpsBatch(
      project,
      [{ type: "add_marker", marker: { id: "m_ai", timeMs: 1500, kind: "beat", label: "Drop", createdBy: "ai" } }],
      { actor: "ai", reason: "add drop marker", now: FIXED_TIME },
    ).project;
    assert.equal(project.checkpoints.length, 2);
    assert.equal(project.markers.some((m) => m.id === "m_ai"), true);

    // Undo AI action restores pre-AI state while preserving user rename
    project = undoLastAiAction(project);
    assert.equal(project.markers.some((m) => m.id === "m_ai"), false);
    assert.equal(project.projectMeta.name, "Renamed By User");

    // Revert to original manual checkpoint restores original name
    project = revertToCheckpoint(project, ck.checkpoint.id);
    assert.equal(project.projectMeta.name, "Dropcut Demo");
  });
});
