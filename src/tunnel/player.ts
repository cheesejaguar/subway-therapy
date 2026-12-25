import type { PerspectiveCamera } from "three/webgpu";
import { DIMS } from "./dims";
import { BLOCK, EYE, RADIUS, REACH, blocked, type Trip } from "./walk";

const SPEED = 1.5;
/** A touch that moves less than this, for less than this long, was a tap. */
const TAP_PX = 9, TAP_MS = 350;
const turn = (from: number, to: number): number => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/**
 * First-person walking. Keyboard, thumbstick and tap-to-walk all feed the same
 * body, and one finger can look while the other walks.
 */
export class Player {
  yaw: number; pitch: number;
  /** Thumbstick, -1 to 1: x to the right, y forwards. */
  readonly stick = { x: 0, y: 0 };
  onTap: ((x: number, y: number) => void) | null = null;
  /** A foot comes down; pace is 1 at a normal walk. */
  onStep: ((pace: number) => void) | null = null;
  /** Off while something else owns the view, such as writing a note. */
  enabled = true;
  /** Where the feet are. The eye can lean away from here, over the table or in to a note. */
  readonly body = { x: 0, z: 0 };
  readonly lean = { x: 0, y: 0, z: 0 };
  private readonly leant = { x: 0, y: 0, z: 0 };
  private vx = 0; private vz = 0; private step = 0; private gait = 0;
  private spinX = 0; private spinY = 0;
  private trip: Trip | null = null; private stuck = 0;
  private readonly keys = new Set<string>();
  private drag: { id: number; x: number; y: number; far: number; at: number } | null = null;
  private readonly off: (() => void)[] = [];
  readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly camera: PerspectiveCamera, el: HTMLElement) {
    camera.rotation.reorder("YXZ");
    this.yaw = camera.rotation.y; this.pitch = camera.rotation.x; this.body.x = camera.position.x; this.body.z = camera.position.z;
    const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, k: K, f: (e: WindowEventMap[K]) => void): void => {
      t.addEventListener(k, f as EventListener); this.off.push(() => t.removeEventListener(k, f as EventListener));
    };
    on(window, "keydown", (e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { this.keys.add(e.code); if (this.enabled && e.code.startsWith("Arrow")) e.preventDefault(); } });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => this.keys.clear());
    on(el, "pointerdown", (e) => {
      if (this.drag) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: performance.now() }; this.spinX = this.spinY = 0; el.setPointerCapture(e.pointerId);
    });
    on(el, "pointermove", (e) => {
      const d = this.drag;
      if (d?.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.far += Math.hypot(dx, dy); d.x = e.clientX; d.y = e.clientY;
      if (!this.enabled || d.far < TAP_PX) return;
      // The tunnel follows the finger; on touch a short swipe has to go a bit further.
      const k = (camera.fov / 55) * (e.pointerType === "touch" ? 0.0046 : 0.0032);
      this.look(dx * k, dy * k); this.spinX = dx * k * 60; this.spinY = dy * k * 60;
      if (this.trip) this.trip.face = undefined;
    });
    const up = (e: PointerEvent, tapped: boolean): void => {
      const d = this.drag;
      if (d?.id !== e.pointerId) return;
      this.drag = null;
      if (tapped && this.enabled && d.far < TAP_PX && performance.now() - d.at < TAP_MS) this.onTap?.(e.clientX, e.clientY);
    };
    on(el, "pointerup", (e) => up(e, true)); on(el, "pointercancel", (e) => up(e, false));
  }

  private look(dx: number, dy: number): void { this.yaw += dx; this.pitch = Math.max(-1.2, Math.min(1.1, this.pitch + dy)); }

  go(trip: Trip): void { this.trip = { stops: [...trip.stops], face: trip.face }; this.stuck = 0; this.spinX = this.spinY = 0; }
  /** Turns the head towards something without walking. */
  face(yaw: number, pitch: number): void { this.go({ stops: [{ x: this.body.x, z: this.body.z }], face: { yaw, pitch } }); }
  get travelling(): boolean { return this.trip !== null; }
  halt(): void { this.trip = null; this.vx = this.vz = 0; this.spinX = this.spinY = 0; this.stick.x = this.stick.y = 0; }

  update(dt: number): void {
    const k = this.enabled ? this.keys : new Set<string>(), has = (...c: string[]): number => (c.some((q) => k.has(q)) ? 1 : 0);
    const p = this.body, ease = 1 - Math.exp(-dt * 9);
    let f = has("KeyW", "ArrowUp") - has("KeyS", "ArrowDown") + this.stick.y, s = has("KeyD") - has("KeyA") + this.stick.x;
    this.yaw += (has("ArrowLeft") - has("ArrowRight")) * dt * 1.5;
    const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
    if (len > 0.05) this.trip = null;
    const run = has("ShiftLeft", "ShiftRight") ? 2 : 1, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = (-sin * f + cos * s) * SPEED * run, wz = (-cos * f - sin * s) * SPEED * run;

    if (this.trip) {
      const t = this.trip, to = t.stops[0], left = t.stops.reduce((n, q, i) => n + Math.hypot(q.x - (i ? t.stops[i - 1].x : p.x), q.z - (i ? t.stops[i - 1].z : p.z)), 0);
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
      const settled = !t.face || (Math.abs(turn(this.yaw, t.face.yaw)) < 0.01 && Math.abs(t.face.pitch - this.pitch) < 0.01);
      this.stuck = d > 0.05 && Math.hypot(this.vx, this.vz) < 0.05 ? this.stuck + dt : 0;
      if (t.stops.length > 1 && d < 0.18) t.stops.shift();
      if ((left < 0.03 && settled) || this.stuck > 0.6) { this.trip = null; wx = wz = 0; } else {
        // Brisk over a long way, easing in at the end.
        const v = Math.min(SPEED * (1 + Math.min(2.2, left / 6)), left * 3.2);
        wx = d > 1e-4 ? (dx / d) * v : 0; wz = d > 1e-4 ? (dz / d) * v : 0;
        if (t.face && left < 2.6) { const e = 1 - Math.exp(-dt * 3.4); this.yaw += turn(this.yaw, t.face.yaw) * e; this.pitch += (t.face.pitch - this.pitch) * e; }
      }
    }
    // A flick carries on for a moment after the finger lifts.
    if (!this.drag && (Math.abs(this.spinX) > 0.01 || Math.abs(this.spinY) > 0.01)) {
      if (!this.calm && this.enabled) this.look(this.spinX * dt, this.spinY * dt);
      const keep = Math.exp(-dt * 6.5); this.spinX *= keep; this.spinY *= keep;
    }

    this.vx += (wx - this.vx) * ease; this.vz += (wz - this.vz) * ease;
    const nx = Math.max(-REACH, Math.min(REACH, p.x + this.vx * dt)), nz = Math.max(RADIUS, Math.min(DIMS.width - RADIUS, p.z + this.vz * dt));
    // Slide along the table rather than stopping dead against it.
    if (!blocked(nx, nz) || blocked(p.x, p.z)) { p.x = nx; p.z = nz; } else if (!blocked(nx, p.z)) { p.x = nx; p.z = Math.max(p.z, BLOCK.z1 + RADIUS); } else if (!blocked(p.x, nz)) p.z = nz;
    const v = Math.hypot(this.vx, this.vz);
    this.gait += (Math.min(1, v / SPEED) - this.gait) * ease; const was = Math.floor(this.step / Math.PI - 0.75); this.step += Math.min(v, SPEED * 1.6) * dt * 4.3;
    if (v > 0.25 && Math.floor(this.step / Math.PI - 0.75) !== was) this.onStep?.(v / SPEED);
    const bob = this.calm ? 0 : this.gait;
    const e = this.calm ? 1 : 1 - Math.exp(-dt * 5.5), l = this.leant, to = this.lean;
    l.x += (to.x - l.x) * e; l.y += (to.y - l.y) * e; l.z += (to.z - l.z) * e;
    this.camera.position.set(p.x + l.x, EYE + Math.sin(this.step * 2) * 0.011 * bob + l.y, p.z + l.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.step) * 0.0022 * bob, "YXZ");
  }

  dispose(): void { this.off.forEach((f) => f()); }
}
