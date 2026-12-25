import { another, echo, seamless } from "./acoustics";
import bits from "./bits.json";

type Bit = keyof typeof bits;
const STEPS = 8, KEPT = "subway_therapy_sound";
const VERSION = `?v=${process.env.NEXT_PUBLIC_TUNNEL_VERSION ?? "0"}`;

/**
 * Everything you hear. Nothing is loaded or played until the visitor first
 * touches the page, and it stays off for good once they turn it off.
 */
export class Sound {
  private c: AudioContext | null = null;
  private out!: GainNode; private wet!: GainNode; private dry!: GainNode;
  private short: AudioBuffer | null = null; private trains: AudioBuffer[] = [];
  private pen: GainNode | null = null; private penUntil = 0;
  private last = -1; private next = 0; private panner: PannerNode | null = null; private passing = 0;
  private wanted = true; private gone = false;
  onChange: (() => void) | null = null;

  constructor() { try { this.wanted = localStorage.getItem(KEPT) !== "off"; } catch { /* Private mode. */ } document.addEventListener("visibilitychange", this.settle); }
  get on(): boolean { return this.wanted; }

  /** Call from a tap, click or key press; browsers only allow sound from there. */
  wake = (): void => { if (this.wanted && !this.gone) { if (!this.c) this.open(); if (this.c && this.c.state !== "running" && !document.hidden) void this.c.resume().catch(() => {}); } };

  toggle(): void {
    this.wanted = !this.wanted; try { localStorage.setItem(KEPT, this.wanted ? "on" : "off"); } catch { /* Private mode. */ }
    if (this.wanted) this.wake(); this.settle(); this.onChange?.();
  }

  private settle = (): void => {
    const c = this.c; if (!c) return; const quiet = !this.wanted || document.hidden;
    this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(quiet ? 0 : 1, c.currentTime, quiet ? 0.08 : 0.5);
    if (quiet) setTimeout(() => { if (!this.wanted || document.hidden) void c.suspend().catch(() => {}); }, 400); else void c.resume().catch(() => {});
  };

  private open(): void {
    // Sits alongside the visitor's own music, and follows the phone's silent switch.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (session) session.type = "ambient";
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!Context) return;
    const c = (this.c = new Context());
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); this.out.gain.setTargetAtTime(1, c.currentTime, 0.8);
    this.dry = c.createGain(); this.dry.connect(this.out); this.wet = c.createGain();
    const room = c.createConvolver(), ir = c.createBuffer(2, Math.floor(c.sampleRate * 2.1), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) ir.getChannelData(ch).set(echo(c.sampleRate, 2.1, Math.random).subarray(0, ir.length));
    room.buffer = ir; this.wet.connect(room); room.connect(this.out);
    const load = async (name: string): Promise<AudioBuffer> => { const r = await fetch(`/tunnel/${name}.mp3${VERSION}`); if (!r.ok) throw new Error(`Could not load ${name}`); return c.decodeAudioData(await r.arrayBuffer()); };
    void load("bits").then((b) => { this.short = b; }).catch(() => {});
    void load("room").then((b) => {
      const fade = Math.floor(b.sampleRate * 1.2), loop = c.createBuffer(b.numberOfChannels, b.length - fade, b.sampleRate);
      for (let ch = 0; ch < b.numberOfChannels; ch++) loop.getChannelData(ch).set(seamless(b.getChannelData(ch), fade));
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = loop; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(0.3, c.currentTime, 1.5); s.connect(g).connect(this.out); s.start();
    }).catch(() => {});
    void Promise.all([load("train1"), load("train2")]).then((t) => { this.trains = t; this.next = c.currentTime + 9; }).catch(() => {});
  }

  private play(bit: Bit, gain: number, wet: number, rate = 1): void {
    const c = this.c, b = this.short; if (!c || !b || c.state !== "running" || !this.wanted) return;
    const [at, long] = bits[bit], s = c.createBufferSource(), d = c.createGain(), w = c.createGain();
    s.buffer = b; s.playbackRate.value = rate; d.gain.value = gain; w.gain.value = gain * wet; s.connect(d).connect(this.dry); s.connect(w).connect(this.wet); s.start(0, at, long);
  }

  step(pace: number): void { this.last = another(this.last, STEPS, Math.random); this.play(`step${this.last}` as Bit, (0.42 + 0.2 * Math.min(1.6, pace)) * (0.85 + Math.random() * 0.3), 0.75, 0.93 + Math.random() * 0.13); }
  peel(): void { this.play("peel", 0.5, 0.18, 0.97 + Math.random() * 0.06); }
  press(): void { this.play("press", 1.25, 0.35); }
  rustle(): void { this.play("rustle", 0.95, 0.2, 0.95 + Math.random() * 0.1); }

  /** The pen is moving. It falls quiet on its own a moment after the last call. */
  scribble(speed: number): void {
    const c = this.c, b = this.short; if (!c || !b || !this.wanted) return;
    if (!this.pen) { const [at, long] = bits.marker, s = c.createBufferSource(); this.pen = c.createGain(); this.pen.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = at + 0.05; s.loopEnd = at + long - 0.05; s.connect(this.pen).connect(this.dry); s.start(0, s.loopStart); }
    this.pen.gain.setTargetAtTime(Math.min(0.5, 0.12 + speed * 0.5), c.currentTime, 0.02); this.penUntil = c.currentTime + 0.09;
  }

  /** Every frame: where the ears are, and whether a train is due. */
  hear(x: number, z: number, yaw: number): void {
    const c = this.c; if (!c || c.state !== "running") return;
    if (this.pen && this.penUntil && c.currentTime > this.penUntil) { this.pen.gain.setTargetAtTime(0, c.currentTime, 0.04); this.penUntil = 0; }
    const l = c.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = 1.6; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; } else { l.setPosition(x, 1.6, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
    // Trains pass beyond one end of the tunnel or the other.
    if (this.panner) { this.panner.positionX.value = x + this.passing; }
    if (this.trains.length && c.currentTime > this.next) {
      const b = this.trains[Math.random() < 0.6 ? 0 : 1], s = c.createBufferSource(), g = c.createGain(), p = c.createPanner(); this.passing = Math.random() < 0.5 ? -40 : 40; this.panner = p;
      p.panningModel = "HRTF"; p.rolloffFactor = 0; p.positionX.value = x + this.passing; p.positionY.value = 0.5; p.positionZ.value = z; s.buffer = b; s.playbackRate.value = 0.92 + Math.random() * 0.14; g.gain.value = 0.16 + Math.random() * 0.1;
      s.connect(g).connect(p).connect(this.out); g.connect(this.wet); s.start(); this.next = c.currentTime + b.duration + 22 + Math.random() * 45;
    }
  }

  dispose(): void { this.gone = true; document.removeEventListener("visibilitychange", this.settle); void this.c?.close().catch(() => {}); this.c = null; }
}
