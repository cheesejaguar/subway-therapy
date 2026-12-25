import { isPlacementValid } from "@/lib/types";
import { DIMS, NOTE_SIZE, worldToWall } from "../dims";
import { onFixture } from "../world/fixtures";

interface At { x: number; y: number }

const HALF = NOTE_SIZE / 2;
/** Highest and lowest a note's centre can go: on the tile, clear of the pipes. */
export const TOP = DIMS.wallTop - HALF - 0.13;
export const LOW = DIMS.curb + HALF + 0.02;
const FAR = DIMS.length / 2 - 6;

/** Whether paper centred here is on bare tile, by the same overlap rule the server applies. */
export function isFree(p: At, others: At[]): boolean {
  if (p.y > TOP || p.y < LOW || Math.abs(p.x) > FAR || onFixture(p.x, p.y)) return false;
  const near = others.filter((o) => Math.abs(o.x - p.x) < NOTE_SIZE && Math.abs(o.y - p.y) < NOTE_SIZE).map((o) => worldToWall(o.x, o.y));
  const w = worldToWall(p.x, p.y);
  return isPlacementValid(w.x, w.y, near);
}

/** Bare tile, touching nobody. */
const isClear = (p: At, others: At[]): boolean => isFree(p, others) && !others.some((o) => Math.abs(o.x - p.x) < NOTE_SIZE * 1.04 && Math.abs(o.y - p.y) < NOTE_SIZE * 1.04);

/**
 * The place closest to where somebody pointed. Bare tile nearby is best; on a
 * crowded stretch a note may tuck in over its neighbours, as the rules allow.
 * `clear` is how far to look for bare tile first.
 */
export function freeSpot(want: At, others: At[], reach = 1.6, clear = 0.16): At | null {
  const around = others.filter((o) => Math.abs(o.x - want.x) < reach + 0.2);
  return search(want, (p) => isClear(p, around), clear) ?? search(want, (p) => isFree(p, around), reach);
}

function search(want: At, ok: (p: At) => boolean, reach: number): At | null {
  const p = { x: Math.max(-FAR, Math.min(FAR, want.x)), y: Math.max(LOW, Math.min(TOP, want.y)) };
  if (ok(p)) return p;
  for (let r = 0.025; r <= reach; r += 0.025) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / 0.03));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r * 7, q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      if (ok(q)) return q;
    }
  }
  return null;
}

/** The note under a point on the wall, topmost first. */
export function noteAt<T extends At & { rot: number }>(p: At, notes: T[]): T | null {
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], dx = p.x - n.x, dy = p.y - n.y;
    if (Math.abs(dx) > NOTE_SIZE || Math.abs(dy) > NOTE_SIZE) continue;
    const c = Math.cos(-n.rot), s = Math.sin(-n.rot);
    // A little generous, because fingers are.
    if (Math.abs(dx * c - dy * s) < HALF * 1.12 && Math.abs(dx * s + dy * c) < HALF * 1.12) return n;
  }
  return null;
}
