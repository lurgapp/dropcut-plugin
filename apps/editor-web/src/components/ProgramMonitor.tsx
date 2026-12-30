import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Frame,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Lock,
} from "lucide-react";
import { formatTimecode } from "../lib/format";
import { mediaStreamUrl } from "../lib/worker-api";
import { getProjectDurationMs, useEditorStore } from "../store/editor-store";

export function ProgramMonitor() {
  const project = useEditorStore((s) => s.project);
  const playheadMs = useEditorStore((s) => s.playheadMs);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const playbackRate = useEditorStore((s) => s.playbackRate);
  const showSafeZones = useEditorStore((s) => s.showSafeZones);
  const setPlayheadMs = useEditorStore((s) => s.setPlayheadMs);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const toggleSafeZones = useEditorStore((s) => s.toggleSafeZones);
  const jumpCut = useEditorStore((s) => s.jumpCut);

  const lastTickRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoErrorSrc, setVideoErrorSrc] = useState<string | null>(null);
  const totalDurationMs = useMemo(() => getProjectDurationMs(project), [project]);

  useEffect(() => {
    if (!isPlaying) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current !== null) {
        const dt = (now - lastTickRef.current) * playbackRate;
        const next = useEditorStore.getState().playheadMs + dt;
        if (next >= totalDurationMs) {
          useEditorStore.getState().setPlayheadMs(0);
          useEditorStore.getState().setIsPlaying(false);
          return;
        }
        useEditorStore.getState().setPlayheadMs(Math.max(0, next));
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, totalDurationMs]);

  const activeVideoClip = useMemo(() => {
    const visibleTracks = new Set(project.tracks.filter((t) => !t.hidden && (t.type === "video" || t.type === "overlay")).map((t) => t.id));
    return [...project.clips]
      .filter((c) => visibleTracks.has(c.trackId) && playheadMs >= c.startMs && playheadMs < c.startMs + c.durationMs)
      .sort((a, b) => {
        const ta = project.tracks.find((t) => t.id === a.trackId)?.order ?? 0;
        const tb = project.tracks.find((t) => t.id === b.trackId)?.order ?? 0;
        return ta - tb;
      })[0];
  }, [project, playheadMs]);

  const activeTextClip = useMemo(() => {
    const textTracks = new Set(project.tracks.filter((t) => !t.hidden && t.type === "text").map((t) => t.id));
    return project.clips.find(
      (c) => textTracks.has(c.trackId) && c.textData && playheadMs >= c.startMs && playheadMs < c.startMs + c.durationMs,
    );
  }, [project, playheadMs]);

  const activeAsset = activeVideoClip?.assetId
    ? project.mediaAssets.find((a) => a.id === activeVideoClip.assetId)
    : undefined;

  const streamPath = activeAsset?.proxyPath ?? (activeAsset?.type === "video" ? activeAsset.path : undefined);
  const videoSrc = streamPath && !streamPath.startsWith("/media/") ? mediaStreamUrl(streamPath) : null;
  const canRenderVideo = Boolean(videoSrc && videoSrc !== videoErrorSrc);
  const sourceTimeSec = activeVideoClip
    ? (activeVideoClip.sourceInMs + (playheadMs - activeVideoClip.startMs) * activeVideoClip.speed) / 1000
    : 0;

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !canRenderVideo || !activeVideoClip) return;
    el.playbackRate = Math.max(0.25, Math.min(4, Math.abs(playbackRate) * activeVideoClip.speed));
    if (Math.abs(el.currentTime - sourceTimeSec) > 0.14) {
      el.currentTime = Math.max(0, sourceTimeSec);
    }
    if (isPlaying && playbackRate > 0) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [canRenderVideo, isPlaying, playbackRate, sourceTimeSec, activeVideoClip]);

  const colorFilter = activeVideoClip?.color
    ? `brightness(${Math.pow(2, activeVideoClip.color.exposure)}) contrast(${1 + activeVideoClip.color.contrast}) saturate(${1 + activeVideoClip.color.saturation})`
    : undefined;

  const aspectClass =
    project.projectMeta.aspectRatio === "9:16"
      ? "aspect-[9/16] max-h-full"
      : project.projectMeta.aspectRatio === "4:5"
        ? "aspect-[4/5] max-h-full"
        : project.projectMeta.aspectRatio === "1:1"
          ? "aspect-square max-h-full"
          : "aspect-video max-w-full max-h-full";

  const frameStepMs = Math.round(1000 / (project.projectMeta.fps || 30));

  return (
    <section className="h-full flex flex-col bg-[#0b0d10] overflow-hidden select-none">
      <div className="h-8 shrink-0 px-3 border-b border-zinc-800/80 flex items-center justify-between text-[11px]">
        <span className="text-zinc-400 font-medium">Program Monitor</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {project.projectMeta.width}×{project.projectMeta.height} · {project.projectMeta.fps}fps
          </span>
          <button
            type="button"
            onClick={toggleSafeZones}
            title="Toggle Safe Zones"
            className={`px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 transition ${
              showSafeZones
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-zinc-800 text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <Frame className="w-3 h-3" />
            Safe
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-[#07080a]">
        <div className={`relative ${aspectClass} w-auto h-full bg-zinc-950 border border-zinc-800/90 rounded-sm overflow-hidden shadow-2xl flex items-center justify-center`}>
          {activeVideoClip ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center transition-transform duration-75 relative"
              style={{
                background: `radial-gradient(circle at 50% 45%, ${activeAsset?.colorTag ?? "#38bdf8"}38 0%, #090b10 72%)`,
                transform: `translate(${activeVideoClip.transform.x * 100}%, ${activeVideoClip.transform.y * 100}%) scale(${activeVideoClip.transform.scale}) rotate(${activeVideoClip.transform.rotation}deg)`,
                opacity: activeVideoClip.transform.opacity,
                filter: colorFilter,
              }}
            >
              {canRenderVideo && videoSrc ? (
                <video
                  ref={videoRef}
                  src={videoSrc}
                  muted
                  playsInline
                  preload="metadata"
                  onError={() => setVideoErrorSrc(videoSrc)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <div className="w-24 h-24 rounded-full border border-white/15 bg-white/5 flex items-center justify-center mb-3 backdrop-blur-sm">
                    <span className="font-mono text-xs text-zinc-200">{activeVideoClip.trackId}</span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-100 px-3 text-center">
                    {activeVideoClip.label ?? activeVideoClip.assetId}
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-zinc-400">
                    src {formatTimecode(sourceTimeSec * 1000, project.projectMeta.fps)}
                    {activeVideoClip.speed !== 1 ? ` · ${activeVideoClip.speed}x` : ""}
                  </div>
                </>
              )}
              {activeVideoClip.aiMeta && (
                <div className="absolute bottom-2.5 left-2.5 text-[10px] px-2 py-0.5 rounded-full bg-violet-500/25 border border-violet-400/40 text-violet-100 backdrop-blur-sm">
                  AI: {activeVideoClip.aiMeta.reason}
                </div>
              )}
              {activeVideoClip.lockedByUser && (
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] backdrop-blur-sm">
                  <Lock className="w-2.5 h-2.5" /> Locked
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs font-mono text-zinc-600">NO SIGNAL · GAP</div>
          )}

          {/* Live Caption Overlay (T1) */}
          {activeTextClip?.textData && (
            <div
              className={`absolute left-4 right-4 text-center pointer-events-none ${
                activeTextClip.textData.position === "top"
                  ? "top-6"
                  : activeTextClip.textData.position === "center"
                    ? "top-1/2 -translate-y-1/2"
                    : "bottom-7"
              }`}
            >
              <span className="inline-block px-3 py-1 rounded bg-black/65 text-white font-bold tracking-wide text-sm md:text-base shadow-lg">
                {activeTextClip.textData.text.split(" ").map((word, idx) => {
                  const highlighted = activeTextClip.textData?.highlightWords.some(
                    (h) => h.word.toLowerCase() === word.toLowerCase(),
                  );
                  return (
                    <span key={idx} className={highlighted ? "text-amber-400 mr-1" : "mr-1"}>
                      {word}
                    </span>
                  );
                })}
              </span>
            </div>
          )}

          {/* Safe Zones Overlay */}
          {showSafeZones && (
            <div className="absolute inset-[10%] border border-dashed border-amber-400/25 pointer-events-none rounded-[2px]" />
          )}
        </div>
      </div>

      {/* Transport Bar */}
      <div className="h-11 shrink-0 border-t border-zinc-800/90 bg-[#101319] px-4 flex items-center justify-between">
        <div className="font-mono text-xs text-amber-300 tabular-nums w-28">
          {formatTimecode(playheadMs, project.projectMeta.fps)}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => jumpCut("prev")}
            title="Prev Cut ([)"
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPlayheadMs(Math.max(0, playheadMs - frameStepMs))}
            title="Step Back"
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            title="Play/Pause (Space)"
            className="w-8 h-8 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 flex items-center justify-center mx-1 transition"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => setPlayheadMs(playheadMs + frameStepMs)}
            title="Step Forward"
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpCut("next")}
            title="Next Cut (])"
            className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="font-mono text-[11px] text-zinc-500 text-right w-28">
          {playbackRate !== 1 ? `${playbackRate}x · ` : ""}
          {project.projectMeta.aspectRatio}
        </div>
      </div>
    </section>
  );
}
