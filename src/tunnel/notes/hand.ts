import { seeded } from "../random";

// Typed notes are written out in one of several hands. Each letter is placed on
// its own with a little drift, so two notes in the same hand still differ.

export interface Hand { family: string; size: number; lead: number; pen: "ball" | "felt" }

export const HANDS: Hand[] = [
  { family: "Reenie Beanie", size: 1.32, lead: 0.82, pen: "ball" },
  { family: "Nothing You Could Do", size: 0.92, lead: 1.22, pen: "ball" },
  { family: "Covered By Your Grace", size: 1.18, lead: 0.95, pen: "felt" },
  { family: "Gochi Hand", size: 1.08, lead: 1.0, pen: "felt" },
  { family: "Permanent Marker", size: 0.9, lead: 1.12, pen: "felt" },
  { family: "Gaegu", size: 1.12, lead: 0.98, pen: "ball" },
  { family: "Just Me Again Down Here", size: 1.5, lead: 0.8, pen: "ball" },
  { family: "Swanky and Moo Moo", size: 1.2, lead: 1.02, pen: "ball" },
];

export const INKS = ["#16161a", "#16161a", "#1c2f7c", "#1b3f9c", "#7a1420", "#14181f"];

export async function loadHands(): Promise<void> {
  await Promise.all(HANDS.map((h) => document.fonts.load(`40px "${h.family}"`).catch(() => [])));
}

type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let row = "";
    for (const word of para.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && ctx.measureText(next).width > width) { out.push(row); row = word; } else row = next;
    }
    out.push(row);
  }
  return out;
}

/** Joined and right-to-left scripts have to be drawn a line at a time to come out right. */
const JOINED = /[\u0590-\u08ff\u0900-\u109f\u1780-\u18af\ufb1d-\ufefc]/;
const split = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
/** Letters as people see them, so accents and joined emoji stay whole. */
const letters = (s: string): string[] => (split ? Array.from(split.segment(s), (g) => g.segment) : Array.from(s));

/** Writes `text` into a square of `size` pixels at (x, y), filling the paper the way people do. */
export function write(ctx: Ctx, text: string, x: number, y: number, size: number, seed: number, ink?: string): void {
  const r = seeded(seed), hand = HANDS[Math.floor(r() * HANDS.length)], pad = size * 0.09, room = size - pad * 2;
  let px = size * 0.27 * hand.size, rows: string[] = [];
  for (; px > size * 0.055; px *= 0.93) {
    ctx.font = `${px}px "${hand.family}"`;
    rows = wrap(ctx, text, room);
    const wide = Math.max(...rows.map((l) => ctx.measureText(l).width));
    if (wide <= room && rows.length * px * hand.lead <= room * 0.9) break;
  }
  // A word too long for any size breaks at the edge of the paper.
  rows = rows.flatMap((row) => {
    if (ctx.measureText(row).width <= room) return [row];
    const parts: string[] = []; let part = "";
    for (const ch of letters(row)) { if (part && ctx.measureText(part + ch).width > room) { parts.push(part); part = ch; } else part += ch; }
    return [...parts, part];
  });
  const most = Math.max(1, Math.floor((size * 0.92) / (px * hand.lead)));
  if (rows.length > most) { rows.length = most; }
  const lead = px * hand.lead, centred = text.length < 46 && r() < 0.72, slope = (r() - 0.55) * 0.05;
  let ty = y + (size - rows.length * lead) * (centred ? 0.5 : 0.36) + lead * 0.74;
  ctx.save();
  ctx.fillStyle = ink ?? INKS[Math.floor(r() * INKS.length)];
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = hand.pen === "felt" ? size * 0.0045 : size * 0.0016;
  ctx.lineJoin = "round";
  for (const row of rows) {
    const wide = ctx.measureText(row).width;
    let tx = x + (centred ? (size - wide) / 2 : pad) + (r() - 0.5) * px * 0.16;
    const x0 = tx;
    if (JOINED.test(row)) {
      ctx.save(); ctx.translate(x + (size - wide) / 2, ty); ctx.rotate(slope); ctx.fillText(row, 0, 0); ctx.strokeText(row, 0, 0); ctx.restore();
      ty += lead; continue;
    }
    for (const ch of letters(row)) {
      ctx.save();
      ctx.translate(tx, ty + (tx - x0) * slope + (r() - 0.5) * px * 0.055);
      ctx.rotate((r() - 0.5) * 0.07 + slope);
      ctx.globalAlpha = hand.pen === "ball" ? 0.8 + r() * 0.2 : 0.94;
      ctx.fillText(ch, 0, 0);
      ctx.strokeText(ch, 0, 0);
      ctx.restore();
      tx += ctx.measureText(ch).width * (0.985 + r() * 0.03);
    }
    ty += lead * (0.97 + r() * 0.06);
  }
  ctx.restore();
}
