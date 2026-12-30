import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  ClipSchema,
  SCHEMA_VERSION,
  TimelineProjectSchema,
  createEmptyProject,
} from "../src/index.js";
import { makeClip, makeSampleProject } from "./fixtures.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("TimelineProjectSchema v1", () => {
  it("creates an empty project with all Premiere-style tracks", () => {
    const project = createEmptyProject({ id: "p1", name: "Test", aspectRatio: "9:16" });
    assert.equal(project.schemaVersion, SCHEMA_VERSION);
    assert.equal(project.projectMeta.width, 1080);
    assert.equal(project.projectMeta.height, 1920);
    assert.deepEqual(
      project.tracks.map((t) => t.id),
      ["V2", "V1", "T1", "A1", "A2", "A3", "A4"],
    );
  });

  it("validates a rich sample project and writes JSON fixture for Python cross-test", () => {
    const sample = makeSampleProject();
    const parsed = TimelineProjectSchema.parse(sample);
    assert.equal(parsed.clips.length, 3);
    assert.equal(parsed.mediaAssets[0]?.analysis.scenes[0]?.descriptor.shape, "circle");

    const fixturePath = resolve(__dirname, "sample_project.lurgcut.json");
    writeFileSync(fixturePath, JSON.stringify(parsed, null, 2), "utf-8");
  });

  it("rejects clips where sourceOutMs < sourceInMs", () => {
    const result = ClipSchema.safeParse(makeClip({ sourceInMs: 5000, sourceOutMs: 2000 }));
    assert.equal(result.success, false);
  });
});
