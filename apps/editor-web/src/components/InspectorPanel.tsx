import { Link2, Lock, Sparkles, Unlink, Unlock } from "lucide-react";
import type { TransitionType } from "@dropcut/timeline-schema";
import { formatShortSec } from "../lib/format";
import { useEditorStore } from "../store/editor-store";

interface InspectorPanelProps {
  aiDirectorSlot?: React.ReactNode;
}

export function InspectorPanel({ aiDirectorSlot }: InspectorPanelProps) {
  const project = useEditorStore((s) => s.project);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const selectedTrackId = useEditorStore((s) => s.selectedTrackId);
  const rightTab = useEditorStore((s) => s.rightTab);
  const setRightTab = useEditorStore((s) => s.setRightTab);
  const dispatchOp = useEditorStore((s) => s.dispatchOp);

  const pendingCount = project.pendingProposals.filter((p) => p.status === "pending").length;
  const clip = project.clips.find((c) => c.id === selectedClipId);
  const track = project.tracks.find((t) => t.id === (clip?.trackId ?? selectedTrackId));

  const patchClip = (patch: Record<string, unknown>, reason: string) => {
    if (!clip) return;
    dispatchOp({ type: "update_clip", clipId: clip.id, patch }, { reason });
  };

  return (
    <aside className="h-full flex flex-col bg-[#0f1217] overflow-hidden select-none">
      <div className="flex border-b border-zinc-800/90 text-[11px] font-medium">
        <button
          type="button"
          onClick={() => setRightTab("inspector")}
          className={`flex-1 py-2 border-b-2 transition ${
            rightTab === "inspector"
              ? "border-amber-400 text-amber-300 bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Inspector
        </button>
        <button
          type="button"
          onClick={() => setRightTab("ai")}
          className={`flex-1 py-2 border-b-2 flex items-center justify-center gap-1 transition ${
            rightTab === "ai"
              ? "border-violet-400 text-violet-300 bg-violet-950/20"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Sparkles className="w-3 h-3" />
          AI Director
          {pendingCount > 0 && (
            <span className="rounded-full bg-amber-500 text-zinc-950 font-bold px-1 text-[9px]">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {rightTab === "ai" ? (
        aiDirectorSlot ?? (
          <div className="p-4 text-xs text-zinc-400">AI Director panel loads in Stage 5.</div>
        )
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {clip ? (
            <>
              <div className="rounded-md border border-zinc-800 bg-zinc-900/50 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100 truncate">{clip.label ?? clip.id}</div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {clip.trackId} · {formatShortSec(clip.startMs)} → {formatShortSec(clip.startMs + clip.durationMs)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      dispatchOp(
                        { type: "set_clip_lock", clipId: clip.id, locked: !clip.lockedByUser },
                        { reason: clip.lockedByUser ? "unlock clip" : "lock clip for AI" },
                      )
                    }
                    className={`px-2 py-1 rounded border text-[10px] flex items-center gap-1 transition ${
                      clip.lockedByUser
                        ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                        : "border-zinc-700 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {clip.lockedByUser ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {clip.lockedByUser ? "Locked" : "Lock"}
                  </button>
                </div>

                {clip.aiMeta && (
                  <div className="rounded bg-violet-500/10 border border-violet-500/30 px-2 py-1.5 text-[11px] text-violet-200 flex items-start gap-1.5">
                    <Sparkles className="w-3 h-3 shrink-0 mt-0.5 text-violet-400" />
                    <div>
                      <span className="font-medium">{clip.aiMeta.styleSource ?? "ai"}:</span>{" "}
                      {clip.aiMeta.reason}
                    </div>
                  </div>
                )}

                {clip.linkedClipId && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchOp({ type: "unlink_clip", clipId: clip.id }, { reason: "unlink for J/L-cut" })
                    }
                    className="w-full py-1 rounded border border-zinc-700 hover:border-teal-500/60 hover:text-teal-300 text-zinc-300 text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <Unlink className="w-3 h-3" /> Unlink A/V ({clip.linkedClipId}) for J/L-cut
                  </button>
                )}
              </div>

              {/* Transform */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Transform</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Scale ({clip.transform.scale.toFixed(2)})</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.01}
                      value={clip.transform.scale}
                      onChange={(e) =>
                        patchClip({ transform: { ...clip.transform, scale: Number(e.target.value) } }, "scale clip")
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Opacity ({Math.round(clip.transform.opacity * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={clip.transform.opacity}
                      onChange={(e) =>
                        patchClip({ transform: { ...clip.transform, opacity: Number(e.target.value) } }, "opacity")
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Offset X ({clip.transform.x.toFixed(2)})</span>
                    <input
                      type="range"
                      min={-0.5}
                      max={0.5}
                      step={0.01}
                      value={clip.transform.x}
                      onChange={(e) =>
                        patchClip({ transform: { ...clip.transform, x: Number(e.target.value) } }, "offset x")
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Speed ({clip.speed.toFixed(2)}x)</span>
                    <input
                      type="range"
                      min={0.25}
                      max={4}
                      step={0.05}
                      value={clip.speed}
                      onChange={(e) => patchClip({ speed: Number(e.target.value) }, "change speed")}
                      className="w-full accent-amber-500"
                    />
                  </label>
                </div>
              </div>

              {/* Transition */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Transitions</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">In</span>
                    <select
                      value={clip.transitionIn.type}
                      onChange={(e) =>
                        patchClip(
                          { transitionIn: { ...clip.transitionIn, type: e.target.value as TransitionType } },
                          "transition in",
                        )
                      }
                      className="w-full bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 text-[11px] outline-none"
                    >
                      <option value="cut">Cut</option>
                      <option value="crossfade">Crossfade</option>
                      <option value="zoom">Zoom</option>
                      <option value="whip">Whip</option>
                      <option value="match_cut_align">Match Cut Align</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Out</span>
                    <select
                      value={clip.transitionOut.type}
                      onChange={(e) =>
                        patchClip(
                          { transitionOut: { ...clip.transitionOut, type: e.target.value as TransitionType } },
                          "transition out",
                        )
                      }
                      className="w-full bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 text-[11px] outline-none"
                    >
                      <option value="cut">Cut</option>
                      <option value="crossfade">Crossfade</option>
                      <option value="zoom">Zoom</option>
                      <option value="whip">Whip</option>
                      <option value="match_cut_align">Match Cut Align</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Audio */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Audio</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Gain ({clip.audio.gainDb} dB)</span>
                    <input
                      type="range"
                      min={-36}
                      max={12}
                      step={1}
                      value={clip.audio.gainDb}
                      onChange={(e) =>
                        patchClip({ audio: { ...clip.audio, gainDb: Number(e.target.value) } }, "audio gain")
                      }
                      className="w-full accent-emerald-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">
                      Ducking ({clip.audio.duckingTargetDb ?? 0} dB)
                    </span>
                    <input
                      type="range"
                      min={-36}
                      max={0}
                      step={1}
                      value={clip.audio.duckingTargetDb ?? 0}
                      onChange={(e) =>
                        patchClip(
                          {
                            audio: {
                              ...clip.audio,
                              duckingTargetDb: Number(e.target.value) === 0 ? undefined : Number(e.target.value),
                            },
                          },
                          "ducking target",
                        )
                      }
                      className="w-full accent-fuchsia-500"
                    />
                  </label>
                </div>
              </div>

              {/* Text / Captions */}
              {clip.textData && (
                <div className="space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">Caption / Title</div>
                  <input
                    type="text"
                    value={clip.textData.text}
                    onChange={(e) =>
                      patchClip({ textData: { ...clip.textData!, text: e.target.value } }, "edit caption text")
                    }
                    className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs outline-none focus:border-amber-500"
                  />
                </div>
              )}
            </>
          ) : track ? (
            <div className="rounded-md border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-100">{track.id} · {track.name}</span>
                <Link2 className="w-3.5 h-3.5 text-zinc-500" />
              </div>
              <div className="text-[11px] text-zinc-400">
                Volume: <span className="font-mono">{track.volumeDb} dB</span>
              </div>
              <p className="text-[11px] text-zinc-500">Выберите клип на таймлайне для детальной настройки.</p>
            </div>
          ) : (
            <div className="text-zinc-500">Нет выделенного клипа или трека.</div>
          )}
        </div>
      )}
    </aside>
  );
}
