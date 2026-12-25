import { describe, expect, it, vi } from "vitest";
import { DEMO_NOTES, sampleNotes } from "@/data/demoNotes";
import { NOTE_COLORS } from "@/lib/types";
import { MAX_CAPTION_LENGTH, MAX_TEXT_LENGTH } from "@/lib/validation";
import { NOTE_SIZE } from "../dims";
import { FIXTURES } from "../world/fixtures";
import { arrange } from "./arrange";
import { DOODLES, doodle } from "./doodles";
import { Draft, handSeed } from "./draft";
import { liftInk } from "./lift";
import { LOW, TOP, freeSpot, isFree, noteAt } from "./spots";

const wall = arrange(1500);

describe("finding a place", () => {
  it("uses the very spot when it is bare", () => {
    expect(freeSpot({ x: 40, y: 1.4 }, wall)).toEqual({ x: 40, y: 1.4 });
  });

  it("moves off notes, doors, pipes and the floor", () => {
    const door = FIXTURES.find((f) => f.kind === "door")!;
    for (const want of [wall[0], { x: door.x + 0.5, y: 1.2 }, { x: 30, y: 2.6 }, { x: 30, y: 0 }, { x: 9999, y: 1 }]) {
      const s = freeSpot(want, wall)!;
      expect(isFree(s, wall)).toBe(true);
      expect(s.y).toBeLessThanOrEqual(TOP); expect(s.y).toBeGreaterThanOrEqual(LOW);
    }
  });

  it("prefers bare tile to overlapping a neighbour", () => {
    const s = freeSpot({ x: 5.02, y: 1.4 }, [{ x: 5, y: 1.4 }])!;
    expect(Math.max(Math.abs(s.x - 5), Math.abs(s.y - 1.4))).toBeGreaterThan(NOTE_SIZE);
  });

  it("gives up when there is no room at all", () => {
    const packed = Array.from({ length: 60 * 60 }, (_, i) => ({ x: 20 + (i % 60) * 0.045, y: 0.2 + Math.floor(i / 60) * 0.045 }));
    expect(freeSpot({ x: 21.3, y: 1.2 }, packed, 0.4)).toBeNull();
  });
});

describe("touching a note", () => {
  const n = { x: 1, y: 1, rot: 0.4 };
  it("finds the one under your finger, topmost first, and allows for its tilt", () => {
    expect(noteAt({ x: 1.02, y: 1 }, [n])).toBe(n);
    const over = { x: 1.03, y: 1, rot: 0 };
    expect(noteAt({ x: 1.02, y: 1 }, [n, over])).toBe(over);
    expect(noteAt({ x: 1.2, y: 1 }, [n, over])).toBeNull();
    expect(noteAt({ x: 1.042, y: 1.042 }, [{ ...n, rot: 0 }])).not.toBeNull();
    expect(noteAt({ x: 1.042, y: 1.042 }, [{ ...n, rot: Math.PI / 4 }])).toBeNull();
  });
});

