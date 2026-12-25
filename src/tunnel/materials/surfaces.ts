import * as THREE from "three/webgpu";
import {
  abs, attribute, cameraPosition, clamp, float, floor, fract, fwidth, hash, max, min, mix, mx_noise_float, normalWorld,
  normalize, positionGeometry, positionWorld, pow, screenUV, sign, smoothstep, step, uniform, vec2, vec3, vec4,
} from "three/tsl";
import { DIMS } from "../dims";
import { tex, type N } from "../tsl";
import { LUM, decodeBake, flicker, hash2, shade, side, tunnelIrradiance } from "./light";

export interface Maps {
  floor: THREE.Texture; curb: THREE.Texture; paint: THREE.Texture; wood: THREE.Texture;
  wallN: THREE.Texture; wallS: THREE.Texture; floorL: THREE.Texture;
  tableFloor: THREE.Texture; tableWall: THREE.Texture;
  /** Notes and table as seen in the glaze, drawn by the mirror pass. */
  mirror: THREE.Texture;
}

const T = DIMS.tile;
const basic = (color: N, faces: THREE.Side = THREE.FrontSide): THREE.MeshBasicNodeMaterial => {
  const m = new THREE.MeshBasicNodeMaterial({ side: faces });
  // The glow spreads whatever it is given, so nothing invalid may leave a surface.
  m.colorNode = vec4((clamp as N)(color, 0, 64), 1);
  m.fog = false;
  m.toneMapped = false;
  return m;
};

/** World position with mirrored copies (z < 0) folded back into the tunnel. */
export const worldP: N = (positionWorld as N).mul(vec3(1, 1, side));
export const worldN: N = normalize((normalWorld as N).mul(vec3(1, 1, side)));

/** Width of one pixel on the surface, in metres. */
const footprint = (c: N): N => max(fwidth(c), 1e-6);
/** A line of half-width `w` centred on 0, correctly thinned when smaller than a pixel. */
const line = (d: N, w: N, px: N): N => {
  const half = max(px.mul(0.7), 0.0002);
  return clamp(float(w).add(half).sub(abs(d)).div(half.mul(2)), 0, 1).mul(min(float(1), float(w).mul(2).div(px).add(0.0)).max(step(px, float(w).mul(2))));
};
const moduleU = (x: N): N => fract(x.div(DIMS.module));

/** Extra light lost around the table, baked for the 3.2 m around it. */
const near = (map: THREE.Texture, u: N, v: N): N => {
  const inside = step(0, u).mul(step(u, 1)).mul(step(0, v)).mul(step(v, 1));
  const edge = smoothstep(0, 0.08, u).mul(smoothstep(1, 0.92, u)).mul(smoothstep(1, 0.9, v));
  const s = tex(map, vec2(u, v)).level(0).rgb;
  return mix(vec3(1), s.mul(s), inside.mul(edge));
};

