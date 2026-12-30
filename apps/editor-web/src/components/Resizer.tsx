import { useRef } from "react";

interface ResizerProps {
  direction: "vertical" | "horizontal";
  onDrag: (deltaPx: number) => void;
}

export function Resizer({ direction, onDrag }: ResizerProps) {
  const lastPos = useRef<number | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPos.current = direction === "vertical" ? e.clientX : e.clientY;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastPos.current === null) return;
    const current = direction === "vertical" ? e.clientX : e.clientY;
    const delta = current - lastPos.current;
    lastPos.current = current;
    if (delta !== 0) onDrag(delta);
  };

  const onPointerUp = () => {
    lastPos.current = null;
  };

  const cls =
    direction === "vertical"
      ? "w-1 cursor-col-resize hover:bg-amber-500/60 bg-zinc-800/80 transition-colors shrink-0"
      : "h-1 cursor-row-resize hover:bg-amber-500/60 bg-zinc-800/80 transition-colors shrink-0";

  return (
    <div
      role="separator"
      aria-orientation={direction}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className={cls}
    />
  );
}
