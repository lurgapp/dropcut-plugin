import { createEmptyProject, type Clip, type MediaAsset, type TimelineProject } from "../src/index.js";

export const FIXED_TIME = "2026-12-30T15:00:00.000Z";

export function makeSampleAsset(overrides: Partial<MediaAsset> = {}): MediaAsset {
  return {
    id: "asset_wheel",
    path: "/media/wheel.mp4",
    proxyPath: "/cache/wheel_proxy.mp4",
    type: "video",
    contentHash: "sha256:abc123",
    durationMs: 12000,
    width: 1920,
    height: 1080,
    fps: 30,
    hasAudio: true,
    creationTime: "2026-12-20T10:15:00.000Z",
    waveformPeaks: [0.1, 0.5, -0.4, 0.8],
    thumbnailStrip: ["/cache/wheel_0.jpg", "/cache/wheel_1.jpg"],
    analysis: {
      analyzedAt: FIXED_TIME,
      transcript: [
        { word: "Поехали", startMs: 100, endMs: 550, confidence: 0.98 },
        { word: "дальше", startMs: 900, endMs: 1350, confidence: 0.96 },
      ],
      silences: [{ startMs: 550, endMs: 900, durationMs: 350, peakDb: -48 }],
      beatsMs: [500, 1000, 1500, 2000],
      downbeatsMs: [500, 2500],
      bpm: 120,
      scenes: [
        {
          id: "scene_1",
          startMs: 0,
          endMs: 4000,
          tags: ["wheel", "road", "motion"],
          descriptor: {
            shape: "circle",
            shapeScale: 0.42,
            dominantColors: ["#1E293B", "#F59E0B"],
            subjectBBox: { x: 0.3, y: 0.25, w: 0.4, h: 0.5 },
            motionVector: { dx: 0.1, dy: 0, rotationDir: "cw" },
            cameraShot: "closeup",
            energyScore: 0.86,
            description: "Spinning bicycle wheel in warm sunlight",
            tags: ["wheel", "circle", "spin"],
          },
        },
      ],
      keyframes: [
        {
          id: "kf_1",
          timeMs: 500,
          thumbnailPath: "/cache/wheel_kf1.jpg",
          descriptor: {
            shape: "circle",
            shapeScale: 0.42,
            dominantColors: ["#1E293B", "#F59E0B"],
            subjectBBox: { x: 0.3, y: 0.25, w: 0.4, h: 0.5 },
            motionVector: { dx: 0.1, dy: 0, rotationDir: "cw" },
            cameraShot: "closeup",
            energyScore: 0.86,
            description: "Wheel center aligned",
            tags: ["wheel"],
          },
        },
      ],
    },
    ...overrides,
  };
}

export function makeClip(overrides: Partial<Clip> = {}): Clip {
  return {
    id: "clip_v1",
    trackId: "V1",
    assetId: "asset_wheel",
    label: "Wheel Intro",
    startMs: 0,
    durationMs: 4000,
    sourceInMs: 0,
    sourceOutMs: 4000,
    linkedClipId: null,
    speed: 1,
    speedRamp: [],
    transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 0.5, anchorY: 0.5 },
    keyframes: [],
    transitionIn: { type: "cut", durationMs: 0 },
    transitionOut: { type: "cut", durationMs: 0 },
    audio: { gainDb: 0, fadeInMs: 0, fadeOutMs: 0, duckingTriggerTrackIds: [] },
    lockedByUser: false,
    ...overrides,
  };
}

export function makeSampleProject(): TimelineProject {
  const project = createEmptyProject({
    id: "proj_demo_01",
    name: "Dropcut Demo",
    aspectRatio: "9:16",
    fps: 30,
    activeStyle: "dynamic",
    now: FIXED_TIME,
  });

  project.mediaAssets.push(makeSampleAsset());
  project.clips.push(
    makeClip({
      id: "clip_v1",
      trackId: "V1",
      linkedClipId: "clip_a1",
      startMs: 0,
      durationMs: 4000,
      sourceInMs: 0,
      sourceOutMs: 4000,
      aiMeta: {
        styleSource: "dynamic",
        reason: "сильный хук в первые 1.5s",
        confidence: 0.91,
        createdBy: "ai",
      },
    }),
    makeClip({
      id: "clip_a1",
      trackId: "A1",
      linkedClipId: "clip_v1",
      startMs: 0,
      durationMs: 4000,
      sourceInMs: 0,
      sourceOutMs: 4000,
    }),
    makeClip({
      id: "clip_v2",
      trackId: "V1",
      startMs: 4000,
      durationMs: 3000,
      sourceInMs: 4000,
      sourceOutMs: 7000,
    }),
  );
  project.markers.push({
    id: "m_hook",
    timeMs: 0,
    kind: "hook",
    label: "Hook",
    reason: "match cut по круглой форме",
    createdBy: "ai",
    styleSource: "dynamic",
    targetClipId: "clip_v1",
  });
  return project;
}