export function tileMaterial(maps: Maps, notesWall: boolean): THREE.MeshBasicNodeMaterial {
  const p: N = positionWorld;
  const s = notesWall ? 1 : -1;
  const g = vec2(p.x.div(T), float(DIMS.wallTop).sub(p.y).div(T));
  const cell = floor(g), f = fract(g).sub(0.5).mul(T);
  const h1 = hash2(cell.add(notesWall ? 0 : 5000)), h2 = hash2(cell.yx.add(77)), h3 = hash2(cell.add(vec2(31, 401))), h4 = hash2(cell.yx.add(vec2(907, 13)));
  const px = footprint(p.x), py = footprint(p.y);
  const detail = smoothstep(0.012, 0.002, max(px, py));

  // Grout: hand-laid, so the joint wanders and its dirt comes and goes.
  const wob = mx_noise_float(vec3(p.x.mul(9), p.y.mul(9), s)).mul(0.0006);
  const joint = float(0.00155).add(mx_noise_float(vec3(p.x.mul(1.7), p.y.mul(2.3), 4)).mul(0.0007));
  const ex = float(T / 2).sub(abs(f.x)).add(wob), ey = float(T / 2).sub(abs(f.y)).add(wob);
  const grout = max(line(ex, joint, px), line(ey, joint, py));
  const soot = smoothstep(-0.35, 0.5, mx_noise_float(vec3(p.x.mul(0.8), p.y.mul(1.4), 9)));
  const groutC = mix(vec3(0.20, 0.185, 0.155), vec3(0.03, 0.028, 0.026), soot.mul(0.75).add(0.2));

  // Glaze: every tile sits at its own slight angle, and the surface is never quite flat.
  const tilt = vec2(h1.sub(0.5), h2.sub(0.5)).mul(0.021).mul(step(0.86, h3).mul(1.4).add(1));
  const wave = vec2(
    mx_noise_float(vec3(p.x.mul(26), p.y.mul(26), h1.mul(40))),
    mx_noise_float(vec3(p.x.mul(26), p.y.mul(26), h2.mul(40).add(50))),
  ).mul(vec2(0.007, 0.012)).mul(detail);
  const lip = (d: N): N => smoothstep(0.0046, 0.0016, d).mul(0.30).mul(detail);
  const bx = lip(ex).mul(sign(f.x)), by = lip(ey).mul(sign(f.y)).negate();
  const nxy = tilt.add(wave).add(vec2(bx, by));
  const n = normalize(vec3(nxy.x, nxy.y, float(s)));

  // Wear: scuffs, chips along edges, old screw holes, a film of grime.
  const film = mx_noise_float(vec3(p.x.mul(0.9), p.y.mul(0.7), 21)).mul(0.5).add(0.5);
  const drips = smoothstep(0.35, 0.95, mx_noise_float(vec3(p.x.mul(16), p.y.mul(0.55), 3)).add(film.mul(0.25)));
  const low = smoothstep(0.75, 0.2, p.y);
  const chipN = mx_noise_float(vec3(p.x.mul(95), p.y.mul(95), 2)).add(mx_noise_float(vec3(p.x.mul(300), p.y.mul(300), 5)).mul(0.35));
  const edge = min(ex, ey);
  const chip = smoothstep(0.25, 0.4, chipN.sub(edge.mul(120)).add(step(0.93, h4).mul(0.42)).sub(0.36)).mul(smoothstep(0.008, 0.002, edge)).mul(detail);
  const holeAt = vec2(h2.sub(0.5), h3.sub(0.5)).mul(T * 0.7);
  const hole = step(0.957, h1).mul(smoothstep(0.0036, 0.0026, f.sub(holeAt).length().add(chipN.mul(0.0008)))).mul(detail);
  const scuffN = mx_noise_float(vec3(p.x.mul(7).add(p.y.mul(3)), p.y.mul(60), 8));
  const scuff = smoothstep(0.55, 0.8, scuffN).mul(step(0.72, h4)).mul(0.5).mul(detail);
  const dark = max(max(chip, hole), scuff.mul(0.7));

  const tone = float(1).add(h3.sub(0.5).mul(0.075)).sub(step(0.965, h2).mul(0.12));
  const warm = mix(vec3(0.735, 0.725, 0.69), vec3(0.735, 0.70, 0.62), h4.mul(0.45).add(film.mul(0.35)));
  let albedo: N = warm.mul(tone).mul(float(1).sub(film.mul(0.09)).sub(drips.mul(0.10)).sub(low.mul(0.12)));
  albedo = mix(albedo, vec3(0.06, 0.055, 0.05), dark.mul(0.88));
  albedo = mix(albedo, groutC, grout);

  const map = notesWall ? maps.wallN : maps.wallS;
  const v = p.y.sub(DIMS.curb).div(DIMS.wallTop - DIMS.curb);
  let light: N = decodeBake(tex(map, vec2(notesWall ? moduleU(p.x) : float(1).sub(moduleU(p.x)), v)).level(0).rgb);
  if (notesWall) light = light.mul(near(maps.tableWall, p.x.add(1.6).div(3.2), p.y.sub(DIMS.curb).div(1.8 - DIMS.curb)));

  // Tilts too small to see from afar still spread the reflection.
  const spread = float(1).sub(detail).mul(0.03);
  const rough = mix(float(0.022).add(film.mul(0.03)).add(spread), float(0.9), max(grout, dark));
  const lit = shade({ p, n, albedo, light, rough, f0: mix(float(0.05), float(0.015), max(grout, dark)) });
  if (!notesWall) return basic(lit);

  // Notes and table, mirrored in the glaze and broken up by the same tilts.
  const m: N = tex(maps.mirror, screenUV.add(nxy.mul(vec2(0.5, 0.35)))).level(0);
  const view: N = normalize(p.sub(cameraPosition));
  const k = float(0.05).add(pow(float(1).sub(abs(view.z)), 5).mul(0.95)).mul(float(1).sub(max(grout, dark)));
  return basic(mix(lit, lit.mul(float(1).sub(k)).add(m.rgb.mul(k)), m.a));
}

