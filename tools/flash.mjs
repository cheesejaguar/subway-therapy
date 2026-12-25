// Looks for one-frame black flashes: frames wiped by a resize, and invalid pixels that the glow would spread.
//   node tools/flash.mjs resize|pixels [seed] [url]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const what = process.argv[2] ?? "resize", seed = Number(process.argv[3] ?? 7), url = process.argv[4] ?? "http://localhost:3000";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 240, height: 360 } }); let bad = 0;
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.message); });
await p.goto(`${url}/tunnel?gl&quality=low${what === "pixels" ? "&shoot" : ""}`); await p.waitForFunction(() => window.__tunnel?.experience, null, { timeout: 80000 });
if (what === "resize") {
  // A second observer runs after the page's own, so it sees exactly what is about to be shown.
  const r = await p.evaluate(async () => {
    const c = document.querySelector("canvas"), t = document.createElement("canvas"); t.width = t.height = 8; const x = t.getContext("2d", { willReadFrequently: true });
    const light = () => { x.clearRect(0, 0, 8, 8); x.drawImage(c, 0, 0, 8, 8); return Math.round(x.getImageData(0, 0, 8, 8).data.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0) / 192); };
    await new Promise((q) => setTimeout(q, 1500)); const out = []; let on = false;
    new ResizeObserver(() => { if (on) out.push(light()); }).observe(c); await new Promise((q) => setTimeout(q, 300)); on = true;
    for (const h of [350, 330, 352, 300, 358]) { c.parentElement.style.height = `${h}px`; await new Promise((q) => setTimeout(q, 700)); }
    return { out, fits: c.height === c.clientHeight };
  });
  const ok = r.out.length === 5 && r.out.every((v) => v > 5) && r.fits; if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", "no blank frame on resize", JSON.stringify(r));
} else {
  const r = await p.evaluate(async (seed) => {
    const e = window.__tunnel.engine, R = e.renderer, W = 240, H = 360, rt = new e.mirrorTarget.constructor(W, H, { type: 1016 }), c = e.camera; e.resize(W, H, 1);
    let s = seed, n = 0, hit = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, t0 = performance.now();
    while (performance.now() - t0 < 45000) {
      n++; c.fov = 74; c.position.set((rnd() - 0.5) * (n % 3 ? 8 : 200), 0.9 + rnd() * 1.1, 0.2 + rnd() * 3.6); c.rotation.set((rnd() - 0.5) * 2, rnd() * 6.28, 0, "YXZ"); c.updateProjectionMatrix(); c.updateMatrixWorld(); e.world.follow(c.position.x);
      R.setRenderTarget(rt); R.render(e.world.scene, c); R.setRenderTarget(null); const d = await R.readRenderTargetPixelsAsync(rt, 0, 0, W, H);
      if (d.some((v) => ((v & 0x7c00) >> 10) === 31)) hit++;
    }
    return { views: n, hit };
  }, seed);
  if (r.hit) bad++; console.log(r.hit ? "FAIL" : "ok  ", "no invalid pixels", JSON.stringify(r));
}
await b.close(); process.exit(bad ? 1 : 0);
