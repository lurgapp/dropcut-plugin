import { useMemo } from "react";
import {
  Bookmark,
  Magnet,
  MousePointer2,
  Scissors,
  Trash2,
  ZoomIn,
  ZoomOut,
  Flag,
} from "lucide-react";
import { markerColor } from "../lib/format";
import { getProjectDurationMs, useEditorStore } from "../store/editor-store";
import { TimelineTrackRow } from "./TimelineTrackRow";

interface TimelinePanelProps {
  diffOverlaySlot?: React.ReactNode;
}

export function TimelinePanel({ diffOverlaySlot }: TimelinePanelProps) {
  const project = useEditorStore((s) => s.project);
  const playheadMs = useEditorStore((s) => s.playheadMs);
  const activeTool = useEditorStore((s) => s.activeTool);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const pixelsPerSecond = useEditorStore((s) => s.pixelsPerSecond);
  const setPlayheadMs = useEditorStore((s) => s.setPlayheadMs);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const toggleSnap = useEditorStore((s) => s.toggleSnap);
  const setPixelsPerSecond = useEditorStore((s) => s.setPixelsPerSecond);
  const splitAtPlayhead = useEditorStore((s) => s.splitAtPlayhead);
  const deleteSelectedClip = useEditorStore((s) => s.deleteSelectedClip);
  const addMarkerAtPlayhead = useEditorStore((s) => s.addMarkerAtPlayhead);

  const totalMs = useMemo(() => getProjectDurationMs(project), [project]);
  const widthPx = Math.max(900, Math.ceil((totalMs / 1000) * pixelsPerSecond));
  const beatsMs = useMemo(
    () => project.mediaAssets.flatMap((a) => a.analysis.beatsMs),
    [project.mediaAssets],
  );

  const snapMs = (rawMs: number, excludeClipId: string): number => {
    if (!snapEnabled) return rawMs;
    const thresholdMs = (10 / pixelsPerSecond) * 1000;
    const targets = [
      playheadMs,
      ...beatsMs,
      ...project.markers.map((m) => m.timeMs),
      ...project.clips
        .filter((c) => c.id !== excludeClipId)
        .flatMap((c) => [c.startMs, c.startMs + c.durationMs]),
    ];
    let best = rawMs;
    let bestDist = thresholdMs;
    for (const t of targets) {
      const dist = Math.abs(t - rawMs);
      if (dist <= bestDist) {
        bestDist = dist;
        best = t;
      }
    }
    return best;
  };

  const handleRulerSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    setPlayheadMs(Math.round((x / pixelsPerSecond) * 1000));
  };

  const tickCount = Math.ceil(totalMs / 1000);
  const sortedTracks = useMemo(
    () => [...project.tracks].sort((a, b) => a.order - b.order),
    [project.tracks],
  );

  return (
    <section className="h-full flex flex-col bg-[#0d1015] overflow-hidden select-none">
      {/* Toolbar */}
      <div className="h-9 shrink-0 px-3 border-b border-zinc-800/90 bg-[#11151c] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            title="Selection Tool (V)"
            className={`px-2 py-1 rounded flex items-center gap-1 transition ${
              activeTool === "select" ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "text-zinc-400 hover:bg-zinc-800"
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span>V</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool("razor")}
            title="Razor / Split Tool (C)"
            className={`px-2 py-1 rounded flex items-center gap-1 transition ${
              activeTool === "razor" ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "text-zinc-400 hover:bg-zinc-800"
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>C</span>
          </button>
          <button
            type="button"
            onClick={splitAtPlayhead}
            title="Split at Playhead (S)"
            className="px-2 py-1 rounded text-zinc-300 hover:bg-zinc-800 transition"
          >
            Split (S)
          </button>
          <button
            type="button"
            onClick={() => deleteSelectedClip(true)}
            title="Ripple Delete (Shift+Delete)"
            className="px-2 py-1 rounded text-zinc-300 hover:bg-rose-500/20 hover:text-rose-300 flex items-center gap-1 transition"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden sm:inline">Ripple</span>
          </button>

          <div className="w-px h-4 bg-zinc-800 mx-1" />

          <button
            type="button"
            onClick={toggleSnap}
            title="Snapping (Beats, Cuts, Markers)"
            className={`px-2 py-1 rounded flex items-center gap-1 transition ${
              snapEnabled ? "bg-teal-500/15 text-teal-300 border border-teal-500/40" : "text-zinc-500 hover:bg-zinc-800"
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Snap</span>
          </button>
          <button
            type="button"
            onClick={() => addMarkerAtPlayhead()}
            title="Add Marker (M)"
            className="px-2 py-1 rounded text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 transition"
          >
            <Flag className="w-3 h-3 text-amber-400" />
            <span className="hidden md:inline">Marker (M)</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-zinc-400">
          <Bookmark className="w-3 h-3 text-zinc-500" />
          <span className="font-mono text-[10px] mr-2 hidden sm:inline">
            {project.markers.length} markers · {project.checkpoints.length} ckpt
          </span>
          <button type="button" onClick={() => setPixelsPerSecond(pixelsPerSecond - 20)} className="p-1 hover:text-zinc-100">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={25}
            max={260}
            value={pixelsPerSecond}
            onChange={(e) => setPixelsPerSecond(Number(e.target.value))}
            className="w-20 accent-amber-500"
          />
          <button type="button" onClick={() => setPixelsPerSecond(pixelsPerSecond + 20)} className="p-1 hover:text-zinc-100">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Timeline Canvas */}
      <div className="relative flex-1 overflow-auto">
        <div className="relative" style={{ width: widthPx + 176 }}>
          {/* Ruler */}
          <div className="sticky top-0 z-30 flex h-7 border-b border-zinc-800 bg-[#12161d]">
            <div className="sticky left-0 z-40 w-44 shrink-0 border-r border-zinc-800 bg-[#12161d] px-2 flex items-center text-[10px] font-mono text-zinc-500">
              TRACKS
            </div>
            <div
              onClick={handleRulerSeek}
              className="relative flex-1 cursor-pointer"
              style={{ minWidth: widthPx }}
            >
              {Array.from({ length: tickCount + 1 }, (_, sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-zinc-800/80 pl-1 pt-0.5 text-[9px] font-mono text-zinc-500"
                  style={{ left: sec * pixelsPerSecond }}
                >
                  {sec}s
                </div>
              ))}

              {/* Beat ticks */}
              {beatsMs.map((b, idx) => (
                <div
                  key={idx}
                  className="absolute bottom-0 w-px h-1.5 bg-rose-500/50 pointer-events-none"
                  style={{ left: (b / 1000) * pixelsPerSecond }}
                />
              ))}

              {/* Marker flags with AI reason tooltips */}
              {project.markers.map((m) => (
                <div
                  key={m.id}
                  title={`${m.label}${m.reason ? ` — ${m.reason}` : ""}`}
                  style={{ left: (m.timeMs / 1000) * pixelsPerSecond, backgroundColor: markerColor(m.kind) }}
                  className="absolute top-1 w-2.5 h-2.5 rotate-45 -translate-x-1/2 rounded-[1px] shadow cursor-pointer"
                />
              ))}
            </div>
          </div>

          {/* Locked ranges overlay */}
          {project.lockedRanges.map((lr) => (
            <div
              key={lr.id}
              title={`Locked range: ${lr.label ?? lr.id}`}
              style={{
                left: 176 + (lr.startMs / 1000) * pixelsPerSecond,
                width: ((lr.endMs - lr.startMs) / 1000) * pixelsPerSecond,
              }}
              className="absolute top-7 bottom-0 pointer-events-none z-10 border-x border-amber-400/50 bg-amber-500/5"
            />
          ))}

          {/* Track Rows */}
          {sortedTracks.map((track) => (
            <TimelineTrackRow
              key={track.id}
              track={track}
              clips={project.clips.filter((c) => c.trackId === track.id)}
              widthPx={widthPx}
              pixelsPerSecond={pixelsPerSecond}
              snapMs={snapMs}
            />
          ))}

          {/* Diff / Proposal overlay slot (Stage 5) */}
          {diffOverlaySlot}

          {/* Playhead line */}
          <div
            className="absolute top-0 bottom-0 w-px bg-amber-400 z-40 pointer-events-none"
            style={{ left: 176 + (playheadMs / 1000) * pixelsPerSecond }}
          >
            <div className="w-2.5 h-2.5 bg-amber-400 -translate-x-1/2 rotate-45 -mt-1" />
          </div>
        </div>
      </div>
    </section>
  );
}
