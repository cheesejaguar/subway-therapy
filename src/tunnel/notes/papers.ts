import * as THREE from "three/webgpu";
import { attribute, float, frontFacing, max, mix, mx_noise_float, normalize, positionGeometry, pow, select, smoothstep, sin, step, varying, vec2, vec3, vec4 } from "three/tsl";
import type { NoteColor } from "@/lib/types";
import { COARSE, SHARP, type Paper } from "./paper";
import { DIMS, NOTE_SIZE } from "../dims";
import { decodeBake, shade, time, tunnelIrradiance } from "../materials/light";
import { worldP } from "../materials/surfaces";
import { tex, type N } from "../tsl";

/** Real sticky-note stock under subway light, linear. The site's CSS colours are far too electric in a lit room. */
export const PAPER: Record<NoteColor, [number, number, number]> = {
  yellow: [0.98, 0.76, 0.10], pink: [0.94, 0.27, 0.52], blue: [0.22, 0.60, 0.84], green: [0.50, 0.80, 0.17],
  orange: [0.98, 0.44, 0.08], purple: [0.53, 0.40, 0.78], coral: [0.90, 0.14, 0.13], white: [0.86, 0.85, 0.80],
};


/** Every note on the wall: one draw for the paper, one for the shadows. */
export class Papers {
  readonly mesh: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  readonly mirror: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly shadowGeo: THREE.InstancedBufferGeometry;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly b: THREE.InstancedBufferAttribute;
  private readonly c: THREE.InstancedBufferAttribute;

