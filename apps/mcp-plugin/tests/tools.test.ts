import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { MediaAsset } from "@dropcut/timeline-schema";
import {
  DropcutToolService,
  ProjectStore,
  createDropcutMcpServer,
  type MediaWorkerClient,
} from "../src/index.js";

function createFakeWorker(assets: MediaAsset[]): MediaWorkerClient {
  return {
    async inspectFolder() {
      return assets;
    },
    async analyzeAsset(path) {
      return { asset: { ...assets[0]!, path }, cache_hit: false };
    },
    async findMatchCuts() {
      return [
        {
          source_asset_id: assets[0]!.id,
          source_keyframe_id: "kf_a",
          source_time_ms: 500,
          target_asset_id: "asset_b",
          target_keyframe_id: "kf_b",
          target_time_ms: 500,
          score: 0.91,
          breakdown: { shapeAndSize: 1 },
          alignment: { scale: 1.05, x: -0.02, y: 0 },
          reason: "match cut: форма circle",
        },
      ];
    },
    async renderProject(_project, outputPath, presetId = "youtube_1080p") {
      return {
        output_path: outputPath,
        preset_id: presetId,
        duration_ms: 3000,
        video_clip_count: 1,
        audio_clip_count: 1,
        subtitle_file: null,
      };
    },
  };
}

describe("DropcutToolService & MCP server", () => {
  it("runs full inspect -> rough-cut (propose) -> checkpoint -> lock -> markers -> export flow", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dropcut-mcp-"));
    try {
      const store = new ProjectStore(join(dir, "demo.lurgcut.json"));
      store.init({ id: "p1", name: "MCP Demo", aspectRatio: "9:16", activeStyle: "creator" });

      const sampleAsset: MediaAsset = {
        id: "a1",
        path: "/tmp/a1.mp4",
        type: "video",
        contentHash: "sha256:111",
        durationMs: 4000,
        width: 1080,
        height: 1920,
        fps: 30,
        hasAudio: true,
        creationTime: "2026-12-20T12:00:00.000Z",
        waveformPeaks: [0.2, 0.8],
        thumbnailStrip: [],
        analysis: {
          transcript: [{ word: "Тест", startMs: 100, endMs: 450, confidence: 0.99 }],
          silences: [{ startMs: 1000, endMs: 1500, durationMs: 500 }],
          beatsMs: [500, 1000, 1500],
          downbeatsMs: [500],
          bpm: 120,
          scenes: [],
          keyframes: [],
        },
      };

      const service = new DropcutToolService(store, createFakeWorker([sampleAsset]));
      const mcp = createDropcutMcpServer(service);
      assert.ok(mcp);

      const bin = await service.inspectMediaBin("/tmp");
      assert.equal(bin.count, 1);

      const ck = service.createCheckpoint("Before AI");
      assert.equal(ck.label, "Before AI");

      const proposed = service.buildRoughCut({ style: "creator", intensity: "balanced", mode: "propose" });
      assert.equal(proposed.mode, "propose");
      assert.ok(proposed.proposalId);

      const direct = service.buildRoughCut({ style: "creator", intensity: "balanced", mode: "direct" });
      assert.ok((direct.clipCount ?? 0) >= 2);

      assert.equal(service.getTranscript("a1")[0]?.words.length, 1);
      assert.equal(service.detectBeats("a1")[0]?.bpm, 120);
      assert.equal((await service.findMatchCuts()).length, 1);

      const lockRes = service.lockOrUnlock(["V1"], true);
      assert.equal(lockRes.locked, true);

      const markers = service.addMarkers([
        { id: "m1", timeMs: 250, kind: "ai_note", label: "Note", createdBy: "ai" },
      ]);
      assert.equal(markers.totalMarkers >= 1, true);

      const exported = await service.exportVideo("reels_1080x1920", join(dir, "out.mp4"));
      assert.equal(exported.preset_id, "reels_1080x1920");

      const reverted = service.revertToCheckpoint(ck.id);
      assert.equal(reverted.clipCount, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
