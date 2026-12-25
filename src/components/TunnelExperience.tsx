"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import "@fontsource/reenie-beanie/400.css";
import "@fontsource/nothing-you-could-do/400.css";
import "@fontsource/covered-by-your-grace/400.css";
import "@fontsource/gochi-hand/400.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/gaegu/400.css";
import "@fontsource/just-me-again-down-here/400.css";
import "@fontsource/swanky-and-moo-moo/400.css";
import ThumbStick from "@/components/ThumbStick";
import type { Experience } from "@/tunnel/experience";

const COARSE = "(any-pointer: coarse)";
const watchTouch = (f: () => void) => { const q = window.matchMedia(COARSE); q.addEventListener("change", f); return () => q.removeEventListener("change", f); };

export default function TunnelExperience() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tunnel = useRef<Experience | null>(null);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(false);
  const touch = useSyncExternalStore(watchTouch, () => window.matchMedia(COARSE).matches, () => false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false;
    void (async () => {
      const { boot } = await import("@/tunnel/boot");
      if (gone) return;
      const x = await boot(canvas, new URLSearchParams(window.location.search));
      if (gone) { x.dispose(); return; }
      tunnel.current = x;
      x.onMoved = () => setMoved(true);
      setReady(true);
    })();
    // Covers rotation, folding and unfolding, and the browser's bars coming and going.
    const watch = new ResizeObserver(() => tunnel.current?.engine.resize());
    watch.observe(canvas);
    return () => { gone = true; watch.disconnect(); tunnel.current?.dispose(); tunnel.current = null; };
  }, []);

  const steer = useCallback((x: number, y: number) => { const p = tunnel.current?.player; if (p) { p.stick.x = x; p.stick.y = y; } }, []);
  const tap = useCallback((x: number, y: number) => tunnel.current?.player.onTap?.(x, y), []);

  return (
    <div className="fixed inset-0 h-dvh w-dvw select-none overflow-hidden overscroll-none bg-black">
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full touch-none" aria-label="The 14th Street tunnel, with sticky notes on the wall beside a small table and two chairs" />
      {touch && ready && <ThumbStick onMove={steer} onTap={tap} />}
      <p
        className="pointer-events-none absolute inset-x-6 top-[calc(env(safe-area-inset-top)+20px)] text-balance text-center text-[15px] text-white transition-opacity duration-700"
        style={{ textShadow: "0 1px 4px rgb(0 0 0 / .9)", opacity: ready && !moved ? 1 : 0 }}
      >
        {touch ? "Drag to look. Use the stick, or tap where you want to go." : "Drag to look. Walk with W A S D, or click where you want to go."}
      </p>
      <p className="pointer-events-none absolute inset-x-0 bottom-0 text-balance bg-linear-to-t from-black/70 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-8 text-center text-[11px] text-white/80">
        Unofficial concept, inspired by Matthew “Levee” Chavez’s Subway Therapy. Sample notes.
      </p>
    </div>
  );
}
