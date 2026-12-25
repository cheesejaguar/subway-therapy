import * as THREE from "three/webgpu";
import type { NoteColor } from "@/lib/types";
import { DEMO_NOTES } from "@/data/demoNotes";
import { DIMS } from "./dims";
import { Engine, POSES, type Quality } from "./engine";
import { loadHands, write } from "./notes/hand";
import { CELLS, type Paper } from "./notes/papers";
import { Player } from "./player";
import { seeded } from "./random";
import { FIXTURES } from "./world/build";

interface ShootApi { ready: boolean; pose: (name: string, w: number, h: number) => Promise<void>; engine: Engine }
declare global { interface Window { __tunnel?: ShootApi } }

const COLOURS: NoteColor[] = ["yellow", "pink", "blue", "green", "yellow", "pink", "blue", "green", "orange", "yellow", "purple"];

/** Notes thin out away from the table and mostly keep to one per tile, as people do. */
function dress(count: number): Paper[] {
  const r = seeded(1114), out: Paper[] = [], T = DIMS.tile, taken = new Set<string>();
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const side = r() < 0.5 ? -1 : 1, x = side * Math.pow(r(), 1.5) * 13 + (r() - 0.5);
    const y = 1.42 + (r() + r() + r() - 1.5) * 0.78;
    if (y < 0.36 || y > 2.14) continue;
    const gx = Math.floor(x / T), gy = Math.floor((DIMS.wallTop - y) / T), id = `${gx},${gy}`;
    if (taken.has(id) || (Math.abs(x) < 0.45 && y < 0.8)) continue;
    const px = (gx + 0.5) * T + (r() - 0.5) * 0.03, py = DIMS.wallTop - (gy + 0.5) * T + (r() - 0.5) * 0.026;
    if (FIXTURES.some((f) => px > f.x - 0.06 && px < f.x + f.w + 0.06 && py > f.y - 0.06 && py < f.y + f.h + 0.06)) continue;
    taken.add(id);
    const lean = r() < 0.12 ? 0.32 : 0.13;
    out.push({ x: px, y: py, rot: (r() + r() - 1) * lean, lift: 0.004 + Math.pow(r(), 1.7) * 0.026, seed: r(), color: COLOURS[Math.floor(r() * COLOURS.length)], cell: out.length % (CELLS * CELLS) });
  }
  
  return out;
}

export async function boot(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<Engine> {
  await loadHands();
  await document.fonts.load('700 40px "Barlow Condensed"').catch(() => []);
  const size = 4096, el = document.createElement("canvas"); el.width = el.height = size;
  const ctx = el.getContext("2d")!, s = size / CELLS;
  for (let i = 0; i < CELLS * CELLS; i++) {
    if (i % 23 === 0) continue;
    write(ctx, DEMO_NOTES[i % DEMO_NOTES.length], (i % CELLS) * s, Math.floor(i / CELLS) * s, s, i * 7 + 3);
  }
  const atlas = new THREE.CanvasTexture(el);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  const quality = (q.get("quality") as Quality | null) ?? "high";
  const e = new Engine(canvas, quality, q.has("gl"));
  await e.init(atlas);
  e.papers.set(dress(Number(q.get("n") ?? 1500)));
  e.pose(POSES.arrive);
  window.__tunnel = {
    ready: true, engine: e,
    pose: async (name, w, h) => { e.resize(w, h, 1); e.pose(POSES[name]); await e.renderer.compileAsync(e.world.scene, e.camera); e.draw(3); e.draw(3); },
  };
  if (!q.has("shoot")) { const p = new Player(e.camera, canvas); e.onFrame = (dt) => p.update(dt); e.start(); }
  return e;
}
