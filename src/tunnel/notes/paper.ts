import type { NoteColor } from "@/lib/types";

/** One note on the wall: centre in metres, turn in radians, how far the free edge lifts. */
export interface Paper { x: number; y: number; z?: number; rot: number; lift: number; seed: number; color: NoteColor;
  /** Place in the coarse sheet, or -1 while its writing isn't drawn. */
  cell: number;
  /** Place in the sharp sheet while the visitor is close, else -1. */
  sharp?: number }

/** Each sheet of writing is this many notes across and down. */
export const COARSE = 32;
export const SHARP = 8;
export const SHEET = 2048;
