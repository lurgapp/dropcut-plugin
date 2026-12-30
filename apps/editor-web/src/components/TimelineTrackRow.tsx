import { Eye, EyeOff, Lock, Unlock, Volume2, VolumeX } from "lucide-react";
import type { Clip, Track } from "@dropcut/timeline-schema";
import { trackColor } from "../lib/format";
import { useEditorStore } from "../store/editor-store";
import { TimelineClip } from "./TimelineClip";

interface TimelineTrackRowProps {
  track: Track;
  clips: Clip[];
  widthPx: number;
  pixelsPerSecond: number;
  snapMs: (ms: number, excludeClipId: string) => number;
}

export function TimelineTrackRow({
  track,
  clips,
  widthPx,
  pixelsPerSecond,
  snapMs,
}: TimelineTrackRowProps) {
  const dispatchOp = useEditorStore((s) => s.dispatchOp);
  const selectTrack = useEditorStore((s) => s.selectTrack);
  const colors = trackColor(track.type);
  const isVisual = track.type === "video" || track.type === "overlay" || track.type === "text";

  return (
    <div className="flex h-11 border-b border-zinc-800/80">
      {/* Track Header */}
      <div
        onClick={() => selectTrack(track.id)}
        className="sticky left-0 z-20 w-44 shrink-0 bg-[#12161d] border-r border-zinc-800 px-2 flex items-center justify-between gap-1.5"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${colors.badge}`}>
            {track.id}
          </span>
          <span className="text-[11px] text-zinc-300 truncate">{track.name}</span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {isVisual ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dispatchOp({ type: "update_track", trackId: track.id, patch: { hidden: !track.hidden } });
              }}
              title="Toggle visibility"
              className={`p-1 rounded ${track.hidden ? "text-zinc-600" : "text-zinc-400 hover:text-zinc-100"}`}
            >
              {track.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dispatchOp({ type: "update_track", trackId: track.id, patch: { muted: !track.muted } });
              }}
              title="Mute"
              className={`p-1 rounded ${track.muted ? "text-rose-400" : "text-zinc-400 hover:text-zinc-100"}`}
            >
              {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dispatchOp({ type: "set_track_lock", trackId: track.id, locked: !track.lockedByUser });
            }}
            title={track.lockedByUser ? "Unlock track for AI" : "Lock track for AI"}
            className={`p-1 rounded ${
              track.lockedByUser ? "text-amber-400 bg-amber-500/15" : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            {track.lockedByUser ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Lane */}
      <div
        className={`relative flex-1 bg-[#0b0e13] ${track.hidden || track.muted ? "opacity-45" : ""}`}
        style={{ minWidth: widthPx }}
      >
        {clips.map((clip) => (
          <TimelineClip
            key={clip.id}
            clip={clip}
            trackType={track.type}
            trackLocked={track.lockedByUser}
            pixelsPerSecond={pixelsPerSecond}
            snapMs={snapMs}
          />
        ))}
      </div>
    </div>
  );
}
