import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyOpsBatch,
  createEmptyProject,
  type MediaAsset,
} from "@dropcut/timeline-schema";
import { buildRoughCutOps } from "../src/index.js";

function makeAssets(): MediaAsset[] {
  return [
    {
      id: "vid_road",
      path: "/media/road.mp4",
      type: "video",
      durationMs: 5000,
      width: 1920,
      height: 1080,
      fps: 30,
      hasAudio: true,
      creationTime: "2026-12-20T09:00:00.000Z",
      waveformPeaks: [],
      thumbnailStrip: [],
      analysis: {
        transcript: [],
        silences: [],
        beatsMs: [],
        downbeatsMs: [],
        scenes: [
          {
            id: "s1",
            startMs: 0,
            endMs: 5000,
            tags: ["road", "motion"],
            descriptor: { shape: "line", dominantColors: ["#111827"], cameraShot: "wide", energyScore: 0.9, description: "road", tags: ["road", "motion"] },
          },
        ],
        keyframes: [],
      },
    },
    {
      id: "vid_talk",
      path: "/media/talk.mp4",
      type: "video",
      durationMs: 6000,
      width: 1080,
      height: 1920,
      fps: 30,
      hasAudio: true,
      creationTime: "2026-12-20T14:00:00.000Z",
      waveformPeaks: [],
      thumbnailStrip: [],
      analysis: {
        transcript: [
          { word: "Это", startMs: 100, endMs: 400, confidence: 0.98 },
          { word: "главный", startMs: 450, endMs: 900, confidence: 0.98 },
          { word: "тезис", startMs: 950, endMs: 1400, confidence: 0.97 },
          { word: "видео", startMs: 2200, endMs: 2700, confidence: 0.95 },
        ],
        silences: [{ startMs: 1450, endMs: 2150, durationMs: 700, peakDb: -48 }],
        beatsMs: [],
        downbeatsMs: [],
        scenes: [
          {
            id: "s2",
            startMs: 0,
            endMs: 6000,
            tags: ["landscape"],
            descriptor: { shape: "none", dominantColors: ["#38BDF8"], cameraShot: "medium", energyScore: 0.45, description: "view", tags: ["landscape"] },
          },
        ],
        keyframes: [],
      },
    },
    {
      id: "aud_music",
      path: "/media/music.mp3",
      type: "audio",
      durationMs: 30000,
      width: 0,
      height: 0,
      fps: 0,
      hasAudio: true,
      waveformPeaks: [],
      thumbnailStrip: [],
      analysis: {
        transcript: [],
        silences: [],
        beatsMs: [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000],
        downbeatsMs: [500, 2500],
        bpm: 120,
        scenes: [],
        keyframes: [],
      },
    },
  ];
}

describe("Rough-cut style generators", () => {
  it("builds dynamic rough cut with beat snapping, hook marker, and music on A4", () => {
    const p = createEmptyProject({ id: "p_dyn", name: "Dyn", aspectRatio: "9:16" });
    p.mediaAssets.push(...makeAssets());
    const ops = buildRoughCutOps(p, "dynamic", "balanced", { targetDurationSec: 4 });
    const res = applyOpsBatch(p, ops, { actor: "ai", mode: "direct", reason: "test dynamic" });
    assert.equal(res.project.projectMeta.activeStyle, "dynamic");
    assert.ok(res.project.clips.some((c) => c.trackId === "V1"));
    assert.ok(res.project.clips.some((c) => c.trackId === "A4"));
    assert.ok(res.project.markers.some((m) => m.kind === "hook"));
  });

  it("builds travel rough cut chronologically with chapters, A2 J-cut, and dynamic insert", () => {
    const p = createEmptyProject({ id: "p_trv", name: "Trv", aspectRatio: "16:9" });
    p.mediaAssets.push(...makeAssets());
    const ops = buildRoughCutOps(p, "travel");
    const res = applyOpsBatch(p, ops, { actor: "ai", mode: "direct", reason: "test travel" });
    const vClips = res.project.clips.filter((c) => c.trackId === "V1");
    assert.equal(vClips[0]?.assetId, "vid_road");
    assert.equal(vClips[0]?.aiMeta?.styleSource, "dynamic");
    assert.equal(vClips[1]?.assetId, "vid_talk");
    // Second ambient clip starts earlier than second video clip (J-cut)
    const a2Clips = res.project.clips.filter((c) => c.trackId === "A2");
    assert.equal(a2Clips.length, 2);
    assert.ok(a2Clips[1]!.startMs < vClips[1]!.startMs);
    assert.ok(res.project.markers.some((m) => m.kind === "chapter"));
  });

  it("builds creator rough cut cutting silences, zooming, captioning, and ducking music", () => {
    const p = createEmptyProject({ id: "p_crt", name: "Crt", aspectRatio: "9:16" });
    p.mediaAssets.push(...makeAssets());
    const ops = buildRoughCutOps(p, "creator", "high_retention");
    const res = applyOpsBatch(p, ops, { actor: "ai", mode: "direct", reason: "test creator" });
    const vClips = res.project.clips.filter((c) => c.trackId === "V1");
    assert.equal(vClips.length, 2);
    assert.ok(vClips[1]!.transform.scale > 1.1);
    assert.ok(res.project.clips.some((c) => c.trackId === "T1"));
    const music = res.project.clips.find((c) => c.trackId === "A4");
    assert.equal(music?.audio.duckingTargetDb, -22);
  });
});
