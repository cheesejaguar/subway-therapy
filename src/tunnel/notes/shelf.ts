import type * as THREE from "three/webgpu";
import { NOTE_COLORS, type NoteColor } from "@/lib/types";
import type { Pinned } from "../wall";
import { doodle } from "./doodles";
import { INKS, write } from "./hand";
import { liftInk } from "./lift";
import { COARSE, SHARP, SHEET } from "./paper";
import { Pixels } from "./pixels";
import { Slots } from "./slots";

type Ctx = CanvasRenderingContext2D;
/** Milliseconds a frame may spend on writing. */
const BUDGET = 2.5;

/** Keeps the writing of the nearest thousand notes, and a sharp copy of those right in front of you. */
export class Shelf {
  private readonly far = { slots: new Slots<Pinned>(COARSE * COARSE), pixels: new Pixels(SHEET, SHEET / COARSE, 3), across: COARSE };
  private readonly near = { slots: new Slots<Pinned>(SHARP * SHARP), pixels: new Pixels(SHEET, SHEET / SHARP, 4), across: SHARP };
  private readonly art = new Map<string, HTMLCanvasElement | null>();
  private at = { x: 1e9, y: 0, z: 0 };

  get coarse(): THREE.Texture { return this.far.pixels.texture; }
  get sharp(): THREE.Texture { return this.near.pixels.texture; }

  paint(c: Ctx, n: Pinned, x: number, y: number, s: number): void {
    c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip(); c.clearRect(x, y, s, s);
    if (n.text) write(c, n.text, x, y, s, n.hand);
    else if (n.doodle) doodle(c, n.doodle, x, y, s, n.hand, INKS[n.hand % INKS.length]);
    else if (n.image) { const el = this.picture(n); if (el) c.drawImage(el, x, y, s, s); }
    c.restore();
  }

  private picture(n: Pinned): HTMLCanvasElement | null {
    const got = this.art.get(n.id); if (got !== undefined) return got;
    this.art.set(n.id, null);
    const im = new Image(); if (!n.image!.startsWith("data:")) im.crossOrigin = "anonymous";
    im.onload = () => {
      const el = document.createElement("canvas"); el.width = el.height = 512; const c = el.getContext("2d", { willReadFrequently: true })!; c.drawImage(im, 0, 0, 512, 512);
      try { const d = c.getImageData(0, 0, 512, 512); liftInk(d.data, NOTE_COLORS[n.color as NoteColor]); c.putImageData(d, 0, 0); } catch { /* Not readable: show it as it is. */ }
      this.art.set(n.id, el); this.far.slots.again(n); this.near.slots.again(n);
    };
    im.src = n.image!;
    return null;
  }

  /** Works out what should be legible from here. Returns true if any note changed. */
  look(notes: Pinned[], x: number, y: number, z: number, force = false): boolean {
    if (!force && Math.hypot(x - this.at.x, y - this.at.y, z - this.at.z) < 0.15) return false;
    this.at = { x, y, z };
    const near = notes.map((n) => ({ n, d: (n.x - x) ** 2 + (n.y - y) ** 2 + z * z })).sort((p, q) => p.d - q.d);
    const a = this.far.slots.want(near.map((q) => q.n)), b = this.near.slots.want(near.filter((q) => q.d < 2.6 * 2.6).map((q) => q.n));
    if (a || b || force) this.mark(notes);
    return a || b || force;
  }

  /** Draws some of what is missing, sharpest first. Returns true if any note changed. */
  work(notes: Pinned[], budget = BUDGET): boolean {
    const until = performance.now() + budget; let drew = false;
    for (const s of [this.near, this.far]) {
      while (performance.now() < until) {
        const job = s.slots.next(); if (!job) break;
        const p = s.pixels.piece; this.paint(s.pixels.pen, job.note, 0, 0, p); s.pixels.put((job.slot % s.across) * p, Math.floor(job.slot / s.across) * p); drew = true;
      }
    }
    if (drew) this.mark(notes);
    return drew;
  }

  private mark(notes: Pinned[]): void { for (const n of notes) { n.cell = this.far.slots.find(n.id); n.sharp = this.near.slots.find(n.id); } }
  get waiting(): number { return this.near.slots.waiting + this.far.slots.waiting; }
  /** From here on, changes go straight to the graphics chip in small pieces. */
  begin(r: THREE.WebGPURenderer): void { this.far.pixels.begin(r); this.near.pixels.begin(r); }
  dispose(): void { this.far.pixels.dispose(); this.near.pixels.dispose(); }
}
