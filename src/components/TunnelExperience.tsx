"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import "@fontsource/reenie-beanie/400.css";
import "@fontsource/nothing-you-could-do/400.css";
import "@fontsource/covered-by-your-grace/400.css";
import "@fontsource/gochi-hand/400.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/gaegu/400.css";
import "@fontsource/just-me-again-down-here/400.css";
import "@fontsource/swanky-and-moo-moo/400.css";
import AccessibleWallList from "@/components/AccessibleWallList";
import ThumbStick from "@/components/ThumbStick";
import Arrival from "@/components/tunnel/Arrival";
import Leaflet from "@/components/tunnel/Leaflet";
import Menu from "@/components/tunnel/Menu";
import Reader from "@/components/tunnel/Reader";
import WritingDesk from "@/components/tunnel/WritingDesk";
import { Button } from "@/components/tunnel/ui";
import type { PublicStickyNote } from "@/lib/types";
import type { Experience, Status } from "@/tunnel/experience";
import type { Page } from "@/tunnel/world/posters";

const COARSE = "(any-pointer: coarse)";
const watchTouch = (f: () => void) => { const q = window.matchMedia(COARSE); q.addEventListener("change", f); return () => q.removeEventListener("change", f); };
const never = () => () => {};

interface Props {
  /** Sample notes, and nothing written leaves the browser. */
  demo: boolean;
  /** Real notes that came with the page. */
  notes: PublicStickyNote[];
  pages: Record<Page, ReactNode>;
}

