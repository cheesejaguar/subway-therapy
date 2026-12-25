"use client";

import { useEffect, useRef } from "react";
import "@fontsource/reenie-beanie/400.css";
import "@fontsource/nothing-you-could-do/400.css";
import "@fontsource/covered-by-your-grace/400.css";
import "@fontsource/gochi-hand/400.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/gaegu/400.css";
import "@fontsource/just-me-again-down-here/400.css";
import "@fontsource/swanky-and-moo-moo/400.css";
import type { Engine } from "@/tunnel/engine";

export default function TunnelExperience() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: Engine | null = null, gone = false;
    void (async () => {
      const { boot } = await import("@/tunnel/boot");
      if (gone) return;
      const e = await boot(canvas, new URLSearchParams(window.location.search));
      if (gone) e.dispose(); else engine = e;
    })();
    const size = () => engine?.resize();
    window.addEventListener("resize", size);
    return () => { gone = true; window.removeEventListener("resize", size); engine?.dispose(); };
  }, []);
  return (
    <div className="fixed inset-0 h-dvh w-dvw overflow-hidden bg-black">
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full touch-none" aria-label="The 14th Street tunnel, with sticky notes on the wall beside a small table and two chairs" />
      <p className="pointer-events-none absolute bottom-3 left-4 right-4 text-xs text-white/70" style={{ textShadow: "0 1px 3px rgb(0 0 0 / .8)" }}>
        Unofficial concept, inspired by Matthew “Levee” Chavez’s Subway Therapy. Sample notes. Drag to look, W A S D to walk.
      </p>
    </div>
  );
}
