import { describe, expect, it } from "vitest";
import { START, next, type Ritual, type Step } from "./ritual";

const run = (steps: Step[], from: Ritual = START): Ritual => steps.reduce(next, from);
const upTo = { carry: [{ type: "take" }, { type: "finish" }], send: [{ type: "take" }, { type: "finish" }, { type: "aim" }, { type: "press" }] } satisfies Record<string, Step[]>;

describe("the ritual", () => {
  it("goes from the table to the wall, once a day", () => {
    const done = run([...upTo.send, { type: "stuck" }]);
    expect(done).toMatchObject({ stage: "roam", spent: true });
    expect(run([{ type: "take" }], done)).toBe(done);
  });

  it("gives a refused note back without using up the day", () => {
    expect(run([...upTo.send, { type: "refused" }])).toMatchObject({ stage: "write", spent: false });
  });

  it("keeps the note at the wall when only the place or connection failed", () => {
    expect(run([...upTo.send, { type: "failed" }])).toMatchObject({ stage: "aim", spent: false });
  });

  it("ends the day if the server says you've already posted", () => {
    expect(run([...upTo.send, { type: "tooSoon", wait: "5h" }])).toEqual({ stage: "roam", spent: true, wait: "5h" });
  });

  it("can't be pressed twice, or skipped ahead", () => {
    const sending = run(upTo.send);
    for (const s of [{ type: "press" }, { type: "putBack" }, { type: "aim" }, { type: "take" }] as Step[]) expect(next(sending, s)).toBe(sending);
    expect(run([{ type: "press" }])).toBe(START);
    expect(run([{ type: "stuck" }])).toBe(START);
    expect(run([{ type: "aim" }])).toBe(START);
  });

  it("lets you change your mind any time before pressing", () => {
    expect(run([...upTo.carry, { type: "putBack" }])).toMatchObject({ stage: "roam", spent: false });
    expect(run([...upTo.carry, { type: "aim" }, { type: "lift" }]).stage).toBe("carry");
  });

  it("reads notes only with empty hands", () => {
    expect(run([{ type: "read", id: "a" }, { type: "read", id: "b" }])).toMatchObject({ stage: "read", reading: "b" });
    expect(run([{ type: "read", id: "a" }, { type: "leave" }]).reading).toBeUndefined();
    const carrying = run(upTo.carry); expect(next(carrying, { type: "read", id: "a" })).toBe(carrying);
  });

  it("follows the session", () => {
    expect(run([{ type: "session", canPost: false, wait: "3h" }])).toMatchObject({ spent: true, wait: "3h" });
    expect(run([{ type: "session", canPost: false, wait: "3h" }, { type: "session", canPost: true }])).toMatchObject({ spent: false, wait: undefined });
  });
});
