import * as THREE from "three/webgpu";
import { write } from "../notes/hand";
import { seeded } from "../random";

// Everything printed in the tunnel is drawn here, and nothing else is: no
// advertising, no transit marks. The wording is listed so it can be reviewed.

const W = 762, H = 1168;
const NOTE = ["#f4dc4c", "#ee7fb4", "#74c3e2", "#aadb5e", "#f3a044"];
type Ctx = CanvasRenderingContext2D;

export interface Print { id: string; href?: string; lines: string[]; draw: (c: Ctx, p: Print) => void }

const face = (px: number, weight = 700): string => `${weight} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
const setLines = (c: Ctx, lines: string[], x: number, y: number, px: number, lead: number, colour: string, weight = 700): void => {
  c.fillStyle = colour; c.font = face(px, weight); c.textBaseline = "alphabetic";
  lines.forEach((l, i) => c.fillText(l, x, y + i * lead));
};
const square = (c: Ctx, x: number, y: number, s: number, colour: string, turn: number, words?: string, seed = 1): void => {
  c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(turn);
  c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(-s / 2 + s * 0.02, -s / 2 + s * 0.04, s, s);
  c.fillStyle = colour; c.fillRect(-s / 2, -s / 2, s, s);
  if (words) write(c, words, -s / 2, -s / 2, s, seed, "#17171b");
  c.restore();
};

export const PRINTS: Print[] = [
  {
    id: "about", href: "/about", lines: ["A table.", "Two chairs.", "A wall."],
    draw(c, p) {
      c.fillStyle = "#e9e3d2"; c.fillRect(0, 0, W, H);
      setLines(c, p.lines, 62, 190, 148, 136, "#1b1b1d", 800);
      c.strokeStyle = "#1b1b1d"; c.lineWidth = 9; c.lineCap = "round"; c.lineJoin = "round";
      const g = 1010;
      c.beginPath(); c.moveTo(262, g - 190); c.lineTo(500, g - 190); c.moveTo(286, g - 186); c.lineTo(286, g); c.moveTo(476, g - 186); c.lineTo(476, g); c.moveTo(286, g - 170); c.lineTo(476, g - 70); c.moveTo(476, g - 170); c.lineTo(286, g - 70); c.stroke();
      for (const s of [-1, 1]) { c.save(); c.translate(381 + s * 200, g); c.scale(s, 1); c.beginPath(); c.moveTo(-62, 0); c.lineTo(48, -238); c.moveTo(56, 0); c.lineTo(-20, -122); c.moveTo(-70, -122); c.lineTo(34, -122); c.stroke(); c.restore(); }
      square(c, 330, g - 236, 40, NOTE[0], -0.1); square(c, 392, g - 232, 34, NOTE[1], 0.2);
    },
  },
  {
    id: "guidelines", href: "/guidelines", lines: ["Somebody", "is going to", "read this."],
    draw(c, p) {
      c.fillStyle = "#1c5fa8"; c.fillRect(0, 0, W, H);
      square(c, 146, 96, 470, NOTE[0], -0.045);
      setLines(c, p.lines, 60, 780, 150, 134, "#f7f5ee", 800);
    },
  },
  {
    id: "colour", lines: [],
    draw(c) {
      c.fillStyle = "#f2efe6"; c.fillRect(0, 0, W, H);
      const r = seeded(77), n = 9, s = 66, g = (W - 120) / n;
      for (let y = 0; y < 14; y++) for (let x = 0; x < n; x++) if (r() < 0.2 + y * 0.06) square(c, 62 + x * g, 78 + y * g * 1.03, s, NOTE[Math.floor(r() * 5)], (r() - 0.5) * 0.14);
    },
  },
  {
    id: "host", href: "/host", lines: ["Start a wall", "where you are."],
    draw(c, p) {
      c.fillStyle = "#d8402f"; c.fillRect(0, 0, W, H);
      const r = seeded(5);
      for (let i = 0; i < 16; i++) square(c, 60 + (i % 4) * 164, 70 + Math.floor(i / 4) * 164, 146, i === 9 ? "#f7f5ee" : i % 3 ? "#c13526" : "#e65a48", (r() - 0.5) * 0.08);
      setLines(c, p.lines, 60, 900, 138, 128, "#f7f5ee", 800);
    },
  },
  {
    id: "mind", lines: ["What’s", "on your", "mind?"],
    draw(c, p) {
      c.fillStyle = "#f2cf3a"; c.fillRect(0, 0, W, H);
      setLines(c, p.lines, 56, 270, 228, 200, "#1b1b1d", 800);
      square(c, 420, 860, 220, "#f7f5ee", 0.07);
    },
  },
  {
    id: "press", href: "/press", lines: ["One note.", "One person.", "One day."],
    draw(c, p) {
      c.fillStyle = "#17181b"; c.fillRect(0, 0, W, H);
      square(c, 266, 170, 230, NOTE[2], -0.05);
      setLines(c, p.lines, 60, 780, 146, 132, "#f2efe6", 800);
    },
  },
];

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const el = document.createElement("canvas"); el.width = w; el.height = h;
  return [el, el.getContext("2d")!];
}
function asTexture(el: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function printTexture(p: Print): THREE.CanvasTexture {
  const [el, c] = canvas(W, H);
  p.draw(c, p);
  // Sheets sit a little creased behind their covers.
  const r = seeded(p.id.length * 99);
  for (let i = 0; i < 5; i++) {
    const y = r() * H, g = c.createLinearGradient(0, y - 30, 0, y + 30);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, `rgba(0,0,0,${0.03 + r() * 0.04})`); g.addColorStop(0.55, "rgba(255,255,255,.05)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, y - 30, W, 60);
  }
  return asTexture(el);
}

export const SIGN = "Subway Therapy";
export function signTexture(): THREE.CanvasTexture {
  const [el, c] = canvas(512, 672);
  c.fillStyle = "#efeadd"; c.fillRect(0, 0, 512, 672);
  c.fillStyle = "#1a1a1d"; c.strokeStyle = "#1a1a1d"; c.lineWidth = 2; c.textAlign = "center";
  c.font = '150px "Nothing You Could Do"';
  SIGN.split(" ").forEach((w, i) => { c.save(); c.translate(256, 300 + i * 170); c.rotate(-0.035); c.scale(Math.min(1, 440 / c.measureText(w).width), 1); c.fillText(w, 0, 0); c.strokeText(w, 0, 0); c.restore(); });
  return asTexture(el);
}
