import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicStickyNote } from "@/lib/types";
import { worldToWall } from "./dims";
import { DemoWall, LiveWall, pin } from "./wall";

const note = (over: Partial<PublicStickyNote> = {}): PublicStickyNote => ({ id: "abcdefgh", imageUrl: "", color: "yellow", x: 300_000, y: 1800, rotation: 3, createdAt: "2026-01-01T00:00:00Z", moderationStatus: "approved", flagCount: 0, kind: "text", text: "hi", ...over });
const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const call = vi.fn();
const words = { kind: "text" as const, color: "yellow" as const, text: "hi" };

beforeEach(() => { localStorage.clear(); call.mockReset(); vi.stubGlobal("fetch", call); });
afterEach(() => vi.unstubAllGlobals());

describe("the demonstration wall", () => {
  it("never talks to the server", async () => {
    const w = new DemoWall(200);
    await w.session(); w.visit(); await w.place(words, 5, 1.4, 0); w.reset(); w.forget("x");
    expect(call).not.toHaveBeenCalled();
  });

  it("keeps your note in this browser and holds you to one a day", async () => {
    const w = new DemoWall(200); expect((await w.session()).canPost).toBe(true);
    const r = await w.place(words, 5, 1.4, 0.05); expect(r.kind).toBe("stuck");
    const again = new DemoWall(200), mine = again.notes.filter((n) => !n.sample);
    expect(mine).toHaveLength(1); expect(mine[0].x).toBeCloseTo(5); expect(mine[0].y).toBeCloseTo(1.4); expect(mine[0].rot).toBeCloseTo(0.05);
    expect(await again.session()).toEqual({ canPost: false, wait: "24 hours" });
    again.reset(); expect((await again.session()).canPost).toBe(true); expect(new DemoWall(200).notes.every((n) => n.sample)).toBe(true);
  });

  it("opens even when storage is damaged", () => {
    localStorage.setItem("subway_therapy_demo_v1", "{nope"); expect(new DemoWall(50).notes).toHaveLength(50);
  });
});

describe("the public wall", () => {
  it("shows only real notes, where they were left", async () => {
    call.mockImplementation((u: string) => answer(200, { notes: u.includes("minX=300000") ? [note()] : [] }));
    const w = new LiveWall(), seen = vi.fn(); w.onChange = seen; w.visit(0);
    await vi.waitFor(() => expect(seen).toHaveBeenCalled());
    expect(w.notes).toHaveLength(1); expect(w.notes[0]).toMatchObject({ sample: false, text: "hi" });
    const back = worldToWall(w.notes[0].x, w.notes[0].y); expect(back.x).toBeCloseTo(300_000); expect(back.y).toBeCloseTo(1800);
    const n = call.mock.calls.length; w.visit(0.2); expect(call.mock.calls.length).toBe(n);
  });

  it("starts with the notes the page came with", () => {
    const w = new LiveWall([note(), note({ id: "second-one", x: 301_000 })]); expect(w.notes.map((n) => n.id)).toEqual(["abcdefgh", "second-one"]); expect(call).not.toHaveBeenCalled();
  });

  it("sends the note to the spot that was chosen", async () => {
    call.mockImplementation(() => answer(200, { note: note(), message: "Up!" }));
    const w = new LiveWall(), r = await w.place(words, 1, 1.2, 0.03);
    const sent = JSON.parse(call.mock.calls[0][1].body), at = worldToWall(1, 1.2);
    expect(sent).toMatchObject({ kind: "text", text: "hi", color: "yellow" }); expect(sent.x).toBeCloseTo(at.x); expect(sent.y).toBeCloseTo(at.y);
    expect(r).toMatchObject({ kind: "stuck", message: "Up!" }); expect(w.notes[0].rot).toBe(0.03);
  });

  it.each([
    [200, { note: note({ moderationStatus: "rejected" }), message: "Not that one" }, "refused"],
    [429, { error: "Only one note per person per day!", timeUntilNextPost: 1000 }, "tooSoon"],
    [429, { error: "Too many attempts.", retryAfterMs: 5 }, "failed"],
    [400, { error: "overlap" }, "failed"],
    [500, {}, "failed"],
  ])("answers a %i the right way (%o)", async (status, body, kind) => {
    call.mockImplementation(() => answer(status, body));
    const w = new LiveWall(); expect((await w.place(words, 1, 1, 0)).kind).toBe(kind); expect(w.notes).toHaveLength(0);
  });

  it("keeps the note in your hand when there is no connection", async () => {
    call.mockRejectedValue(new Error("offline"));
    expect((await new LiveWall().place(words, 1, 1, 0)).kind).toBe("failed");
    expect(await new LiveWall().session()).toEqual({ canPost: true });
  });
});

describe("how a note hangs", () => {
  it("is the same for everybody", () => {
    expect(pin(note()).lift).toBe(pin(note()).lift); expect(pin(note()).seed).not.toBe(pin(note({ id: "other-id" })).seed);
  });

  it("shows drawings as pictures and words as handwriting, with newer notes on top", () => {
    const d = pin(note({ kind: "drawing", imageUrl: "https://x/y.png", text: undefined })); expect(d).toMatchObject({ image: "https://x/y.png", text: undefined });
    expect(pin(note()).image).toBeUndefined();
    expect(pin(note({ createdAt: new Date().toISOString() })).z!).toBeGreaterThan(d.z!);
  });
});
