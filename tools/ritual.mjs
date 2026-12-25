// Walks through the whole ritual on an emulated phone or desktop and checks each step.
//   node tools/ritual.mjs <out-dir> [phone|desktop|after] [url]      (after: coming back once you've posted)
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] ?? "shots", kind = process.argv[3] ?? "phone", url = process.argv[4] ?? "http://localhost:3000", phone = kind !== "desktop";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const c = await b.newContext(phone ? { viewport: { width: 340, height: 680 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 720, height: 450 } });
const p = await c.newPage(); let bad = 0; const posts = [];
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.stack?.slice(0, 500) ?? e.message); });
p.on("console", (m) => { if (m.type() === "error" && !/404|_vercel/.test(m.text())) { bad++; console.log("CONSOLE", m.text().slice(0, 400)); } });
p.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/notes")) posts.push(r.url()); });
const check = (n, ok, extra = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", n, extra); };
const stage = () => p.evaluate(() => window.__tunnel.experience.status.ritual.stage);
const at = async (s, ms = 15000) => { try { await p.waitForFunction((q) => window.__tunnel?.experience.status.ritual.stage === q, s, { timeout: ms }); return true; } catch { return false; } };
const settle = (ms = 900) => p.waitForTimeout(ms);
const shot = (n) => p.screenshot({ path: `${out}/${kind}-${n}.png` });
const press = (name) => p.getByRole("button", { name, exact: true }).click();
const where = (x, y) => p.evaluate(([x, y]) => { const e = window.__tunnel.experience, v = e.sheet.mesh.localToWorld(e.sheet.mesh.position.clone().set((x - 0.5) * 0.0762, (0.5 - y) * 0.0762, 0)).project(e.engine.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }, [x, y]);
const tap = (x, y) => (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));

if (kind === "after") {
  await p.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("subway_therapy_demo_v1", JSON.stringify([{ id: "mine-1", imageUrl: "", color: "yellow", x: 301000, y: 1500, rotation: 2, createdAt: new Date().toISOString(), moderationStatus: "approved", flagCount: 0, kind: "text", text: "Back again" }])); } });
  await p.goto(`${url}/tunnel?gl&quality=low`);
  check("still there after reloading", await p.waitForFunction(() => window.__tunnel?.experience.status.ritual.spent, null, { timeout: 60000 }).then(() => true, () => false));
  check("yours is on the wall", await p.evaluate(() => window.__tunnel.experience.wall.notes.some((n) => n.id === "mine-1")));
  check("no second note is offered", (await p.getByRole("button", { name: "Write a note" }).count()) === 0);
  await p.evaluate(() => window.__tunnel.experience.take()); await settle(4200); await shot("spent"); check("table is put away", (await stage()) === "roam" && await p.evaluate(() => !window.__tunnel.engine.world.props[0].visible));
  await press("Start the demo again"); await settle(400); check("demo starts again", await p.evaluate(() => !window.__tunnel.experience.status.ritual.spent && !window.__tunnel.experience.wall.notes.some((n) => n.id.startsWith("mine"))));
  await b.close(); process.exit(bad ? 1 : 0);
}
await p.goto(`${url}/tunnel?gl&quality=low&n=1500`);
await p.waitForFunction(() => window.__tunnel?.experience, null, { timeout: 60000 }); await settle(700);
const count = await p.evaluate(() => window.__tunnel.experience.wall.notes.length);
await press("Write a note"); check("picks up a note at the table", await at("write")); await settle(1300); await shot("1-write");
const size = await p.evaluate(() => window.__tunnel.experience.sheet.mesh.position.z); check("note is held up to write on", size < -0.05 && size > -0.4, size.toFixed(3));
await p.getByLabel("Your note", { exact: true }).fill("The L was late and I met you"); await settle(300);
await p.getByRole("radio", { name: "pink paper" }).click(); await p.getByRole("radio", { name: "blue pen" }).click();
const pts = Array.from({ length: 22 }, (_, i) => { const t = (i / 21) * Math.PI * 2; return [0.78 + 0.008 * 16 * Math.sin(t) ** 3 * 0.8, 0.82 - 0.0065 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
const px = []; for (const q of pts) px.push(await where(...q));
if (phone) { const d = await c.newCDPSession(p); const t = (type, q) => d.send("Input.dispatchTouchEvent", { type, touchPoints: q ? [{ x: q[0], y: q[1], id: 1 }] : [] }); await t("touchStart", px[0]); for (const q of px.slice(1)) await t("touchMove", q); await t("touchEnd"); }
else { await p.mouse.move(...px[0]); await p.mouse.down(); for (const q of px.slice(1)) await p.mouse.move(...q); await p.mouse.up(); }
await settle(300); const marks = await p.evaluate(() => { const e = window.__tunnel.experience; return { ...e.status.draft, strokes: e.draft.strokes.length, points: e.draft.strokes[0]?.points.length }; });
check("words and drawing share the note", marks.strokes === 1 && marks.points > 12 && marks.color === "pink" && marks.ink === "blue", JSON.stringify(marks)); await shot("2-written");
await press("Done"); check("carries it", await at("carry")); await settle(1200); await shot("3-carry");
await press("Find a spot"); check("holds it to the wall", await at("aim")); await settle(3800); await shot("4-aim");
const free = await p.evaluate(() => { const e = window.__tunnel.experience, s = e.spot; return Math.min(...e.wall.notes.map((n) => Math.max(Math.abs(n.x - s.x), Math.abs(n.y - s.y)))); }); check("spot doesn't cover another note", free > 0.0762 * 0.6, free.toFixed(3));
await press("Stick it here"); check("sticks", await at("roam")); await settle(1300); await shot("5-stuck");
const now = await p.evaluate(() => { const e = window.__tunnel.experience; return { n: e.wall.notes.length, spent: e.status.ritual.spent, mine: e.wall.notes.filter((q) => q.id.startsWith("mine")).length }; });
check("one more note, and the day is used", now.n >= count && now.mine === 1 && now.spent, JSON.stringify(now));
check("demo posts nothing", posts.length === 0, posts.join());
const mine = await p.evaluate(() => { const e = window.__tunnel.experience, n = e.wall.notes.at(-1), v = e.sheet.mesh.position.clone().set(n.x, n.y, 0).project(e.engine.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; });
await tap(...mine); check("leans in to read it", await at("read")); await settle(2200); await shot("6-read");
await press("Step back"); check("steps back", await at("roam"));
await b.close(); process.exit(bad ? 1 : 0);
