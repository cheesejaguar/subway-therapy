import * as THREE from "three/webgpu";
import { smoothstep, uniform, uv, vec3, vec4 } from "three/tsl";
import type { Engine } from "./engine";
import { Player } from "./player";
import type { N } from "./tsl";
import { planTrip, trace, type Hit } from "./walk";

/** Joins the scene to the visitor: what a tap means, and what it does. */
export class Experience {
  readonly player: Player;
  /** Called once the visitor has moved, so the hint can go. */
  onMoved: (() => void) | null = null;
  private readonly ring: THREE.Mesh;
  private readonly glow = uniform(0);

  constructor(readonly engine: Engine) {
    const d: N = (uv() as N).sub(0.5).length().mul(2);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.colorNode = (vec4 as N)(vec3(1.5, 1.45, 1.3), smoothstep(0.62, 0.72, d).mul(smoothstep(0.96, 0.86, d)).mul(this.glow as N));
    m.toneMapped = false;
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), m);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.006; this.ring.renderOrder = 3; this.ring.visible = false;
    engine.world.scene.add(this.ring);

    this.player = new Player(engine.camera, engine.canvas);
    this.player.onTap = (x, y) => this.tap(x, y);
    const start = engine.camera.position.clone();
    engine.onFrame = (dt) => {
      this.player.update(dt);
      const g = this.glow as unknown as { value: number };
      g.value *= Math.exp(-dt * (this.player.travelling ? 0.8 : 5)); this.ring.visible = g.value > 0.02;
      if (this.onMoved && start.distanceTo(engine.camera.position) > 0.8) { this.onMoved(); this.onMoved = null; }
    };
  }

  /** What is under a point on the screen. */
  under(x: number, y: number): Hit | null {
    const b = this.engine.canvas.getBoundingClientRect(), c = this.engine.camera;
    c.updateMatrixWorld();
    const v = new THREE.Vector3(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2, 0.5).unproject(c).sub(c.position).normalize();
    return trace({ ox: c.position.x, oy: c.position.y, oz: c.position.z, dx: v.x, dy: v.y, dz: v.z });
  }

  private tap(x: number, y: number): void {
    const hit = this.under(x, y), trip = hit && planTrip(this.engine.camera.position, hit);
    if (!trip) return;
    this.player.go(trip);
    const end = trip.stops[trip.stops.length - 1];
    this.ring.position.x = end.x; this.ring.position.z = end.z; (this.glow as unknown as { value: number }).value = 0.75;
  }

  dispose(): void { this.player.dispose(); this.engine.dispose(); }
}
