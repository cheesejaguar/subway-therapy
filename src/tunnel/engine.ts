import * as THREE from "three/webgpu";
import { Fn, clamp, dot, float, hash, mix, pass, renderOutput, screenCoordinate, screenUV, smoothstep, uniform, vec3, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { smaa } from "three/addons/tsl/display/SMAANode.js";
import { flicker, time } from "./materials/light";
import { Papers } from "./notes/papers";
import { buildWorld, loadMaps, loadModels, type World } from "./world/build";
import { fieldOfView } from "./walk";
import type { N } from "./tsl";

export type Quality = "high" | "medium" | "low";
export interface Pose { at: [number, number, number]; look: [number, number, number]; fov: number; up?: [number, number, number] }

/** Named views for screenshots. `photo` is the camera solved from the 2016 photograph. */
export const POSES: Record<string, Pose> = {
  photo: { at: [5.37, 1.45, 0.526], look: [4.37232, 1.38474, 0.50643], fov: 21.06, up: [-0.06508, 0.99783, -0.0098] },
  arrive: { at: [3.6, 1.6, 2.0], look: [-1.2, 1.02, 0.35], fov: 52 },
  hall: { at: [7.4, 1.58, 1.25], look: [0.4, 1.36, 1.5], fov: 60 },
  table: { at: [0.95, 1.34, 1.35], look: [0.02, 0.72, 0.36], fov: 40 },
  wall: { at: [2.6, 1.55, 0.85], look: [2.05, 1.5, 0], fov: 42 },
  close: { at: [1.62, 1.5, 0.34], look: [1.5, 1.47, 0], fov: 40 },
  up: { at: [1.8, 1.5, 1.2], look: [-2.2, 2.45, 1.9], fov: 55 },
};

export class Engine {
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.05, 340);
  readonly renderer: THREE.WebGPURenderer;
  readonly exposure = uniform(0.95);
  readonly focus = uniform(0);
  papers!: Papers;
  world!: World;
  private pipeline!: THREE.RenderPipeline;
  private scenePass!: ReturnType<typeof pass>;
  private readonly mirrorTarget: THREE.RenderTarget;
  private running = false;
  private clock = 0;
  private last = 0;
  onFrame: ((dt: number, now: number) => void) | null = null;
  /** The browser took the graphics away, usually to save memory. */
  onLost: (() => void) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly quality: Quality, forceWebGL = false) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.onDeviceLost = () => { if (this.running) { this.running = false; this.onLost?.(); } };
    this.mirrorTarget = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === "high" ? 4 : 0 });
  }

  async init(coarse: THREE.Texture, sharp: THREE.Texture): Promise<void> {
    const models = loadModels(), ready = this.renderer.init();
    const maps = await loadMaps(this.mirrorTarget.texture);
    this.world = await buildWorld(maps, models); await ready;
    this.papers = new Papers(2048, coarse, sharp, maps.wallN);
    this.world.scene.add(this.papers.shadow, this.papers.mesh);
    this.world.mirror.add(this.papers.mirror);

    const scene = this.scenePass = pass(this.world.scene, this.camera, { samples: this.quality === "low" ? 0 : 4 });
    const colour: N = scene.getTextureNode("output");
    const glow: N = bloom(colour, 0.03, 0.35, 2.5);
    const out = Fn(() => {
      const lit: N = (this.quality === "low" ? colour.rgb : colour.rgb.add(glow.rgb)).mul(this.exposure).toVar();
      // A photographic curve: soft shoulder for the lamps, a real black, and lamps that bleach to white.
      const lum: N = dot(lit, vec3(0.2126, 0.7152, 0.0722));
      lit.assign((mix as N)(lit, vec3(lum), smoothstep(1.2, 7, lum).mul(0.75)));
      const x = lit.mul(0.92);
      const film: N = (clamp as N)(x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)), 0, 1).toVar() as N;
      const v = (screenUV as N).sub(0.5);
      film.mulAssign(float(1).sub(dot(v, v).mul(0.42)));
      return vec4((clamp as N)(film, 0, 1), 1);
    });
    this.pipeline = new THREE.RenderPipeline(this.renderer);
    // Tone-mapped first, then smoothed: hard lamp edges can't be antialiased in raw light.
    const flat: N = renderOutput(out() as N, THREE.NoToneMapping, THREE.SRGBColorSpace);
    const clean: N = this.quality === "low" ? fxaa(flat) : smaa(flat);
    const grain: N = hash((screenCoordinate as N).x.add((screenCoordinate as N).y.mul(4096)).add((time as N).mul(24).floor().mul(7919))).sub(0.5);
    this.pipeline.outputNode = vec4(clean.rgb.add(grain.mul(0.022)), 1);
    this.pipeline.outputColorTransform = false;
    this.resize();
  }

  /**
   * Changing a canvas's size wipes it. Doing that between frames shows a black
   * one, so the change waits and happens right before the next frame is drawn.
   */
  resizeSoon(): void { this.stale = true; }
  private stale = false;
  private shape = "";

  resize(w = this.canvas.clientWidth, h = this.canvas.clientHeight, ratio?: number): void {
    const cap = { high: 2, medium: 1.5, low: 1 }[this.quality];
    this.renderer.setPixelRatio(ratio ?? Math.min(window.devicePixelRatio, cap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    if (ratio === undefined) this.camera.fov = fieldOfView(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    const d = this.renderer.getDrawingBufferSize(new THREE.Vector2()), k = this.quality === "high" ? 0.75 : 0.5;
    this.mirrorTarget.setSize(Math.max(4, Math.round(d.x * k)), Math.max(4, Math.round(d.y * k)));
  }

  /** Compiles every shader at once and off the main thread, so the page stays alive meanwhile. */
  async prepare(progress: (part: number) => void): Promise<void> {
    const r = this.renderer;
    r.setRenderTarget(this.mirrorTarget); const mirror = r.compileAsync(this.world.mirror, this.camera); r.setRenderTarget(null); await mirror; progress(0.35);
    await this.scenePass.compileAsync(r); progress(1);
  }

  pose(p: Pose): void {
    this.camera.position.set(...p.at); this.camera.up.set(...(p.up ?? [0, 1, 0])); this.camera.lookAt(...p.look);
    this.camera.fov = p.fov; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
  }

  /** Draws one frame at a fixed moment, so screenshots repeat exactly. */
  draw(now: number): void {
    (time as unknown as { value: number }).value = now;
    const f = Math.sin(now * 31) * Math.sin(now * 2.3 + 1) * Math.sin(now * 0.37);
    (flicker as unknown as { value: number }).value = f > 0.55 ? 0.35 : 1;
    this.world.follow(this.camera.position.x);
    const r = this.renderer;
    r.setRenderTarget(this.mirrorTarget); r.setClearColor(0x000000, 0); r.clear(); r.render(this.world.mirror, this.camera);
    r.setRenderTarget(null);
    this.pipeline.render();
  }

  start(): void {
    this.running = true; this.last = performance.now();
    this.renderer.setAnimationLoop(() => {
      if (!this.running) return;
      const t = performance.now(), dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t; this.clock += dt;
      if (this.stale) { this.stale = false; const now = `${this.canvas.clientWidth}x${this.canvas.clientHeight}@${window.devicePixelRatio}`; if (now !== this.shape) { this.shape = now; this.resize(); } }
      this.onFrame?.(dt, this.clock); this.draw(this.clock);
    });
  }

  stop(): void { this.running = false; this.renderer.setAnimationLoop(null); }
  dispose(): void { this.stop(); this.mirrorTarget.dispose(); this.renderer.dispose(); }
}