describe("a draft", () => {
  it("sends words as words", () => {
    const d = new Draft("pink"); expect(d.empty).toBe(true);
    d.setText("  hello  "); expect(d.empty).toBe(false);
    expect(d.export()).toEqual({ kind: "text", color: "pink", text: "hello" });
  });

  it("sends a drawing as a picture on its own paper, described by any words on it", () => {
    const fill = vi.fn(), size: number[] = [];
    const c = new Proxy({ measureText: () => ({ width: 10 }), fillRect: fill, font: "10px x" } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (() => {}), set: (t, k: string, v) => { t[k] = v; if (k === "fillStyle") fill(v); return true; } });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(c as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (this: HTMLCanvasElement) { size.push(this.width); return `data:image/png;base64,${"A".repeat(this.width > 500 ? 700_000 : 40)}`; });
    const d = new Draft("blue"); d.setText("x".repeat(MAX_TEXT_LENGTH + 50)); d.down(0.2, 0.2, 0); d.move(0.4, 0.4, 16); d.up();
    const out = d.export();
    expect(out).toMatchObject({ kind: "drawing", color: "blue" });
    expect(out.altText).toHaveLength(MAX_CAPTION_LENGTH);
    expect(fill).toHaveBeenCalledWith(NOTE_COLORS.blue);
    expect(size).toEqual([600, 420]);
    vi.restoreAllMocks();
  });

  it("keeps the pen's width sensible and ignores jitter", () => {
    const d = new Draft("yellow"); d.down(0.1, 0.1, 0); d.move(0.1005, 0.1, 5); expect(d.strokes[0].points).toHaveLength(1);
    for (let i = 1; i < 40; i++) d.move(0.1 + i * 0.02, 0.1, i * 2);
    for (const p of d.strokes[0].points) { expect(p.w).toBeGreaterThan(0.004); expect(p.w).toBeLessThan(0.02); }
    d.up(); d.move(0.9, 0.9, 999); expect(d.strokes[0].points.at(-1)!.y).toBe(0.1);
  });

  it("adds only the end of the line while drawing, and never leaves a gap", () => {
    const at: number[][] = [], c = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k === "moveTo" || k === "lineTo" ? (x: number, y: number) => at.push([x, y]) : k === "quadraticCurveTo" ? (_a: number, _b: number, x: number, y: number) => at.push([x, y]) : t[k] ?? (() => {})), set: () => true }) as unknown as CanvasRenderingContext2D;
    const d = new Draft("yellow"); expect(d.paintTail(c, 100)).toBeNull(); d.down(0.1, 0.5, 0); d.paintTail(c, 100); let end = 0.1;
    for (let i = 1; i < 30; i++) {
      d.move(0.1 + i * 0.025, 0.5, i * 16); at.length = 0; const r = d.paintTail(c, 100)!;
      expect(Math.min(...at.map((q) => q[0]))).toBeLessThanOrEqual(end * 100 + 1e-6); end = 0.1 + i * 0.025;
      expect(Math.max(...at.map((q) => q[0]))).toBeCloseTo(end * 100);
      for (const [x, y] of at) { expect(x).toBeGreaterThanOrEqual(r.x); expect(x).toBeLessThanOrEqual(r.x + r.w); expect(y).toBeGreaterThanOrEqual(r.y); expect(y).toBeLessThanOrEqual(r.y + r.h); }
      expect(r.w).toBeLessThan(25);
    }
  });

  it("takes back lines first, then words", () => {
    const d = new Draft("yellow"); d.setText("one two"); d.down(0.5, 0.5, 0); d.up();
    d.undo(); expect(d.strokes).toHaveLength(0); d.undo(); expect(d.text).toBe("one"); d.undo(); expect(d.empty).toBe(true);
  });

  it("holds the same handwriting while you type, and for everyone after", () => {
    expect(handSeed("He", "pink")).toBe(handSeed("  hello there", "pink"));
    expect(handSeed("hello", "pink")).not.toBe(handSeed("hello", "blue"));
  });
});

describe("old drawings", () => {
  it("lose their paper and keep their ink", () => {
    const d = new Uint8ClampedArray([255, 247, 64, 255, 26, 26, 26, 255, 140, 136, 45, 255]);
    liftInk(d, NOTE_COLORS.yellow);
    expect(d[3]).toBe(0);
    expect([...d.slice(4, 8)]).toEqual([26, 26, 26, 255]);
    expect(d[11]).toBe(255);
  });
});

describe("sample notes", () => {
  const all = sampleNotes(wall);
  it("fill the wall with words and a few drawings", () => {
    expect(all).toHaveLength(1500);
    expect(all.every((n) => Boolean(n.text) !== Boolean(n.doodle))).toBe(true);
    expect(all.filter((n) => n.doodle).length).toBeGreaterThan(100);
    expect(all.filter((n) => n.text).every((n) => n.text!.length <= MAX_TEXT_LENGTH)).toBe(true);
  });

  it("never repeat side by side", () => {
    const seen = new Map<string, number[]>();
    all.forEach((n, i) => { if (n.text) seen.set(n.text, [...(seen.get(n.text) ?? []), i]); });
    for (const [, at] of seen) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(Math.hypot(wall[at[i]].x - wall[at[j]].x, wall[at[i]].y - wall[at[j]].y)).toBeGreaterThan(1);
    expect(new Set(DEMO_NOTES).size).toBe(DEMO_NOTES.length);
  });

  it("can draw every doodle", () => {
    const c = Object.fromEntries(["save", "restore", "translate", "rotate", "scale", "beginPath", "moveTo", "lineTo", "stroke"].map((k) => [k, vi.fn()]));
    for (const d of DOODLES) { c.stroke.mockClear(); doodle(c as never, d, 0, 0, 100, 5, "#000"); expect(c.stroke).toHaveBeenCalled(); }
  });
});