export default function TunnelExperience({ demo, notes, pages }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tunnel, setTunnel] = useState<Experience | null>(null);
  const [broken, setBroken] = useState(false);
  const [part, setPart] = useState(0);
  const touch = useSyncExternalStore(watchTouch, () => window.matchMedia(COARSE).matches, () => false);
  const status = useSyncExternalStore<Status | null>(tunnel ? tunnel.subscribe : never, () => tunnel?.status ?? null, () => null);
  const [told, setTold] = useState(0);
  const [menu, setMenu] = useState(false);
  const [list, setList] = useState(false);
  const [page, setPage] = useState<Page | null>(null);
  const [sound, setSound] = useState(true);
  const first = useRef(notes);

  // The phone's back button closes a page instead of leaving the tunnel.
  const open = useCallback((p: Page) => {
    setMenu(false); setPage((now) => { if (now) window.history.replaceState({ page: p }, ""); else window.history.pushState({ page: p }, ""); return p; });
  }, []);
  const close = useCallback(() => { if (window.history.state?.page) window.history.back(); else setPage(null); }, []);
  useEffect(() => { const back = (e: PopStateEvent) => setPage((e.state?.page as Page | undefined) ?? null); window.addEventListener("popstate", back); return () => window.removeEventListener("popstate", back); }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false, mine: Experience | null = null;
    void (async () => {
      try {
        const { boot } = await import("@/tunnel/boot");
        if (gone) return;
        const x = await boot(canvas, new URLSearchParams(window.location.search), demo, first.current, (k) => { if (!gone) setPart(k); });
        if (gone) { x.dispose(); return; }
        x.engine.onLost = () => { if (!gone) setBroken(true); };
        x.onPage = (p) => open(p); x.onGo = (path) => window.location.assign(path);
        setSound(x.sound.on); x.sound.onChange = () => setSound(x.sound.on);
        mine = x; setTunnel(x);
      } catch (error) { console.error("The tunnel couldn't open:", error); if (!gone) setBroken(true); }
    })();
    // Covers rotation, folding and unfolding, and the browser's bars coming and going.
    const watch = new ResizeObserver(() => mine?.engine.resizeSoon());
    watch.observe(canvas);
    return () => { gone = true; watch.disconnect(); mine?.dispose(); };
  }, [demo, open]);

  const busy = menu || list || page !== null;
  useEffect(() => { tunnel?.wait(busy); }, [tunnel, busy]);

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
      <h1 className="sr-only">Subway Therapy</h1>
      <noscript><p className="absolute inset-x-6 top-24 z-20 text-center text-white">The tunnel needs JavaScript. You can still <a className="underline" href="/gallery">read the notes</a>.</p></noscript>
      <canvas ref={canvasRef} className={`absolute inset-0 block h-full w-full touch-none transition-opacity duration-700 ${tunnel ? "opacity-100" : "opacity-0"}`} aria-label="The 14th Street tunnel, with sticky notes on the wall beside a small table and two chairs" />

      <p className="pointer-events-none absolute inset-x-0 bottom-0 text-balance bg-linear-to-t from-black/70 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-8 text-center text-[11px] text-white/80 transition-opacity" style={{ opacity: walking ? 1 : 0 }}>
        Unofficial tribute to Matthew “Levee” Chavez’s Subway Therapy{demo && ". Demo with sample notes: yours stays on this device"}
      </p>

      {broken && (
        <div className="absolute inset-0 grid place-content-center gap-4 px-8 text-center text-white">
          <p className="text-balance">The tunnel’s 3D graphics stopped working. Reloading usually brings it back.</p>
          <button type="button" className="touch-target rounded-full bg-[#f4dc4c] px-5 py-2 font-semibold text-[#17171a]" onClick={() => window.location.reload()}>Reload</button>
          <Link className="underline underline-offset-4" href="/wall">Open the flat wall instead</Link>
        </div>
      )}

      {tunnel && status && !broken && (
        <>
          {touch && walking && <ThumbStick onMove={steer} onTap={tap} />}
          <p className="pointer-events-none absolute inset-x-6 top-[calc(env(safe-area-inset-top)+76px)] text-balance text-center text-[15px] text-white transition-opacity duration-500" style={{ textShadow: "0 1px 4px rgb(0 0 0 / .9)", opacity: hint && !toast ? 1 : 0 }} aria-live="polite">{hint}</p>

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

          {stage !== "write" && stage !== "read" && (
            <div className="absolute right-3 top-[calc(env(safe-area-inset-top)+12px)] flex gap-2">
              <Button aria-label={sound ? "Turn sound off" : "Turn sound on"} aria-pressed={sound} onClick={() => tunnel.sound.toggle()}><Speaker on={sound} /></Button>
              <Button aria-haspopup="dialog" onClick={() => setMenu(true)}>Menu</Button>
            </div>
          )}
          {menu && <Menu demo={demo} sound={sound} onSound={() => tunnel.sound.toggle()} onPage={open} onList={() => { setMenu(false); setList(true); }} onClose={() => setMenu(false)} />}
          {page && <Leaflet page={page} onPage={open} onClose={close}>{pages[page]}</Leaflet>}
          {list && <AccessibleWallList isOpen notes={tunnel.wall.notes.flatMap((n) => n.source ?? [])} onClose={() => setList(false)} onShowOnWall={(n) => { setList(false); const at = tunnel.wall.notes.find((q) => q.id === n.id); if (at) tunnel.read(at); }} />}

          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-5 top-[calc(env(safe-area-inset-top)+72px)] flex justify-center">
            {toast && <p className={`max-w-sm text-balance rounded-2xl px-5 py-3 text-center text-[15px] ${toast.bad ? "bg-[#8e1f1a] text-white" : "bg-[#f3eee0] text-[#17171a]"}`}>{toast.text}</p>}
          </div>
        </>
      )}
    </div>
  );
}

function Speaker({ on }: { on: boolean }) {
  return (
    <svg className="-mx-2.5 shrink-0" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7.8v4.4h2.8L9.6 15.5v-11L5.8 7.8H3Z" fill="currentColor" />
      {on ? <path d="M12.6 7.4a3.7 3.7 0 0 1 0 5.2M14.9 5.2a6.8 6.8 0 0 1 0 9.6" /> : <path d="m13 8 4 4m0-4-4 4" />}
    </svg>
  );
}
