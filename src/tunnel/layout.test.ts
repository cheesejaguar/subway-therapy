import { describe, expect, it } from "vitest";
import { WALL_CONFIG } from "@/lib/types";
import { DIMS, NOTE_SIZE, wallToWorld, worldToWall } from "./dims";
import { arrange } from "./notes/arrange";
import { hashId, seeded } from "./random";
import { FIXTURES, onFixture } from "./world/fixtures";

describe("wall coordinates", () => {
  it("keeps stored notes where they are when converted there and back", () => {
    for (const [x, y] of [[0, 0], [300_000, 1200], [599_850, 4050]]) {
      const w = wallToWorld(x, y), back = worldToWall(w.x, w.y);
      expect(back.x).toBeCloseTo(x, 3);
      expect(back.y).toBeCloseTo(y, 3);
    }
  });

  it("puts the middle of the stored wall at the table, at true size", () => {
    expect(wallToWorld(WALL_CONFIG.wallWidth / 2, 0).x).toBeCloseTo(NOTE_SIZE / 2);
    expect(NOTE_SIZE).toBeCloseTo(0.0762);
    expect(WALL_CONFIG.tileSize * (NOTE_SIZE / WALL_CONFIG.noteWidth)).toBeCloseTo(DIMS.tile, 3);
  });

  it("fits the whole stored wall on the tiled part of the tunnel", () => {
    const top = wallToWorld(0, 0), end = wallToWorld(WALL_CONFIG.wallWidth - WALL_CONFIG.noteWidth, WALL_CONFIG.wallHeight - WALL_CONFIG.noteHeight);
    expect(top.x - NOTE_SIZE / 2).toBeCloseTo(-DIMS.length / 2);
    expect(end.x + NOTE_SIZE / 2).toBeCloseTo(DIMS.length / 2);
    expect(top.y + NOTE_SIZE / 2).toBeLessThanOrEqual(DIMS.wallTop + 1e-9);
    expect(end.y - NOTE_SIZE / 2).toBeGreaterThanOrEqual(DIMS.curb - 1e-3);
  });
});

describe("fixtures", () => {
  it("stay inside the tunnel and clear of the table", () => {
    for (const f of FIXTURES) {
      expect(Math.abs(f.x) + f.w).toBeLessThan(DIMS.length / 2);
      expect(f.x > 2 || f.x + f.w < -2).toBe(true);
    }
  });

  it("block paper that would touch them", () => {
    const f = FIXTURES[0];
    expect(onFixture(f.x + f.w / 2, f.y + f.h / 2)).toBe(true);
    expect(onFixture(f.x - 0.05, f.y + 0.1)).toBe(true);
    expect(onFixture(f.x - 0.2, f.y + 0.1)).toBe(false);
  });
});

describe("the sample wall", () => {
  const notes = arrange(1500);

  it("is full, and the same for everyone", () => {
    expect(notes).toHaveLength(1500);
    expect(arrange(1500)).toEqual(notes);
  });

  it("keeps every note on the tile and off the doors", () => {
    for (const n of notes) {
      expect(n.y + NOTE_SIZE / 2).toBeLessThan(DIMS.wallTop);
      expect(n.y - NOTE_SIZE / 2).toBeGreaterThan(DIMS.curb);
      expect(onFixture(n.x, n.y)).toBe(false);
    }
  });

  it("never puts two notes on one tile", () => {
    const tiles = new Set(notes.map((n) => `${Math.floor(n.x / DIMS.tile)},${Math.floor((DIMS.wallTop - n.y) / DIMS.tile)}`));
    expect(tiles.size).toBe(notes.length);
  });
});

describe("seeded randomness", () => {
  it("repeats for a seed and stays within 0 to 1", () => {
    const a = seeded(7), b = seeded(7), c = seeded(8);
    const run = Array.from({ length: 200 }, a);
    expect(run).toEqual(Array.from({ length: 200 }, b));
    expect(run).not.toEqual(Array.from({ length: 200 }, c));
    expect(run.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it("gives different ids different numbers", () => {
    expect(hashId("a1")).toBe(hashId("a1"));
    expect(hashId("a1")).not.toBe(hashId("a2"));
  });
});
