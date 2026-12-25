/**
 * Drawings are stored with their paper colour baked in. Lifting the ink off it
 * lets old and new drawings sit on the same lit paper.
 */
export function liftInk(d: Uint8ClampedArray, paper: string): void {
  const b = [1, 3, 5].map((i) => parseInt(paper.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    const away = Math.hypot(d[i] - b[0], d[i + 1] - b[1], d[i + 2] - b[2]), a = Math.min(1, Math.max(0, (away - 10) / 120));
    if (a > 0) for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (d[i + k] - b[k] * (1 - a)) / a));
    d[i + 3] = Math.round(a * d[i + 3]);
  }
}
