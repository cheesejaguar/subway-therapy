import * as THREE from "three/webgpu";
import { clamp, float, frontFacing, max, mix, mx_noise_float, normalWorld, positionGeometry, positionWorld, pow, select, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import type { NoteColor } from "@/lib/types";
import { NOTE_SIZE } from "../dims";
import { tunnelIrradiance } from "../materials/light";
import type { N } from "../tsl";
import type { Draft } from "./draft";
import { PAPER } from "./papers";
import { Pixels } from "./pixels";

/** Where the held note should be, relative to the eye. */
export interface Pose { p: THREE.Vector3; q: THREE.Quaternion; curl: number }

/** The one note in your hand: written on, carried, and pressed to the wall. */
export class Sheet {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  /** Dims the tunnel while you write. */
  readonly veil: THREE.Mesh;
  private readonly pixels: Pixels;
  private readonly colour = uniform(new THREE.Vector3(1, 1, 1));
  private readonly curl = uniform(0); private readonly dim = uniform(0);
  private readonly now: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), curl: 0 };
  want: Pose | null = null;
  /** Set when the note is on the wall and should stay put while the eye moves. */
  fixed: Pose | null = null;
  veiled = false;

  constructor(readonly size = 768) {
    this.pixels = new Pixels(size, size, 4);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), q: N = positionGeometry;
    const t: N = max(float(0.5).sub(q.y.div(NOTE_SIZE)).sub(0.2), 0).div(0.8);
    m.positionNode = vec3(q.x, q.y, (this.curl as N).mul(pow(t, 2.1)));
    const n: N = (normalWorld as N).mul(select(frontFacing, float(1), float(-1)));
    const ink: N = texture(this.pixels.texture, vec2((uv() as N).x, float(1).sub((uv() as N).y))), paper: N = (this.colour as N).mul(mx_noise_float(vec3((uv() as N).mul(90), 1)).mul(0.03).add(1));
    // Never darker than you could comfortably write on.
    const light: N = clamp(tunnelIrradiance(positionWorld, n), vec3(0.42, 0.412, 0.395), vec3(0.5, 0.49, 0.47));
    m.colorNode = (vec4 as N)((mix as N)(paper, ink.rgb, ink.a.mul(0.95)).mul(light).mul(t.mul(0.07).add(1)).mul(select(frontFacing, float(1), float(0.55))), 1);
    m.toneMapped = false; m.fog = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(NOTE_SIZE, NOTE_SIZE, 1, 14), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    const v = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); v.colorNode = vec4(0.01, 0.01, 0.012, (this.dim as N)); v.toneMapped = false;
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), v); this.veil.position.z = -0.32; this.veil.renderOrder = 5; this.veil.frustumCulled = false; this.veil.visible = false;
    this.group.add(this.mesh, this.veil); this.group.visible = false;
  }

  draw(d: Draft): void {
    const k = PAPER[d.color as NoteColor]; (this.colour as unknown as { value: THREE.Vector3 }).value.set(k[0], k[1], k[2]);
    d.paint(this.pixels.pen, this.size); this.pixels.put(0, 0);
  }

  /** Adds just the end of the line being drawn. */
  extend(d: Draft): void { const r = d.paintTail(this.pixels.pen, this.size); if (r) this.pixels.put(0, 0, r); }
  begin(r: THREE.WebGPURenderer): void { this.pixels.begin(r); }
  dispose(): void { this.pixels.dispose(); }

  /** Shows a note that is already on the wall, large and sharp. */
  show(color: NoteColor, tone: number, paint: (c: CanvasRenderingContext2D, size: number) => void): void {
    const k = PAPER[color]; (this.colour as unknown as { value: THREE.Vector3 }).value.set(k[0] * tone, k[1] * tone, k[2] * tone);
    const c = this.pixels.pen; c.clearRect(0, 0, this.size, this.size); paint(c, this.size); this.pixels.put(0, 0);
  }

  /** Appears at a place in the world, ready to be drawn towards the hand. */
  appear(eye: THREE.Camera, at: THREE.Vector3, facing: THREE.Quaternion, curl = 0): void {
    const inv = eye.quaternion.clone().invert();
    this.now.p.copy(at).sub(eye.position).applyQuaternion(inv); this.now.q.copy(inv).multiply(facing); this.now.curl = curl; this.group.visible = true;
  }
  hide(): void { this.group.visible = false; this.want = this.fixed = null; this.veiled = false; }
  get shown(): boolean { return this.group.visible; }
  /** How far it still has to travel, in metres. */
  get left(): number { return this.want ? this.now.p.distanceTo(this.want.p) : 0; }

  update(dt: number, eye: THREE.Camera, brisk = 9): void {
    const d = this.dim as unknown as { value: number }; d.value += ((this.veiled ? 0.62 : 0) - d.value) * (1 - Math.exp(-dt * 7)); this.veil.visible = d.value > 0.01;
    if (!this.group.visible) return;
    if (this.fixed) {
      this.group.position.copy(eye.position); this.group.quaternion.copy(eye.quaternion);
      const inv = eye.quaternion.clone().invert(); this.now.p.copy(this.fixed.p).sub(eye.position).applyQuaternion(inv); this.now.q.copy(inv).multiply(this.fixed.q);
      this.now.curl += (this.fixed.curl - this.now.curl) * (1 - Math.exp(-dt * 6));
    } else if (this.want) { const k = 1 - Math.exp(-dt * brisk); this.now.p.lerp(this.want.p, k); this.now.q.slerp(this.want.q, k); this.now.curl += (this.want.curl - this.now.curl) * k; }
    this.group.position.copy(eye.position); this.group.quaternion.copy(eye.quaternion);
    this.mesh.position.copy(this.now.p); this.mesh.quaternion.copy(this.now.q); (this.curl as unknown as { value: number }).value = this.now.curl;
    this.group.updateMatrixWorld(true);
  }

  /** Where a ray from the eye meets the paper, 0 to 1 from the top left, or null if it misses. */
  touch(ray: THREE.Raycaster, slack = 0): { x: number; y: number } | null {
    const inv = this.mesh.matrixWorld.clone().invert(), o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv);
    if (Math.abs(d.z) < 1e-6) return null;
    const t = -o.z / d.z; if (t < 0) return null;
    const x = (o.x + d.x * t) / NOTE_SIZE + 0.5, y = 0.5 - (o.y + d.y * t) / NOTE_SIZE;
    return x > -slack && x < 1 + slack && y > -slack && y < 1 + slack ? { x, y } : null;
  }
}
