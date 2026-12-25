import type { NoteColor } from "@/lib/types";

/** One note on the wall: centre in metres, turn in radians, how far the free edge lifts. */
export interface Paper { x: number; y: number; z?: number; rot: number; lift: number; seed: number; color: NoteColor; cell: number }

/** The handwriting atlas is this many notes across and down. */
export const CELLS = 24;
