import {
  Fn, abs, cameraPosition, clamp, dot, exp, float, floor, fract, fwidth, hash, max, min, mix, normalize, pow,
  positionWorld, select, smoothstep, step, uniform, vec2, vec3,
} from "three/tsl";
import { DIMS } from "../dims";
import { PITCH } from "../world/posters";
import type { N } from "../tsl";

// Everything in the tunnel is lit by one endless line of fluorescent fixtures,
// so light can be worked out exactly instead of approximated with lamps and
// environment maps. Bounced light on fixed surfaces is baked (tools/assets);
// these functions cover what depends on the eye: reflections, and the light
// reaching things that move.

const L = DIMS.light;
/** Radiance of a lens; the bakes use the same number. */
export const LUM = 10;
/** Baked light is stored as sqrt(value / BAKE_SCALE). */
export const BAKE_SCALE = 3;

export const time = uniform(0);
export const flicker = uniform(1);
const POSTER_PITCH = PITCH;

/**
 * Stored light runs 0 to 1, but on edges thinner than a pixel the graphics chip
 * reads past the end of it, to hundreds of thousands. That overflows, and the
 * glow then blanks the whole frame, so it is held to its range here.
 */
export const decodeBake = (stored: N): N => { const c = clamp(stored, 0, 1) as N; return c.mul(c).mul(BAKE_SCALE); };

/** Averages of the baked light, for surfaces seen in a reflection. */
const wallGlow = (y: N): N => mix(float(0.3), float(0.52), smoothstep(0.1, 1.6, y)).mul(smoothstep(2.45, 2.0, y).mul(0.4).add(0.6));

/**
 * What a ray leaving `p` along `r` sees: the light line, the far wall with its
 * posters, the beams or the floor. `rough` widens the edges, as a satin surface
 * would. Exact for a straight tunnel, and free of screen-space artefacts.
 */
export const tunnelRadiance: N = Fn(([p, r, rough]: N[]) => {
  const tz = select(r.z.greaterThan(0), float(DIMS.width).sub(p.z), p.z.negate()).div(select(abs(r.z).lessThan(1e-4), float(1e-4).mul(select(r.z.greaterThan(0), 1, -1)), r.z));
  const ty = select(r.y.greaterThan(0), float(DIMS.beamBottom).sub(p.y), p.y.negate()).div(select(abs(r.y).lessThan(1e-4), float(1e-4).mul(select(r.y.greaterThan(0), 1, -1)), r.y));
  const t = max(min(tz, ty), 0.001);
  const h = p.add(r.mul(t)).toVar();
  const soft = rough.mul(t).mul(0.9).add(0.004).toVar();

  // Walls: white tile, black-framed posters on the far one.
  const wall = vec3(0.70, 0.685, 0.64).mul(wallGlow(h.y)).toVar();
  const px = abs(fract(h.x.div(POSTER_PITCH)).sub(0.5)).mul(POSTER_PITCH);
  const inPoster = smoothstep(float(0.4).add(soft), float(0.4).sub(soft), px)
    .mul(smoothstep(float(0.84).sub(soft), float(0.84).add(soft), h.y))
    .mul(smoothstep(float(2.05).add(soft), float(2.05).sub(soft), h.y))
    .mul(step(DIMS.width * 0.5, h.z));
  wall.assign(mix(wall, vec3(0.13, 0.12, 0.125), inPoster.mul(0.55)));
  const floorC = vec3(0.075, 0.066, 0.056);
  const beam = smoothstep(float(0.16).add(soft), float(0.12).sub(soft.min(0.1)), abs(fract(h.x.div(DIMS.bay)).sub(0.5)).mul(DIMS.bay));
  const ceiling = mix(vec3(0.05, 0.046, 0.036), vec3(0.13, 0.12, 0.095), beam.mul(smoothstep(1.0, 0.05, soft)));
  const vertical = select(r.y.greaterThan(0), ceiling, floorC);
  const seen = mix(wall, vertical, smoothstep(soft.negate(), soft, tz.sub(ty))).toVar();

  // The light line hangs just under the beams.
  const drop = float(L.bottom + 0.03).sub(p.y);
  // Beams and pipes sit above the lamps, and see none of them in a reflection.
  const tl = max(drop, 0).div(max(r.y, 1e-4));
  const lz = p.z.add(r.z.mul(tl)), lx = p.x.add(r.x.mul(tl));
  const w = rough.mul(tl).mul(0.55).add(0.006);
  const z0 = L.z - 0.14, z1 = L.z + 0.26;
  const across = smoothstep(float(z0).sub(w), float(z0).add(w), lz).mul(smoothstep(float(z1).add(w), float(z1).sub(w), lz));
  const cell = abs(fract(lx.div(L.fixture)).sub(0.5)).mul(2);
  const gaps = float(1).sub(smoothstep(0.955, 0.985, cell).mul(smoothstep(0.09, 0.01, w)));
  const lit = across.mul(gaps).mul(step(1e-3, r.y)).mul(step(0, drop)).mul(min(float(1), float(0.4 / 0.55).div(w).mul(0.55).add(0.25)));
  seen.assign(mix(seen, vec3(1, 0.985, 0.95).mul(LUM * 0.82), lit));
  return seen;
});

