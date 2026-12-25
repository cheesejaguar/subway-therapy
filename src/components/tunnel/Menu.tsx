"use client";

import { useState } from "react";
import { useModalDialog } from "@/components/useModalDialog";
import { shareUrl, trackEvent } from "@/lib/analytics";
import type { Page } from "@/tunnel/world/posters";

const PAGES: [Page, string][] = [["about", "About"], ["guidelines", "Guidelines"], ["press", "Press"]];
const FINE: [string, string][] = [["/privacy", "Privacy"], ["/terms", "Terms"], ["/accessibility", "Accessibility"]];
const row = "touch-target flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-[17px] font-semibold text-[#17171a] hover:bg-black/[.07] focus-visible:outline-2 focus-visible:outline-[#17171a]";

export default function Menu({ demo, sound, onSound, onPage, onList, onClose }: { demo: boolean; sound: boolean; onSound: () => void; onPage: (p: Page) => void; onList: () => void; onClose: () => void }) {
  const ref = useModalDialog({ isOpen: true, onClose });
  const [shared, setShared] = useState(false);
  const share = async () => {
    const url = shareUrl(demo ? "/demo" : "/"); trackEvent("share_clicked", { channel: "tunnel" });
    try { if (navigator.share) await navigator.share({ title: "Subway Therapy", url }); else { await navigator.clipboard.writeText(url); setShared(true); setTimeout(() => setShared(false), 2500); } } catch { /* Closed without sharing. */ }
  };
  return (
    <div className="absolute inset-0 z-30 bg-black/45" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}
        className="absolute right-3 top-[calc(env(safe-area-inset-top)+12px)] max-h-[calc(100dvh-24px)] w-[min(19rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-[#f3eee0] p-2 shadow-[0_18px_50px_rgb(0_0_0/.55)]">
        <button type="button" className={`${row} text-[15px] text-[#17171a]/70`} onClick={onClose}>Close menu</button>
        {PAGES.map(([id, label]) => <button key={id} type="button" className={row} onClick={() => onPage(id)}>{label}</button>)}
        <a className={row} href="/host">Host a wall</a>
        <a className={row} href="/gallery">Gallery</a>
        <hr className="mx-3 my-2 border-[#17171a]/15" />
        <button type="button" className={row} aria-pressed={sound} onClick={onSound}><span>Sound</span><span className="text-[15px] font-normal">{sound ? "On" : "Off"}</span></button>
        {!demo && <button type="button" className={row} onClick={onList}>Read the notes as a list</button>}
        {!demo && <a className={row} href="/wall">Use the flat wall</a>}
        <button type="button" className={row} onClick={() => void share()}>{shared ? "Link copied" : "Share"}</button>
        <p className="px-3 pb-2 pt-3 text-[13px] leading-snug text-[#17171a]/75">
          An unofficial tribute to the project Matthew “Levee” Chavez founded in New York in 2016. Not affiliated with the MTA.
        </p>
        <p className="flex gap-4 px-3 pb-2 text-[13px]">{FINE.map(([href, label]) => <a key={href} href={href} className="touch-target inline-flex items-center text-[#17171a]/75 underline underline-offset-4">{label}</a>)}</p>
      </div>
    </div>
  );
}
