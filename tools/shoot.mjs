// Posed screenshots of the tunnel, with time frozen so they repeat exactly.
//   node tools/shoot.mjs --out shots [--poses photo,arrive] [--size 1250x834] [--quality high] [--gl] [--url http://localhost:3000]
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const gl = process.argv.includes("--gl"), [w, h] = arg("size", "1250x834").split("x").map(Number), out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: gl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const seen = new Set();
page.on("console", (m) => { const t = m.text().slice(0, 600); if (["error", "warning"].includes(m.type()) && !seen.has(t)) { seen.add(t); console.log(m.type(), t); } });
page.on("pageerror", (e) => { console.log("PAGE", (e.stack || e.message || String(e)).slice(0, 700)); process.exit(1); });
page.on("response", (r) => { if (r.status() >= 400) console.log(r.status(), r.url()); });
// The live site's headers, so nothing works here and is then blocked in production.
const live = Object.fromEntries(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url))).headers[0].headers.map((x) => [x.key.toLowerCase(), x.value]));
if (!process.argv.includes("--dev")) await page.route("**/tunnel?*", async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, headers: { ...a.headers(), ...live } }); });
const t0 = Date.now();
await page.goto(`${arg("url", "http://localhost:3000")}/tunnel?shoot&quality=${arg("quality", "high")}${gl ? "&gl" : ""}${arg("query", "")}`);
await page.waitForFunction(() => window.__tunnel?.ready, null, { timeout: 90000 });
console.log("ready", Date.now() - t0, "ms", await page.evaluate(() => window.__tunnel.engine.renderer.backend.constructor.name));
for (const name of arg("poses", "photo,arrive,hall,table,wall,close,up").split(",")) {
  const t = Date.now();
  await page.evaluate(([n, w, h]) => window.__tunnel.pose(n, w, h), [name, w, h]);
  await page.screenshot({ path: `${out}/${name}.png` });
  const i = await page.evaluate(() => { const r = window.__tunnel.engine.renderer.info.render; return `${r.drawCalls} draws ${Math.round(r.triangles / 1000)}k tris`; });
  console.log(name, Date.now() - t, "ms", i);
}
await browser.close();
