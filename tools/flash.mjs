// Looks for the causes of one-frame black flashes: frames wiped by a resize, invalid pixels that the glow
// would spread, and big images sent to the graphics chip mid-walk, which makes Safari drop the frame.
//   node tools/flash.mjs resize|pixels|uploads|safari [seed] [url]      (add --gpu to use WebGPU)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const what = process.argv[2] ?? "resize", seed = Number(process.argv[3] ?? 7), url = process.argv[4] ?.replace("--gpu", "") || "http://localhost:3000";
const gpu = process.argv.includes("--gpu");
const b = await chromium.launch({ args: gpu ? ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--use-angle=swiftshader"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: gpu ? { width: 120, height: 180 } : { width: 240, height: 360 } }); let bad = 0;
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.message); });
await p.addInitScript(() => {
  const sent = (window.__sent = []), wrap = (o, k, size) => { if (!o) return; const f = o[k]; o[k] = function (...a) { sent.push([k, size(a)]); return f.apply(this, a); }; };
  if (window.GPUQueue) { wrap(GPUQueue.prototype, "writeTexture", (a) => a[1].byteLength); wrap(GPUQueue.prototype, "copyExternalImageToTexture", (a) => (a[2].width ?? a[2][0]) * (a[2].height ?? a[2][1]) * 4); }
  for (const k of ["texImage2D", "texSubImage2D"]) wrap(WebGL2RenderingContext.prototype, k, (a) => { const d = a[a.length - 1], q = a.length > 8 ? a[a.length - 2] : a[a.length - 1]; return d?.byteLength ?? (q?.width ? q.width * q.height * 4 : 0); });
});
await p.goto(`${url}/demo?${gpu ? "" : "gl&"}quality=low${what === "pixels" ? "&shoot" : ""}`); await p.waitForFunction(() => window.__tunnel?.experience, null, { timeout: 80000 });
if (what === "safari") {
  // As Safari would open it: which graphics it picks, and whether anything ever shows through the canvas.
  const q = await b.newPage({ viewport: { width: 500, height: 420 } }); await q.addInitScript(() => Object.defineProperty(navigator, "vendor", { get: () => "Apple Computer, Inc." }));
  await q.goto(`${url}/demo?quality=low&n=300`); await q.waitForFunction(() => window.__tunnel?.ready, null, { timeout: 80000 }); const t0 = Date.now(); await q.waitForFunction(() => !document.querySelector("picture"), null, { timeout: 20000 }).catch(() => {}); const goneAfter = Date.now() - t0;
  const r = await q.evaluate(() => { const c = document.querySelector("canvas"); c.parentElement.style.background = "#f0f"; return { webgl: Boolean(window.__tunnel.engine.renderer.backend.isWebGLBackend), stills: document.querySelectorAll("picture").length }; });
  const cdp = await q.context().newCDPSession(q), shots = []; cdp.on("Page.screencastFrame", (f) => { shots.push(f.data); void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 60 });
  await q.waitForTimeout(6000); await q.keyboard.down("KeyW"); await q.waitForTimeout(9000); await q.keyboard.up("KeyW"); await cdp.send("Page.stopScreencast");
  const through = await q.evaluate(async (all) => { let n = 0; for (const d of all) { const i = new Image(); i.src = `data:image/jpeg;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(20, 20).getContext("2d"); c.drawImage(i, 0, 0, 20, 20); const v = c.getImageData(10, 6, 1, 1).data; if (v[0] > 200 && v[1] < 60 && v[2] > 200) n++; } return n; }, shots);
  const ok = r.webgl && r.stills === 0 && shots.length > 10 && through === 0; if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", "Safari gets WebGL and a canvas nothing shows through", JSON.stringify({ ...r, goneAfter, frames: shots.length, through }));
} else if (what === "resize") {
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
} else if (what === "uploads") {
  const r = await p.evaluate(async () => {
    const x = window.__tunnel.experience, sent = window.__sent, frames = [], draw = x.engine.draw.bind(x.engine), wait = (ms) => new Promise((q) => setTimeout(q, ms));
    x.engine.draw = (t) => { draw(t); frames.push(sent.splice(0)); }; await wait(1500); frames.length = 0; sent.length = 0;
    const sum = () => { const each = frames.splice(0).map((f) => f.reduce((s, q) => s + q[1], 0)); return { frames: each.length, busy: each.filter(Boolean).length, mostKB: Math.round(Math.max(0, ...each) / 1024), totalKB: Math.round(each.reduce((s, v) => s + v, 0) / 1024) }; };
    const from = x.player.body.x; x.player.yaw = 1.2; for (let i = 0; i < 26; i++) { x.player.body.x -= 0.32; await wait(260); } const walking = { ...sum(), metres: +(from - x.player.body.x).toFixed(1) };
    x.player.halt(); x.player.body.x = 0.3; x.player.body.z = 1.2; x.take("yellow"); for (let i = 0; i < 150 && x.status.ritual.stage !== "write"; i++) await wait(200); await wait(400); x.setText("hi"); await wait(500); frames.length = 0; const d = x.draft; d.down(0.2, 0.2, 0);
    for (let i = 1; i < 40; i++) { d.move(0.2 + i * 0.015, 0.4 + Math.sin(i / 4) * 0.2, i * 16); x.sheet.extend(d); await wait(30); } const drawing = sum();
    return { walking, drawing, stage: x.status.ritual.stage };
  });
  for (const k of ["walking", "drawing"]) { const ok = r[k].mostKB > 0 && r[k].mostKB < 1500; if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", `small uploads while ${k}`, JSON.stringify(r[k])); }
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
