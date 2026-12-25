import * as THREE from "three/webgpu";
import { attribute, float, fract, mix, mx_noise_float, positionLocal, smoothstep, uv, vec3, vec4 } from "three/tsl";
import type { NoteColor } from "@/lib/types";
import { DIMS, NOTE_SIZE } from "../dims";
import { propMaterial } from "../materials/surfaces";
import { PAPER } from "../notes/papers";
import { seeded } from "../random";
import { tex, type N } from "../tsl";

const H = DIMS.table.h, Z = DIMS.table.z;

/** Pads, loose notes and markers, scattered the way they are in the 2016 photograph. */
export function tableProps(): THREE.Group {
  const g = new THREE.Group(); g.name = "props";
  const r = seeded(2016);
  const blob = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const d: N = (uv() as N).sub(0.5).abs().mul(2);
  blob.colorNode = vec4(0.01, 0.01, 0.012, smoothstep(1, 0.62, d.x).mul(smoothstep(1, 0.62, d.y)).mul(0.5));
  blob.toneMapped = false;
  const shade = (x: number, z: number, w: number, dz: number, yaw: number, y = H): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, dz), blob);
    m.rotation.set(-Math.PI / 2, 0, yaw); m.position.set(x, y + 0.0006, z); m.renderOrder = 1; g.add(m);
  };

  const pad = (colour: NoteColor, x: number, z: number, yaw: number, h: number, y = H): void => {
    const geo = new THREE.BoxGeometry(NOTE_SIZE, h, NOTE_SIZE, 6, 1, 6), p = geo.attributes.position;
    const sx = (r() - 0.5) * 0.004, sz = (r() - 0.5) * 0.004;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / h + 0.5;
      p.setX(i, p.getX(i) + sx * t); p.setZ(i, p.getZ(i) + sz * t);
      // The free edge of a used pad never lies quite flat.
      if (t > 0.5) p.setY(i, p.getY(i) + Math.max(0, p.getZ(i) / NOTE_SIZE) ** 2 * 0.006 * (h < 0.004 ? 1.6 : 1));
    }
    geo.computeVertexNormals();
    const c = vec3(...PAPER[colour]), sheets = fract((positionLocal as N).y.div(0.0011)).sub(0.5).abs();
    const edge = smoothstep(0.6, 0.2, (attribute("normal", "vec3") as N).y);
    const m = new THREE.Mesh(geo, propMaterial(c.mul(mix(float(1), float(0.74).add(sheets.mul(0.4)), edge)), 0.7));
    m.position.set(x, y + h / 2, z); m.rotation.y = yaw; g.add(m);
    m.userData.pad = colour;
    if (y === H) shade(x, z, NOTE_SIZE + 0.016 + h, NOTE_SIZE + 0.016 + h, yaw);
  };
  let y = H;
  for (const [c, h] of [["orange", 0.011], ["blue", 0.010], ["coral", 0.005], ["yellow", 0.017]] as [NoteColor, number][]) { pad(c, 0.24 + (r() - 0.5) * 0.008, Z - 0.21 + (r() - 0.5) * 0.008, (r() - 0.5) * 0.16, h, y); y += h; }
  const loose: [NoteColor, number, number, number, number][] = [
    ["yellow", 0.24, 0.20, 0.35, 0.002], ["blue", -0.12, 0.17, -0.3, 0.008], ["yellow", 0.02, 0.15, 0.2, 0.004], ["pink", 0.18, 0.08, 0.5, 0.0015],
    ["blue", 0.28, 0.06, -0.2, 0.0012], ["yellow", 0.06, 0.03, 0.12, 0.009], ["pink", -0.2, 0.02, -0.15, 0.007], ["green", -0.03, -0.09, 0.4, 0.006],
    ["orange", -0.27, 0.22, 0.6, 0.003], ["yellow", -0.27, 0.10, -0.1, 0.007], ["green", -0.24, -0.12, 0.25, 0.004], ["purple", 0.30, 0.15, 0.1, 0.0012],
  ];
  for (const [c, x, z, a, h] of loose) pad(c, x, Z + z, a, h);

  const barrel = new THREE.LatheGeometry([[0, 0], [0.0052, 0], [0.0060, 0.0012], [0.0061, 0.074], [0.0055, 0.080], [0.0055, 0.0815]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
  const cap = new THREE.LatheGeometry([[0.0060, 0.0805], [0.0068, 0.0815], [0.0063, 0.117], [0.0045, 0.128], [0.0035, 0.1345], [0, 0.1355]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
  const clip = new THREE.BoxGeometry(0.0032, 0.036, 0.0022).translate(0, 0.098, 0.0079);
  const grey = propMaterial(mix(vec3(0.50, 0.50, 0.49), vec3(0.05), smoothstep(0.55, 0.6, mx_noise_float((positionLocal as N).mul(vec3(300, 90, 300)))).mul(smoothstep(0.02, 0.024, (positionLocal as N).y)).mul(smoothstep(0.066, 0.062, (positionLocal as N).y))), 0.32);
  const inks: [number, number, number][] = [[0.018, 0.018, 0.02], [0.62, 0.03, 0.03], [0.03, 0.09, 0.42], [0.02, 0.24, 0.09], [0.2, 0.05, 0.3]];
  const caps = inks.map((c) => propMaterial(vec3(...c), 0.3));
  const pens: [number, number, number, number][] = [[0.13, 0.215, 1.1, 1], [-0.02, 0.22, -0.5, 0], [0.12, 0.12, 2.5, 4], [-0.09, 0.085, 0.4, 0], [0.24, 0.015, -1.0, 0], [-0.16, 0.13, 1.9, 2], [-0.06, -0.03, 2.9, 1], [0.0, 0.09, -2.0, 0], [-0.13, -0.16, 0.8, 0], [0.12, -0.05, 1.45, 3]];
  for (const [x, z, a, k] of pens) {
    const p = new THREE.Group();
    p.add(new THREE.Mesh(barrel, grey), new THREE.Mesh(cap, caps[k]), new THREE.Mesh(clip, caps[k]));
    p.rotation.order = "YXZ"; p.rotation.set(Math.PI / 2, a, r() * 6.28);
    const lying = new THREE.Group(); lying.add(p); lying.position.set(x, H + 0.0068, Z + z);
    p.children.forEach((c) => { c.position.y = -0.067; });
    p.userData.pen = k; g.add(lying);
    shade(x, Z + z, 0.017, 0.142, a);
  }
  return g;
}

/** What's left on the table once you've posted: a card saying when to come back. */
export function returnCard(): { mesh: THREE.Mesh; say: (lines: string[]) => void } {
  const el = document.createElement("canvas"); el.width = 768; el.height = 480; const c = el.getContext("2d")!;
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const w = 0.2, h = 0.125, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), propMaterial(tex(t, uv()).rgb, 0.6));
  m.rotation.x = -Math.PI / 2; m.position.set(0.02, H + 0.0022, Z + 0.1); m.name = "card"; m.visible = false;
  return { mesh: m, say: (lines) => {
    c.fillStyle = "#f3eee0"; c.fillRect(0, 0, 768, 480); c.fillStyle = "#1a1a1d"; c.textAlign = "center";
    const px = 78; c.font = `${px}px "Nothing You Could Do"`;
    lines.forEach((l, i) => c.fillText(l, 384, 240 + (i - (lines.length - 1) / 2) * px * 1.55 + px * 0.3, 700)); t.needsUpdate = true;
  } };
}
