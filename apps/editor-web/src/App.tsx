import { useEffect, useState } from "react";
import { AiDirectorPanel } from "./components/AiDirectorPanel";
import { DiffOverlay } from "./components/DiffOverlay";
import { InspectorPanel } from "./components/InspectorPanel";
import { MediaBin } from "./components/MediaBin";
import { ProgramMonitor } from "./components/ProgramMonitor";
import { Resizer } from "./components/Resizer";
import { TimelinePanel } from "./components/TimelinePanel";
import { TopBar } from "./components/TopBar";
import { useGlobalShortcuts } from "./lib/shortcuts";
import { useEditorStore } from "./store/editor-store";

export function App() {
  useGlobalShortcuts();

  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(290);
  const [timelineHeight, setTimelineHeight] = useState(310);

  const toast = useEditorStore((s) => s.toast);
  const clearToast = useEditorStore((s) => s.clearToast);
  const pixelsPerSecond = useEditorStore((s) => s.pixelsPerSecond);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(clearToast, 3200);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0b0d10] text-zinc-100 overflow-hidden">
      <TopBar />

      {/* Top 3-panel row: Media Bin | Program Monitor | Inspector / AI Director */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div style={{ width: leftWidth }} className="shrink-0 min-w-[190px] max-w-[440px]">
          <MediaBin />
        </div>

        <Resizer
          direction="vertical"
          onDrag={(d) => setLeftWidth((w) => Math.max(190, Math.min(440, w + d)))}
        />

        <div className="flex-1 min-w-[320px] min-h-0">
          <ProgramMonitor />
        </div>

        <Resizer
          direction="vertical"
          onDrag={(d) => setRightWidth((w) => Math.max(230, Math.min(460, w - d)))}
        />

        <div style={{ width: rightWidth }} className="shrink-0 min-w-[230px] max-w-[460px]">
          <InspectorPanel aiDirectorSlot={<AiDirectorPanel />} />
        </div>
      </div>

      <Resizer
        direction="horizontal"
        onDrag={(d) => setTimelineHeight((h) => Math.max(180, Math.min(540, h - d)))}
      />

      {/* Bottom Multi-track Timeline */}
      <div style={{ height: timelineHeight }} className="shrink-0 min-h-[180px] max-h-[540px]">
        <TimelinePanel diffOverlaySlot={<DiffOverlay pixelsPerSecond={pixelsPerSecond} />} />
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-3 py-2 rounded-md text-xs font-medium shadow-2xl border backdrop-blur ${
            toast.kind === "error"
              ? "bg-rose-950/90 border-rose-500/50 text-rose-200"
              : toast.kind === "success"
                ? "bg-emerald-950/90 border-emerald-500/50 text-emerald-200"
                : "bg-zinc-900/95 border-zinc-700 text-zinc-200"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
