import { DIMS } from "../dims";

/** Speed of sound, metres a second. */
const C = 343;

/** Makes a recording repeat without a seam by folding its end over its beginning. */
export function seamless(data: Float32Array, fade: number): Float32Array {
  const f = Math.min(fade, data.length >> 1), n = data.length - f, out = data.slice(0, n);
  for (let i = 0; i < f; i++) { const k = (i / f) * (Math.PI / 2); out[i] = data[i] * Math.sin(k) + data[n + i] * Math.cos(k); }
  return out;
}

/**
 * How the tunnel answers a sound: a flutter between its hard walls and between
 * floor and beams, then a long tail that loses its brightness first.
 */
export function echo(rate: number, seconds: number, random: () => number): Float32Array {
  const out = new Float32Array(Math.floor(rate * seconds));
  let dull = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, open = Math.exp(-t * 2.4), bright = 0.16 + 0.7 * Math.exp(-t * 5);
    dull += (random() * 2 - 1 - dull) * bright;
    out[i] = dull * open * Math.min(1, t / 0.03) * 0.5;
  }
  for (const [gap, strength] of [[DIMS.width, 0.5], [DIMS.beamBottom, 0.34]]) {
    for (let k = 1; k < 9; k++) { const at = Math.round(((2 * gap * k) / C) * rate); if (at < out.length) out[at] += strength * 0.62 ** k * (k % 2 ? 1 : -1); }
  }
  return out;
}

/** Picks a step that isn't the one just heard. */
export function another(last: number, count: number, random: () => number): number {
  const k = Math.floor(random() * (count - 1)); return k >= last ? k + 1 : k;
}
