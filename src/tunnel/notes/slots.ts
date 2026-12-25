/**
 * Decides which notes have their writing in a sheet of limited size, and in
 * what order the missing ones are drawn. Knows nothing about drawing.
 */
export class Slots<T extends { id: string }> {
  private readonly held: (string | null)[];
  private readonly at = new Map<string, number>();
  private readonly done = new Set<string>();
  private queue: T[] = [];

  constructor(readonly size: number) { this.held = Array(size).fill(null); }

  /** Asks for these, nearest first. Returns true if any note lost its place. */
  want(list: T[]): boolean {
    const keep = list.slice(0, this.size), ids = new Set(keep.map((n) => n.id)); let lost = false;
    this.held.forEach((id, i) => { if (id && !ids.has(id)) { this.held[i] = null; this.at.delete(id); if (this.done.delete(id)) lost = true; } });
    let open = 0;
    for (const n of keep) if (!this.at.has(n.id)) { while (this.held[open]) open++; this.held[open] = n.id; this.at.set(n.id, open); }
    this.queue = keep.filter((n) => !this.done.has(n.id));
    return lost;
  }

  /** The next note to draw and where, or null when everything asked for is there. */
  next(): { note: T; slot: number } | null {
    const note = this.queue.shift(); if (!note) return null;
    const slot = this.at.get(note.id)!; this.done.add(note.id); return { note, slot };
  }

  /** Draws a note again, for example once its picture has arrived. */
  again(note: T): void { if (this.done.delete(note.id)) this.queue.unshift(note); }

  /** Where a note's writing is, or -1 if it isn't drawn. */
  find(id: string): number { return this.done.has(id) ? this.at.get(id)! : -1; }
  get waiting(): number { return this.queue.length; }
}
