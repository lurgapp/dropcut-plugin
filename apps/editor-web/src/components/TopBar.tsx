import { useRef } from "react";
import {
  Download,
  FolderOpen,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  BookmarkPlus,
  Film,
} from "lucide-react";
import type { AspectRatio, StyleId } from "@dropcut/timeline-schema";
import { useEditorStore } from "../store/editor-store";

const WORKER_URL = "http://127.0.0.1:8765";

export function TopBar() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const project = useEditorStore((s) => s.project);
  const dispatchOp = useEditorStore((s) => s.dispatchOp);
  const undoOp = useEditorStore((s) => s.undoOp);
  const redoOp = useEditorStore((s) => s.redoOp);
  const saveCheckpoint = useEditorStore((s) => s.saveCheckpoint);
  const loadProjectJson = useEditorStore((s) => s.loadProjectJson);
  const notify = useEditorStore((s) => s.notify);
  const setRightTab = useEditorStore((s) => s.setRightTab);

  const pendingCount = project.pendingProposals.filter((p) => p.status === "pending").length;
  const canUndo = project.historyCursor >= 0;
  const canRedo = project.historyCursor < project.opHistory.length - 1;

  const handleSave = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.projectMeta.name.toLowerCase().replace(/\s+/g, "-")}.lurgcut.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Сохранено как .lurgcut.json", "success");
  };

  const handleOpenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadProjectJson(await file.text());
    e.target.value = "";
  };

  const handleExport = async () => {
    const preset = project.projectMeta.aspectRatio === "9:16" ? "reels_1080x1920" : "youtube_1080p";
    try {
      const resp = await fetch(`${WORKER_URL}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project,
          output_path: `./exports/${project.projectMeta.id}.mp4`,
          preset_id: preset,
        }),
      });
      if (!resp.ok) throw new Error(await resp.text());
      notify(`Экспорт завершён (${preset})`, "success");
    } catch {
      notify("media-worker не запущен на :8765 — сохраните .lurgcut.json или запустите воркер", "info");
    }
  };

  return (
    <header className="h-11 shrink-0 border-b border-zinc-800/90 bg-[#11141a] px-3 flex items-center justify-between gap-3 select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5 text-amber-400 font-semibold tracking-tight text-sm">
          <Film className="w-4 h-4" />
          <span>Dropcut</span>
          <span className="text-[10px] font-mono text-zinc-500 border border-zinc-700/80 rounded px-1 py-0.2">
            STUDIO
          </span>
        </div>
        <span className="text-zinc-700">/</span>
        <span className="text-xs font-medium text-zinc-200 truncate">{project.projectMeta.name}</span>

        <select
          aria-label="Aspect Ratio"
          value={project.projectMeta.aspectRatio}
          onChange={(e) =>
            dispatchOp(
              { type: "update_meta", patch: { aspectRatio: e.target.value as AspectRatio } },
              { reason: "change aspect ratio" },
            )
          }
          className="ml-1 bg-zinc-900 border border-zinc-700/80 rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-300 outline-none focus:border-amber-500"
        >
          <option value="16:9">16:9</option>
          <option value="9:16">9:16</option>
          <option value="4:5">4:5</option>
          <option value="1:1">1:1</option>
        </select>

        <select
          aria-label="Active Style"
          value={project.projectMeta.activeStyle}
          onChange={(e) =>
            dispatchOp(
              { type: "update_meta", patch: { activeStyle: e.target.value as StyleId } },
              { reason: "change active style" },
            )
          }
          className="bg-zinc-900 border border-zinc-700/80 rounded px-2 py-0.5 text-[11px] text-amber-300 outline-none focus:border-amber-500"
        >
          <option value="dynamic">Style: Dynamic</option>
          <option value="travel">Style: Travel</option>
          <option value="creator">Style: Creator</option>
        </select>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={undoOp}
          disabled={!canUndo}
          title="Undo (Ctrl/Cmd+Z)"
          className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-30 transition"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={redoOp}
          disabled={!canRedo}
          title="Redo (Ctrl/Cmd+Shift+Z)"
          className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-30 transition"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => saveCheckpoint(`Checkpoint ${project.checkpoints.length + 1}`)}
          title="Create Checkpoint"
          className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 border border-zinc-800 flex items-center gap-1 transition"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Checkpoint</span>
        </button>

        <div className="w-px h-4 bg-zinc-800 mx-1" />

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.lurgcut.json"
          className="hidden"
          onChange={handleOpenFile}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 transition"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Open</span>
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-zinc-800 flex items-center gap-1 transition"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Save</span>
        </button>

        <button
          type="button"
          onClick={() => setRightTab("ai")}
          className="px-2 py-1 rounded text-[11px] bg-violet-500/15 border border-violet-500/40 text-violet-200 hover:bg-violet-500/25 flex items-center gap-1 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI</span>
          {pendingCount > 0 && (
            <span className="ml-0.5 rounded-full bg-amber-500 text-zinc-950 font-bold px-1.5 text-[10px]">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleExport}
          className="px-2.5 py-1 rounded text-[11px] font-medium bg-amber-500 text-zinc-950 hover:bg-amber-400 flex items-center gap-1 transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
