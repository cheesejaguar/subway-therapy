import type { NoteColor } from "@/lib/types";
import { DIMS } from "../dims";
import { seeded } from "../random";
import { onFixture } from "../world/fixtures";
import { CELLS, type Paper } from "./paper";

const COLOURS: NoteColor[] = ["yellow", "pink", "blue", "green", "yellow", "pink", "blue", "green", "orange", "yellow", "purple"];

/** Notes thin out away from the table and mostly keep to one per tile, as people do. */
export function arrange(count: number): Paper[] {
  const r = seeded(1114), out: Paper[] = [], T = DIMS.tile, taken = new Set<string>();
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const side = r() < 0.5 ? -1 : 1, x = side * Math.pow(r(), 1.5) * 13 + (r() - 0.5);
    const y = 1.42 + (r() + r() + r() - 1.5) * 0.78;
    if (y < 0.36 || y > 2.14) continue;
    const gx = Math.floor(x / T), gy = Math.floor((DIMS.wallTop - y) / T), id = `${gx},${gy}`;
    if (taken.has(id) || (Math.abs(x) < 0.45 && y < 0.8)) continue;
    const px = (gx + 0.5) * T + (r() - 0.5) * 0.03, py = DIMS.wallTop - (gy + 0.5) * T + (r() - 0.5) * 0.026;
    if (onFixture(px, py)) continue;
    taken.add(id);
    const lean = r() < 0.12 ? 0.32 : 0.13;
    out.push({ x: px, y: py, rot: (r() + r() - 1) * lean, lift: 0.004 + Math.pow(r(), 1.7) * 0.026, seed: r(), color: COLOURS[Math.floor(r() * COLOURS.length)], cell: out.length % (CELLS * CELLS) });
  }
  
  return out;
}
