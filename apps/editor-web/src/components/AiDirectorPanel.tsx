import { useState } from "react";
import {
  Check,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Undo2,
  X,
  Lock,
  Bookmark,
} from "lucide-react";
import type { OpMode } from "@dropcut/timeline-schema";
import { planAiDirectorCommand } from "../lib/ai-director-engine";
import { formatTimecode } from "../lib/format";
import { requestLlmPlan } from "../lib/worker-api";
import { useEditorStore } from "../store/editor-store";

interface ChatEntry {
  id: string;
  role: "user" | "ai";
  text: string;
}

const QUICK_PROMPTS = [
  "Убери все паузы длиннее 0.25с",
  "Пересобери выделенный кусок в стиле Динамический под бит",
  "Найди match cut для этого кадра",
  "Добавь акцентный зум 112%",
];

export function AiDirectorPanel() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<OpMode>("propose");
  const [useLiveLlm, setUseLiveLlm] = useState(false);
  const [showLlmConfig, setShowLlmConfig] = useState(false);
  const [apiBase, setApiBase] = useState("https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "ai",
      text: "Привет! Вижу playhead, выделенный клип и locked-треки. По умолчанию работаю в режиме Proposal/Diff — ты всегда можешь нажать Accept или Reject.",
    },
  ]);

  const project = useEditorStore((s) => s.project);
  const playheadMs = useEditorStore((s) => s.playheadMs);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const dispatchOps = useEditorStore((s) => s.dispatchOps);
  const acceptProposalById = useEditorStore((s) => s.acceptProposalById);
  const rejectProposalById = useEditorStore((s) => s.rejectProposalById);
  const undoAiOp = useEditorStore((s) => s.undoAiOp);
  const loadCheckpoint = useEditorStore((s) => s.loadCheckpoint);

  const selectedClip = project.clips.find((c) => c.id === selectedClipId);
  const pendingProposals = project.pendingProposals.filter((p) => p.status === "pending");
  const lockedCount =
    project.clips.filter((c) => c.lockedByUser).length +
    project.tracks.filter((t) => t.lockedByUser).length;

  const runPrompt = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || busy) return;
    setMessages((m) => [...m, { id: `u_${Date.now()}`, role: "user", text }]);
    setInput("");

    let plan = null;
    if (useLiveLlm) {
      setBusy(true);
      try {
        plan = await requestLlmPlan(text, project, playheadMs, selectedClipId, {
          apiBase,
          apiKey,
          model,
        });
      } catch (err) {
        setMessages((m) => [
          ...m,
          {
            id: `a_${Date.now()}`,
            role: "ai",
            text: `Live LLM недоступен (${err instanceof Error ? err.message : String(err)}). Переключаюсь на локальный планировщик.`,
          },
        ]);
      } finally {
        setBusy(false);
      }
    }

    if (!plan) {
      plan = planAiDirectorCommand(text, project, { playheadMs, selectedClipId });
    }
    if (plan.ops.length === 0) {
      setMessages((m) => [...m, { id: `a_${Date.now()}`, role: "ai", text: plan.summary }]);
      return;
    }

    const ok = dispatchOps(plan.ops, { actor: "ai", mode, reason: plan.reason });
    setMessages((m) => [
      ...m,
      {
        id: `a_${Date.now()}`,
        role: "ai",
        text: ok
          ? `${plan.summary}${mode === "propose" ? " (ожидает Accept / Reject)" : " (применено с чекпоинтом)"}`
          : "Операция заблокирована (проверьте lockedByUser).",
      },
    ]);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden text-xs">
      {/* Context Bar */}
      <div className="p-2.5 border-b border-zinc-800/80 bg-zinc-900/40 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-zinc-950/70 p-0.5 rounded border border-zinc-800">
            <button
              type="button"
              onClick={() => setMode("propose")}
              className={`px-2 py-0.5 rounded text-[10px] transition ${
                mode === "propose" ? "bg-violet-500/30 text-violet-200 font-medium" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Proposal / Diff
            </button>
            <button
              type="button"
              onClick={() => setMode("direct")}
              className={`px-2 py-0.5 rounded text-[10px] transition ${
                mode === "direct" ? "bg-amber-500/25 text-amber-200 font-medium" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Direct Apply
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowLlmConfig((v) => !v)}
              title="Live LLM (BYOK) Settings"
              className={`p-1 rounded border transition ${
                useLiveLlm
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Settings2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={undoAiOp}
              title="Undo Last AI Action"
              className="px-1.5 py-0.5 rounded border border-zinc-800 text-[10px] text-zinc-400 hover:text-amber-300 hover:border-amber-500/40 flex items-center gap-1"
            >
              <Undo2 className="w-3 h-3" /> Undo AI
            </button>
          </div>
        </div>

        {showLlmConfig && (
          <div className="rounded border border-zinc-800 bg-zinc-950/90 p-2 space-y-1.5 text-[10px]">
            <label className="flex items-center justify-between text-zinc-300">
              <span>Live LLM via worker (/ai/plan)</span>
              <input
                type="checkbox"
                checked={useLiveLlm}
                onChange={(e) => setUseLiveLlm(e.target.checked)}
                className="accent-emerald-500"
              />
            </label>
            <input
              type="text"
              value={apiBase}
              onChange={(e) => setApiBase(e.target.value)}
              placeholder="API Base URL"
              className="w-full bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 font-mono text-zinc-300 outline-none"
            />
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model (gpt-4o-mini)"
              className="w-full bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 font-mono text-zinc-300 outline-none"
            />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="API Key (BYOK, optional if set in worker env)"
              className="w-full bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 font-mono text-zinc-300 outline-none"
            />
          </div>
        )}

        <div className="flex flex-wrap gap-1 text-[10px] font-mono">
          <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
            @{formatTimecode(playheadMs, project.projectMeta.fps)}
          </span>
          {selectedClip && (
            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 truncate max-w-[140px]">
              {selectedClip.label ?? selectedClip.id}
            </span>
          )}
          {lockedCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 inline-flex items-center gap-0.5">
              <Lock className="w-2.5 h-2.5" /> {lockedCount} locked
            </span>
          )}
        </div>
      </div>

      {/* Pending Proposals (Accept / Reject Diff) */}
      {pendingProposals.length > 0 && (
        <div className="p-2 border-b border-violet-500/30 bg-violet-950/20 space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Pending AI Diff ({pendingProposals.length})
          </div>
          {pendingProposals.map((p) => (
            <div key={p.id} className="rounded border border-violet-500/40 bg-zinc-950/80 p-2 space-y-1.5">
              <div className="text-[11px] text-zinc-100 leading-snug">{p.reason}</div>
              <div className="flex gap-2 text-[10px] font-mono text-zinc-400">
                <span className="text-emerald-400">+{p.previewDiff.addedClipIds.length}</span>
                <span className="text-violet-400">~{p.previewDiff.modifiedClipIds.length}</span>
                <span className="text-rose-400">-{p.previewDiff.removedClipIds.length}</span>
                <span className="text-amber-400">⚑{p.previewDiff.addedMarkerIds.length}</span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => acceptProposalById(p.id)}
                  className="flex-1 py-1 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/30 flex items-center justify-center gap-1 text-[10px] font-medium"
                >
                  <Check className="w-3 h-3" /> Accept Diff
                </button>
                <button
                  type="button"
                  onClick={() => rejectProposalById(p.id)}
                  className="flex-1 py-1 rounded bg-rose-500/15 border border-rose-500/40 text-rose-200 hover:bg-rose-500/25 flex items-center justify-center gap-1 text-[10px]"
                >
                  <X className="w-3 h-3" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-md px-2.5 py-2 leading-relaxed ${
              m.role === "user"
                ? "bg-amber-500/15 border border-amber-500/30 text-amber-100 ml-4"
                : "bg-zinc-900/80 border border-zinc-800 text-zinc-200 mr-2"
            }`}
          >
            {m.text}
          </div>
        ))}

        {/* Quick prompts */}
        <div className="pt-1 space-y-1">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => runPrompt(qp)}
              className="w-full text-left px-2 py-1 rounded border border-zinc-800/80 bg-zinc-900/40 hover:border-violet-500/50 hover:text-violet-200 text-[10px] text-zinc-400 transition"
            >
              → {qp}
            </button>
          ))}
        </div>

        {/* Checkpoints */}
        {project.checkpoints.length > 0 && (
          <div className="pt-2 border-t border-zinc-800/80 space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
              <Bookmark className="w-3 h-3" /> Checkpoints
            </div>
            {[...project.checkpoints].reverse().slice(0, 4).map((ck) => (
              <div key={ck.id} className="flex items-center justify-between text-[10px] bg-zinc-900/50 rounded px-2 py-1 border border-zinc-800/70">
                <span className="text-zinc-300 truncate">{ck.label}</span>
                <button
                  type="button"
                  onClick={() => loadCheckpoint(ck.id)}
                  className="text-amber-400 hover:text-amber-300 flex items-center gap-0.5 shrink-0 ml-2"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Revert
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runPrompt(input);
        }}
        className="p-2 border-t border-zinc-800/90 bg-[#101319] flex gap-1.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Команда для AI Director..."
          className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          className="px-2.5 py-1.5 rounded bg-violet-500 hover:bg-violet-400 text-zinc-950 transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
