// Takes the two pictures shown while the tunnel opens, from exactly where visitors arrive.
//   node tools/stills.mjs <out-dir> [url]      then convert them to public/tunnel/arrive-{tall,wide}.webp
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? "shots", url = process.argv[3] ?? "http://localhost:3000";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [name, w, h, fov] of [["tall", 1300, 1200, 74], ["wide", 2400, 1000, 55]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(`${url}/tunnel?gl&shoot&n=0`); await p.waitForFunction(() => window.__tunnel?.ready, null, { timeout: 90000 });
  await p.addStyleTag({ content: "canvas{opacity:1!important;transition:none!important} canvas~*,picture~div{display:none!important}" });
  await p.evaluate(async ([w, h, fov]) => { await window.__tunnel.pose("arrive", w, h, fov); }, [w, h, fov]);
  await p.screenshot({ path: `${out}/arrive-${name}.png` }); await p.close(); console.log(name);
}
await b.close();
