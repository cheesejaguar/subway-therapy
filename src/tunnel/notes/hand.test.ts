import { describe, expect, it, vi } from "vitest";
import { HANDS, INKS, loadHands, write } from "./hand";

/** A canvas that measures letters as half their height and remembers where they land. */
function fakeContext() {
  const drawn: { ch: string; x: number; y: number; px: number; ink: string }[] = [];
  let at = { x: 0, y: 0 };
  const size = (): number => parseFloat(ctx.font);
  const ctx = {
    font: "10px x", fillStyle: "", strokeStyle: "", lineWidth: 1, lineJoin: "", globalAlpha: 1,
    save: vi.fn(), restore: vi.fn(), rotate: vi.fn(), strokeText: vi.fn(),
    translate: (x: number, y: number) => { at = { x, y }; },
    measureText: (s: string) => ({ width: s.length * size() * 0.5 }),
    fillText: (ch: string) => { drawn.push({ ch, ...at, px: size(), ink: ctx.fillStyle }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const LONG = "I moved here three weeks ago and today someone held the door for me and asked how my day was going and I nearly cried ".repeat(2).trim();

describe("handwriting", () => {
  it.each(["HOPE", "Call your mom", LONG])("keeps %j on the paper in every hand", (text) => {
    for (let seed = 0; seed < 40; seed++) {
      const { ctx, drawn } = fakeContext();
      write(ctx, text, 100, 200, 256, seed);
      for (const d of drawn) {
        expect(d.x).toBeGreaterThanOrEqual(100);
        expect(d.x + d.px * 0.5).toBeLessThanOrEqual(100 + 256 + d.px * 0.25);
        expect(d.y).toBeGreaterThan(200);
        expect(d.y).toBeLessThan(200 + 256);
      }
    }
  });

  it("writes every letter, in order", () => {
    const { ctx, drawn } = fakeContext();
    write(ctx, "tell them.", 0, 0, 256, 3);
    expect(drawn.map((d) => d.ch).join("").replace(/\s/g, "")).toBe("tellthem.");
  });

  it("keeps joined scripts, accents and emoji whole", () => {
    const words = fakeContext(); write(words.ctx, "שלום", 0, 0, 256, 3); expect(words.drawn.map((d) => d.ch)).toEqual(["שלום"]);
    const arabic = fakeContext(); write(arabic.ctx, "سلام عليكم", 0, 0, 256, 3); expect(arabic.drawn.every((d) => d.ch.length > 3)).toBe(true);
    const mixed = fakeContext(); write(mixed.ctx, "ok 👩‍👧 é", 0, 0, 256, 3); expect(mixed.drawn.map((d) => d.ch)).toContain("👩‍👧");
  });

  it("breaks a word that could never fit", () => {
    const { ctx, drawn } = fakeContext(); write(ctx, "a".repeat(280), 0, 0, 256, 9);
    expect(Math.max(...drawn.map((d) => d.x + d.px * 0.5))).toBeLessThan(262);
    expect(Math.max(...drawn.map((d) => d.y))).toBeLessThan(256);
  });

  it("writes short notes larger than long ones", () => {
    const a = fakeContext(), b = fakeContext();
    write(a.ctx, "HOPE", 0, 0, 256, 5);
    write(b.ctx, LONG, 0, 0, 256, 5);
    expect(a.drawn[0].px).toBeGreaterThan(b.drawn[0].px * 1.5);
  });

  it("uses the chosen ink, or one of its own", () => {
    const a = fakeContext(), b = fakeContext();
    write(a.ctx, "hi", 0, 0, 256, 1, "#123456");
    write(b.ctx, "hi", 0, 0, 256, 1);
    expect(a.drawn[0].ink).toBe("#123456");
    expect(INKS).toContain(b.drawn[0].ink);
  });

  it("carries on when a font can't load", async () => {
    const load = vi.fn().mockRejectedValue(new Error("offline"));
    Object.defineProperty(document, "fonts", { configurable: true, value: { load } });
    await expect(loadHands()).resolves.toBeUndefined();
    expect(load).toHaveBeenCalledTimes(HANDS.length);
  });
});
