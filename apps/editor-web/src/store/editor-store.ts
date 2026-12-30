import { create } from "zustand";
import {
  applyOp,
  applyOpsBatch,
  createCheckpoint,
  redo,
  revertToCheckpoint,
  undo,
  undoLastAiAction,
  acceptProposal,
  rejectProposal,
  OpEngineError,
  TimelineProjectSchema,
  type OpActor,
  type OpMode,
  type TimelineOpInput,
  type TimelineProject,
} from "@dropcut/timeline-schema";
import { createDemoProject } from "../lib/demo-project";

export type TimelineTool = "select" | "razor";

export interface EditorState {
  project: TimelineProject;
  playheadMs: number;
  isPlaying: boolean;
  playbackRate: number;
  selectedClipId: string | null;
  selectedTrackId: string | null;
  activeTool: TimelineTool;
  snapEnabled: boolean;
  showSafeZones: boolean;
  pixelsPerSecond: number;
  rightTab: "inspector" | "ai";
  toast: { id: number; message: string; kind: "info" | "error" | "success" } | null;

  // Actions
  setPlayheadMs: (ms: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  selectClip: (clipId: string | null) => void;
  selectTrack: (trackId: string | null) => void;
  setActiveTool: (tool: TimelineTool) => void;
  toggleSnap: () => void;
  toggleSafeZones: () => void;
  setPixelsPerSecond: (pps: number) => void;
  setRightTab: (tab: "inspector" | "ai") => void;
  notify: (message: string, kind?: "info" | "error" | "success") => void;
  clearToast: () => void;

  // Op Engine wrappers
  dispatchOp: (op: TimelineOpInput, opts?: { actor?: OpActor; mode?: OpMode; reason?: string }) => boolean;
  dispatchOps: (ops: TimelineOpInput[], opts: { actor?: OpActor; mode?: OpMode; reason: string }) => boolean;
  undoOp: () => void;
  redoOp: () => void;
  undoAiOp: () => void;
  saveCheckpoint: (label: string) => void;
  loadCheckpoint: (id: string) => void;
  acceptProposalById: (id: string) => void;
  rejectProposalById: (id: string) => void;
  splitAtPlayhead: () => void;
  deleteSelectedClip: (ripple: boolean) => void;
  jumpCut: (direction: "prev" | "next") => void;
  addMarkerAtPlayhead: (label?: string) => void;
  loadProjectJson: (raw: string) => void;
  resetDemoProject: () => void;
}

export function getProjectDurationMs(project: TimelineProject): number {
  if (project.clips.length === 0) return 10000;
  return Math.max(10000, ...project.clips.map((c) => c.startMs + c.durationMs + 2000));
}

function getAllCutTimes(project: TimelineProject): number[] {
  const times = new Set<number>([0]);
  for (const clip of project.clips) {
    times.add(Math.round(clip.startMs));
    times.add(Math.round(clip.startMs + clip.durationMs));
  }
  return Array.from(times).sort((a, b) => a - b);
}

export const useEditorStore = create<EditorState>((set, get) => ({
  project: createDemoProject(),
  playheadMs: 0,
  isPlaying: false,
  playbackRate: 1,
  selectedClipId: "c_v2",
  selectedTrackId: "V1",
  activeTool: "select",
  snapEnabled: true,
  showSafeZones: true,
  pixelsPerSecond: 95,
  rightTab: "inspector",
  toast: null,

  setPlayheadMs: (ms) => set({ playheadMs: Math.max(0, Math.round(ms)) }),
  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setPlaybackRate: (rate) => set({ playbackRate: rate }),
  selectClip: (clipId) =>
    set((s) => {
      const clip = clipId ? s.project.clips.find((c) => c.id === clipId) : undefined;
      return { selectedClipId: clipId, selectedTrackId: clip?.trackId ?? s.selectedTrackId };
    }),
  selectTrack: (trackId) => set({ selectedTrackId: trackId }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  toggleSafeZones: () => set((s) => ({ showSafeZones: !s.showSafeZones })),
  setPixelsPerSecond: (pps) => set({ pixelsPerSecond: Math.max(25, Math.min(260, Math.round(pps))) }),
  setRightTab: (tab) => set({ rightTab: tab }),
  notify: (message, kind = "info") => set({ toast: { id: Date.now(), message, kind } }),
  clearToast: () => set({ toast: null }),

  dispatchOp: (op, opts) => {
    const state = get();
    try {
      const res = applyOp(state.project, op, {
        actor: opts?.actor ?? "user",
        mode: opts?.mode ?? "direct",
        reason: opts?.reason,
      });
      set({ project: res.project });
      if (res.mode === "propose") {
        state.notify(`Предложено изменение: ${res.proposal?.reason}`, "info");
      }
      return true;
    } catch (err) {
      const msg = err instanceof OpEngineError ? err.message : String(err);
      state.notify(msg, "error");
      return false;
    }
  },

  dispatchOps: (ops, opts) => {
    const state = get();
    try {
      const res = applyOpsBatch(state.project, ops, {
        actor: opts.actor ?? "user",
        mode: opts.mode ?? "direct",
        reason: opts.reason,
      });
      set({ project: res.project });
      state.notify(
        res.mode === "propose"
          ? `Создан proposal-пакет: ${opts.reason}`
          : `Применено: ${opts.reason}`,
        res.mode === "propose" ? "info" : "success",
      );
      return true;
    } catch (err) {
      const msg = err instanceof OpEngineError ? err.message : String(err);
      state.notify(msg, "error");
      return false;
    }
  },

  undoOp: () => {
    const state = get();
    try {
      set({ project: undo(state.project) });
      state.notify("Undo выполнен", "info");
    } catch {
      state.notify("Нечего отменять", "info");
    }
  },

  redoOp: () => {
    const state = get();
    try {
      set({ project: redo(state.project) });
      state.notify("Redo выполнен", "info");
    } catch {
      state.notify("Нечего повторять", "info");
    }
  },

  undoAiOp: () => {
    const state = get();
    try {
      set({ project: undoLastAiAction(state.project) });
      state.notify("Последняя ИИ-правка отменена", "success");
    } catch {
      state.notify("Нет ИИ-правок для отмены", "info");
    }
  },

  saveCheckpoint: (label) => {
    const state = get();
    const res = createCheckpoint(state.project, label, "user");
    set({ project: res.project });
    state.notify(`Чекпоинт сохранён: ${label}`, "success");
  },

  loadCheckpoint: (id) => {
    const state = get();
    try {
      set({ project: revertToCheckpoint(state.project, id) });
      state.notify("Восстановлено из чекпоинта", "success");
    } catch (err) {
      state.notify(String(err), "error");
    }
  },

  acceptProposalById: (id) => {
    const state = get();
    try {
      const res = acceptProposal(state.project, id);
      set({ project: res.project });
      state.notify("AI Proposal принят (создан чекпоинт)", "success");
    } catch (err) {
      state.notify(err instanceof Error ? err.message : String(err), "error");
    }
  },

  rejectProposalById: (id) => {
    const state = get();
    try {
      set({ project: rejectProposal(state.project, id) });
      state.notify("AI Proposal отклонён", "info");
    } catch (err) {
      state.notify(err instanceof Error ? err.message : String(err), "error");
    }
  },

  splitAtPlayhead: () => {
    const { project, playheadMs, selectedClipId, dispatchOp, notify } = get();
    const candidates = selectedClipId
      ? project.clips.filter((c) => c.id === selectedClipId)
      : project.clips;
    const target = candidates.find(
      (c) => playheadMs > c.startMs + 20 && playheadMs < c.startMs + c.durationMs - 20,
    );
    if (!target) {
      notify("На позиции playhead нет клипа для разреза", "info");
      return;
    }
    dispatchOp(
      {
        type: "split_clip",
        clipId: target.id,
        atMs: playheadMs,
        newClipId: `${target.id}_s${Math.random().toString(36).slice(2, 6)}`,
        splitLinked: true,
      },
      { actor: "user", reason: `split at ${playheadMs}ms` },
    );
  },

  deleteSelectedClip: (ripple) => {
    const { selectedClipId, dispatchOp } = get();
    if (!selectedClipId) return;
    const ok = dispatchOp(
      { type: "remove_clip", clipId: selectedClipId, ripple },
      { actor: "user", reason: ripple ? "ripple delete" : "delete clip" },
    );
    if (ok) set({ selectedClipId: null });
  },

  jumpCut: (direction) => {
    const { project, playheadMs } = get();
    const cuts = getAllCutTimes(project);
    if (direction === "prev") {
      const prev = [...cuts].reverse().find((t) => t < playheadMs - 10);
      set({ playheadMs: prev ?? 0 });
    } else {
      const next = cuts.find((t) => t > playheadMs + 10);
      if (next !== undefined) set({ playheadMs: next });
    }
  },

  addMarkerAtPlayhead: (label) => {
    const { playheadMs, dispatchOp } = get();
    const id = `m_${Date.now().toString(36)}`;
    dispatchOp(
      {
        type: "add_marker",
        marker: {
          id,
          timeMs: playheadMs,
          kind: "user_note",
          label: label ?? `Note @ ${(playheadMs / 1000).toFixed(1)}s`,
          createdBy: "user",
        },
      },
      { actor: "user", reason: "add marker" },
    );
  },

  loadProjectJson: (raw) => {
    const state = get();
    try {
      const parsed = TimelineProjectSchema.parse(JSON.parse(raw));
      set({
        project: parsed,
        playheadMs: 0,
        isPlaying: false,
        selectedClipId: parsed.clips[0]?.id ?? null,
      });
      state.notify(`Открыт проект: ${parsed.projectMeta.name}`, "success");
    } catch (err) {
      state.notify(`Ошибка схемы .lurgcut.json: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  },

  resetDemoProject: () => {
    set({
      project: createDemoProject(),
      playheadMs: 0,
      isPlaying: false,
      selectedClipId: "c_v2",
    });
  },
}));
