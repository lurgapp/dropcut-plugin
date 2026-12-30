import { useEffect } from "react";
import { useEditorStore } from "../store/editor-store";

export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const store = useEditorStore.getState();
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) store.redoOp();
        else store.undoOp();
        return;
      }

      switch (e.key.toLowerCase()) {
        case " ":
          e.preventDefault();
          store.setPlaybackRate(1);
          store.setIsPlaying(!store.isPlaying);
          break;
        case "j":
          store.setPlaybackRate(-2);
          store.setIsPlaying(true);
          break;
        case "k":
          store.setIsPlaying(false);
          store.setPlaybackRate(1);
          break;
        case "l":
          store.setPlaybackRate(store.isPlaying && store.playbackRate >= 1 ? Math.min(4, store.playbackRate * 2) : 1);
          store.setIsPlaying(true);
          break;
        case "v":
          store.setActiveTool("select");
          break;
        case "c":
          store.setActiveTool("razor");
          break;
        case "s":
          store.splitAtPlayhead();
          break;
        case "m":
          store.addMarkerAtPlayhead();
          break;
        case "[":
          store.jumpCut("prev");
          break;
        case "]":
          store.jumpCut("next");
          break;
        case "delete":
        case "backspace":
          e.preventDefault();
          store.deleteSelectedClip(e.shiftKey);
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
