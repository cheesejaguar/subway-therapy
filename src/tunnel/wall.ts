import type { NoteColor, PendingNoteDraft, PublicStickyNote } from "@/lib/types";
import { WALL_CONFIG } from "@/lib/types";
import { mergeNotesIntoCache, pruneCacheAround, tileRangeForBounds, tileToBounds } from "@/lib/noteCache";
import { sampleNotes } from "@/data/demoNotes";
import { UNIT, wallToWorld, worldToWall } from "./dims";
import { arrange } from "./notes/arrange";
import { handSeed } from "./notes/draft";
import type { Paper } from "./notes/paper";
import type { Doodle } from "./notes/doodles";
import { hashId, seeded } from "./random";

/** One note as the tunnel knows it. */
export interface Pinned extends Paper {
  id: string;
  text?: string;
  image?: string;
  doodle?: Doodle;
  /** Picks the handwriting. */
  hand: number;
  /** Written for the demonstration, not by a visitor. */
  sample: boolean;
  source?: PublicStickyNote;
}

export type Outcome =
  | { kind: "stuck"; note: Pinned; message: string }
  | { kind: "refused" | "failed"; message: string }
  | { kind: "tooSoon"; message: string; wait?: string };

export interface Wall {
  readonly demo: boolean;
  readonly notes: Pinned[];
  onChange: (() => void) | null;
  session(): Promise<{ canPost: boolean; wait?: string }>;
  /** Makes sure the wall around here is loaded. */
  visit(x: number): void;
  place(draft: PendingNoteDraft, x: number, y: number, rot: number): Promise<Outcome>;
  forget(id: string): void;
  dispose(): void;
}

/** How a note hangs is decided by its id, so it hangs the same way for everybody. */
export function pin(note: PublicStickyNote): Pinned {
  const at = wallToWorld(note.x, note.y), age = (Date.now() - Date.parse(note.createdAt)) / 86_400_000, r = seeded(hashId(note.id)), text = note.kind === "drawing" ? undefined : note.text?.trim() || undefined;
  return {
    // Later notes lie over earlier ones.
    id: note.id, x: at.x, y: at.y, z: 0.0012 / (1 + Math.max(0, age || 0) * 0.02), rot: (-note.rotation * Math.PI) / 180, lift: 0.004 + Math.pow(r(), 1.7) * 0.024, seed: r(), color: note.color as NoteColor, cell: -1,
    text, image: text ? undefined : note.imageUrl || undefined, hand: text ? handSeed(text, note.color) : 0, sample: false, source: note,
  };
}

const LIVE_MS = 60_000;

/** The public wall: real notes, real rules. */
export class LiveWall implements Wall {
  readonly demo = false;
  notes: Pinned[] = [];
  onChange: (() => void) | null = null;
  private readonly cache = new Map<string, PublicStickyNote>();
  private readonly pinned = new Map<string, Pinned>();
  private readonly fetched = new Map<number, number>();
  private readonly busy = new Set<number>();
  private readonly stop = new AbortController();

  /** Starts with whatever the page already came with, so the wall is never empty while it loads. */
  constructor(first: PublicStickyNote[] = []) { for (const n of first) this.cache.set(n.id, n); if (first.length) this.publish(); }

  async session(): Promise<{ canPost: boolean; wait?: string }> {
    try {
      const r = await fetch("/api/session"); if (!r.ok) return { canPost: true };
      const d = await r.json(); return { canPost: d.canPost !== false, wait: d.timeUntilNextPost };
    } catch { return { canPost: true }; }
  }

  visit(x: number): void {
    const cx = x / UNIT + WALL_CONFIG.wallWidth / 2, span = 14 / UNIT;
    for (const t of tileRangeForBounds({ minX: cx - span, maxX: cx + span, minY: 0, maxY: WALL_CONFIG.wallHeight })) void this.load(t, cx);
  }

  private async load(tile: number, cx: number): Promise<void> {
    if (this.busy.has(tile) || Date.now() - (this.fetched.get(tile) ?? 0) < LIVE_MS) return;
    this.busy.add(tile);
    const b = tileToBounds(tile);
    try {
      const r = await fetch(`/api/notes?minX=${b.minX}&maxX=${b.maxX}&minY=${b.minY}&maxY=${b.maxY}`, { signal: this.stop.signal });
      if (!r.ok) throw new Error(`Notes unavailable (${r.status})`);
      const d = await r.json(); if (!Array.isArray(d?.notes)) throw new Error("Malformed response");
      this.fetched.set(tile, Date.now());
      const before = this.cache.size; mergeNotesIntoCache(this.cache, d.notes, b); pruneCacheAround(this.cache, cx, 1500);
      if (d.notes.length || this.cache.size !== before) this.publish();
    } catch (e) {
      // Try again on a later visit rather than hammering a failing server.
      if (!this.stop.signal.aborted) { console.error("Error fetching notes:", e); this.fetched.set(tile, Date.now() - LIVE_MS + 8000); }
    } finally { this.busy.delete(tile); }
  }

