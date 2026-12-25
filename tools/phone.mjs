// Drives the tunnel the way a thumb would, on an emulated phone, and checks the visitor really moves.
//   node tools/phone.mjs [out-dir] [url]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? "shots", url = process.argv[3] ?? "http://localhost:3000";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await c.newPage(); let bad = 0;
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.message); });
await p.goto(`${url}/tunnel?gl&quality=low`);
await p.waitForFunction(() => window.__tunnel?.experience, null, { timeout: 60000 }); await p.waitForTimeout(1500);
const cdp = await c.newCDPSession(p);
const touch = (type, ...pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const at = () => p.evaluate(() => { const x = window.__tunnel.experience, q = x.engine.camera; return { x: +q.position.x.toFixed(2), z: +q.position.z.toFixed(2), yaw: +x.player.yaw.toFixed(2), fov: Math.round(q.fov), going: x.player.travelling }; });
const until = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await at(); if (f(s)) return s; await p.waitForTimeout(150); } return at(); };
const check = (name, ok, s) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, JSON.stringify(s)); };

const a = await at(); await p.screenshot({ path: `${out}/portrait.png` });
await touch("touchStart", [90, 740, 1]); await touch("touchMove", [90, 690, 1]);
const w = await until((s) => Math.hypot(s.x - a.x, s.z - a.z) > 0.9); check("stick walks", Math.hypot(w.x - a.x, w.z - a.z) > 0.9, w);
await touch("touchStart", [90, 690, 1], [300, 400, 2]); for (let i = 1; i <= 8; i++) await touch("touchMove", [90, 690, 1], [300 - i * 14, 400, 2]);
const l = await until((s) => Math.abs(s.yaw - w.yaw) > 0.2); check("second finger looks while walking", Math.abs(l.yaw - w.yaw) > 0.2, l);
await p.screenshot({ path: `${out}/walking.png` });
await touch("touchEnd"); await p.waitForTimeout(900); const r = await at(); await p.waitForTimeout(600); const r2 = await at(); check("stops on release", Math.hypot(r2.x - r.x, r2.z - r.z) < 0.15, r2);
await p.evaluate(() => { const q = window.__tunnel.experience; q.player.halt(); q.player.body.x = 4; q.player.body.z = 2.2; q.player.yaw = 0.5; q.player.pitch = -0.05; }); await p.waitForTimeout(400);
await p.touchscreen.tap(260, 380); const g = await at(); check("tap sets off", g.going, g);
const n = await until((s) => !s.going, 20000); check("arrives facing the wall", !n.going && n.z < 1.05 && Math.abs(Math.sin(n.yaw)) < 0.05, n);
await p.screenshot({ path: `${out}/arrived.png` });
for (const [name, width, height] of [["unfolded", 780, 900], ["landscape", 844, 390]]) {
  await p.setViewportSize({ width, height }); await p.waitForTimeout(900);
  const s = await p.evaluate(() => { const q = document.querySelector("canvas"); return { shape: +(q.width / q.height).toFixed(2), fov: Math.round(window.__tunnel.engine.camera.fov) }; });
  check(`${name} resizes`, Math.abs(s.shape - width / height) < 0.02, s); await p.screenshot({ path: `${out}/${name}.png` });
}
await b.close(); process.exit(bad ? 1 : 0);
