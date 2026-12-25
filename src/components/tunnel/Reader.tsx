"use client";

import { useEffect, useRef, useState } from "react";
import NoteActions from "@/components/NoteActions";
import { getNoteAltText } from "@/lib/types";
import type { Experience } from "@/tunnel/experience";
import type { Pinned } from "@/tunnel/wall";
import { Button } from "./ui";

/** What you can do with the note you're leaning in to. */
export default function Reader({ tunnel, note, onReport }: { tunnel: Experience; note: Pinned; onReport: (id: string, reason?: string) => Promise<void> }) {
  const panel = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const real = !note.sample && !tunnel.wall.demo && note.source;
  const words = note.text ?? (note.source ? getNoteAltText(note.source) : `A small drawing: ${note.doodle}`);

  useEffect(() => {
    const el = panel.current; if (!el) return;
    const fit = () => tunnel.leaveRoom(24, Math.min(el.offsetHeight, window.innerHeight * 0.55) + 8);
    fit(); const watch = new ResizeObserver(fit); watch.observe(el); return () => watch.disconnect();
  }, [tunnel]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") tunnel.leave(); if (e.key === "ArrowRight") tunnel.beside(1); if (e.key === "ArrowLeft") tunnel.beside(-1); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [tunnel]);

  return (
    <section ref={panel} aria-label="Reading a note" className="absolute inset-x-0 bottom-0 mx-auto flex max-w-md flex-col items-center gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
      <p className="sr-only" aria-live="polite">{words}</p>
      {note.sample && <p className="text-center text-xs text-white [text-shadow:0_1px_3px_rgb(0_0_0)]">Sample note, written for this demonstration</p>}
      {real && more && (
        <div className="max-h-[42dvh] w-full overflow-y-auto rounded-2xl bg-[#161618]/95 p-4">
          <NoteActions note={real} onReport={onReport} onReactionUpdate={() => { /* Counts refresh with the wall. */ }} />
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button onClick={() => tunnel.beside(-1)} aria-label="Previous note" className="px-4">Left</Button>
        {real && <Button onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? "Less" : "Respond"}</Button>}
        <Button look="main" onClick={() => tunnel.leave()}>Step back</Button>
        <Button onClick={() => tunnel.beside(1)} aria-label="Next note" className="px-4">Right</Button>
      </div>
    </section>
  );
}
