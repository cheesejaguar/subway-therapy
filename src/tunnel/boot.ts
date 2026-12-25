import * as THREE from "three/webgpu";
import { DEMO_NOTES } from "@/data/demoNotes";
import { Engine, POSES, type Quality } from "./engine";
import { loadHands, write } from "./notes/hand";
import { arrange } from "./notes/arrange";
import { CELLS } from "./notes/paper";
import { Experience } from "./experience";

interface ShootApi { ready: boolean; pose: (name: string, w: number, h: number) => Promise<void>; engine: Engine; experience?: Experience }
declare global { interface Window { __tunnel?: ShootApi } }

export async function boot(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<Experience> {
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
  e.papers.set(arrange(Number(q.get("n") ?? 1500)));
  e.pose(POSES.arrive);
  window.__tunnel = {
    ready: true, engine: e,
    pose: async (name, w, h) => { e.resize(w, h, 1); e.pose(POSES[name]); await e.renderer.compileAsync(e.world.scene, e.camera); e.draw(3); e.draw(3); },
  };
  e.resize();
  const x = new Experience(e);
  if (!q.has("shoot")) e.start();
  window.__tunnel.experience = x;
  return x;
}
