"use client";

import Link from "next/link";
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
import Arrival from "@/components/tunnel/Arrival";
import Reader from "@/components/tunnel/Reader";
import WritingDesk from "@/components/tunnel/WritingDesk";
import { Button } from "@/components/tunnel/ui";
import type { Experience, Status } from "@/tunnel/experience";

const COARSE = "(any-pointer: coarse)";
const watchTouch = (f: () => void) => { const q = window.matchMedia(COARSE); q.addEventListener("change", f); return () => q.removeEventListener("change", f); };
const never = () => () => {};

export default function TunnelExperience({ demo }: { demo: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tunnel, setTunnel] = useState<Experience | null>(null);
  const [broken, setBroken] = useState(false);
  const [part, setPart] = useState(0);
  const touch = useSyncExternalStore(watchTouch, () => window.matchMedia(COARSE).matches, () => false);
  const status = useSyncExternalStore<Status | null>(tunnel ? tunnel.subscribe : never, () => tunnel?.status ?? null, () => null);
  const [told, setTold] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false, mine: Experience | null = null;
    void (async () => {
      try {
        const { boot } = await import("@/tunnel/boot");
        if (gone) return;
        const x = await boot(canvas, new URLSearchParams(window.location.search), demo, (k) => { if (!gone) setPart(k); });
        if (gone) { x.dispose(); return; }
        x.engine.onLost = () => { if (!gone) setBroken(true); };
        mine = x; setTunnel(x);
      } catch (error) { console.error("The tunnel couldn't open:", error); if (!gone) setBroken(true); }
    })();
    // Covers rotation, folding and unfolding, and the browser's bars coming and going.
    const watch = new ResizeObserver(() => mine?.engine.resizeSoon());
    watch.observe(canvas);
    return () => { gone = true; watch.disconnect(); mine?.dispose(); };
  }, [demo]);

  const toast = status?.toast && status.toast.id > told ? status.toast : null;
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setTold(toast.id), 5200); return () => clearTimeout(t); }, [toast]);

  const steer = useCallback((x: number, y: number) => tunnel?.steer(x, y), [tunnel]);
  const tap = useCallback((x: number, y: number) => tunnel?.player.onTap?.(x, y), [tunnel]);
  const report = useCallback(async (noteId: string, reason?: string) => {
    const r = await fetch("/api/notes/flag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noteId, reason }) });
    if (!r.ok) throw new Error("Failed to report note");
  }, []);

  const stage = status?.ritual.stage ?? "roam", spent = status?.ritual.spent ?? false;
  const walking = stage === "roam" || stage === "carry" || stage === "aim";
  const hint = stage === "carry" ? "Take it to the wall and tap where you want it."
    : stage === "aim" ? "Tap somewhere else to move it."
    : stage === "roam" && !status?.moved ? (touch ? "Drag to look. Use the stick, or tap where you want to go." : "Drag to look. Walk with W A S D, or click where you want to go.") : "";

  return (
    <div className="fixed inset-0 h-dvh w-dvw select-none overflow-hidden overscroll-none bg-black">
      {!broken && <Arrival part={part} open={tunnel !== null} />}
      <canvas ref={canvasRef} className={`absolute inset-0 block h-full w-full touch-none transition-opacity duration-700 ${tunnel ? "opacity-100" : "opacity-0"}`} aria-label="The 14th Street tunnel, with sticky notes on the wall beside a small table and two chairs" />

      <p className="pointer-events-none absolute inset-x-0 bottom-0 text-balance bg-linear-to-t from-black/70 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-8 text-center text-[11px] text-white/80 transition-opacity" style={{ opacity: walking ? 1 : 0 }}>
        Unofficial concept, inspired by Matthew “Levee” Chavez’s Subway Therapy.{demo && " Sample notes."}
      </p>

      {broken && (
        <div className="absolute inset-0 grid place-content-center gap-4 px-8 text-center text-white">
          <p className="text-balance">The tunnel’s 3D graphics stopped working. Reloading usually brings it back.</p>
          <button type="button" className="touch-target rounded-full bg-[#f4dc4c] px-5 py-2 font-semibold text-[#17171a]" onClick={() => window.location.reload()}>Reload</button>
          <Link className="underline underline-offset-4" href="/">Open the flat wall instead</Link>
        </div>
      )}

      {tunnel && status && !broken && (
        <>
          {touch && walking && <ThumbStick onMove={steer} onTap={tap} />}
          <p className="pointer-events-none absolute inset-x-6 top-[calc(env(safe-area-inset-top)+20px)] text-balance text-center text-[15px] text-white transition-opacity duration-500" style={{ textShadow: "0 1px 4px rgb(0 0 0 / .9)", opacity: hint && !toast ? 1 : 0 }} aria-live="polite">{hint}</p>

          {walking && (
            <div className={`absolute flex gap-2 ${touch ? "right-4 flex-col items-end" : "inset-x-0 justify-center"}`} style={{ bottom: "calc(env(safe-area-inset-bottom) + 50px)" }}>
              {stage === "roam" && !spent && <Button look="main" onClick={() => tunnel.take()}>Write a note</Button>}
              {stage === "roam" && spent && demo && <Button onClick={() => { (tunnel.wall as { reset?: () => void }).reset?.(); void tunnel.refresh(); }}>Start the demo again</Button>}
              {stage === "carry" && <><Button onClick={() => tunnel.putBack()}>Put it back</Button><Button look="main" onClick={() => tunnel.aimHere()}>Find a spot</Button></>}
              {stage === "aim" && <><Button onClick={() => tunnel.lift()}>Not here</Button><Button look="main" onClick={() => void tunnel.press()}>Stick it here</Button></>}
            </div>
          )}
          {stage === "write" && status.draft && <WritingDesk tunnel={tunnel} draft={status.draft} touch={touch} />}
          {stage === "read" && status.reading && <Reader key={status.reading.id} tunnel={tunnel} note={status.reading} onReport={report} />}

          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-5 top-[calc(env(safe-area-inset-top)+18px)] flex justify-center">
            {toast && <p className={`max-w-sm text-balance rounded-2xl px-5 py-3 text-center text-[15px] ${toast.bad ? "bg-[#8e1f1a] text-white" : "bg-[#f3eee0] text-[#17171a]"}`}>{toast.text}</p>}
          </div>
        </>
      )}
    </div>
  );
}
