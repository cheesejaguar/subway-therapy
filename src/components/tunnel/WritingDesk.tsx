"use client";

import { useEffect, useRef, useState } from "react";
import { DAILY_PROMPTS, INK_COLORS, type InkColor, type NoteColor } from "@/lib/types";
import { MAX_TEXT_LENGTH } from "@/lib/validation";
import type { Experience, Status } from "@/tunnel/experience";
import { Button } from "./ui";

const PAPERS: [NoteColor, string][] = [["yellow", "#f3d94a"], ["pink", "#f08cba"], ["blue", "#7cc6e6"], ["green", "#b2dd62"], ["orange", "#f5a24a"], ["purple", "#bda6e6"], ["coral", "#f0645d"], ["white", "#f0eee6"]];
const INKS: InkColor[] = ["black", "blue", "red", "green", "purple"];

/** Everything around the note while you write it. The note itself is in the tunnel. */
export default function WritingDesk({ tunnel, draft, touch }: { tunnel: Experience; draft: NonNullable<Status["draft"]>; touch: boolean }) {
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const [keyboard, setKeyboard] = useState(0);
  const [sure, setSure] = useState(false);
  const [prompt] = useState(() => DAILY_PROMPTS[Math.floor(Math.random() * DAILY_PROMPTS.length)]);
  const left = MAX_TEXT_LENGTH - draft.text.length;

  // Keep the note in whatever space the bars and the phone's keyboard leave.
  useEffect(() => {
    const v = window.visualViewport;
    const fit = () => {
      const k = v ? Math.max(0, window.innerHeight - v.height - v.offsetTop) : 0;
      setKeyboard(k);
      tunnel.leaveRoom((top.current?.offsetHeight ?? 70) + 8, (bottom.current?.offsetHeight ?? 150) + k + 8);
    };
    fit();
    const watch = new ResizeObserver(fit);
    if (top.current) watch.observe(top.current);
    if (bottom.current) watch.observe(bottom.current);
    v?.addEventListener("resize", fit); v?.addEventListener("scroll", fit); window.addEventListener("resize", fit);
    return () => { watch.disconnect(); v?.removeEventListener("resize", fit); v?.removeEventListener("scroll", fit); window.removeEventListener("resize", fit); };
  }, [tunnel]);

  // With a real keyboard, just start typing.
  useEffect(() => { if (!touch) field.current?.focus(); }, [touch]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]);

  const back = () => { if (draft.empty || sure) tunnel.putBack(); else setSure(true); };

  return (
    <section aria-label="Write your note" onKeyDown={(e) => { if (e.key === "Escape") back(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) tunnel.finish(); }}>
      <div ref={top} className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+14px)]">
        <Button onClick={back}>{sure ? "Throw it away?" : "Put it back"}</Button>
        <Button look="main" disabled={draft.empty} onClick={() => { field.current?.blur(); tunnel.finish(); }}>Done</Button>
      </div>

      <div ref={bottom} className="absolute inset-x-0 mx-auto flex max-w-xl flex-col items-center gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2" style={{ bottom: keyboard }}>
        <p className="min-h-5 text-balance text-center text-sm text-white" aria-live="polite">
          {left <= 40 ? `${left} letters left` : draft.empty ? prompt : ""}
        </p>
        <div className="flex w-full items-center justify-center gap-2" role="radiogroup" aria-label="Paper colour">
          {PAPERS.map(([c, hex]) => (
            <button key={c} type="button" role="radio" aria-checked={draft.color === c} aria-label={`${c} paper`} onClick={() => tunnel.setColor(c)}
              className={`h-9 w-9 shrink transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${draft.color === c ? "-translate-y-1.5 -rotate-3 shadow-[0_5px_8px_rgb(0_0_0/.6)]" : "opacity-80"}`} style={{ backgroundColor: hex }} />
          ))}
        </div>
        <div className="flex w-full items-center justify-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-[#ece9e0] px-2" role="radiogroup" aria-label="Pen colour">
            {INKS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={draft.ink === i} aria-label={`${i} pen`} onClick={() => tunnel.setInk(i)} className="grid h-11 w-9 place-items-center focus-visible:outline-2 focus-visible:outline-black">
                <span className="block rounded-full transition-[width,height]" style={{ backgroundColor: INK_COLORS[i], width: draft.ink === i ? 26 : 15, height: draft.ink === i ? 26 : 15 }} />
              </button>
            ))}
          </div>
          <Button disabled={draft.empty} onClick={() => tunnel.undo()} className="px-4">Undo</Button>
          {touch && <Button onClick={() => { if (keyboard > 0) field.current?.blur(); else field.current?.focus(); }} className="px-4">{keyboard > 0 ? "Draw" : "Type"}</Button>}
        </div>
      </div>

      {/* The words are typed here and written on the note. Kept at the top so phones don't scroll to it. */}
      <textarea ref={field} value={draft.text} maxLength={MAX_TEXT_LENGTH} onChange={(e) => tunnel.setText(e.target.value)} aria-label="Your note"
        autoCapitalize="sentences" autoComplete="off" className="pointer-events-none absolute left-0 top-0 h-px w-px resize-none opacity-0" style={{ fontSize: 16 }} />
    </section>
  );
}
