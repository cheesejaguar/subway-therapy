import { describe, expect, it } from "vitest";
import { prefersWebGL } from "./backend";

describe("choosing how to draw", () => {
  const q = (s = "") => new URLSearchParams(s);

  it("uses WebGL in Safari and on iPhone, and WebGPU elsewhere", () => {
    expect(prefersWebGL(q(), "Apple Computer, Inc.")).toBe(true);
    expect(prefersWebGL(q(), "Google Inc.")).toBe(false);
    expect(prefersWebGL(q(), "")).toBe(false);
  });

  it("can be chosen by hand", () => {
    expect(prefersWebGL(q("gpu"), "Apple Computer, Inc.")).toBe(false);
    expect(prefersWebGL(q("gl"), "Google Inc.")).toBe(true);
  });
});