export function floorMaterial(maps: Maps): THREE.MeshBasicNodeMaterial {
  const p: N = positionWorld;
  const c = vec2(p.x, p.z);
  const px = footprint(c.x), pz = footprint(c.y);
  const detail = smoothstep(0.02, 0.003, max(px, pz));
  const a: N = tex(maps.floor, c.div(2.3)), b: N = tex(maps.floor, c.yx.div(3.7).add(0.37));
  const J = DIMS.slabJoint;
  const sl = vec2(p.x.div(J), p.z.sub(DIMS.jointZ0).div(J));
  const id = floor(sl), f = fract(sl.add(0.5)).sub(0.5).mul(J);
  const wob = mx_noise_float(vec3(p.x.mul(14), p.z.mul(14), 1)).mul(0.0016);
  const joint = max(line(f.x.add(wob), 0.0026, px), line(f.y.add(wob), 0.0032, pz));
  const seam = smoothstep(0.03, 0.0, min(abs(f.x), abs(f.y)));

  const wear = mx_noise_float(vec3(p.x.mul(0.45), p.z.mul(1.1), 5)).mul(0.5).add(0.5);
  const path = smoothstep(0.25, 0.9, p.z).mul(smoothstep(3.95, 3.2, p.z));
  // Gum, trodden black over the years.
  const gum = (size: number, off: number): N => {
    const q = c.div(size), k = floor(q).add(off), e = fract(q).sub(0.5);
    const o = vec2(hash2(k), hash2(k.yx.add(19))).sub(0.5).mul(0.6), r = hash2(k.add(vec2(5, 71)));
    const d = e.sub(o).mul(vec2(1, r.mul(0.35).add(0.85))).length().mul(size).add(mx_noise_float(vec3(p.x.mul(70), p.z.mul(70), 3)).mul(0.0035));
    return smoothstep(0.003, -0.003, d.sub(r.mul(0.011).add(0.008))).mul(step(0.42, hash2(k.yx.add(7)))).mul(detail);
  };
  const spots = max(gum(0.23, 0), gum(0.31, 300).mul(0.8));
  const rel = a.r.mul(0.65).add(b.r.mul(0.35)).sub(0.5).mul(1.9).add(1);
  const tone = float(1).add(hash2(id).sub(0.5).mul(0.16));
  let albedo: N = mix(vec3(0.088, 0.074, 0.060), vec3(0.130, 0.110, 0.089), wear.mul(0.6).add(path.mul(0.4))).mul(rel).mul(tone);
  albedo = albedo.mul(float(1).sub(seam.mul(0.28)).sub(smoothstep(0.35, 0.03, min(p.z, float(DIMS.width).sub(p.z))).mul(0.5)));
  albedo = mix(albedo, vec3(0.022, 0.021, 0.021), max(spots.mul(0.8), joint));

  const v = float(1).sub(p.z.div(DIMS.width));
  const light = decodeBake(tex(maps.floorL, vec2(moduleU(p.x), v)).level(0).rgb)
    .mul(near(maps.tableFloor, p.x.add(1.6).div(3.2), float(1).sub(p.z.div(2))));
  const bump = vec2(a.g.sub(0.5), a.b.sub(0.5)).mul(0.75).mul(detail).add(vec2(b.g.sub(0.5), b.b.sub(0.5)).mul(0.3));
  const n = normalize(vec3(bump.x, 1, bump.y.negate()));
  const rough = clamp(float(0.66).sub(path.mul(0.14)).add(rel.sub(1).mul(-0.3)).sub(spots.mul(0.12)), 0.32, 0.8);
  return basic(shade({ p, n, albedo, light, rough, f0: mix(float(0.042), float(0.01), joint), occlusion: clamp(light.g.mul(1.6), 0, 1) }));
}

/** Vertex light baked into a model; mirrored copies share it. */
const baked = (): N => decodeBake((attribute("color", "vec4") as N).rgb);
const crevice = (light: N): N => clamp(light.g.mul(3.2).add(0.12), 0, 1);

