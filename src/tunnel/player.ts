import type { PerspectiveCamera } from "three/webgpu";
import { DIMS } from "./dims";

const EYE = 1.6, SPEED = 1.5, RADIUS = 0.34;
/** Where nobody can stand: the table with its chairs. */
const BLOCK = { x0: -1.0, x1: 1.05, z1: 0.82 };

/** First-person walking: drag to look, WASD or arrows to move. */
export class Player {
  yaw: number; pitch: number;
  private vx = 0; private vz = 0; private step = 0; private gait = 0;
  private readonly keys = new Set<string>();
  private drag: { id: number; x: number; y: number } | null = null;
  private readonly off: (() => void)[] = [];
  readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly camera: PerspectiveCamera, el: HTMLElement) {
    camera.rotation.reorder("YXZ");
    this.yaw = camera.rotation.y; this.pitch = camera.rotation.x;
    const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, k: K, f: (e: WindowEventMap[K]) => void): void => {
      t.addEventListener(k, f as EventListener); this.off.push(() => t.removeEventListener(k, f as EventListener));
    };
    on(window, "keydown", (e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { this.keys.add(e.code); if (e.code.startsWith("Arrow")) e.preventDefault(); } });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => this.keys.clear());
    on(el, "pointerdown", (e) => { this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); });
    on(el, "pointermove", (e) => {
      if (this.drag?.id !== e.pointerId) return;
      const k = (camera.fov / 55) * 0.0032;
      this.yaw += (e.clientX - this.drag.x) * k; this.pitch = Math.max(-1.2, Math.min(1.1, this.pitch + (e.clientY - this.drag.y) * k));
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    });
    const up = (e: PointerEvent): void => { if (this.drag?.id === e.pointerId) this.drag = null; };
    on(el, "pointerup", up); on(el, "pointercancel", up);
  }

  update(dt: number): void {
    const k = this.keys, has = (...c: string[]): number => (c.some((q) => k.has(q)) ? 1 : 0);
    let f = has("KeyW", "ArrowUp") - has("KeyS", "ArrowDown"), s = has("KeyD") - has("KeyA");
    this.yaw += (has("ArrowLeft") - has("ArrowRight")) * dt * 1.5;
    const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
    const run = has("ShiftLeft", "ShiftRight") ? 2 : 1, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), ease = 1 - Math.exp(-dt * 9);
    this.vx += ((-sin * f + cos * s) * SPEED * run - this.vx) * ease; this.vz += ((-cos * f - sin * s) * SPEED * run - this.vz) * ease;
    const p = this.camera.position, half = DIMS.length / 2 - 6;
    const nx = Math.max(-half, Math.min(half, p.x + this.vx * dt)), nz = Math.max(RADIUS, Math.min(DIMS.width - RADIUS, p.z + this.vz * dt));
    const hits = (x: number, z: number): boolean => x > BLOCK.x0 - RADIUS && x < BLOCK.x1 + RADIUS && z < BLOCK.z1 + RADIUS;
    // Slide along the table rather than stopping dead against it.
    if (!hits(nx, nz) || hits(p.x, p.z)) { p.x = nx; p.z = nz; } else if (!hits(nx, p.z)) p.x = nx; else if (!hits(p.x, nz)) p.z = nz;
    const v = Math.hypot(this.vx, this.vz);
    this.gait += (Math.min(1, v / SPEED) - this.gait) * ease; this.step += v * dt * 4.3;
    const bob = this.calm ? 0 : this.gait;
    p.y = EYE + Math.sin(this.step * 2) * 0.011 * bob;
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.step) * 0.0022 * bob, "YXZ");
  }

  dispose(): void { this.off.forEach((f) => f()); }
}
