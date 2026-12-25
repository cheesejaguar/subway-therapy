import { WALL_CONFIG, type PublicStickyNote } from "@/lib/types";
import { prefersWebGL } from "./backend";
import { wallToWorld } from "./dims";
import { Engine, POSES, type Quality } from "./engine";
import { Experience } from "./experience";
import { loadHands } from "./notes/hand";
import { Shelf } from "./notes/shelf";
import { EYE, READING, standable } from "./walk";
import { DemoWall, LiveWall } from "./wall";
import { HUNG } from "./world/posters";

interface ShootApi { ready: boolean; pose: (name: string, w: number, h: number, fov?: number) => Promise<void>; engine: Engine; experience: Experience; posters: typeof HUNG }
declare global { interface Window { __tunnel?: ShootApi } }

/** Opens the tunnel. `progress` runs from 0 to 1. */
export async function boot(canvas: HTMLCanvasElement, q: URLSearchParams, demo: boolean, first: PublicStickyNote[], progress: (part: number) => void = () => {}): Promise<Experience> {
  const wall = demo ? new DemoWall(Number(q.get("n") ?? 1500)) : new LiveWall(first), shelf = new Shelf();
  const e = new Engine(canvas, (q.get("quality") as Quality | null) ?? "high", prefersWebGL(q, navigator.vendor));
  const fonts = Promise.all([loadHands(), document.fonts.load('700 40px "Barlow Condensed"').catch(() => [])]);
  progress(0.05); await fonts; await e.init(shelf.coarse, shelf.sharp); progress(0.35);
  e.pose(POSES.arrive); e.resize();
  // A shared link puts you in front of the note it names.
  const x = Number(q.get("x")), y = Number(q.get("y"));
  if (q.has("x") && Number.isFinite(x) && x >= 0 && x <= WALL_CONFIG.wallWidth) {
    const at = wallToWorld(x, Number.isFinite(y) ? y : 1500), s = standable({ x: at.x, z: READING });
    e.camera.position.set(s.x, EYE, s.z); e.camera.lookAt(at.x, Math.max(0.8, Math.min(2, at.y)), 0);
  }
  const xp = new Experience(e, wall, shelf);
  await xp.warm((k) => progress(0.35 + 0.65 * k));
  window.__tunnel = {
    ready: true, engine: e, experience: xp, posters: HUNG,
    pose: async (name, w, h, fov) => {
      e.resize(w, h, 1); e.pose({ ...POSES[name], fov: fov ?? POSES[name].fov }); const c = e.camera.position; shelf.look(wall.notes, c.x, c.y, c.z, true);
      while (shelf.waiting) shelf.work(wall.notes, 50);
      e.papers.set(wall.notes); await e.prepare(() => {}); e.draw(3); e.draw(3);
    },
  };
  if (!q.has("shoot")) e.start();
  return xp;
}
