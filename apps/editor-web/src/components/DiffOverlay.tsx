import { useMemo } from "react";
import { Check, X, Sparkles } from "lucide-react";
import { previewProposal } from "@dropcut/timeline-schema";
import { useEditorStore } from "../store/editor-store";

interface DiffOverlayProps {
  pixelsPerSecond: number;
}

export function DiffOverlay({ pixelsPerSecond }: DiffOverlayProps) {
  const project = useEditorStore((s) => s.project);
  const acceptProposalById = useEditorStore((s) => s.acceptProposalById);
  const rejectProposalById = useEditorStore((s) => s.rejectProposalById);

  const pending = project.pendingProposals.find((p) => p.status === "pending");

  const previewClips = useMemo(() => {
    if (!pending) return [];
    try {
      const draft = previewProposal(project, pending.id);
      const trackOrders = new Map(draft.tracks.map((t) => [t.id, t.order]));
      const added = new Set(pending.previewDiff.addedClipIds);
      const modified = new Set(pending.previewDiff.modifiedClipIds);
      return draft.clips
        .filter((c) => added.has(c.id) || modified.has(c.id))
        .map((clip) => ({
          clip,
          rowIdx: trackOrders.get(clip.trackId) ?? 0,
          kind: added.has(clip.id) ? ("add" as const) : ("modify" as const),
        }));
    } catch {
      return [];
    }
  }, [project, pending]);

  if (!pending) return null;

  return (
    <>
      {/* Translucent Diff ghosts placed precisely over proposed timeline coordinates */}
      {previewClips.map(({ clip, rowIdx, kind }) => {
        const left = 176 + (clip.startMs / 1000) * pixelsPerSecond;
        const width = Math.max(18, (clip.durationMs / 1000) * pixelsPerSecond);
        const top = 28 + rowIdx * 44 + 4;
        return (
          <div
            key={`diff_${clip.id}`}
            title={`AI Proposal (${kind}): ${pending.reason}`}
            style={{ left, width, top, height: 36 }}
            className={`absolute z-30 rounded-[4px] border-2 border-dashed pointer-events-none flex items-center px-2 text-[9px] font-mono font-semibold ${
              kind === "add"
                ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                : "border-violet-400 bg-violet-500/20 text-violet-200"
            }`}
          >
            <span className="truncate">{kind === "add" ? "+ " : "~ "}{clip.label ?? clip.id}</span>
          </div>
        );
      })}

      {/* Sticky floating bar on timeline to Accept / Reject */}
      <div className="sticky left-48 bottom-2 z-50 inline-flex items-center gap-2 ml-48 mt-2 px-3 py-1.5 rounded-full bg-zinc-950/95 border border-violet-500/50 shadow-2xl text-[11px] backdrop-blur">
        <Sparkles className="w-3.5 h-3.5 text-violet-400" />
        <span className="text-zinc-200 max-w-[260px] truncate">{pending.reason}</span>
        <button
          type="button"
          onClick={() => acceptProposalById(pending.id)}
          className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/40 flex items-center gap-1"
        >
          <Check className="w-3 h-3" /> Accept
        </button>
        <button
          type="button"
          onClick={() => rejectProposalById(pending.id)}
          className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 hover:bg-rose-500/35 flex items-center gap-1"
        >
          <X className="w-3 h-3" /> Reject
        </button>
      </div>
    </>
  );
}