const triplanar = (map: THREE.Texture, p: N, n: N, scale: number): N => {
  const w0 = pow(abs(n), vec3(4)), w = w0.div(w0.x.add(w0.y).add(w0.z));
  return tex(map, p.zy.div(scale)).mul(w.x).add(tex(map, p.xz.div(scale)).mul(w.y)).add(tex(map, p.xy.div(scale)).mul(w.z));
};

/** Thick, many-times-repainted steel: lumps, chips to dark primer, grime in the corners. */
export function paintMaterial(maps: Maps, tint: [number, number, number], opts: { rough?: number; wear?: number; bump?: number; gain?: number } = {}): THREE.MeshBasicNodeMaterial {
  // Settings are passed in rather than written in, so every painted thing shares one shader.
  const paint: N = uniform(new THREE.Vector3(...tint)), set: N = uniform(new THREE.Vector4(opts.rough ?? 0.34, opts.wear ?? 1, opts.bump ?? 0.05, opts.gain ?? 1));
  const p = worldP, n0 = worldN;
  const t = triplanar(maps.paint, p, n0, 1.1);
  const light = baked().mul(set.w);
  const lumps = vec3(mx_noise_float(p.mul(38)), mx_noise_float(p.mul(38).add(17)), mx_noise_float(p.mul(38).add(31))).mul(set.z)
    .mul(smoothstep(0.02, 0.002, footprint(p.x).add(footprint(p.z))));
  const n = normalize(n0.add(lumps).add(vec3(t.g.sub(0.5), 0, t.b.sub(0.5)).mul(0.3)));
  const grime = mx_noise_float(p.mul(vec3(1.3, 2.4, 1.1))).mul(0.5).add(0.5);
  const streak = mx_noise_float(p.mul(vec3(5, 31, 2.2))).mul(0.09).add(1);
  const fine = mx_noise_float(p.mul(vec3(23, 30, 23))).add(mx_noise_float(p.mul(71)).mul(0.5));
  const chip = smoothstep(0.62, 0.72, fine.mul(0.62).add(grime.mul(0.34))).mul(set.y);
  let albedo: N = paint.mul(t.r.sub(0.5).mul(0.42).add(1)).mul(mix(float(0.74), float(1.05), grime)).mul(streak);
  albedo = mix(albedo.mul(vec3(0.68, 0.62, 0.53)), albedo, crevice(light));
  albedo = mix(albedo, vec3(0.055, 0.045, 0.036), chip.mul(0.85));
  return basic(shade({ p, n, albedo, light, rough: mix(set.x, float(0.8), chip), f0: 0.045, occlusion: crevice(light) }));
}

export function curbMaterial(maps: Maps): THREE.MeshBasicNodeMaterial {
  const p = worldP, t: N = tex(maps.curb, vec2(p.x.div(1.3), p.y.div(1.3).add(p.z)));
  const light = baked();
  const n = normalize(worldN.add(vec3(t.g.sub(0.5), t.b.sub(0.5), 0).mul(0.8)));
  const stain = mx_noise_float(vec3(p.x.mul(1.7), p.y.mul(5), p.z)).mul(0.5).add(0.5);
  const albedo = vec3(0.225, 0.21, 0.185).mul(t.r.sub(0.5).mul(1.8).add(1)).mul(mix(float(0.55), float(1.05), stain)).mul(smoothstep(-0.03, 0.09, p.y).mul(0.6).add(0.4));
  return basic(shade({ p, n, albedo, light, rough: 0.75, f0: 0.03, occlusion: crevice(light) }));
}

/** Acrylic lens over two tubes: ribbed, brightest over the tubes, a little tired at the ends. */
export function lensMaterial(): THREE.MeshBasicNodeMaterial {
  const p: N = positionWorld, L = DIMS.light;
  const u = p.x.div(L.fixture), id = floor(u), f = fract(u);
  const z = p.z.sub(L.z + 0.057).div(0.205);
  const tubes = smoothstep(0.42, 0.0, abs(abs(z).sub(0.48))).mul(0.55);
  const ribs = float(1).add(fract(p.x.div(0.0062)).sub(0.5).mul(0.14).mul(smoothstep(0.004, 0.001, footprint(p.x))));
  const ends = smoothstep(0.0, 0.10, f).mul(smoothstep(1.0, 0.90, f)).mul(0.42).add(0.58);
  const age = hash(id.add(4000));
  const tint = mix(vec3(1, 0.985, 0.94), vec3(0.93, 0.985, 1), smoothstep(0.55, 0.95, age));
  const out = tint.mul(LUM).mul(tubes.add(0.62)).mul(ribs).mul(ends).mul(age.mul(0.16).add(0.86));
  return basic(out.mul(mix(float(1), flicker, step(abs(id.sub(-9)), 0.5))), THREE.DoubleSide);
}

