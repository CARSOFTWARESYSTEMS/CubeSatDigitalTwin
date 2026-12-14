// Narration, music and the quiet sound of rooms and weather. Three persistent audio elements, started by the viewer's own
// click (browsers ask for that, and an iPhone then keeps allowing them). The narration is on the film's clock (clock.ts);
// the others only go along. They are mastered at their playing level (scripts/build-concept-score.py): an iPhone does not
// let a page change the volume, and the voice must stay clear there too.
import type { FilmClock } from "../../../three/src/concept/clock";
import { durationOf, leadOf, speechOf } from "../../../three/src/concept/cues";

const QUIET = 0.5, FULL = 1, PATIENCE_MS = 9000;
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
/** Scenes on the ground with a sound of their own, and the part of the scene after which it is gone. Space has none. */
export const AIR: Readonly<Record<number, readonly [file: string, until?: number]>> = { 3: ["air-valley"], 4: ["air-rain"], 5: ["air-rain", 0.42], 18: ["air-room"], 19: ["air-room"], 20: ["air-room"], 31: ["air-room"], 32: ["air-room"], 33: ["air-room"] };

export class Sound {
  private readonly voice = typeof Audio === "undefined" ? null : new Audio();
  private readonly score = typeof Audio === "undefined" ? null : new Audio();
  private readonly air = typeof Audio === "undefined" ? null : new Audio(); private airFile = "";
  /** False where the page may not set a volume (iPhone, iPad): the others then start and stop without a fade. */
  private fades = true;
  private readonly files = new Map<number, Promise<string | null>>();
  private ask = 0; private wait = 0; private n = 0; private on = false; private playing = true; private wanted = false; private timer = 0; private open = false;

  constructor(private readonly folder: string, private readonly clock: FilmClock, private readonly missing: () => void = () => undefined) {
    if (this.voice) this.voice.preload = "auto";
    for (const a of [this.score, this.air]) if (a) { a.preload = "none"; a.loop = true; a.volume = 0; this.fades = a.volume === 0; }
  }
  /** Must be called from a click or a key press. */
  unlock() {
    if (this.open || !this.voice || !this.score || !this.air) return; this.open = true;
    if (!this.voice.src) this.voice.src = SILENCE; void this.voice.play().catch(() => undefined);
    this.score.src = `${this.folder}/score.m4a`; void this.score.play().then(() => { if (!this.wanted || !this.playing) this.score!.pause(); }).catch(() => undefined);
    this.air.src = SILENCE; void this.air.play().catch(() => undefined); this.level();
  }
  private file(n: number): Promise<string | null> {
    let p = this.files.get(n);
    if (!p) { p = fetch(`${this.folder}/${String(n).padStart(2, "0")}.m4a`).then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : null)).catch(() => null); this.files.set(n, p); }
    return p;
  }
  /** The scene on screen, whether it is spoken, and the one to fetch next. */
  scene(n: number, on: boolean, next: number | null) {
    this.n = n; this.on = on; const v = this.voice, ask = ++this.ask; this.clock.voice = null; this.clock.hold = null; v?.pause(); this.level(); window.clearTimeout(this.wait);
    if (!v || !on || !speechOf(n)) return;
    // The picture waits for its first word, but not for ever: without it the film goes on with its captions.
    const without = () => { if (this.ask !== ask) return; this.ask++; this.clock.hold = null; this.files.delete(n); this.missing(); };
    this.clock.hold = leadOf(n); this.wait = window.setTimeout(without, PATIENCE_MS);
    void this.file(n).then((url) => {
      if (this.ask !== ask) return;
      window.clearTimeout(this.wait); if (!url) { without(); return; }
      this.clock.hold = null; v.src = url; this.clock.voice = { el: v, lead: leadOf(n) }; this.clock.seek(this.clock.t);
      if (next && speechOf(next)) void this.file(next);
      for (const [k, p] of this.files) if (k < n - 1 || k > n + 2) { this.files.delete(k); void p.then((u) => { if (u) URL.revokeObjectURL(u); }); }
    });
  }
  music(on: boolean) { this.wanted = on; this.level(); }
  pause() { this.playing = false; this.level(); }
  resume() { this.playing = true; this.level(); }
  /** Moves the two levels towards their goals: the music lower while someone speaks, the room only where there is one. */
  private level() {
    window.clearInterval(this.timer); const s = this.score, a = this.air; if (!s || !a || !this.open) return;
    const step = () => {
      const on = this.wanted && this.playing, air = AIR[this.n], speaks = !!this.voice && !this.voice.paused && !this.voice.ended;
      const heard = !!air && this.clock.t < durationOf(this.n) * (air[1] ?? 2), same = !!air && this.airFile === air[0];
      const done = [this.move(s, !on ? 0 : speaks ? QUIET : FULL), this.move(a, on && heard && same ? 1 : 0)];
      if (on && heard && !same && a.paused) { this.airFile = air[0]; a.src = `${this.folder}/${air[0]}.m4a`; }
      if (!this.wanted || !this.playing) { if (done[0] && done[1]) window.clearInterval(this.timer); }
    };
    this.timer = window.setInterval(step, 60); step();
  }
  /** One step of a fade; true when the element has come to rest in silence. */
  private move(a: HTMLAudioElement, goal: number): boolean {
    if (goal > 0 && a.paused && a.src) void a.play().catch(() => undefined);
    if (!this.fades) { if (goal === 0 && !a.paused) a.pause(); return goal === 0; }
    const d = goal - a.volume; a.volume = Math.max(0, Math.min(1, Math.abs(d) < 0.01 ? goal : a.volume + d * 0.07));
    if (goal === 0 && a.volume === 0) { if (!a.paused) a.pause(); return true; }
    return false;
  }
  dispose() { this.ask++; window.clearTimeout(this.wait); window.clearInterval(this.timer); this.clock.voice = null; this.clock.hold = null; for (const a of [this.voice, this.score, this.air]) { a?.pause(); a?.removeAttribute("src"); } this.files.forEach((p) => void p.then((u) => { if (u) URL.revokeObjectURL(u); })); this.files.clear(); }
}
