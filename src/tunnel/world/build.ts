import * as THREE from "three/webgpu";
import { vec3 } from "three/tsl";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DIMS } from "../dims";
import { POSTER_PITCH } from "../materials/light";
import {
  basic, curbMaterial, floorMaterial, lensMaterial, metalMaterial, paintMaterial, plainMaterial, printMaterial,
  tileMaterial, woodMaterial, type Maps,
} from "../materials/surfaces";
import { seeded } from "../random";
import { FIXTURES } from "./fixtures";
import { PRINTS, printTexture, signTexture } from "./prints";
import { tableProps } from "./props";

const BASE = "/tunnel/";
/** Changes whenever the files do, so browsers can keep them for good. */
const VERSION = `?v=${process.env.NEXT_PUBLIC_TUNNEL_VERSION ?? "0"}`;

async function map(name: string, wrap: boolean, colour = false): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(`${BASE}${name}.webp${VERSION}`);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (wrap) t.anisotropy = 8;
  else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}

/** Models are stored compressed; hosts don't compress them on the way out. */
async function model(name: string): Promise<GLTF> {
  const small = typeof DecompressionStream !== "undefined", r = await fetch(`${BASE}${name}.glb${small ? ".gz" : ""}${VERSION}`);
  if (!r.ok || !r.body) throw new Error(`Could not load ${name} (${r.status})`);
  const data = await (small ? new Response(r.body.pipeThrough(new DecompressionStream("gzip"))) : r).arrayBuffer();
  return new GLTFLoader().parseAsync(data, "");
}

export type Models = [tunnel: GLTF, set: GLTF];
export const loadModels = (): Promise<Models> => Promise.all([model("tunnel"), model("set")]);

export async function loadMaps(mirror: THREE.Texture): Promise<Maps> {
  const [floor, curb, paint, wood, wallN, wallS, floorL, tableFloor, tableWall] = await Promise.all([
    map("floor", true), map("curb", true), map("paint", true), map("wood", true),
    map("wallN", false), map("wallS", false), map("floorL", false), map("tableFloor", false), map("tableWall", false),
  ]);
  return { floor, curb, paint, wood, wallN, wallS, floorL, tableFloor, tableWall, mirror };
}

export interface World {
  scene: THREE.Scene;
  /** Reflection-only copies, drawn into the mirror texture. */
  mirror: THREE.Scene;
  follow: (x: number) => void;
  /** Pads and pens, and their reflection: put away once today's note is up. */
  props: THREE.Object3D[];
}

const MODULES = Math.round(DIMS.length / DIMS.module);

