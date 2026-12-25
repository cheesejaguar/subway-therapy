// Checks the posters, the menu and the sound.
//   node tools/extras.mjs <out-dir> [url]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? "shots", url = process.argv[3] ?? "http://localhost:3000"; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const c = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage(); let bad = 0;
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.stack?.slice(0, 400)); });
const check = (n, ok, x = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", n, x); };
await p.goto(`${url}/demo?gl&quality=low&n=300`); await p.waitForFunction(() => window.__tunnel?.ready, null, { timeout: 80000 });
check("silent until touched", await p.evaluate(() => !window.__tunnel.experience.sound.c));
await p.getByRole("button", { name: "Menu" }).tap(); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/menu.png` });
await p.waitForFunction(() => { const s = window.__tunnel.experience.sound; return s.c?.state === "running" && s.short && s.trains.length === 2; }, null, { timeout: 20000 }).then(() => check("sound starts with the first touch", true), () => check("sound starts with the first touch", false));
// A train already passing would spoil the measurements below.
await p.evaluate(() => { window.__tunnel.experience.sound.next = 1e9; });
await p.getByRole("button", { name: "Guidelines" }).tap(); await p.waitForTimeout(500); check("menu opens a page over the tunnel", await p.getByRole("heading", { name: "Community guidelines" }).isVisible()); await p.screenshot({ path: `${out}/page.png` });
await p.goBack(); await p.waitForTimeout(500); check("back button closes it and stays in the tunnel", (await p.getByRole("heading", { name: "Community guidelines" }).count()) === 0 && p.url().includes("/demo") && await p.evaluate(() => Boolean(window.__tunnel.experience)));
// Listen to what actually comes out: the last 0.7 s, whole, and again without the low rumble that masks nothing.
await p.evaluate(() => {
  const s = window.__tunnel.experience.sound, a = s.c.createAnalyser(), h = s.c.createAnalyser(), f = s.c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 700; a.fftSize = h.fftSize = 32768; s.out.connect(a); s.out.connect(f).connect(h);
  const d = new Float32Array(32768), rms = (n) => { n.getFloatTimeDomainData(d); return { rms: Math.sqrt(d.reduce((t, v) => t + v * v, 0) / d.length), peak: d.reduce((t, v) => Math.max(t, Math.abs(v)), 0) }; };
  window.__heard = async (go, ms = 650) => { go?.(); await new Promise((r) => setTimeout(r, ms)); return { all: rms(a), high: rms(h) }; };
});
// Trains would drown the measurements, so one is measured on its own and the rest held back.
await p.evaluate(() => { const s = window.__tunnel.experience.sound; window.__trains = s.trains; s.trains = []; }); await p.waitForTimeout(3500); const quiet = await p.evaluate(() => window.__heard());
check("room tone is there, and quiet", quiet.all.rms > 0.0005 && quiet.all.rms < 0.04, quiet.all.rms.toFixed(4));
for (const [name, call] of [["footstep", "step"], ["peel", "peel"], ["press", "press"], ["marker", "scribble"], ["rustle", "rustle"]]) {
  const v = await p.evaluate((k) => { const s = window.__tunnel.experience.sound; return window.__heard(() => { s[k](1); if (k === "scribble") { const i = setInterval(() => s.scribble(1), 30); setTimeout(() => clearInterval(i), 600); } }); }, call);
  check(`${name} is heard without shouting`, v.high.peak > quiet.high.peak * 2 && v.all.peak < 0.7, `peak ${v.all.peak.toFixed(3)}, above the rumble ${v.high.peak.toFixed(3)} against ${quiet.high.peak.toFixed(3)}`); await p.waitForTimeout(900);
}
const train = await p.evaluate(async () => { const s = window.__tunnel.experience.sound; s.trains = window.__trains; s.next = 0; await new Promise((r) => setTimeout(r, 300)); s.next = 1e9; return window.__heard(null, 5000); }); check("a train is distant", train.all.rms > quiet.all.rms && train.all.rms < 0.09, `${train.all.rms.toFixed(4)} against ${quiet.all.rms.toFixed(4)}`);
await p.getByRole("button", { name: "Turn sound off" }).tap(); await p.waitForTimeout(900); check("sound turns off", await p.evaluate(() => window.__tunnel.experience.sound.c.state === "suspended")); check("and is remembered", await p.evaluate(() => localStorage.getItem("subway_therapy_sound") === "off"));
// Tap the nearest poster of a kind, from across the tunnel.
const poster = async (design) => { const at = await p.evaluate((d) => { const e = window.__tunnel.experience, m = e.engine.camera; e.player.halt(); e.player.pitch = 0; e.player.yaw = Math.PI; e.player.body.z = 1.6; e.player.body.x = d; return new Promise((r) => setTimeout(() => { const v = e.sheet.mesh.position.clone().set(d, 1.4, 4.15).project(m); r([((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]); }, 900)); }, design); await p.touchscreen.tap(...at); };
const wall = (id) => ({ about: [0], press: [5], host: [3], mind: [4] })[id];
const find = async (id) => p.evaluate((k) => { const H = window.__tunnel.posters; return H.filter((h) => h.design === k).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0].x; }, wall(id)[0]);
await poster(await find("about")); await p.waitForTimeout(400); check("walks up to a poster, then opens it", await p.getByRole("heading", { name: /started with a table/ }).waitFor({ timeout: 25000 }).then(() => true, () => false)); await p.screenshot({ path: `${out}/poster.png` });
await p.getByRole("button", { name: "Back to the tunnel" }).tap(); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/poster-wall.png` });
await poster(await find("mind")); check("“What’s on your mind?” starts a note", await p.waitForFunction(() => window.__tunnel.experience.status.ritual.stage === "write", null, { timeout: 40000 }).then(() => true, () => false));
await b.close(); process.exit(bad ? 1 : 0);
