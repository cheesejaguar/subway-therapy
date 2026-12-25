import * as THREE from "three/webgpu";
import { NOTE_COLORS, type NoteColor } from "@/lib/types";
import type { Pinned } from "../wall";
import { doodle } from "./doodles";
import { INKS, write } from "./hand";
import { liftInk } from "./lift";
import { CELLS, SHARP } from "./paper";

type Ctx = CanvasRenderingContext2D;
const canvas = (n: number): [HTMLCanvasElement, Ctx] => { const el = document.createElement("canvas"); el.width = el.height = n; return [el, el.getContext("2d")!]; };
function sheetTexture(el: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

/** Keeps every note's writing in one coarse sheet, and the closest ones in a sharp one. */
export class Shelf {
  readonly coarse: THREE.CanvasTexture; readonly sharp: THREE.CanvasTexture;
  /** Something new is drawn and the notes should be laid out again. */
  onReady: (() => void) | null = null;
  private readonly a: Ctx; private readonly b: Ctx; private readonly sa: number; private readonly sb: number;
  private readonly cells = new Map<string, number>(); private readonly free: number[] = [];
  private readonly slots: (string | null)[] = Array(SHARP * SHARP).fill(null);
  private readonly art = new Map<string, HTMLCanvasElement | null>();
  private at = { x: 1e9, y: 0, z: 0 }; private stale = true;

  constructor(size = 2048) {
    const [ea, a] = canvas(size), [eb, b] = canvas(size);
    this.a = a; this.b = b; this.sa = size / CELLS; this.sb = size / SHARP; this.coarse = sheetTexture(ea); this.sharp = sheetTexture(eb);
    for (let i = CELLS * CELLS - 1; i >= 0; i--) this.free.push(i);
  }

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
      const [el, c] = canvas(512); c.drawImage(im, 0, 0, 512, 512);
      try { const d = c.getImageData(0, 0, 512, 512); liftInk(d.data, NOTE_COLORS[n.color as NoteColor]); c.putImageData(d, 0, 0); } catch { /* Not readable: show it as it is. */ }
      this.art.set(n.id, el);
      const cell = this.cells.get(n.id); if (cell !== undefined) { this.coarseCell(n, cell); this.coarse.needsUpdate = true; }
      const slot = this.slots.indexOf(n.id); if (slot >= 0) { this.sharpCell(n, slot); this.sharp.needsUpdate = true; }
      this.onReady?.();
    };
    im.src = n.image!;
    return null;
  }

  private coarseCell(n: Pinned, k: number): void { this.paint(this.a, n, (k % CELLS) * this.sa, Math.floor(k / CELLS) * this.sa, this.sa); }
  private sharpCell(n: Pinned, k: number): void { this.paint(this.b, n, (k % SHARP) * this.sb, Math.floor(k / SHARP) * this.sb, this.sb); }

  /** Gives every note its place in the coarse sheet. */
  async file(notes: Pinned[], breathe?: () => Promise<void>): Promise<void> {
    const here = new Set(notes.map((n) => n.id)); let drew = false, k = 0;
    for (const [id, cell] of this.cells) if (!here.has(id)) { this.cells.delete(id); this.free.push(cell); this.art.delete(id); }
    for (const n of notes) {
      let cell = this.cells.get(n.id);
      if (cell === undefined) { cell = this.free.pop(); if (cell === undefined) { n.cell = 0; continue; } this.cells.set(n.id, cell); this.coarseCell(n, cell); drew = true; if (breathe && ++k % 60 === 0) await breathe(); }
      n.cell = cell;
    }
    if (drew) this.coarse.needsUpdate = true;
    this.stale = true;
  }

  /** Redraws sharply whatever is nearest. Returns true if any note changed sheets. */
  focus(notes: Pinned[], x: number, y: number, z: number): boolean {
    if (!this.stale && Math.hypot(x - this.at.x, y - this.at.y, z - this.at.z) < 0.12) return false;
    this.at = { x, y, z }; this.stale = false;
    const near = notes.map((n) => ({ n, d: (n.x - x) ** 2 + (n.y - y) ** 2 + z * z })).filter((q) => q.d < 2.6 * 2.6).sort((p, q) => p.d - q.d).slice(0, this.slots.length);
    const want = new Set(near.map((q) => q.n.id)); let changed = false;
    this.slots.forEach((id, i) => { if (id && !want.has(id)) { this.slots[i] = null; changed = true; } });
    const has = new Map(this.slots.map((id, i) => [id, i] as const).filter(([id]) => id)); let open = 0, drew = false;
    for (const { n } of near) {
      if (has.has(n.id)) continue;
      while (this.slots[open]) open++;
      this.slots[open] = n.id; has.set(n.id, open); this.sharpCell(n, open); drew = changed = true;
    }
    if (drew) this.sharp.needsUpdate = true;
    if (changed) for (const n of notes) n.sharp = has.get(n.id) ?? -1;
    return changed;
  }
}
