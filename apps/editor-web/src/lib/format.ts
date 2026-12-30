import type { MarkerKind, TrackType } from "@dropcut/timeline-schema";

export function formatTimecode(ms: number, fps = 30): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(safeMs / 1000);
  const frames = Math.floor(((safeMs % 1000) / 1000) * fps);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}

export function formatShortSec(ms: number): string {
  const sec = ms / 1000;
  return sec >= 60
    ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`
    : `${sec.toFixed(sec % 1 === 0 ? 0 : 1)}s`;
}

export function trackColor(type: TrackType): { bg: string; border: string; badge: string; accent: string } {
  switch (type) {
    case "video":
      return { bg: "bg-sky-500/25", border: "border-sky-400/60", badge: "bg-sky-500/20 text-sky-300", accent: "#38bdf8" };
    case "overlay":
      return { bg: "bg-indigo-500/25", border: "border-indigo-400/60", badge: "bg-indigo-500/20 text-indigo-300", accent: "#818cf8" };
    case "text":
      return { bg: "bg-amber-500/25", border: "border-amber-400/60", badge: "bg-amber-500/20 text-amber-300", accent: "#f59e0b" };
    case "dialogue":
      return { bg: "bg-emerald-500/25", border: "border-emerald-400/60", badge: "bg-emerald-500/20 text-emerald-300", accent: "#34d399" };
    case "ambient":
      return { bg: "bg-teal-500/25", border: "border-teal-400/60", badge: "bg-teal-500/20 text-teal-300", accent: "#2dd4bf" };
    case "sfx":
      return { bg: "bg-orange-500/25", border: "border-orange-400/60", badge: "bg-orange-500/20 text-orange-300", accent: "#fb923c" };
    case "music":
      return { bg: "bg-fuchsia-500/25", border: "border-fuchsia-400/60", badge: "bg-fuchsia-500/20 text-fuchsia-300", accent: "#e879f9" };
  }
}

export function markerColor(kind: MarkerKind): string {
  switch (kind) {
    case "hook":
      return "#f59e0b";
    case "match_cut":
      return "#a855f7";
    case "chapter":
      return "#38bdf8";
    case "beat":
    case "downbeat":
      return "#f43f5e";
    case "j_cut":
    case "l_cut":
      return "#2dd4bf";
    case "ai_note":
      return "#fb923c";
    default:
      return "#a1a1aa";
  }
}