export async function buildWorld(maps: Maps, models: Promise<Models>): Promise<World> {
  const [tunnel, set] = await models;
  const part = (g: { scene: THREE.Group }, n: string): THREE.Mesh => {
    const o = g.scene.getObjectByName(n);
    if (!(o instanceof THREE.Mesh)) throw new Error(`Missing model: ${n}`);
    return o;
  };
  const scene = new THREE.Scene(), mirror = new THREE.Scene();
  const { length, width, wallTop, curb } = DIMS;

  const plane = (w: number, h: number, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 100, 1), m); scene.add(o); return o; };
  const tiles = tileMaterial(maps, true);
  // Sits a hair back, so shadows and paper win at any distance.
  tiles.polygonOffset = true; tiles.polygonOffsetFactor = 2; tiles.polygonOffsetUnits = 8;
  const n = plane(length, wallTop - curb, tiles); n.position.y = (wallTop + curb) / 2;
  const s = plane(length, wallTop - curb, tileMaterial(maps, false)); s.position.set(0, (wallTop + curb) / 2, width); s.rotation.y = Math.PI;
  const f = plane(length, width, floorMaterial(maps)); f.rotation.x = -Math.PI / 2; f.position.z = width / 2;
  for (const e of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(width, 3), basic(vec3(0.10, 0.094, 0.082)));
    c.position.set(e * length / 2, 1.5, width / 2); c.rotation.y = -e * Math.PI / 2; scene.add(c);
  }

  const cream: [number, number, number] = [0.80, 0.77, 0.67];
  const steel = paintMaterial(maps, cream, { rough: 0.36, gain: 1.75 });
  const mats: Record<string, THREE.Material> = {
    curb: curbMaterial(maps), beams: steel, rivets: steel, slab: steel,
    raceway: paintMaterial(maps, [0.05, 0.05, 0.05], { rough: 0.45, wear: 0.4 }), housing: paintMaterial(maps, [0.62, 0.6, 0.55], { wear: 0.2 }),
    lens: lensMaterial(), conduit: paintMaterial(maps, [0.56, 0.54, 0.48], { rough: 0.32, gain: 1.6 }), flex: metalMaterial("steel"),
    mainpipe: paintMaterial(maps, [0.045, 0.045, 0.048], { rough: 0.3, wear: 0.5 }),
  };
  // Structure runs the whole tunnel; small hardware only near the visitor.
  const near: THREE.InstancedMesh[] = [], NEAR = 9, M = new THREE.Matrix4();
  for (const [name, mat] of Object.entries(mats)) {
    const small = name === "rivets" || name === "flex" || name === "conduit";
    const o = new THREE.InstancedMesh(part(tunnel, name).geometry, mat, small ? NEAR : MODULES);
    o.frustumCulled = false; o.name = name;
    if (small) near.push(o);
    else for (let i = 0; i < MODULES; i++) o.setMatrixAt(i, M.makeTranslation(-length / 2 + i * DIMS.module, 0, 0));
    scene.add(o);
  }
  let at = Number.NaN;
  const follow = (x: number): void => {
    const k = Math.min(MODULES - NEAR, Math.max(0, Math.floor((x + length / 2) / DIMS.module) - (NEAR >> 1)));
    if (k === at) return;
    at = k;
    for (const o of near) { for (let i = 0; i < NEAR; i++) o.setMatrixAt(i, M.makeTranslation(-length / 2 + (k + i) * DIMS.module, 0, 0)); o.instanceMatrix.needsUpdate = true; }
  };
  follow(0);

  // Doors, grilles and posters.
  const enamel = paintMaterial(maps, [0.66, 0.64, 0.54], { rough: 0.3, wear: 0.7 }), black = plainMaterial([0.02, 0.02, 0.021], 0.3), metal = metalMaterial("steel");
  const put = (name: string, m: THREE.Material, where: THREE.Matrix4[]): void => {
    if (!where.length) return;
    const o = new THREE.InstancedMesh(part(set, name).geometry, m, where.length);
    where.forEach((w, i) => o.setMatrixAt(i, w)); o.frustumCulled = false; scene.add(o);
  };
  const doors = FIXTURES.filter((q) => q.kind === "door").map((q) => new THREE.Matrix4().makeTranslation(q.x + 0.06, 0, 0));
  const grilles = FIXTURES.filter((q) => q.kind === "grille").map((q) => new THREE.Matrix4().makeTranslation(q.x, q.y, 0));
  put("door", enamel, doors); put("doorknob", metal, doors); put("grille", enamel, grilles); put("mesh", black, grilles);
  const posters: THREE.Matrix4[][] = PRINTS.map(() => []);
  const count = Math.floor(length / POSTER_PITCH / 2) - 1;
  const gap = seeded(46);
  // Cases come in runs, with bare tile between them.
  for (let i = -count; i < count; i++) if (gap() > 0.24 || Math.abs(i) < 3) posters[(((i * 5) % PRINTS.length) + PRINTS.length + (i < 0 ? 3 : 0)) % PRINTS.length].push(new THREE.Matrix4().makeRotationY(Math.PI).setPosition((i + 0.5) * POSTER_PITCH + 0.381, 0.86, width));
  put("frame", black, posters.flat());
  PRINTS.forEach((p, i) => put("sheet", printMaterial(printTexture(p), 0.045, [0, 0], [0.762, 1.168]), posters[i]));

  // The table, and its reflection.
  const alu = metalMaterial("alu"), wood = woodMaterial(maps), seat = plainMaterial([0.062, 0.012, 0.014], 0.4, 0.05);
  const furniture: Record<string, THREE.Material> = {
    tabletop: alu, tableframe: alu, tableblack: black, chairwood: wood, chairwood2: wood, chairseat: seat, chairseat2: seat, chairmetal: metal, chairmetal2: metal,
    signframe: black, signpaper: printMaterial(signTexture(), 0.04, [-0.079, 0.016], [0.158, 0.208]),
  };
  const group = new THREE.Group(); group.name = "table";
  for (const [name, m] of Object.entries(furniture)) { const o = part(set, name); o.material = m; o.removeFromParent(); group.add(o); }
  group.add(tableProps());
  scene.add(group);
  const twin = group.clone(); twin.scale.z = -1; mirror.add(twin);
  const props = [group, twin].flatMap((g) => g.getObjectByName("props") ?? []);
  return { scene, mirror, follow, props };
}
