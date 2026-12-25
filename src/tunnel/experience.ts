import * as THREE from "three/webgpu";
import { smoothstep, uniform, uv, vec3, vec4 } from "three/tsl";
import type { InkColor, NoteColor } from "@/lib/types";
import { DIMS, NOTE_SIZE } from "./dims";
import type { Engine } from "./engine";
import { Draft } from "./notes/draft";
import { Sheet, type Pose } from "./notes/sheet";
import type { Shelf } from "./notes/shelf";
import { freeSpot, noteAt } from "./notes/spots";
import { Sound } from "./audio/sound";
import { Player } from "./player";
import { START, next, type Ritual, type Step } from "./ritual";
import type { N } from "./tsl";
import { EYE, planTrip, trace, type Hit } from "./walk";
import type { Pinned, Wall } from "./wall";
import { POSTERS, posterAt, type Page } from "./world/posters";
import { returnCard } from "./world/props";

const FLAT = new THREE.Quaternion(), LYING = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const turned = (rot: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot);

/** What the page around the scene needs to know. */
export interface Status { ritual: Ritual; draft: { color: NoteColor; ink: InkColor; text: string; empty: boolean } | null; reading: Pinned | null; moved: boolean; toast: { id: number; text: string; bad: boolean } | null }

/** Joins the scene to the visitor: what a tap means, and what happens next. */
export class Experience {
  readonly player: Player;
  readonly sheet = new Sheet();
  readonly sound = new Sound();
  /** A poster was reached: open its page, or go there. */
  onPage: ((page: Page) => void) | null = null;
  onGo: ((path: string) => void) | null = null;
  status: Status = { ritual: START, draft: null, reading: null, moved: false, toast: null };
  /** The part of the screen left free for the note while writing or reading, in pixels. */
  private frame = { top: 70, bottom: 200 };
  private readonly listeners = new Set<() => void>();
  private readonly ring: THREE.Mesh; private readonly glow = uniform(0);
  private readonly rays = new THREE.Raycaster();
  private readonly card = returnCard();
  private readonly off: (() => void)[] = [];
  private draft: Draft | null = null;
  private spot: { x: number; y: number; rot: number } | null = null;
  /** Something to do once the visitor gets there. */
  private after: (() => void) | null = null;
  private pen: number | null = null; private began = 0; private seen = 0; private toasts = 0;

