"use client";

import type { MouseEvent, ReactNode } from "react";
import { useModalDialog } from "@/components/useModalDialog";
import { PAGES, type Page } from "@/tunnel/world/posters";
import { Button } from "./ui";

/** A page held up over the tunnel. Links to other such pages turn to them; the rest leave as usual. */
export default function Leaflet({ page, children, onPage, onClose }: { page: Page; children: ReactNode; onPage: (p: Page) => void; onClose: () => void }) {
  const ref = useModalDialog({ isOpen: true, onClose });
  const follow = (e: MouseEvent) => {
    const path = (e.target as HTMLElement).closest("a")?.getAttribute("href"); if (!path || e.metaKey || e.ctrlKey) return;
    const to = PAGES.find((p) => path === `/${p}`);
    if (path === "/") { e.preventDefault(); onClose(); } else if (to) { e.preventDefault(); onPage(to); }
  };
  return (
    <div className="absolute inset-0 z-30 bg-black/55" onClick={onClose}>
      <div ref={ref} key={page} role="dialog" aria-modal="true" aria-label={page} onClick={(e) => e.stopPropagation()} onClickCapture={follow}
        className="absolute inset-y-0 right-0 w-full max-w-2xl select-text overflow-y-auto overscroll-contain bg-[#1a1a1c]">
        <div className="sticky top-0 z-10 flex justify-end px-4 pt-[calc(env(safe-area-inset-top)+12px)]"><Button look="main" onClick={onClose}>Back to the tunnel</Button></div>
        <div className="-mt-6 pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </div>
  );
}
