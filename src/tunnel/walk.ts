import { DIMS } from "./dims";

// Where a visitor can stand, and where a tap sends them. Plain geometry, no scene needed.

export const EYE = 1.6;
export const RADIUS = 0.34;
/** The table with its chairs. */
export const BLOCK = { x0: -1.0, x1: 1.05, z1: 0.82 };
/** Nobody walks the last few metres, where the tunnel is only a backdrop. */
export const REACH = DIMS.length / 2 - 6;
/** How far from a wall people stop to read it. */
export const READING = 0.95;

export interface Spot { x: number; z: number }
export interface Ray { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
export type Surface = "floor" | "notes" | "posters" | "table" | "ceiling";
export interface Hit { surface: Surface; x: number; y: number; z: number; distance: number }

export const blocked = (x: number, z: number): boolean => x > BLOCK.x0 - RADIUS && x < BLOCK.x1 + RADIUS && z < BLOCK.z1 + RADIUS;

/** The nearest place to a point where somebody can actually stand. */
export function standable({ x, z }: Spot): Spot {
  const cx = Math.max(-REACH, Math.min(REACH, x)), cz = Math.max(RADIUS, Math.min(DIMS.width - RADIUS, z));
  return blocked(cx, cz) ? { x: cx, z: BLOCK.z1 + RADIUS + 0.02 } : { x: cx, z: cz };
}

/** First thing a ray meets: the table, a wall, the floor or the ceiling. */
export function trace(r: Ray): Hit | null {
  const at = (surface: Surface, t: number): Hit => ({ surface, x: r.ox + r.dx * t, y: r.oy + r.dy * t, z: r.oz + r.dz * t, distance: t });
  const hits: Hit[] = [];
  const plane = (surface: Surface, d: number, o: number, to: number): void => { if (Math.abs(d) > 1e-6) { const t = (to - o) / d; if (t > 1e-3) hits.push(at(surface, t)); } };
  if (r.dy < 0) plane("floor", r.dy, r.oy, 0); else plane("ceiling", r.dy, r.oy, DIMS.beamBottom);
  if (r.dz < 0) plane("notes", r.dz, r.oz, 0); else plane("posters", r.dz, r.oz, DIMS.width);
  const { table } = DIMS;
  if (r.dy < 0 && r.oy > table.h) {
    const top = at("table", (table.h - r.oy) / r.dy);
    if (Math.abs(top.x - table.x) < table.w / 2 && Math.abs(top.z - table.z) < table.d / 2) hits.push(top);
  }
  return hits.sort((a, b) => a.distance - b.distance)[0] ?? null;
}

export interface Trip { stops: Spot[]; face?: { yaw: number; pitch: number } }

const facing = (from: Spot, x: number, y: number, z: number): { yaw: number; pitch: number } =>
  ({ yaw: Math.atan2(from.x - x, from.z - z), pitch: Math.atan2(y - EYE, Math.hypot(x - from.x, z - from.z)) });

const crosses = (a: Spot, b: Spot): boolean => {
  for (let i = 1; i < 24; i++) if (blocked(a.x + ((b.x - a.x) * i) / 24, a.z + ((b.z - a.z) * i) / 24)) return true;
  return false;
};

/** Turns a tap into a walk: to a spot on the floor, or up to whatever was tapped, facing it. */
export function planTrip(from: Spot, hit: Hit): Trip | null {
  if (hit.surface === "ceiling") return null;
  let to: Spot, face: Trip["face"];
  if (hit.surface === "floor") to = standable(hit);
  else if (hit.surface === "table") { to = { x: DIMS.table.x, z: BLOCK.z1 + RADIUS + 0.02 }; face = facing(to, DIMS.table.x, DIMS.table.h, DIMS.table.z); }
  else {
    to = standable({ x: hit.x, z: hit.surface === "notes" ? READING : DIMS.width - READING - 0.35 });
    face = facing(to, Math.max(-REACH, Math.min(REACH, hit.x)), Math.max(0.75, Math.min(2.05, hit.y)), hit.z);
  }
  const around = BLOCK.z1 + RADIUS + 0.12;
  const stops: Spot[] = [];
  if (crosses(from, to)) {
    // Step out past the chairs, then along, then in again.
    const near = from.x > 0 ? BLOCK.x1 + RADIUS + 0.05 : BLOCK.x0 - RADIUS - 0.05, far = to.x > 0 ? BLOCK.x1 + RADIUS + 0.05 : BLOCK.x0 - RADIUS - 0.05;
    if (from.z < around) stops.push({ x: near, z: around });
    if (to.z < around) stops.push({ x: far, z: around });
  }
  stops.push(to);
  return { stops, face };
}

/** Field of view for a screen shape: tall screens open up vertically so the tunnel never feels like a letterbox. */
export function fieldOfView(aspect: number): number {
  if (aspect >= 1.25) return 55;
  const wide = (2 * Math.atan(Math.tan((66 / 2) * (Math.PI / 180)) / aspect) * 180) / Math.PI;
  return Math.max(55, Math.min(74, wide));
}
