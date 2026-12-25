import { describe, expect, it } from "vitest";
import { DIMS } from "../dims";
import { another, echo, seamless } from "../audio/acoustics";
import bits from "../audio/bits.json";
import { seeded } from "../random";
import { HUNG, PAGES, POSTERS, SHEET, posterAt } from "./posters";

describe("the posters", () => {
  it("each do exactly one thing, and every page has one", () => {
    for (const p of POSTERS) expect([p.opens, p.goes, p.takes].filter(Boolean)).toHaveLength(1);
    expect(new Set(POSTERS.map((p) => p.opens).filter(Boolean))).toEqual(new Set(PAGES));
  });

  it("hang inside the tunnel without overlapping, with every design near the table", () => {
    const xs = HUNG.map((h) => h.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(SHEET.w);
    expect(Math.abs(xs[0])).toBeLessThan(DIMS.length / 2);
    expect(new Set(HUNG.filter((h) => Math.abs(h.x) < 12).map((h) => h.design)).size).toBe(POSTERS.length);
  });

  it("are found where they are tapped, and bare tile isn't", () => {
    const p = HUNG[Math.floor(HUNG.length / 2)];
    expect(posterAt(p.x + 0.3, 1.4)).toBe(p);
    expect(posterAt(p.x, 0.4)).toBeNull();
    expect(posterAt(p.x + 0.6, 1.4)).toBeNull();
  });
});

describe("sound", () => {
  it("loops without a click", () => {
    const n = 4000, tone = Float32Array.from({ length: n }, (_, i) => Math.sin(i * 0.05) * 0.5), loop = seamless(tone, 800);
    expect(loop).toHaveLength(n - 800);
    expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThan(0.05);
    expect(Math.max(...loop)).toBeLessThan(0.75);
  });

  it("gives the tunnel a tail that dies away", () => {
    const e = echo(8000, 2, seeded(4)), power = (a: number, b: number) => e.slice(a * 8000, b * 8000).reduce((s, v) => s + v * v, 0);
    expect(power(0, 0.4)).toBeGreaterThan(power(0.8, 1.2) * 5);
    expect(power(1.6, 2)).toBeLessThan(power(0.8, 1.2));
    expect(e.every((v) => Math.abs(v) <= 1)).toBe(true);
  });

  it("never plays the same footstep twice running", () => {
    const r = seeded(9); let last = -1; const heard = new Set<number>();
    for (let i = 0; i < 300; i++) { const k = another(last, 8, r); expect(k).not.toBe(last); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThan(8); heard.add(k); last = k; }
    expect(heard.size).toBe(8);
  });

  it("knows where each short sound is, with none overlapping", () => {
    const parts = Object.values(bits).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < parts.length; i++) expect(parts[i][0]).toBeGreaterThanOrEqual(parts[i - 1][0] + parts[i - 1][1]);
    for (let k = 0; k < 8; k++) expect(bits).toHaveProperty(`step${k}`);
  });
});
