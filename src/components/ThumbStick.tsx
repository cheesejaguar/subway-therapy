"use client";

import { useRef, useState } from "react";

const REACH = 46;

/**
 * Walking for thumbs. The stick rests in the corner but starts wherever the
 * thumb lands, so nobody has to look for it. A quick tap is passed on, since
 * the floor behind it is worth tapping too.
 */
export default function ThumbStick({ onMove, onTap }: { onMove: (x: number, y: number) => void; onTap?: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const held = useRef<{ id: number; x: number; y: number; at: number; far: number } | null>(null);

  const end = (e: React.PointerEvent, tapped: boolean) => {
    const h = held.current;
    if (h?.id !== e.pointerId) return;
    held.current = null;
    setKnob({ x: 0, y: 0 }); setOrigin(null); onMove(0, 0);
    if (tapped && h.far < 9 && performance.now() - h.at < 350) onTap?.(e.clientX, e.clientY);
  };

  return (
    <div
      aria-hidden="true"
      data-testid="thumb-zone"
      className="absolute bottom-0 left-0 h-[38%] w-[46%] max-w-72 touch-none select-none"
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (held.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const b = e.currentTarget.getBoundingClientRect();
        held.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), far: 0 };
        setOrigin({ x: e.clientX - b.left, y: e.clientY - b.top });
      }}
      onPointerMove={(e) => {
        const h = held.current;
        if (h?.id !== e.pointerId) return;
        const dx = e.clientX - h.x, dy = e.clientY - h.y, d = Math.hypot(dx, dy), k = d > REACH ? REACH / d : 1;
        h.far = Math.max(h.far, d);
        setKnob({ x: dx * k, y: dy * k });
        // A small dead zone, then a gentle ramp, so a resting thumb doesn't drift.
        const push = Math.max(0, Math.min(1, (d - 7) / (REACH - 7))), n = d > 0 ? (push ** 1.35) / d : 0;
        onMove(dx * n, -dy * n);
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
    >
      <div
        className="pointer-events-none absolute size-[104px] rounded-full border border-white/45 bg-black/20 transition-opacity duration-300"
        style={{
          left: origin ? origin.x - 52 : "calc(env(safe-area-inset-left) + 22px)",
          ...(origin ? { top: origin.y - 52 } : { bottom: "calc(env(safe-area-inset-bottom) + 44px)" }),
          opacity: origin ? 1 : 0.62,
        }}
      >
        <div className="absolute left-1/2 top-1/2 size-11 rounded-full bg-white/85 shadow-[0_2px_8px_rgb(0_0_0/.45)]" style={{ transform: `translate(-50%, -50%) translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}
