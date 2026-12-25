import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ThumbStick from "./ThumbStick";

// jsdom has no PointerEvent coordinates, so build them from mouse events.
const send = (el: Element, type: string, x: number, y: number, id = 1) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.defineProperty(e, "pointerId", { value: id });
  act(() => { fireEvent(el, e); });
};

describe("ThumbStick", () => {
  beforeEach(() => { Element.prototype.setPointerCapture = vi.fn(); });

  it("steers from wherever the thumb lands and stops on release", () => {
    const move = vi.fn();
    render(<ThumbStick onMove={move} />);
    const zone = screen.getByTestId("thumb-zone");
    send(zone, "pointerdown", 100, 700); send(zone, "pointermove", 100, 600);
    const [x, y] = move.mock.lastCall!;
    expect(x).toBeCloseTo(0); expect(y).toBeCloseTo(1);
    send(zone, "pointerup", 100, 600);
    expect(move).toHaveBeenLastCalledWith(0, 0);
  });

  it("holds still under a resting thumb and never exceeds full speed", () => {
    const move = vi.fn();
    render(<ThumbStick onMove={move} />);
    const zone = screen.getByTestId("thumb-zone");
    send(zone, "pointerdown", 100, 700); send(zone, "pointermove", 104, 703);
    expect(Math.hypot(...(move.mock.lastCall as [number, number]))).toBe(0);
    send(zone, "pointermove", 900, 100);
    expect(Math.hypot(...(move.mock.lastCall as [number, number]))).toBeCloseTo(1);
  });

  it("passes on a quick tap and ignores a second finger", () => {
    const move = vi.fn(), tap = vi.fn();
    render(<ThumbStick onMove={move} onTap={tap} />);
    const zone = screen.getByTestId("thumb-zone");
    send(zone, "pointerdown", 80, 650); send(zone, "pointermove", 300, 650, 2); send(zone, "pointerup", 81, 650);
    expect(tap).toHaveBeenCalledExactlyOnceWith(81, 650);
  });
});