  constructor(readonly capacity: number, atlas: THREE.Texture, sharp: THREE.Texture, wallLight: THREE.Texture) {
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    const plane = new THREE.PlaneGeometry(1, 1, 3, 12), flat = new THREE.PlaneGeometry(1, 1, 1, 1);
    const make = (g: THREE.PlaneGeometry): THREE.InstancedBufferGeometry => {
      const i = new THREE.InstancedBufferGeometry();
      i.index = g.index; i.setAttribute("position", g.attributes.position); i.setAttribute("uv", g.attributes.uv); i.setAttribute("normal", g.attributes.normal);
      i.setAttribute("noteA", this.a); i.setAttribute("noteB", this.b); i.setAttribute("noteC", this.c);
      i.instanceCount = 0;
      return i;
    };
    this.geo = make(plane); this.shadowGeo = make(flat);

    const A: N = attribute("noteA", "vec4"), Bv: N = attribute("noteB", "vec4"), C: N = attribute("noteC", "vec3");
    const lift = Bv.w, seed = C.y, S = NOTE_SIZE;
    const q: N = positionGeometry;
    const turn = (v: N): N => vec2(v.x.mul(A.w.cos()).sub(v.y.mul(A.w.sin())), v.x.mul(A.w.sin()).add(v.y.mul(A.w.cos())));

    // The glue strip holds the top fifth; the rest lets go and curls towards the light.
    const down = float(0.5).sub(q.y), t = max(down.sub(0.2), 0).div(0.8);
    const sway = sin((time as N).mul(0.8).add(seed.mul(37)).add(A.x.mul(1.7))).mul(0.035).add(1);
    const bend = float(2.1), twist = seed.mul(13.7).fract().sub(0.5).mul(1.1);
    const reach = lift.mul(sway).mul(q.x.mul(twist).add(1));
    const z = reach.mul(pow(t, bend));
    const slopeY = reach.mul(bend).mul(pow(max(t, 1e-3), bend.sub(1))).div(S * 0.8);
    const slopeX = lift.mul(twist).mul(pow(t, bend)).div(S);
    const pull = z.mul(slopeY).mul(0.45);
    const flatPos = turn(vec2(q.x.mul(S), q.y.mul(S).add(pull)));
    const pos = vec3(flatPos.x.add(A.x), flatPos.y.add(A.y), z.add(0.0011).add(A.z));
    const nl = turn(vec2(slopeX.negate(), slopeY));
    const normal: N = varying(normalize(vec3(nl.x, nl.y, 1)));

    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.positionNode = pos; m.fog = false; m.toneMapped = false;
    const cell: N = varying(C.x), colour: N = varying(Bv.xyz), tt: N = varying(t);
    const uv0: N = varying(vec2(q.x.add(0.5), q.y.add(0.5)));
    const near: N = varying(C.z);
    // Sheets are stored top row first, so the paper's top edge is the lower number.
    const place = (k: N, n: number): N => vec2(k.mod(n).add(uv0.x.mul(0.97).add(0.015)), k.div(n).floor().add(float(1).sub(uv0.y).mul(0.97).add(0.015))).div(n);
    const back = select(frontFacing, float(0), float(1)).toVar();
    const ink: N = mix(tex(atlas, place(max(cell, 0).add(0.01), COARSE)).mul(vec4(1, 1, 1, step(-0.5, cell))), tex(sharp, place(max(near, 0).add(0.01), SHARP)), step(-0.5, near));
    const p = worldP;
    const fibre = mx_noise_float(vec3(uv0.x.mul(90), uv0.y.mul(90), cell)).mul(0.03).add(1);
    const paper = colour.mul(fibre).mul(float(1).sub(tt.mul(0.03)));
    const face = mix(paper, ink.rgb, ink.a.mul(0.95));
    const wallUv = vec2(p.x.div(DIMS.module).fract(), p.y.sub(DIMS.curb).div(DIMS.wallTop - DIMS.curb));
    const wall = decodeBake((tex(wallLight, wallUv) as N).level(0).rgb);
    const turned = tunnelIrradiance(p, normal).div(max(tunnelIrradiance(p, vec3(0, 0, 1)), 0.05)).sub(1).mul(0.55).add(1);
    // Light also soaks through, deepening the colour underneath.
    const through = paper.mul(paper).mul(wall).mul(0.55);
    const front = shade({ p, n: normal, albedo: face, light: wall.mul(turned).mul(1.28), rough: 0.7, f0: 0.02 });
    m.colorNode = vec4((mix(front, through, back) as N).clamp(0, 64), 1);
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mirror = new THREE.Mesh(this.geo, m);
    this.mirror.scale.z = -1;

    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const big = 1.9;
    const sp = turn(vec2(q.x.mul(S * big), q.y.mul(S * big)));
    sm.positionNode = vec3(sp.x.add(A.x), sp.y.add(A.y), float(0.0007).add(A.z));
    const o: N = varying(vec2(q.x.mul(S * big), q.y.mul(S * big))), lv: N = varying(lift);
    const h = max(float(0.5).sub(o.y.div(S)).sub(0.2), 0).div(0.8).min(1.2);
    const gap = lv.mul(pow(max(h, 1e-3), 2.1)).add(0.0011);
    const soft = gap.mul(0.75).add(0.0012), drop = gap.mul(0.42);
    const ax = smoothstep(float(S / 2).add(soft), float(S / 2).sub(soft), o.x.abs());
    const top = smoothstep(float(S / 2).add(0.002), float(S / 2).sub(0.002), o.y), bot = smoothstep(float(-S / 2).sub(drop).sub(soft), float(-S / 2).sub(drop).add(soft), o.y);
    sm.colorNode = vec4(0.012, 0.011, 0.012, ax.mul(top).mul(bot).mul(mix(float(0.72), float(0.4), h.min(1))));
    sm.fog = false; sm.toneMapped = false;
    this.shadow = new THREE.Mesh(this.shadowGeo, sm);
    this.shadow.renderOrder = 1; this.mesh.renderOrder = 2;
    for (const o3 of [this.mesh, this.mirror, this.shadow]) o3.frustumCulled = false;
  }

  /** Only where each note's writing is; much less to send than `set`. */
  mark(list: Paper[]): void {
    const n = Math.min(list.length, this.capacity);
    for (let i = 0; i < n; i++) this.c.setXYZ(i, list[i].cell, list[i].seed, list[i].sharp ?? -1);
    this.c.needsUpdate = true;
  }

  set(list: Paper[]): void {
    const n = Math.min(list.length, this.capacity);
    for (let i = 0; i < n; i++) {
      const p = list[i], c = PAPER[p.color], k = 0.93 + 0.12 * ((p.seed * 7.31) % 1);
      this.a.setXYZW(i, p.x, p.y, p.z ?? 0, p.rot);
      this.b.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, p.lift);
      this.c.setXYZ(i, p.cell, p.seed, p.sharp ?? -1);
    }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    this.geo.instanceCount = this.shadowGeo.instanceCount = n;
  }
}
