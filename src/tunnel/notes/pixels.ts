import * as THREE from "three/webgpu";

type Ctx = CanvasRenderingContext2D;
export interface Rect { x: number; y: number; w: number; h: number }

const surface = (n: number): Ctx => { const el = document.createElement("canvas"); el.width = el.height = n; return el.getContext("2d", { willReadFrequently: true })!; };

/**
 * A texture that is changed in small pieces. Handing the graphics chip a whole
 * canvas makes Safari drop the frame it is drawing, which shows as a black
 * flash, so nothing here ever sends more than the squares that changed.
 */
export class Pixels {
  readonly texture: THREE.DataTexture;
  private readonly scratch: Ctx[] = [];
  private renderer: THREE.WebGPURenderer | null = null;

  /** `piece` is the largest square changed at once; each level halves it. */
  constructor(readonly size: number, readonly piece: number, readonly levels: number) {
    this.texture = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.mipmaps = Array.from({ length: levels }, (_, l) => ({ data: l ? new Uint8Array((size >> l) ** 2 * 4) : (this.texture.image.data as Uint8Array), width: size >> l, height: size >> l }));
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.magFilter = THREE.LinearFilter; this.texture.minFilter = levels > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    this.texture.generateMipmaps = false; this.texture.anisotropy = 8; this.texture.needsUpdate = true;
    for (let l = 0; l < levels; l++) this.scratch.push(surface(piece >> l));
  }

  /** The canvas to draw a piece on before `put`. */
  get pen(): Ctx { return this.scratch[0]; }

  /** Sends everything drawn so far in one go. Only for loading, before anything is on screen. */
  begin(renderer: THREE.WebGPURenderer): void { renderer.initTexture(this.texture); this.renderer = renderer; }

  /** Copies what is on the pen's canvas to (x, y). `only` limits it to one changed part, at full size only. */
  put(x: number, y: number, only?: Rect): void {
    if (only) { const { w, h } = only; if (w > 0 && h > 0) this.send(0, x + only.x, y + only.y, w, h, this.pen.getImageData(only.x, only.y, w, h).data); return; }
    for (let l = 0; l < this.levels; l++) {
      const n = this.piece >> l, c = this.scratch[l];
      if (l) { c.clearRect(0, 0, n, n); c.imageSmoothingQuality = "high"; c.drawImage(this.scratch[l - 1].canvas, 0, 0, n, n); }
      this.send(l, x >> l, y >> l, n, n, c.getImageData(0, 0, n, n).data);
    }
  }

  private send(level: number, x: number, y: number, w: number, h: number, data: Uint8ClampedArray): void {
    const r = this.renderer;
    if (!r) {
      const to = this.texture.mipmaps[level] as { data: Uint8Array; width: number };
      for (let j = 0; j < h; j++) to.data.set(data.subarray(j * w * 4, (j + 1) * w * 4), ((y + j) * to.width + x) * 4);
      return;
    }
    const backend = r.backend as unknown as { device?: GPUQueueHost; get(t: THREE.Texture): { texture?: unknown } };
    if (backend.device) {
      const texture = backend.get(this.texture).texture;
      if (texture) backend.device.queue.writeTexture({ texture, mipLevel: level, origin: { x, y } }, data, { bytesPerRow: w * 4 }, { width: w, height: h });
      return;
    }
    const s = new THREE.DataTexture(new Uint8Array(data), w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    s.colorSpace = THREE.SRGBColorSpace; s.needsUpdate = true;
    r.copyTextureToTexture(s, this.texture, null, new THREE.Vector2(x, y), 0, level); s.dispose();
  }

  dispose(): void { this.texture.dispose(); }
}

interface GPUQueueHost { queue: { writeTexture(to: object, data: Uint8ClampedArray, layout: object, size: object): void } }