export function metalMaterial(kind: "alu" | "steel"): THREE.MeshBasicNodeMaterial {
  const alu: N = uniform(kind === "alu" ? 1 : 0), p = worldP, light = baked();
  const brush = mx_noise_float(p.mul(mix(vec3(60), vec3(5, 260, 420), alu)));
  const n = normalize(worldN.add(vec3(0, brush.mul(0.02), brush.mul(0.05))));
  const smudge = mx_noise_float(p.mul(vec3(9, 9, 13))).mul(0.5).add(0.5);
  const scratch = smoothstep(0.74, 0.8, mx_noise_float(vec3(p.x.mul(9).add(p.z.mul(40)), p.z.mul(150), p.y))).mul(0.16);
  const base = mix(vec3(0.34, 0.335, 0.325), vec3(0.50, 0.51, 0.52), alu);
  const albedo = base.mul(float(0.92).add(brush.mul(0.05)).add(scratch).sub(smudge.mul(0.08)));
  return basic(shade({ p, n, albedo, light, rough: mix(float(0.30), float(0.46), smudge), f0: mix(float(0.3), float(0.16), alu), occlusion: crevice(light) }));
}

export function woodMaterial(maps: Maps): THREE.MeshBasicNodeMaterial {
  const q: N = attribute("position", "vec3"), p = worldP, light = baked();
  // Grain runs up the rails and across the stretchers.
  const t: N = tex(maps.wood, vec2(q.y.mul(0.9).add(q.x.mul(0.35)), q.z.mul(3.2).add(q.x.mul(2.1))));
  const n = normalize(worldN.add(vec3(t.g.sub(0.5), 0, t.b.sub(0.5)).mul(0.25)));
  const rub = smoothstep(0.1, 0.6, mx_noise_float(q.mul(vec3(11, 5, 11))));
  const albedo = mix(vec3(0.135, 0.062, 0.026), vec3(0.235, 0.125, 0.056), rub.mul(0.55)).mul(t.r.sub(0.5).mul(1.5).add(1));
  return basic(shade({ p, n, albedo, light, rough: mix(float(0.24), float(0.42), rub), f0: 0.045, occlusion: crevice(light) }));
}

export function plainMaterial(color: [number, number, number], rough: number, bump = 0): THREE.MeshBasicNodeMaterial {
  const tint: N = uniform(new THREE.Vector3(...color)), set: N = uniform(new THREE.Vector2(rough, bump)), p = worldP, light = baked();
  const grain = vec3(mx_noise_float(p.mul(520)), mx_noise_float(p.mul(520).add(9)), mx_noise_float(p.mul(520).add(23))).mul(set.y).mul(smoothstep(0.0012, 0.0004, footprint(p.x).add(footprint(p.z))));
  const tone = mx_noise_float(p.mul(14)).mul(0.08).add(1);
  return basic(shade({ p, n: normalize(worldN.add(grain)), albedo: tint.mul(tone), light, rough: set.x, f0: 0.045, occlusion: crevice(light) }));
}

/** A printed sheet (poster or sign) behind the baked light of its frame. */
export function printMaterial(map: THREE.Texture, glass: number, origin: [number, number], size: [number, number]): THREE.MeshBasicNodeMaterial {
  const at: N = uniform(new THREE.Vector4(...origin, ...size)), shine: N = uniform(glass), p = worldP, light = baked();
  return basic(shade({ p, n: worldN, albedo: (tex(map, (positionGeometry as N).xy.sub(at.xy).div(at.zw)) as N).rgb.mul(0.85), light, rough: 0.05, f0: shine, occlusion: 1 }));
}

/** Loose things on the table: lit by the lamp line directly. */
export function propMaterial(color: N, rough = 0.5): THREE.MeshBasicNodeMaterial {
  const p = worldP, n = worldN;
  return basic(shade({ p, n, albedo: color, light: tunnelIrradiance(p, n), rough, f0: 0.045 }));
}
export { basic };
