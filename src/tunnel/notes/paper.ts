import type { NoteColor } from "@/lib/types";

/** One note on the wall: centre in metres, turn in radians, how far the free edge lifts. */
export interface Paper { x: number; y: number; z?: number; rot: number; lift: number; seed: number; color: NoteColor; cell: number;
  /** Place in the sharp atlas while the visitor is close, else -1. */
  sharp?: number }

/** The sharp atlas, for the notes right in front of you. */
export const SHARP = 10;
/** The handwriting atlas is this many notes across and down. */
export const CELLS = 40;
