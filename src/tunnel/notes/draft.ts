import { INK_COLORS, NOTE_COLORS, type InkColor, type NoteColor, type PendingNoteDraft } from "@/lib/types";
import { getBase64ByteLength, MAX_CAPTION_LENGTH, MAX_IMAGE_BYTES, MAX_TEXT_LENGTH } from "@/lib/validation";
import { hashId } from "../random";
import { write } from "./hand";

/** Points run 0 to 1 across the paper; w is the pen's width there. */
export interface Stroke { ink: InkColor; points: { x: number; y: number; w: number }[] }

type Ctx = CanvasRenderingContext2D;
const PEN = 0.0135;

/**
 * Typed notes are stored as plain words, so the hand they're written in has to
 * come from the words themselves: the same before posting, after, and for
 * everybody else. Only the opening counts, so it holds still while typing.
 */
export const handSeed = (text: string, color: NoteColor): number => hashId(`${text.trim().slice(0, 2).toLowerCase()}${color}`);

export function paintStrokes(c: Ctx, strokes: Stroke[], x: number, y: number, size: number): void {
  c.save(); c.lineCap = "round"; c.lineJoin = "round";
  for (const s of strokes) {
    c.strokeStyle = c.fillStyle = INK_COLORS[s.ink];
    const p = s.points;
    if (p.length === 1) { c.beginPath(); c.arc(x + p[0].x * size, y + p[0].y * size, (p[0].w * size) / 2, 0, Math.PI * 2); c.fill(); continue; }
    // Curve through the midpoints: smooth at any speed, and never overshoots.
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], z = p[i - 2] ?? a;
      c.lineWidth = ((a.w + b.w) / 2) * size;
      c.beginPath(); c.moveTo(x + ((z.x + a.x) / 2) * size, y + ((z.y + a.y) / 2) * size);
      c.quadraticCurveTo(x + a.x * size, y + a.y * size, x + ((a.x + b.x) / 2) * size, y + ((a.y + b.y) / 2) * size);
      if (i === p.length - 1) c.lineTo(x + b.x * size, y + b.y * size);
      c.stroke();
    }
  }
  c.restore();
}

/** What is on the note in your hand. Words and drawing can share the paper. */
export class Draft {
  color: NoteColor; ink: InkColor = "black"; text = "";
  readonly strokes: Stroke[] = [];
  private live: Stroke | null = null; private last = 0;

  constructor(color: NoteColor) { this.color = color; }
  get empty(): boolean { return !this.text.trim() && this.strokes.length === 0; }
  setText(t: string): void { this.text = t.slice(0, MAX_TEXT_LENGTH); }

  down(x: number, y: number, at: number): void { this.live = { ink: this.ink, points: [{ x, y, w: PEN }] }; this.last = at; this.tail = 0; this.strokes.push(this.live); }
  move(x: number, y: number, at: number, pressure = 0.5): void {
    const s = this.live; if (!s) return;
    const p = s.points[s.points.length - 1], d = Math.hypot(x - p.x, y - p.y); if (d < 0.0025) return;
    // Quick strokes run thinner, as a felt tip does.
    const speed = d / Math.max(1, at - this.last), want = PEN * (1.12 - Math.min(0.5, speed * 90)) * (0.75 + pressure * 0.5);
    s.points.push({ x, y, w: p.w + (want - p.w) * 0.35 }); this.last = at;
  }
  up(): void { this.live = null; }
  /** Takes back the last line drawn, or else the last word. */
  undo(): void { if (this.strokes.length) this.strokes.pop(); else this.text = this.text.replace(/\s*\S+\s*$/, ""); }

  paint(c: Ctx, size: number, paper?: string): void {
    c.clearRect(0, 0, size, size);
    if (paper) { c.fillStyle = paper; c.fillRect(0, 0, size, size); }
    if (this.text.trim()) write(c, this.text.trim(), 0, 0, size, handSeed(this.text, this.color), this.strokes.length ? INK_COLORS[this.ink] : undefined);
    paintStrokes(c, this.strokes, 0, 0, size);
  }

  private tail = 0;
  /** Paints only what was added to the line since last time, and says where. */
  paintTail(c: Ctx, size: number): { x: number; y: number; w: number; h: number } | null {
    const s = this.live; if (!s) return null;
    const from = Math.max(0, Math.min(this.tail, s.points.length) - 3), part = s.points.slice(from); this.tail = s.points.length;
    paintStrokes(c, [{ ink: s.ink, points: part }], 0, 0, size);
    const pad = 4 + PEN * size * 1.3, xs = part.map((p) => p.x * size), ys = part.map((p) => p.y * size);
    const x = Math.max(0, Math.floor(Math.min(...xs) - pad)), y = Math.max(0, Math.floor(Math.min(...ys) - pad));
    return { x, y, w: Math.min(size, Math.ceil(Math.max(...xs) + pad)) - x, h: Math.min(size, Math.ceil(Math.max(...ys) + pad)) - y };
  }

  /** Words alone are sent as words; anything drawn is sent as a picture that describes itself. */
  export(): PendingNoteDraft {
    const text = this.text.trim();
    if (!this.strokes.length) return { kind: "text", color: this.color, text };
    let imageData = "";
    for (const size of [600, 420, 300]) {
      const el = document.createElement("canvas"); el.width = el.height = size;
      const c = el.getContext("2d"); if (!c) break;
      this.paint(c, size, NOTE_COLORS[this.color]); imageData = el.toDataURL("image/png");
      if (getBase64ByteLength(imageData.slice(imageData.indexOf(",") + 1)) < MAX_IMAGE_BYTES - 20_000) break;
    }
    return { kind: "drawing", color: this.color, imageData, altText: text ? text.slice(0, MAX_CAPTION_LENGTH) : undefined };
  }
}
