import { DIMS } from "../dims";
import { seeded } from "../random";

/** Pages that open over the tunnel, so you never have to leave it to read them. */
export const PAGES = ["about", "guidelines", "press"] as const;
export type Page = (typeof PAGES)[number];

/** What each design on the poster wall does when you walk up to it. */
export const POSTERS: { id: string; opens?: Page; goes?: string; takes?: true }[] = [
  { id: "about", opens: "about" }, { id: "guidelines", opens: "guidelines" }, { id: "colour", goes: "/gallery" },
  { id: "host", goes: "/host" }, { id: "mind", takes: true }, { id: "press", opens: "press" },
];

export const PITCH = 1.42;
export const SHEET = { w: 0.762, h: 1.168, y: 0.86 };

export interface Hung { x: number; design: number }

/** Where every poster hangs, by its middle. Cases come in runs, with bare tile between them. */
export const HUNG: Hung[] = (() => {
  const out: Hung[] = [], gap = seeded(46), n = POSTERS.length, count = Math.floor(DIMS.length / PITCH / 2) - 1;
  for (let i = -count; i < count; i++) if (gap() > 0.24 || Math.abs(i) < 3) out.push({ x: (i + 0.5) * PITCH, design: (((i * 5) % n) + n + (i < 0 ? 3 : 0)) % n });
  return out;
})();

/** The poster under a point on the far wall. */
export function posterAt(x: number, y: number): Hung | null {
  if (y < SHEET.y - 0.05 || y > SHEET.y + SHEET.h + 0.05) return null;
  return HUNG.find((p) => Math.abs(p.x - x) < SHEET.w / 2 + 0.04) ?? null;
}