  constructor(readonly engine: Engine, readonly wall: Wall, private readonly shelf: Shelf) {
    const d: N = (uv() as N).sub(0.5).length().mul(2), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.colorNode = (vec4 as N)(vec3(1.5, 1.45, 1.3), smoothstep(0.62, 0.72, d).mul(smoothstep(0.96, 0.86, d)).mul(this.glow as N)); m.toneMapped = false;
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), m);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.006; this.ring.renderOrder = 3; this.ring.visible = false;
    engine.world.scene.add(this.ring, this.sheet.group, this.card.mesh);

    this.player = new Player(engine.camera, engine.canvas);
    this.player.onTap = (x, y) => this.tap(x, y);
    this.player.onStep = (pace) => this.sound.step(pace);
    for (const k of ["pointerup", "keydown"] as const) { window.addEventListener(k, this.sound.wake); this.off.push(() => window.removeEventListener(k, this.sound.wake)); }
    this.listenForInk(engine.canvas); this.pointOut(engine.canvas);
    wall.onChange = () => this.hang();
    const start = { ...this.player.body };
    engine.onFrame = (dt, now) => {
      this.player.update(dt); engine.camera.updateMatrixWorld();
      if (this.after && !this.player.travelling) { const f = this.after; this.after = null; f(); }
      this.hold(dt); this.sound.hear(this.player.body.x, this.player.body.z, this.player.yaw);
      const g = this.glow as unknown as { value: number }; g.value *= Math.exp(-dt * (this.player.travelling ? 0.8 : 5)); this.ring.visible = g.value > 0.02;
      if (!this.status.moved && Math.hypot(this.player.body.x - start.x, this.player.body.z - start.z) > 0.8) this.tell({ moved: true });
      if (now - this.seen > 0.25) { this.seen = now; const c = engine.camera.position; wall.visit(c.x); if (shelf.look(wall.notes, c.x, c.y, c.z)) engine.papers.mark(wall.notes); }
      if (shelf.work(wall.notes)) engine.papers.mark(wall.notes);
    };
    void this.refresh();
  }

  leaveRoom(top: number, bottom: number): void { this.frame = { top, bottom }; }
  steer(x: number, y: number): void { this.player.stick.x = x; this.player.stick.y = y; }

  /**
   * Gets everything ready before the tunnel is shown, including things that are
   * hidden at first, so nothing stalls the first time it appears.
   */
  async warm(progress: (part: number) => void = () => {}): Promise<void> {
    const hidden = [this.ring, this.card.mesh, this.sheet.group, this.sheet.veil], was = hidden.map((o) => o.visible);
    this.ring.frustumCulled = this.card.mesh.frustumCulled = false; hidden.forEach((o) => { o.visible = true; });
    const c = this.engine.camera.position; this.shelf.look(this.wall.notes, c.x, c.y, c.z, true);
    // The nearest few hundred now; the rest are written in as you arrive.
    const enough = Math.max(0, this.shelf.waiting - 320), all = Math.max(1, this.shelf.waiting - enough);
    for (let left = this.shelf.waiting; left > enough; left = this.shelf.waiting) { this.shelf.work(this.wall.notes, 24); progress(0.3 * (1 - (left - enough) / all)); await new Promise((r) => setTimeout(r, 0)); }
    this.shelf.begin(this.engine.renderer); this.sheet.begin(this.engine.renderer); this.engine.papers.set(this.wall.notes);
    await this.engine.prepare((k) => progress(0.3 + 0.65 * k));
    this.engine.draw(0); hidden.forEach((o, i) => { o.visible = was[i]; }); progress(1);
  }

  /** Stands still while a menu or page is open over the tunnel. */
  wait(yes: boolean): void { if (yes) this.player.halt(); this.player.enabled = !yes && this.status.ritual.stage !== "write"; }

  // ---- Telling the page
  subscribe = (f: () => void): (() => void) => { this.listeners.add(f); return () => this.listeners.delete(f); };
  private tell(s: Partial<Status>): void { this.status = { ...this.status, ...s }; this.listeners.forEach((f) => f()); }
  private step(s: Step): boolean { const r = next(this.status.ritual, s), moved = r !== this.status.ritual; if (moved) { this.tell({ ritual: r, reading: r.stage === "read" ? this.status.reading : null }); this.dressTable(); } return moved; }
  private say(text: string, bad = false): void { this.tell({ toast: { id: ++this.toasts, text, bad } }); }
  private showDraft(): void { const d = this.draft; if (d) this.sheet.draw(d); this.tell({ draft: d && { color: d.color, ink: d.ink, text: d.text, empty: d.empty } }); }

  async refresh(): Promise<void> { const s = await this.wall.session(); this.step({ type: "session", ...s }); }
  private hang(): void { const c = this.engine.camera.position; this.shelf.look(this.wall.notes, c.x, c.y, c.z, true); this.engine.papers.set(this.wall.notes); }

  private dressTable(): void {
    const { spent, wait } = this.status.ritual, busy = this.status.ritual.stage === "send";
    const put = spent && !busy;
    this.engine.world.props.forEach((g) => { g.visible = !put; }); this.card.mesh.visible = put;
    if (put) this.card.say(["Thank you for today’s note.", wait ? `Come back in ${wait}.` : "Come back tomorrow."]);
  }

  // ---- Taking and writing
  /** Walks to the table and picks up a note. */
  take(color?: NoteColor): void {
    if (this.status.ritual.spent) { this.say(this.status.ritual.wait ? `One note a day. Come back in ${this.status.ritual.wait}.` : "One note a day. Come back tomorrow."); this.goTo({ surface: "table", x: 0, y: DIMS.table.h, z: DIMS.table.z, distance: 1 }); return; }
    if (this.status.ritual.stage === "read") this.leave();
    if (this.status.ritual.stage !== "roam") return;
    const pads = this.pads(), pad = color ? pads.find((p) => p.userData.pad === color) : pads[Math.floor(Math.random() * pads.length)];
    const begin = (): void => {
      if (!this.step({ type: "take" })) return;
      this.draft = new Draft((color ?? pad?.userData.pad ?? "yellow") as NoteColor); this.began = performance.now();
      const at = pad ? pad.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, DIMS.table.h, DIMS.table.z);
      this.player.enabled = false; this.player.halt(); this.sheet.fixed = null; this.sheet.appear(this.engine.camera, at.setY(at.y + 0.008), LYING); this.sheet.veiled = true; this.showDraft(); this.sound.peel();
    };
    const b = this.player.body, close = Math.hypot(b.x - DIMS.table.x, b.z - DIMS.table.z) < 1.5;
    if (!close) this.goTo({ surface: "table", x: 0, y: DIMS.table.h, z: DIMS.table.z, distance: 1 });
    else this.player.face(Math.atan2(b.x - DIMS.table.x, b.z - DIMS.table.z), -0.62);
    this.after = begin;
  }
  private pads(): THREE.Object3D[] { const out: THREE.Object3D[] = []; this.engine.world.props[0]?.traverse((o) => { if (o.userData.pad) out.push(o); }); return out; }

  setText(t: string): void { if (this.draft && t.length > this.draft.text.length) this.sound.scribble(0.5); this.draft?.setText(t); this.showDraft(); }
  setInk(i: InkColor): void { if (this.draft) { this.draft.ink = i; this.showDraft(); } }
  setColor(c: NoteColor): void { if (this.draft) { this.draft.color = c; this.showDraft(); } }
  undo(): void { this.draft?.undo(); this.showDraft(); }

  putBack(): void { if (!this.step({ type: "putBack" })) return; this.draft = null; this.spot = null; this.sheet.hide(); this.release(); this.showDraft(); this.sound.rustle(); }
  finish(): void { if (this.draft?.empty !== false || !this.step({ type: "finish" })) return; this.sheet.veiled = false; this.release(); this.player.face(this.player.yaw, 0); }
  private release(): void { this.player.enabled = true; this.player.lean.x = this.player.lean.y = this.player.lean.z = 0; }

  private listenForInk(el: HTMLElement): void {
    const on = (k: "pointerdown" | "pointermove" | "pointerup" | "pointercancel", f: (e: PointerEvent) => void): void => { el.addEventListener(k, f); this.off.push(() => el.removeEventListener(k, f)); };
    const at = (e: PointerEvent, slack: number): { x: number; y: number } | null => { this.aimRay(e.clientX, e.clientY); return this.sheet.touch(this.rays, slack); };
    on("pointerdown", (e) => {
      if (this.status.ritual.stage !== "write" || this.pen !== null || performance.now() - this.began < 350) return;
      const p = at(e, 0); if (p && this.draft) { this.pen = e.pointerId; this.draft.down(p.x, p.y, e.timeStamp); this.showDraft(); }
    });
    on("pointermove", (e) => {
      if (e.pointerId !== this.pen || !this.draft) return;
      for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(q, 0.02); if (p) this.draft.move(Math.min(0.995, Math.max(0.005, p.x)), Math.min(0.995, Math.max(0.005, p.y)), q.timeStamp, q.pointerType === "pen" ? q.pressure : 0.5); }
      this.sound.scribble(Math.min(1, Math.hypot(e.movementX, e.movementY) / 24)); this.sheet.extend(this.draft);
    });
    const up = (e: PointerEvent): void => { if (e.pointerId === this.pen) { this.pen = null; this.draft?.up(); this.showDraft(); } };
    on("pointerup", up); on("pointercancel", up);
  }

  // ---- Placing
  /** Holds the note up to the wall at the free place nearest a point. */
  aim(x: number, y: number, clear?: number): void {
    const s = freeSpot({ x, y }, this.wall.notes, 1.6, clear);
    if (!s) { this.say("It’s full just here. Try a little further along.", true); return; }
    if (!this.step({ type: "aim" }) && this.status.ritual.stage !== "aim") return;
    this.spot = { ...s, rot: (Math.random() - 0.5) * 0.14 }; this.sheet.fixed = null;
    this.goTo({ surface: "notes", x: s.x, y: s.y, z: 0, distance: 1 }, false);
  }
  /** Finds a place near where the visitor is looking. */
  aimHere(): void { const c = this.engine.canvas.getBoundingClientRect(), h = this.under(c.left + c.width / 2, c.top + c.height * 0.45); this.aim(h?.surface === "notes" && h.distance < 6 ? h.x : this.player.body.x + 0.35, h?.surface === "notes" && h.distance < 6 ? h.y : 1.4, 1.5); }
  lift(): void { if (this.step({ type: "lift" })) { this.spot = null; this.sheet.fixed = null; } }

  async press(): Promise<void> {
    const { draft, spot } = this; if (!draft || !spot || !this.step({ type: "press" })) return;
    this.sound.press();
    const p = await this.wall.place(draft.export(), spot.x, spot.y, spot.rot);
    if (p.kind === "stuck") { this.draft = null; this.spot = null; this.sheet.hide(); this.step({ type: "stuck" }); this.showDraft(); this.say(p.message); void this.refresh(); return; }
    this.say(p.message, true); this.sound.rustle();
    if (p.kind === "tooSoon") { this.draft = null; this.spot = null; this.sheet.hide(); this.step({ type: "tooSoon", wait: p.wait }); this.showDraft(); void this.refresh(); return; }
    this.sheet.fixed = null;
    if (p.kind === "refused") { this.spot = null; this.step({ type: "refused" }); this.player.enabled = false; this.player.halt(); this.sheet.veiled = true; this.showDraft(); } else this.step({ type: "failed" });
  }

  // ---- Reading
  read(n: Pinned): void {
    const again = this.status.ritual.stage === "read";
    if (!this.step({ type: "read", id: n.id })) return;
    this.tell({ reading: n }); this.sound.rustle();
    if (!again) this.goTo({ surface: "notes", x: n.x, y: n.y, z: 0, distance: 1 }, false, true); else this.player.face(0, 0);
    this.sheet.show(n.color, 0.93 + 0.12 * ((n.seed * 7.31) % 1), (c, s) => this.shelf.paint(c, n, 0, 0, s));
    this.sheet.fixed = { p: new THREE.Vector3(n.x, n.y, 0.016), q: turned(n.rot), curl: n.lift * 0.6 }; this.sheet.appear(this.engine.camera, this.sheet.fixed.p, this.sheet.fixed.q, n.lift);
  }
  leave(): void { if (this.step({ type: "leave" })) { this.sheet.hide(); this.release(); } }
  /** The next note along, for reading one after another. */
  beside(way: 1 | -1): void {
    const n = this.status.reading; if (!n) return;
    const q = this.wall.notes.filter((o) => (o.x - n.x) * way > 0.03).map((o) => ({ o, d: Math.abs(o.x - n.x) + Math.abs(o.y - n.y) * 2.2 })).sort((a, b) => a.d - b.d)[0];
    if (q) { const b = this.player.body; this.read(q.o); if (Math.abs(q.o.x - b.x) > 0.5) this.goTo({ surface: "notes", x: q.o.x, y: q.o.y, z: 0, distance: 1 }, false, true); }
  }

  // ---- Every frame
  private hold(dt: number): void {
    const { stage } = this.status.ritual, c = this.engine.camera, el = this.engine.canvas, W = Math.max(1, el.clientWidth), H = Math.max(1, el.clientHeight), tan = Math.tan((c.fov * Math.PI) / 360);
    const free = Math.max(120, H - this.frame.top - this.frame.bottom), up = (H / 2 - (this.frame.top + free / 2)) / (H / 2);
    if (stage === "write") {
      const px = Math.min(W * 0.88, free * 0.96, 620), z = (NOTE_SIZE * H) / (2 * tan * px);
      this.sheet.want = { p: new THREE.Vector3(0, up * z * tan, -z), q: FLAT, curl: 0 };
    } else if (stage === "carry") {
      // Low in the corner your thumb isn't using, tipped as if held.
      const z = 0.34, px = (NOTE_SIZE * H) / (2 * tan * z), y = tan * z * (-1 + (2 * (172 + px * 0.6)) / H), x = tan * z * ((W - 2 * (px * 0.62 + 6)) / H);
      const sway = this.player.calm ? 0 : Math.sin(performance.now() / 900) * 0.0025;
      this.sheet.want = { p: new THREE.Vector3(x, y + sway, -z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, -0.28, 0.1 + sway * 6)), curl: 0.008 };
    } else if ((stage === "aim" || stage === "send") && this.spot) {
      const s = this.spot, away = stage === "send" ? 0.0019 : 0.03, inv = c.quaternion.clone().invert();
      const w: Pose = { p: new THREE.Vector3(s.x, s.y, away), q: turned(s.rot), curl: stage === "send" ? 0.013 : 0.004 };
      this.sheet.want = { p: w.p.clone().sub(c.position).applyQuaternion(inv), q: inv.multiply(w.q), curl: w.curl };
    } else if (stage === "read" && this.status.reading) {
      const n = this.status.reading, px = Math.min(W * 0.66, free * 0.86, 460), z = (NOTE_SIZE * H) / (2 * tan * px), b = this.player.body;
      this.player.lean.x = n.x - b.x; this.player.lean.y = n.y - EYE - up * z * tan; this.player.lean.z = z - b.z;
    }
    this.sheet.update(dt, c, stage === "send" ? 16 : stage === "write" ? 7 : 9);
  }

  // ---- Pointing
  private aimRay(x: number, y: number): void {
    const b = this.engine.canvas.getBoundingClientRect(); this.engine.camera.updateMatrixWorld();
    this.rays.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.engine.camera);
  }
  /** What is under a point on the screen. */
  under(x: number, y: number): Hit | null {
    this.aimRay(x, y); const { origin: o, direction: d } = this.rays.ray;
    return trace({ ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z });
  }

  /** `level` looks straight at the wall, because the eye itself moves to the note. */
  private goTo(hit: Hit, mark = true, level = false): void {
    const trip = planTrip(this.player.body, hit); if (!trip) return;
    if (level) trip.face = { yaw: 0, pitch: 0 };
    // Glance towards a place on the wall rather than staring up at the pipes.
    else if (hit.surface === "notes" && trip.face) trip.face.pitch *= 0.4;
    this.after = null; this.player.go(trip);
    if (mark) { const end = trip.stops[trip.stops.length - 1]; this.ring.position.x = end.x; this.ring.position.z = end.z; (this.glow as unknown as { value: number }).value = 0.75; }
  }

  private tap(x: number, y: number): void {
    const hit = this.under(x, y), { stage } = this.status.ritual; if (!hit || stage === "write" || stage === "send") return;
    if (stage === "read") { const n = hit.surface === "notes" ? noteAt(hit, this.wall.notes) : null; if (n && n !== this.status.reading) this.read(n); else this.leave(); return; }
    if (stage === "carry" || stage === "aim") {
      if (hit.surface === "notes" && hit.distance < 7) this.aim(hit.x, hit.y);
      else { if (stage === "aim") this.lift(); this.goTo(hit); }
      return;
    }
    if (hit.surface === "table" || (hit.surface === "notes" && hit.distance < 4.5 && this.overTable(x, y))) { this.take(this.padUnder(x, y)); return; }
    const n = hit.surface === "notes" && hit.distance < 4.5 ? noteAt(hit, this.wall.notes) : null;
    if (n) { this.read(n); return; }
    const poster = hit.surface === "posters" && hit.distance < 9 ? posterAt(hit.x, hit.y) : null;
    if (!poster) { this.goTo(hit); return; }
    // Walk up to it first, then it opens.
    this.goTo({ ...hit, x: poster.x, y: 1.44 }); const p = POSTERS[poster.design];
    this.after = () => { if (p.takes) this.take(); else if (p.opens) this.onPage?.(p.opens); else if (p.goes) this.onGo?.(p.goes); };
  }

  /** With a mouse, shows what can be clicked. */
  private pointOut(el: HTMLElement): void {
    let at = 0; const f = (e: PointerEvent): void => {
      if (e.pointerType !== "mouse" || e.buttons || e.timeStamp - at < 60) return; at = e.timeStamp;
      const s = this.status.ritual.stage, hit = s === "send" ? null : this.under(e.clientX, e.clientY);
      const can = s === "write" ? false : s === "carry" || s === "aim" ? hit?.surface === "notes" : hit && (hit.surface === "table" || (hit.surface === "notes" && hit.distance < 4.5 && (noteAt(hit, this.wall.notes) || this.overTable(e.clientX, e.clientY))) || (hit.surface === "posters" && hit.distance < 9 && posterAt(hit.x, hit.y)));
      el.style.cursor = s === "write" ? "crosshair" : can ? "pointer" : "";
    };
    el.addEventListener("pointermove", f); this.off.push(() => el.removeEventListener("pointermove", f));
  }
  private overTable(x: number, y: number): boolean { return this.padUnder(x, y) !== undefined; }
  private padUnder(x: number, y: number): NoteColor | undefined { this.aimRay(x, y); return this.rays.intersectObjects(this.pads(), false)[0]?.object.userData.pad; }

  dispose(): void { this.off.forEach((f) => f()); this.listeners.clear(); this.sound.dispose(); this.player.dispose(); this.wall.dispose(); this.shelf.dispose(); this.sheet.dispose(); this.engine.dispose(); }
}