/** Diffuse light (divided by pi) reaching a point that isn't baked. */
export const tunnelIrradiance: N = Fn(([p, n]: N[]) => {
  const d = vec2(float(L.bottom + 0.02).sub(p.y), float(L.z + 0.06).sub(p.z)).toVar();
  const dist = max(d.length(), 0.12);
  const u = d.div(dist);
  const cosN = max(dot(vec2(n.y, n.z), u), 0);
  // An endless line source: the lens is 0.4 m wide and faces mostly down.
  const direct = float(LUM * 0.4 * 0.5).mul(max(u.x.mul(0.85).add(0.15), 0)).mul(cosN).div(dist);
  const up = n.y.mul(0.5).add(0.5);
  const ambient = mix(float(0.13), float(0.17), up).add(abs(n.z).mul(0.12));
  return vec3(1, 0.975, 0.92).mul(direct.add(ambient));
});

/** Rough surfaces never turn into mirrors, even at a glancing angle. */
export const fresnel = (cos: N, f0: N, rough: N): N => float(f0).add(max(float(1).sub(float(rough).mul(1.5)), f0).sub(f0).mul(pow(clamp(float(1).sub(cos), 0, 1), 5)));

/** -1 for mirrored copies standing behind the notes wall, 1 for everything else. */
export const side: N = select(positionWorld.z.lessThan(-0.0004), float(-1), float(1));

export interface Surface {
  p: N; n: N; albedo: N; light: N; rough: N; f0: N;
  /** Dims reflections where the baked light says a surface is boxed in. */
  occlusion?: N;
}

/** Diffuse plus one reflection: the whole lighting model. */
export function shade({ p, n, albedo, light, rough, f0, occlusion }: Surface): N {
  const v = normalize((cameraPosition as N).mul(vec3(1, 1, side)).sub(p));
  const nv = max(dot(n, v), 0.001);
  const r = v.negate().sub(n.mul(dot(n, v.negate()).mul(2)));
  const k = fresnel(nv, f0, rough);
  // Where the surface turns within one pixel the reflection is that much wider.
  const wide = clamp(float(rough).add(fwidth(n).length().mul(1.6)), 0, 1);
  const spec = tunnelRadiance(p, normalize(r), wide).mul(k).mul(occlusion ?? 1);
  return albedo.mul(light).mul(float(1).sub(k)).add(spec);
}

export const hash2 = (c: N): N => hash(c.x.mul(127.13).add(c.y.mul(3911.7)).add(911));
export { Fn, abs, clamp, dot, exp, float, floor, fract, max, min, mix, normalize, pow, select, smoothstep, step, vec2, vec3 };
