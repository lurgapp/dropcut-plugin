import { useRef } from "react";
import { Lock, Sparkles, Link2 } from "lucide-react";
import type { Clip, TrackType } from "@dropcut/timeline-schema";
import { trackColor } from "../lib/format";
import { useEditorStore } from "../store/editor-store";

interface TimelineClipProps {
  clip: Clip;
  trackType: TrackType;
  trackLocked: boolean;
  pixelsPerSecond: number;
  snapMs: (ms: number, excludeClipId: string) => number;
}

type DragMode = "move" | "trim_in" | "trim_out";

export function TimelineClip({
  clip,
  trackType,
  trackLocked,
  pixelsPerSecond,
  snapMs,
}: TimelineClipProps) {
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectClip = useEditorStore((s) => s.selectClip);
  const dispatchOp = useEditorStore((s) => s.dispatchOp);
  const project = useEditorStore((s) => s.project);

  const dragRef = useRef<{ mode: DragMode; startX: number; origStart: number; origDur: number } | null>(null);

  const colors = trackColor(trackType);
  const isSelected = selectedClipId === clip.id;
  const isLocked = clip.lockedByUser || trackLocked;
  const leftPx = (clip.startMs / 1000) * pixelsPerSecond;
  const widthPx = Math.max(12, (clip.durationMs / 1000) * pixelsPerSecond);
  const asset = clip.assetId ? project.mediaAssets.find((a) => a.id === clip.assetId) : undefined;
  const isAudio = trackType === "dialogue" || trackType === "ambient" || trackType === "sfx" || trackType === "music";

  const beginDrag = (e: React.PointerEvent, mode: DragMode) => {
    e.stopPropagation();
    selectClip(clip.id);

    if (activeTool === "razor" && mode === "move") {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const splitMs = Math.round(clip.startMs + clip.durationMs * ratio);
      dispatchOp(
        {
          type: "split_clip",
          clipId: clip.id,
          atMs: splitMs,
          newClipId: `${clip.id}_r${Math.random().toString(36).slice(2, 6)}`,
          splitLinked: true,
        },
        { reason: `razor split @ ${splitMs}ms` },
      );
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { mode, startX: e.clientX, origStart: clip.startMs, origDur: clip.durationMs };
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) < 3) return;
    const deltaMs = Math.round((dx / pixelsPerSecond) * 1000);

    if (drag.mode === "move") {
      const nextStart = Math.max(0, snapMs(drag.origStart + deltaMs, clip.id));
      dispatchOp(
        { type: "move_clip", clipId: clip.id, startMs: nextStart, moveLinked: true },
        { reason: `move ${clip.id}` },
      );
    } else if (drag.mode === "trim_in") {
      dispatchOp(
        { type: "trim_clip", clipId: clip.id, edge: "in", deltaMs, trimLinked: false },
        { reason: `trim in ${clip.id}` },
      );
    } else {
      dispatchOp(
        { type: "trim_clip", clipId: clip.id, edge: "out", deltaMs, trimLinked: false },
        { reason: `trim out ${clip.id}` },
      );
    }
  };

  return (
    <div
      style={{ left: leftPx, width: widthPx }}
      title={clip.aiMeta ? `AI (${clip.aiMeta.styleSource ?? "ai"}): ${clip.aiMeta.reason}` : clip.label ?? clip.id}
      onPointerDown={(e) => beginDrag(e, "move")}
      onPointerUp={onPointerUp}
      className={`absolute top-1 bottom-1 rounded-[4px] border overflow-hidden select-none group ${
        colors.bg
      } ${isSelected ? "border-amber-400 ring-1 ring-amber-400/50 z-10" : colors.border} ${
        activeTool === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
      }`}
    >
      {/* Locked stripes */}
      {isLocked && (
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            backgroundImage:
              "repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(245,158,11,0.5) 5px, rgba(245,158,11,0.5) 8px)",
          }}
        />
      )}

      {/* Waveform for audio clips */}
      {isAudio && asset && asset.waveformPeaks.length > 0 && (
        <div className="absolute inset-0 flex items-center gap-px px-1 opacity-45 pointer-events-none">
          {asset.waveformPeaks.slice(0, 48).map((p, i) => (
            <div
              key={i}
              className="flex-1 rounded-full"
              style={{ height: `${Math.max(10, p * 85)}%`, backgroundColor: colors.accent }}
            />
          ))}
        </div>
      )}

      {/* Content label */}
      <div className="relative z-10 h-full px-2 flex items-center justify-between gap-1 text-[10px] font-medium text-zinc-100 pointer-events-none">
        <span className="truncate">{clip.textData?.text ?? clip.label ?? clip.id}</span>
        <span className="flex items-center gap-0.5 shrink-0">
          {clip.linkedClipId && <Link2 className="w-2.5 h-2.5 text-teal-300 opacity-80" />}
          {clip.aiMeta && <Sparkles className="w-2.5 h-2.5 text-violet-300" />}
          {isLocked && <Lock className="w-2.5 h-2.5 text-amber-300" />}
        </span>
      </div>

      {/* Trim Handles (for J/L-cut edge dragging) */}
      <div
        onPointerDown={(e) => beginDrag(e, "trim_in")}
        onPointerUp={onPointerUp}
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-400/70 z-20"
      />
      <div
        onPointerDown={(e) => beginDrag(e, "trim_out")}
        onPointerUp={onPointerUp}
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-400/70 z-20"
      />
    </div>
  );
}
