"use client";

import { useEffect, useState } from "react";

/**
 * What you see while the tunnel opens: a still taken from exactly where you
 * will be standing. Each one fills the height of the screen, as the camera
 * does, so the live scene fades in on top of it without a jump. Once the scene
 * covers it, it goes, so it can never show through later.
 */
export default function Arrival({ part, open }: { part: number; open: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (open) return; const t = setTimeout(() => setSlow(true), 9000); return () => clearTimeout(t); }, [open]);
  const [covered, setCovered] = useState(false);
  useEffect(() => { if (!open) return; const t = setTimeout(() => setCovered(true), 1200); return () => clearTimeout(t); }, [open]);
  if (covered) return null;
  return (
    <>
      <picture>
        <source media="(min-aspect-ratio: 11/10)" srcSet="/tunnel/arrive-wide.webp" />
        <img src="/tunnel/arrive-tall.webp" alt="" aria-hidden="true" fetchPriority="high" draggable={false} className="pointer-events-none absolute left-1/2 top-0 h-full w-auto max-w-none -translate-x-1/2" />
      </picture>
      <div className={`pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+56px)] z-10 flex flex-col items-center gap-3 transition-opacity duration-500 ${open ? "opacity-0" : "opacity-100"}`} role="status">
        <p className="text-balance px-6 text-center text-[15px] text-white [text-shadow:0_1px_4px_rgb(0_0_0/.9)]">{slow ? "Still opening. The first visit takes the longest." : "Opening the tunnel"}</p>
        <div className="h-1 w-44 overflow-hidden rounded-full bg-black/55" role="progressbar" aria-label="Opening the tunnel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
          <div className="h-full origin-left bg-[#f4dc4c] transition-transform duration-300 ease-out" style={{ transform: `scaleX(${Math.max(0.04, part)})` }} />
        </div>
      </div>
    </>
  );
}
