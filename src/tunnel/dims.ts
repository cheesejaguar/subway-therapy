import json from "./dims.json";
import { WALL_CONFIG } from "@/lib/types";

export const DIMS = json;

const INCH = 0.0254;
const { pixelsPerInch, wallWidth } = WALL_CONFIG;

/** Metres per stored wall unit: the database keeps notes at 50 units per inch. */
export const UNIT = INCH / pixelsPerInch;
export const NOTE_SIZE = WALL_CONFIG.noteWidth * UNIT;

/** Stored top-left corner of a note to the centre of the paper in the tunnel. */
export function wallToWorld(x: number, y: number): { x: number; y: number } {
  return {
    x: (x - wallWidth / 2) * UNIT + NOTE_SIZE / 2,
    y: DIMS.wallTop - y * UNIT - NOTE_SIZE / 2,
  };
}

/** Centre of the paper in the tunnel back to the stored top-left corner. */
export function worldToWall(x: number, y: number): { x: number; y: number } {
  return {
    x: (x - NOTE_SIZE / 2) / UNIT + wallWidth / 2,
    y: (DIMS.wallTop - y - NOTE_SIZE / 2) / UNIT,
  };
}
