import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PerspectiveCamera } from "three";
import type { PerspectiveCamera as GpuCamera } from "three/webgpu";
import { DIMS } from "./dims";
import { Player } from "./player";

let el: HTMLElement, camera: PerspectiveCamera, player: Player;

function start(x: number, z: number, lookX: number, lookZ: number, calm = false): void {
  vi.stubGlobal("matchMedia", () => ({ matches: calm }));
  camera = new PerspectiveCamera(55, 1);
  camera.position.set(x, 1.6, z);
  camera.lookAt(lookX, 1.6, lookZ);
  player = new Player(camera as unknown as GpuCamera, el);
}
const key = (type: "keydown" | "keyup", code: string): void => { window.dispatchEvent(new KeyboardEvent(type, { code })); };
const walk = (seconds: number): void => { for (let i = 0; i < seconds * 60; i++) player.update(1 / 60); };

beforeEach(() => { el = document.createElement("div"); el.setPointerCapture = vi.fn(); });
afterEach(() => { player.dispose(); vi.unstubAllGlobals(); });

describe("walking", () => {
  it("goes the way you face, at walking pace", () => {
    start(8, 2, 20, 2);
    key("keydown", "KeyW"); walk(2);
    expect(camera.position.x).toBeGreaterThan(10.3);
    expect(camera.position.x).toBeLessThan(11.2);
    expect(camera.position.z).toBeCloseTo(2, 3);
  });

  it("stops when the key is released or the window loses focus", () => {
    start(8, 2, 20, 2);
    key("keydown", "KeyW"); walk(1); key("keyup", "KeyW"); walk(1);
    const x = camera.position.x; walk(1);
    expect(camera.position.x).toBeCloseTo(x, 2);
    key("keydown", "KeyW"); window.dispatchEvent(new Event("blur")); walk(1);
    expect(camera.position.x).toBeCloseTo(x, 2);
  });

  it.each([[0, "notes wall"], [DIMS.width, "poster wall"]])("can't pass through the wall at z = %s (%s)", (z) => {
    start(8, 2, 8, z);
    key("keydown", "KeyW"); walk(6);
    expect(camera.position.z).toBeGreaterThan(0.3);
    expect(camera.position.z).toBeLessThan(DIMS.width - 0.3);
  });

  it("can't walk through the table, but slides along it", () => {
    start(3, 0.6, 0, 0.6);
    key("keydown", "KeyW"); walk(5);
    expect(camera.position.x).toBeGreaterThan(1.3);
    player.dispose();
    start(3, 0.6, 0, 1.4);
    key("keydown", "KeyW"); walk(6);
    expect(camera.position.x).toBeLessThan(-1);
  });

  it("stays inside the tunnel at its ends", () => {
    start(144, 2, 200, 2);
    key("keydown", "KeyW"); key("keydown", "ShiftLeft"); walk(5);
    expect(camera.position.x).toBeLessThan(DIMS.length / 2);
  });
});

describe("looking", () => {
  const pointer = (type: string, x: number, y: number, pointerId = 1): void => {
    const e = new MouseEvent(type, { clientX: x, clientY: y }); Object.defineProperty(e, "pointerId", { value: pointerId }); el.dispatchEvent(e);
  };

  it("turns with a drag and never tips over", () => {
    start(8, 2, 20, 2);
    const yaw = player.yaw;
    pointer("pointermove", 50, 0); expect(player.yaw).toBe(yaw);
    pointer("pointerdown", 0, 0); pointer("pointermove", 100, 9000);
    expect(player.yaw).toBeGreaterThan(yaw);
    expect(player.pitch).toBeLessThanOrEqual(1.1);
    pointer("pointerup", 100, 9000);
    const after = player.yaw; pointer("pointermove", 300, 0); expect(player.yaw).toBe(after);
  });

  it("ignores keys typed into a field", () => {
    start(8, 2, 20, 2);
    const input = document.createElement("input"); document.body.append(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true })); walk(1);
    expect(camera.position.x).toBeCloseTo(8, 5);
    input.remove();
  });

  it("holds the head still for people who prefer reduced motion", () => {
    start(8, 2, 20, 2, true);
    key("keydown", "KeyW"); walk(1);
    expect(camera.position.y).toBe(1.6);
    expect(camera.rotation.z).toBeCloseTo(0, 10);
  });
});
