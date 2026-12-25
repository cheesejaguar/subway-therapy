import { describe, expect, it } from "vitest";
import { DIMS } from "./dims";
import { EYE, READING, blocked, fieldOfView, planTrip, standable, trace, type Ray, type Spot } from "./walk";

const ray = (from: [number, number, number], to: [number, number, number]): Ray => {
  const d = to.map((v, i) => v - from[i]), n = Math.hypot(...d);
  return { ox: from[0], oy: from[1], oz: from[2], dx: d[0] / n, dy: d[1] / n, dz: d[2] / n };
};
const clear = (stops: Spot[]): boolean => stops.slice(1).every((b, i) => {
  const a = stops[i];
  return Array.from({ length: 60 }, (_, k) => k / 60).every((t) => !blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
});

describe("what a tap lands on", () => {
  it("tells floor, walls, table and ceiling apart", () => {
    const eye: [number, number, number] = [3, EYE, 2];
    expect(trace(ray(eye, [5, 0, 2]))).toMatchObject({ surface: "floor" });
    expect(trace(ray(eye, [2, 1.4, 0]))).toMatchObject({ surface: "notes" });
    expect(trace(ray(eye, [2, 1.4, DIMS.width]))).toMatchObject({ surface: "posters" });
    expect(trace(ray(eye, [0, DIMS.table.h, DIMS.table.z]))).toMatchObject({ surface: "table" });
    expect(trace(ray(eye, [2, DIMS.beamBottom, 2]))).toMatchObject({ surface: "ceiling" });
  });

  it("finds the exact point", () => {
    const hit = trace(ray([3, EYE, 2], [2.2, 1.31, 0]))!;
    expect(hit.x).toBeCloseTo(2.2); expect(hit.y).toBeCloseTo(1.31); expect(hit.z).toBeCloseTo(0);
  });
});

describe("where a tap sends you", () => {
  const hit = (surface: "floor" | "notes" | "posters" | "table", x: number, y: number, z: number) => ({ surface, x, y, z, distance: 1 });

  it("walks to the floor without turning your head", () => {
    expect(planTrip({ x: 5, z: 2 }, hit("floor", 8, 0, 3))).toEqual({ stops: [{ x: 8, z: 3 }], face: undefined });
  });

  it("stops at reading distance from a note, facing it", () => {
    const t = planTrip({ x: 5, z: 2.5 }, hit("notes", 7, 1.2, 0))!;
    expect(t.stops.at(-1)).toEqual({ x: 7, z: READING });
    expect(t.face!.yaw).toBeCloseTo(0);
    expect(t.face!.pitch).toBeLessThan(0);
  });

  it("faces the posters when one is tapped", () => {
    const t = planTrip({ x: 5, z: 2 }, hit("posters", 5, 1.4, DIMS.width))!;
    expect(Math.abs(t.face!.yaw)).toBeCloseTo(Math.PI);
  });

  it("goes round the table, never through it", () => {
    const from = { x: 3, z: 0.6 }, t = planTrip(from, hit("floor", -3, 0, 0.6))!;
    expect(t.stops.length).toBeGreaterThan(1);
    expect(clear([from, ...t.stops])).toBe(true);
  });

  it("never ends inside the table or a wall", () => {
    for (const p of [{ x: 0, z: 0.4 }, { x: 0.9, z: 0.1 }, { x: 400, z: 9 }, { x: -400, z: -3 }]) {
      const s = standable(p);
      expect(blocked(s.x, s.z)).toBe(false);
      expect(Math.abs(s.x)).toBeLessThan(DIMS.length / 2);
      expect(s.z).toBeGreaterThan(0.3); expect(s.z).toBeLessThan(DIMS.width - 0.3);
    }
  });

  it("ignores the ceiling", () => {
    expect(planTrip({ x: 5, z: 2 }, { surface: "ceiling", x: 5, y: 2.3, z: 2, distance: 1 })).toBeNull();
  });
});

describe("field of view", () => {
  it("opens up on tall screens and settles on wide ones", () => {
    expect(fieldOfView(16 / 9)).toBe(55);
    expect(fieldOfView(390 / 844)).toBe(74);
    expect(fieldOfView(1)).toBeGreaterThan(55);
    expect(fieldOfView(1)).toBeLessThan(74);
  });
});
