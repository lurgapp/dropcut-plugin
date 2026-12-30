import { useMemo, useState } from "react";
import { Film, FolderInput, Music, Plus, Search, Sparkles, Volume2, Mic, Zap } from "lucide-react";
import type { CreatorIntensity, MediaAsset, StyleId } from "@dropcut/timeline-schema";
import { SFX_CATALOG } from "../lib/demo-project";
import { formatShortSec } from "../lib/format";
import { inspectWorkerFolder } from "../lib/worker-api";
import { useEditorStore } from "../store/editor-store";

type BinTab = "media" | "styles" | "sfx";

const STYLE_CARDS: Array<{ id: StyleId; title: string; desc: string }> = [
  { id: "dynamic", title: "Dynamic", desc: "Бит, 0.4–1.5s склейки, Match Cut, SFX whoosh/hit" },
  { id: "travel", title: "Travel Story", desc: "Хронология, главы, J/L-cut, живой звук A2" },
  { id: "creator", title: "Creator / Talk", desc: "Вырезка пауз, зумы, субтитры, ducking -22 dB" },
];

export function MediaBin() {
  const [tab, setTab] = useState<BinTab>("media");
  const [query, setQuery] = useState("");
  const [folderPath, setFolderPath] = useState("");
  const [scanning, setScanning] = useState(false);
  const project = useEditorStore((s) => s.project);
  const playheadMs = useEditorStore((s) => s.playheadMs);
  const dispatchOp = useEditorStore((s) => s.dispatchOp);
  const dispatchOps = useEditorStore((s) => s.dispatchOps);
  const notify = useEditorStore((s) => s.notify);

  const handleScanFolder = async () => {
    const trimmed = folderPath.trim();
    if (!trimmed) return;
    setScanning(true);
    try {
      const assets = await inspectWorkerFolder(trimmed);
      const existingPaths = new Set(project.mediaAssets.map((a) => a.path));
      const ops = assets
        .filter((a) => !existingPaths.has(a.path))
        .map((asset) => ({ type: "add_asset" as const, asset, reason: `import ${asset.id}` }));
      if (ops.length > 0) {
        dispatchOps(ops, { actor: "user", mode: "direct", reason: `imported ${ops.length} assets from ${trimmed}` });
        setFolderPath("");
      } else {
        notify("Новых медиафайлов в папке не найдено", "info");
      }
    } catch {
      notify("media-worker недоступен на :8765 или папка не найдена", "error");
    } finally {
      setScanning(false);
    }
  };

  const sortedAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...project.mediaAssets]
      .filter((a) => {
        if (!q) return true;
        if (a.id.toLowerCase().includes(q) || a.path.toLowerCase().includes(q)) return true;
        return a.analysis.transcript.some((w) => w.word.toLowerCase().includes(q));
      })
      .sort((a, b) => (a.creationTime ?? "").localeCompare(b.creationTime ?? ""));
  }, [project.mediaAssets, query]);

  const addAssetAtPlayhead = (asset: MediaAsset) => {
    const trackId = asset.type === "audio" ? "A4" : "V1";
    const dur = Math.min(asset.durationMs, 3000);
    dispatchOp(
      {
        type: "add_clip",
        clip: {
          id: `clip_${Date.now().toString(36)}`,
          trackId,
          assetId: asset.id,
          label: asset.id,
          startMs: playheadMs,
          durationMs: dur,
          sourceInMs: 0,
          sourceOutMs: dur,
        },
      },
      { reason: `add ${asset.id} to ${trackId}` },
    );
  };

  return (
    <aside className="h-full flex flex-col bg-[#0f1217] overflow-hidden select-none">
      <div className="flex border-b border-zinc-800/90 text-[11px] font-medium">
        {(
          [
            ["media", "Media"],
            ["styles", "Styles"],
            ["sfx", "SFX"],
          ] as Array<[BinTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 py-2 border-b-2 transition ${
              tab === id
                ? "border-amber-400 text-amber-300 bg-zinc-900/60"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "media" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2 border-b border-zinc-800/60 space-y-1.5">
            <div className="flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-800 rounded px-2 py-1">
              <Search className="w-3.5 h-3.5 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по файлу / речи..."
                className="bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 outline-none w-full"
              />
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="/path/to/videos (worker)"
                className="flex-1 min-w-0 bg-zinc-900/70 border border-zinc-800 rounded px-2 py-1 text-[10px] font-mono text-zinc-300 placeholder:text-zinc-600 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                disabled={scanning || !folderPath.trim()}
                onClick={handleScanFolder}
                title="Scan local folder via media-worker"
                className="p-1.5 rounded bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-zinc-300 disabled:opacity-40 transition"
              >
                <FolderInput className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {sortedAssets.map((asset) => {
              const hasSpeech = asset.analysis.transcript.length > 0;
              const highMotion = asset.analysis.scenes.some((s) => s.descriptor.energyScore >= 0.8);
              const hasShape = asset.analysis.scenes.some((s) => s.descriptor.shape !== "none");
              return (
                <div
                  key={asset.id}
                  className="group rounded-md border border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700 p-2 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${asset.colorTag ?? "#38bdf8"}22`, color: asset.colorTag ?? "#38bdf8" }}
                      >
                        {asset.type === "audio" ? <Music className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-200 truncate">{asset.id}</div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {formatShortSec(asset.durationMs)}
                          {asset.analysis.bpm ? ` · ${asset.analysis.bpm} BPM` : ""}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addAssetAtPlayhead(asset)}
                      title="Add at Playhead"
                      className="p-1 rounded bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-zinc-300 opacity-70 group-hover:opacity-100 transition"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {hasSpeech && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        <Mic className="w-2.5 h-2.5" /> speech
                      </span>
                    )}
                    {highMotion && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300">
                        <Zap className="w-2.5 h-2.5" /> motion
                      </span>
                    )}
                    {hasShape && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
                        <Sparkles className="w-2.5 h-2.5" /> match cut
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "styles" && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {STYLE_CARDS.map((card) => {
            const active = project.projectMeta.activeStyle === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() =>
                  dispatchOp(
                    { type: "update_meta", patch: { activeStyle: card.id } },
                    { reason: `switch style to ${card.id}` },
                  )
                }
                className={`w-full text-left rounded-md border p-2.5 transition ${
                  active
                    ? "border-amber-400/70 bg-amber-500/10"
                    : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-100">{card.title}</span>
                  {active && <span className="text-[10px] font-mono text-amber-300">ACTIVE</span>}
                </div>
                <p className="mt-1 text-[11px] text-zinc-400 leading-snug">{card.desc}</p>
              </button>
            );
          })}

          {project.projectMeta.activeStyle === "creator" && (
            <div className="rounded-md border border-zinc-800 bg-zinc-900/40 p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5">
                Creator Intensity
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["calm", "balanced", "high_retention"] as CreatorIntensity[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      dispatchOp(
                        { type: "update_meta", patch: { styleIntensity: lvl } },
                        { reason: `set creator intensity ${lvl}` },
                      )
                    }
                    className={`py-1 rounded text-[10px] border transition ${
                      (project.projectMeta.styleIntensity ?? "balanced") === lvl
                        ? "border-amber-400 bg-amber-500/20 text-amber-200"
                        : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {lvl === "high_retention" ? "High" : lvl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "sfx" && (
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {SFX_CATALOG.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2 hover:border-zinc-700"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs text-zinc-200 truncate">{item.name}</div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {item.category} · {item.durationMs}ms · {item.defaultGainDb} dB
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  dispatchOp(
                    {
                      type: "add_clip",
                      clip: {
                        id: `sfx_${Date.now().toString(36)}`,
                        trackId: "A3",
                        assetId: null,
                        label: item.name,
                        startMs: playheadMs,
                        durationMs: item.durationMs,
                        sourceInMs: 0,
                        sourceOutMs: item.durationMs,
                        audio: { gainDb: item.defaultGainDb, fadeInMs: 0, fadeOutMs: 0, duckingTriggerTrackIds: [] },
                      },
                    },
                    { reason: `add SFX ${item.name}` },
                  )
                }
                className="p-1 rounded bg-zinc-800 hover:bg-orange-500 hover:text-zinc-950 text-zinc-300 transition"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
