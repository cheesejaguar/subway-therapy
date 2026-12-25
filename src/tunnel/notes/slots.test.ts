import { describe, expect, it } from "vitest";
import { Slots } from "./slots";

const notes = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ id: `n${from + i}` }));
const drain = (s: Slots<{ id: string }>) => { const out = []; for (let j = s.next(); j; j = s.next()) out.push(j); return out; };

describe("which notes have their writing ready", () => {
  it("draws the nearest first, each in its own place", () => {
    const s = new Slots<{ id: string }>(4); s.want(notes(0, 9));
    const jobs = drain(s);
    expect(jobs.map((j) => j.note.id)).toEqual(["n0", "n1", "n2", "n3"]);
    expect(new Set(jobs.map((j) => j.slot)).size).toBe(4);
    expect(s.find("n4")).toBe(-1);
  });

  it("only draws what is new as you walk, and keeps the rest where it was", () => {
    const s = new Slots<{ id: string }>(4); s.want(notes(0, 4)); drain(s);
    const kept = [s.find("n2"), s.find("n3")];
    expect(s.want(notes(2, 6))).toBe(true);
    expect(s.find("n0")).toBe(-1);
    expect(drain(s).map((j) => j.note.id)).toEqual(["n4", "n5"]);
    expect([s.find("n2"), s.find("n3")]).toEqual(kept);
    expect(new Set(["n2", "n3", "n4", "n5"].map((id) => s.find(id))).size).toBe(4);
  });

  it("never shows a note before its writing is drawn", () => {
    const s = new Slots<{ id: string }>(2); s.want(notes(0, 2));
    expect(s.find("n0")).toBe(-1); s.next(); expect(s.find("n0")).toBeGreaterThanOrEqual(0); expect(s.find("n1")).toBe(-1);
  });

  it("does nothing when nothing changed", () => {
    const s = new Slots<{ id: string }>(3); s.want(notes(0, 3)); drain(s);
    expect(s.want(notes(0, 3))).toBe(false); expect(s.next()).toBeNull(); expect(s.waiting).toBe(0);
  });

  it("draws a note again when its picture arrives, in the same place", () => {
    const s = new Slots<{ id: string }>(3), all = notes(0, 3); s.want(all); drain(s); const was = s.find("n1");
    s.again(all[1]); expect(s.find("n1")).toBe(-1); expect(s.next()).toEqual({ note: all[1], slot: was }); expect(s.find("n1")).toBe(was);
    s.again({ id: "gone" }); expect(s.next()).toBeNull();
  });
});
