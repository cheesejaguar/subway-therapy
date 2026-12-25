import { seeded } from "../random";

export const DOODLES = ["heart", "smile", "star", "sun", "flower", "train", "cat", "house"] as const;
export type Doodle = (typeof DOODLES)[number];

type P = [number, number];
const ring = (x: number, y: number, r: number, n = 18, a0 = 0, a1 = Math.PI * 2, ry = r): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });

const SHAPES: Record<Doodle, P[][]> = {
  heart: [Array.from({ length: 31 }, (_, i) => { const t = (i / 30) * Math.PI * 2; return [0.5 + 0.0185 * 16 * Math.sin(t) ** 3, 0.47 - 0.0185 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; })],
  smile: [ring(0.5, 0.5, 0.3), ring(0.5, 0.52, 0.17, 10, 0.35, Math.PI - 0.35), ring(0.4, 0.42, 0.018, 6), ring(0.6, 0.42, 0.018, 6)],
  star: [Array.from({ length: 6 }, (_, i): P => { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return [0.5 + Math.cos(a) * 0.32, 0.52 + Math.sin(a) * 0.32]; })],
  sun: [ring(0.5, 0.5, 0.15), ...Array.from({ length: 9 }, (_, i): P[] => { const a = (i / 9) * Math.PI * 2; return [[0.5 + Math.cos(a) * 0.21, 0.5 + Math.sin(a) * 0.21], [0.5 + Math.cos(a) * 0.33, 0.5 + Math.sin(a) * 0.33]]; })],
  flower: [ring(0.5, 0.36, 0.055, 10), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return ring(0.5 + Math.cos(a) * 0.12, 0.36 + Math.sin(a) * 0.12, 0.066, 10); }), [[0.5, 0.54], [0.49, 0.7], [0.5, 0.88]], [[0.5, 0.74], [0.6, 0.66], [0.64, 0.68], [0.5, 0.78]]],
  train: [[[0.26, 0.76], [0.26, 0.28], [0.34, 0.2], [0.66, 0.2], [0.74, 0.28], [0.74, 0.76], [0.26, 0.76]], [[0.33, 0.3], [0.67, 0.3], [0.67, 0.5], [0.33, 0.5], [0.33, 0.3]], ring(0.36, 0.64, 0.035, 9), ring(0.64, 0.64, 0.035, 9), [[0.34, 0.77], [0.24, 0.88]], [[0.66, 0.77], [0.76, 0.88]]],
  cat: [ring(0.5, 0.54, 0.25, 20, 0, Math.PI * 2, 0.22), [[0.31, 0.4], [0.29, 0.2], [0.44, 0.33]], [[0.69, 0.4], [0.71, 0.2], [0.56, 0.33]], ring(0.41, 0.5, 0.016, 6), ring(0.59, 0.5, 0.016, 6), [[0.45, 0.6], [0.5, 0.63], [0.55, 0.6]], [[0.36, 0.57], [0.16, 0.53]], [[0.36, 0.6], [0.16, 0.62]], [[0.64, 0.57], [0.84, 0.53]], [[0.64, 0.6], [0.84, 0.62]]],
  house: [[[0.24, 0.48], [0.5, 0.22], [0.76, 0.48]], [[0.3, 0.44], [0.3, 0.8], [0.7, 0.8], [0.7, 0.44]], [[0.45, 0.8], [0.45, 0.6], [0.56, 0.6], [0.56, 0.8]], [[0.62, 0.32], [0.62, 0.22], [0.67, 0.22], [0.67, 0.37]]],
};

/** Quick pen drawings, a little different every time. */
export function doodle(c: CanvasRenderingContext2D, what: Doodle, x: number, y: number, size: number, seed: number, ink: string): void {
  const r = seeded(seed), k = 0.78 + r() * 0.3, turn = (r() - 0.5) * 0.24, wob = 0.007 + r() * 0.006, ph = r() * 9;
  c.save(); c.translate(x + size / 2, y + size / 2); c.rotate(turn); c.scale(k, k); c.strokeStyle = ink; c.lineCap = c.lineJoin = "round"; c.lineWidth = size * (0.012 + r() * 0.012);
  for (const line of SHAPES[what]) {
    c.beginPath();
    line.forEach(([u, v], i) => { const px = (u - 0.5 + Math.sin(i * 1.3 + ph) * wob) * size, py = (v - 0.5 + Math.cos(i * 1.7 + ph) * wob) * size; if (i) c.lineTo(px, py); else c.moveTo(px, py); });
    c.stroke();
  }
  c.restore();
}
