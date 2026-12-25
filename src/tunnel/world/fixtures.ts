/** Doors and grilles on the notes wall: lower left corner and size, in metres. */
export interface Fixture { kind: "door" | "grille"; x: number; y: number; w: number; h: number }
export const FIXTURES: Fixture[] = [];
for (const s of [-1, 1]) {
  for (let i = 0; i < 9; i++) {
    const x = s * (9.6 + i * 16.4) + (i % 2) * 1.7;
    FIXTURES.push({ kind: "grille", x, y: 1.46, w: 0.62, h: 0.72 });
    if (i % 2 === 0) FIXTURES.push({ kind: "door", x: x + s * 5.3, y: 0, w: 1.04, h: 2.1 });
  }
}

/** Whether paper centred at (x, y) would touch a door or grille. */
export function onFixture(x: number, y: number, margin = 0.06): boolean {
  return FIXTURES.some((f) => x > f.x - margin && x < f.x + f.w + margin && y > f.y - margin && y < f.y + f.h + margin);
}