  private publish(): void {
    for (const id of this.pinned.keys()) if (!this.cache.has(id)) this.pinned.delete(id);
    let changed = this.pinned.size !== this.cache.size;
    for (const n of this.cache.values()) if (!this.pinned.has(n.id)) { this.pinned.set(n.id, pin(n)); changed = true; } else this.pinned.get(n.id)!.source = n;
    if (changed) { this.notes = [...this.pinned.values()]; this.onChange?.(); }
  }

  async place(draft: PendingNoteDraft, x: number, y: number, rot: number): Promise<Outcome> {
    const at = worldToWall(x, y);
    try {
      const r = await fetch("/api/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, x: at.x, y: at.y }) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 429 && !("retryAfterMs" in d)) return { kind: "tooSoon", message: d.error ?? "Only one note per person per day!", wait: typeof d.timeUntilNextPost === "string" ? d.timeUntilNextPost : undefined };
      if (!r.ok) return { kind: "failed", message: d.error ?? "That didn’t stick. Try again." };
      if (d.note?.moderationStatus === "rejected") return { kind: "refused", message: d.message ?? "That note can’t go on the wall. Try different words." };
      const note = d.note as PublicStickyNote; this.cache.set(note.id, note);
      // It stays exactly as it was placed until the next visit.
      const p = { ...pin(note), rot }; this.pinned.set(note.id, p); this.notes = [...this.pinned.values()]; this.onChange?.();
      return { kind: "stuck", note: p, message: d.message ?? "It’s on the wall." };
    } catch { return { kind: "failed", message: "No connection. Your note is still in your hand." }; }
  }

  forget(id: string): void { this.cache.delete(id); this.publish(); }
  dispose(): void { this.stop.abort(); }
}

const STORE = "subway_therapy_demo_v1";

/** The demonstration: sample notes, and yours kept in this browser only. Never talks to the server. */
export class DemoWall implements Wall {
  readonly demo = true;
  notes: Pinned[];
  onChange: (() => void) | null = null;
  private mine: PublicStickyNote[] = [];
  private readonly samples: Pinned[];

  constructor(count = 1500) {
    const places = arrange(count), say = sampleNotes(places);
    this.samples = places.map((p, i) => ({ ...p, id: `sample-${i}`, hand: i * 7 + 3, sample: true, ...say[i] }));
    try { const s = JSON.parse(localStorage.getItem(STORE) ?? "[]"); if (Array.isArray(s)) this.mine = s; } catch { /* Private mode: nothing kept. */ }
    this.notes = this.all();
  }

  private all(): Pinned[] { const own = this.mine.map(pin); return [...this.samples.filter((s) => own.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 0.045)), ...own]; }
  private save(): void { try { localStorage.setItem(STORE, JSON.stringify(this.mine)); } catch { /* Full or blocked. */ } }

  async session(): Promise<{ canPost: boolean; wait?: string }> {
    const last = this.mine.at(-1), left = last ? Date.parse(last.createdAt) + 86_400_000 - Date.now() : 0;
    return left > 0 ? { canPost: false, wait: `${Math.max(1, Math.round(left / 3_600_000))} hours` } : { canPost: true };
  }

  visit(): void { /* Everything is already here. */ }

  async place(draft: PendingNoteDraft, x: number, y: number, rot: number): Promise<Outcome> {
    const at = worldToWall(x, y);
    const note: PublicStickyNote = {
      id: `mine-${Date.now()}`, imageUrl: draft.imageData ?? "", color: draft.color, x: at.x, y: at.y, rotation: (-rot * 180) / Math.PI,
      createdAt: new Date().toISOString(), moderationStatus: "approved", flagCount: 0, kind: draft.kind, text: draft.text, altText: draft.altText,
    };
    this.mine.push(note); this.save(); this.notes = this.all(); this.onChange?.();
    return { kind: "stuck", note: this.notes[this.notes.length - 1], message: "It’s on the wall. In this demonstration, only you can see it." };
  }

  /** Takes your notes down so the ritual can be shown again. */
  reset(): void { this.mine = []; this.save(); this.notes = this.all(); this.onChange?.(); }
  forget(id: string): void { this.mine = this.mine.filter((n) => n.id !== id); this.save(); this.notes = this.all(); this.onChange?.(); }
  dispose(): void { /* Nothing running. */ }
}
