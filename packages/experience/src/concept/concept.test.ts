import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { scenarioParameters, simulate } from "@cubetwin/core";
import narration from "../../../three/src/concept/narration.json";
import { captionAt, cue, durationOf, FILM_S, leadOf } from "../../../three/src/concept/cues";
import { FILM } from "../../../three/src/concept/film";
import { Vector3 } from "three";
import { between } from "../../../three/src/cinema/orbit";
import { FilmClock } from "../../../three/src/concept/clock";
import { seg } from "../../../three/src/cinema/timeline";
import { place, shotAt, warp } from "../../../three/src/concept/shots";
import { picturesOf, turnsOf } from "../../../three/src/concept/pictures";
import { ROOM } from "../../../three/src/concept/room";
import { valueAt } from "../../../three/src/concept/story";
import { computeStory } from "./data";
import { DRAWINGS } from "./drawings";
import { ACTS, CHAPTERS, CLOSING, DEMO, LAST, labelOf, parseHash, RESEARCHER, SCENES, spokenOf } from "./manifest";
import { MINUTES } from "./minutes";
import { NOTES } from "./notes";
import { REFERENCES } from "./references";
import { AIR } from "./sound";

const ASSETS = resolve(import.meta.dirname, "../../../../assets/concept-design"), N = Array.from({ length: 49 }, (_, i) => i + 1), two = (n: number) => String(n).padStart(2, "0");

describe("the film's structure", () => {
  it("has exactly 49 scenes in order, in five acts and fifteen chapters besides opening and closing", () => {
    expect(LAST).toBe(49); expect(SCENES.map((s) => s.n)).toEqual(N); expect(FILM.map((s) => s.n)).toEqual(N);
    const covers = (xs: readonly { from: number; to: number }[]) => xs.flatMap((x) => N.filter((n) => n >= x.from && n <= x.to));
    expect(ACTS).toHaveLength(5); expect(covers(ACTS)).toEqual(N); expect(covers(CHAPTERS)).toEqual(N); expect(CHAPTERS.filter((c) => c.n >= 1 && c.n <= 15)).toHaveLength(15);
  });
  it("shows at most three pieces of text in a scene", () => { for (const s of SCENES) expect(s.text.length, s.name).toBeLessThanOrEqual(3); });
  it("describes every scene for people who cannot see it", () => { for (const s of SCENES) { expect(s.what.length, s.name).toBeGreaterThan(20); expect(labelOf(s)).toContain(`Scene ${s.n} of 49`); } });
  it("reads addresses from #1 to #49 and nothing else", () => { expect(parseHash("#1")).toBe(1); expect(parseHash("#49")).toBe(49); for (const h of ["", "#0", "#50", "#x", "#4.5", "#-3"]) expect(parseHash(h), h).toBeNull(); });
  it("keeps every shot, still and word inside its scene", () => {
    for (const s of FILM) {
      const D = durationOf(s.n); expect(s.shots.length, `scene ${s.n}`).toBeGreaterThan(0); expect(s.shots[0]!.at).toBe(0); expect(s.posterS).toBeLessThanOrEqual(D);
      s.shots.forEach((x, i) => { if (i) { expect(x.at, `scene ${s.n}`).toBeGreaterThan(s.shots[i - 1]!.at); expect(x.at).toBeLessThan(D); expect(x.keys, `a later shot of scene ${s.n} needs its own time`).toBeDefined(); } });
      for (const t of [0, D / 2, D]) { const x = shotAt(s, t); expect(Number.isFinite(x.time)).toBe(true); expect(x.mix).toBeGreaterThanOrEqual(0); expect(x.mix).toBeLessThanOrEqual(1); }
      for (const [, from, to] of SCENES[s.n - 1]!.text) { expect(from, `scene ${s.n}`).toBeLessThan(D); if (to !== undefined) expect(to).toBeGreaterThan(from); }
    }
  });
  it("moves time forward only, through the keys of a shot", () => { const w = warp([[0, 0], [2, 1], [4, 6]]); let p = -1; for (let t = 0; t <= 4; t += 0.05) { const v = w(t); expect(v).toBeGreaterThanOrEqual(p); p = v; } expect(w(0)).toBeCloseTo(0); expect(w(4)).toBeCloseTo(6); });
  it("draws only over scenes that exist", () => { for (const k of Object.keys(DRAWINGS)) expect(N).toContain(+k); });
});

describe("narration", () => {
  const files = (narration as unknown as { scenes: Record<string, { dur: number; cues: number[][] }> }).scenes;
  it("has a measured time for every sentence, in order", () => {
    for (const n of N) { const say = spokenOf(n), f = files[String(n)]; if (!say.length) { expect(f, `scene ${n}`).toBeUndefined(); continue; }
      expect(f!.cues, `scene ${n}`).toHaveLength(say.length); f!.cues.forEach(([a, b], i) => { expect(b!).toBeGreaterThan(a!); if (i) expect(a!).toBeGreaterThanOrEqual(f!.cues[i - 1]![1]! - 0.05); expect(b!).toBeLessThanOrEqual(f!.dur + 0.1); }); }
  });
  it("has a sound file for every spoken scene, the music and the rooms, and a still for every scene", () => {
    for (const n of N) { if (spokenOf(n).length) expect(statSync(`${ASSETS}/audio/${two(n)}.m4a`).size, `scene ${n}`).toBeGreaterThan(5000); expect(statSync(`${ASSETS}/stills/${two(n)}.webp`).size, `still ${n}`).toBeGreaterThan(1500); }
    for (const f of ["score", ...new Set(Object.values(AIR).map((a) => a[0]))]) expect(existsSync(`${ASSETS}/audio/${f}.m4a`), f).toBe(true);
  });
  it("gives no sound of a place to anything in space", () => { for (const n of Object.keys(AIR).map(Number)) expect([3, 4, 5, 18, 19, 20, 31, 32, 33]).toContain(n); });
  it("shows the caption that is being spoken", () => { for (const n of [2, 16, 44]) spokenOf(n).forEach((_, i) => expect(captionAt(n, cue(n, i, 0.5)), `scene ${n}`).toBe(i)); expect(captionAt(2, 0)).toBe(-1); expect(leadOf(2)).toBeGreaterThan(5); });
  it("runs for 15 to 18 minutes and waits at the demonstration", () => { expect(FILM_S / 60).toBeGreaterThan(15); expect(FILM_S / 60).toBeLessThan(18); expect(MINUTES).toBe(Math.round(FILM_S / 60)); expect(DEMO).toBe(48); });
});

describe("the battery's story", () => {
  const s = computeStory(simulate(scenarioParameters("nominal")));
  it("finds the extra load as the only explanation within the noise", () => {
    const rms = Object.fromEntries(s.hypotheses.map((h) => [h.id, h.rms * 100])); expect(rms.load).toBeLessThan(1);
    for (const id of ["sun", "age", "cold", "sensor"]) { expect(rms[id], id).toBeGreaterThan(13.5); expect(rms[id], id).toBeLessThan(19); }
  });
  it("ends as the notes of scene 44 say", () => { const min = Object.fromEntries(s.options.map((o) => [o.id, Math.round(o.minSoc * 100)])); expect(min).toEqual({ nothing: 18, reduce: 63, safe: 33 }); for (const v of [63, 33, 18]) expect(NOTES[44]!.science!.join(" ")).toContain(`${v} %`); });
  it("keeps the expected charge near full and lets the faulty one pass both limits", () => { expect(Math.min(...s.expected.soc)).toBeGreaterThan(0.9); expect(valueAt(s.drain, "soc", 0.9)).toBeGreaterThan(0.95); expect(Math.min(...s.drain.soc)).toBeLessThan(s.safeSoc); });
  it("leaves less energy after each orbit as the payload grows", () => { for (let i = 1; i < s.trade.length; i++) { expect(s.trade[i]!.payloadW).toBeGreaterThan(s.trade[i - 1]!.payloadW); expect(s.trade[i]!.balanceWh).toBeLessThan(s.trade[i - 1]!.balanceWh); } });
});

describe("framing beside the titles", () => {
  it("moves a picture only a little, so that nothing leaves the screen", () => {
    const framed = FILM.flatMap((x) => x.shots.filter((y) => y.frame).map((y) => ({ n: x.n, f: y.frame! }))); expect(framed.length).toBeGreaterThan(8);
    for (const { n, f } of framed) { expect(Math.abs(f.right ?? 0), `scene ${n}`).toBeLessThanOrEqual(0.2); expect(Math.abs(f.up ?? 0), `scene ${n}`).toBeLessThanOrEqual(0.25); expect(f.wide ?? 1, `scene ${n}`).toBeGreaterThanOrEqual(1); expect(f.wide ?? 1, `scene ${n}`).toBeLessThanOrEqual(1.3); if (f.till) expect(f.till[1]).toBeGreaterThan(f.till[0]); }
  });
  it("never moves a landscape or a satellite image, which has no more to show", () => { for (const x of FILM) for (const y of x.shots) if (y.frame) expect(turnsOf(y.def), `scene ${x.n}`).toBe(Infinity); });
});

describe("landscapes and satellite images", () => {
  const names = new Set(FILM.flatMap((x) => x.shots.flatMap((y) => [...picturesOf(y.def, "high"), ...picturesOf(y.def, "low")])));
  it("has a file for every picture that a scene asks for, and none that is too large for a phone", () => {
    expect(names.size).toBeGreaterThan(30); for (const f of [...names, ...ROOM]) expect(existsSync(`${ASSETS}/plates/${f}.webp`), f).toBe(true);
    for (const s of FILM) for (const [tier, most] of [["low", 1500], ["high", 2900]] as const) { const kb = [...new Set(s.shots.flatMap((y) => picturesOf(y.def, tier)))].reduce((a, f) => a + statSync(`${ASSETS}/plates/${f}.webp`).size / 1024, 0); expect(kb, `scene ${s.n}, ${tier}`).toBeLessThan(most); }
  });
  it("ships no picture that nothing uses", () => { for (const f of readdirSync(`${ASSETS}/plates`)) if (f.endsWith(".webp")) expect(names.has(f.slice(0, -5)) || (ROOM as readonly string[]).includes(f.slice(0, -5)), f).toBe(true); });
  it("names the source wherever a real image is seen, and says that the film's own place is made", () => {
    for (const s of FILM) { const ids = s.shots.map((y) => y.def), tags = SCENES[s.n - 1]!.tags.map((x) => x[0]).join(" "), all = ids.flatMap((d) => picturesOf(d, "high")); if (all.includes("sat-flood")) { expect(tags, `scene ${s.n}`).toMatch(/Copernicus Sentinel-2/); expect(JSON.stringify(NOTES[s.n]), `notes ${s.n}`).toMatch(/CT-REF-3U did not take them/); } if (all.some((f) => /^(morning|flood|aerial|after|station)-/.test(f))) expect(tags, `scene ${s.n}`).toMatch(/made for the film/); }
  });
  it("does not let a flat picture be turned to its edge", () => { for (const s of FILM) for (const y of s.shots) if (picturesOf(y.def, "high").length) expect(turnsOf(y.def)).toBeLessThanOrEqual(0.05); });
});

describe("details, notes and references", () => {
  it("has notes for every scene and science for every scene that explains something", () => { for (const n of N) expect(NOTES[n]?.point?.length, `scene ${n}`).toBeGreaterThan(20); for (const n of N.filter((x) => ![1, 3, 24, 48, 49].includes(x))) expect(NOTES[n]!.science?.length, `scene ${n}`).toBeGreaterThan(0); });
  it("separates what is computed from what is drawn", () => { for (const n of N.filter((x) => x < 48)) expect((NOTES[n]!.computed?.length ?? 0) + (NOTES[n]!.drawn?.length ?? 0), `scene ${n}`).toBeGreaterThan(0); });
  it("writes equations that can be set", () => { for (const n of N) for (const [tex, why] of NOTES[n]!.maths ?? []) { expect(() => katex.renderToString(tex, { throwOnError: true }), `scene ${n}`).not.toThrow(); expect(why.length).toBeGreaterThan(10); } });
  it("names each reference completely, and uses each", () => { const used = new Set(N.flatMap((n) => NOTES[n]!.refs ?? [])); for (const [id, r] of Object.entries(REFERENCES)) { expect(new URL(r.url).protocol).toBe("https:"); expect(r.title && r.by).toBeTruthy(); expect(used.has(id as never), id).toBe(true); } });
  it("says what it must not claim", () => {
    expect(NOTES[2]!.limits!.join(" ")).toMatch(/has not been built, qualified or flown/); expect(NOTES[46]!.limits!.join(" ")).toMatch(/no propulsion/); expect(NOTES[44]!.ask!.join(" ")).toMatch(/Does CubeTwin send commands\? No/); expect(NOTES[29]!.limits!.join(" ")).toMatch(/No system is completely secure/);
    const words = [...SCENES.flatMap((s) => [...s.text.map((x) => x[0]), ...s.tags.map((x) => x[0]), s.what]), ...N.flatMap(spokenOf)].join(" "); expect(words).not.toMatch(/flight[- ](proven|qualified)|approved by|certified|endorsed|fully secure|guarantee/i);
  });
});

describe("every frame has a usable camera", () => {
  it("steps over the instants at which the shared camera move ends on a rounding error", () => {
    const from = new Vector3(0.7, 0.3, -0.5), to = new Vector3(1e7, 2e7, 5e6), D = durationOf(24), at = (own: number) => between(from, to, seg(own, 3.2, 9.6));
    const all = Array.from({ length: 40000 }, (_, i) => shotAt(FILM[23]!, D - 0.1 + (0.1 * i) / 40000).time), usual = shotAt(FILM[23]!, D - 2).time, bad = all.filter((t) => !Number.isFinite(at(t).x)); expect(bad.length).toBeGreaterThan(0);
    for (const t of [...bad, usual]) {
      const st = { cam: { pos: new Vector3() }, craft: { state: { scale: 1, position: new Vector3() } }, begin: () => undefined }; let used = NaN;
      place(st as never, { update: (x: number) => { used = x; st.cam.pos.copy(at(x)); } }, t); expect(Number.isFinite(st.cam.pos.length()), String(t)).toBe(true); expect(used - t).toBeLessThan(0.006);
      if (t === usual) expect(used).toBe(t);
    }
  });
});

describe("boundaries", () => {
  it("ends with the same words as the Presentation's slide 49", async () => {
    const { EMAIL, FOUNDERS, PLACE, SITE, SPEAKER } = await import("../presentation/slides");
    expect(CLOSING).toEqual({ site: SITE.label, href: SITE.href, email: EMAIL, place: PLACE, founders: FOUNDERS }); expect(RESEARCHER.company).toBe(SPEAKER.organisation);
  });
  it("does not change or extend the Presentation's and the Keynote's own files", () => { for (const f of ["ConceptDesign.tsx", "Overlays.tsx", "parts.tsx", "concept.css"]) expect(readFileSync(resolve(import.meta.dirname, f), "utf8"), f).not.toMatch(/from "\.\.\/(presentation|keynote)\/|@import/); });
});

describe("the voice and the picture", () => {
  const voice = () => { const el = { paused: true, ended: false, readyState: 4, currentTime: 0, duration: 10, plays: 0, play() { el.paused = false; el.plays++; return Promise.resolve(); }, pause() { el.paused = true; } }; return el; };
  const run = (clock: FilmClock, from: number, frames: number, each?: () => void) => { for (let i = 1; i <= frames; i++) { clock.advance(from + i * 20); each?.(); } return from + frames * 20; };
  it("waits for its first word while the narration is loading, then starts it once", () => {
    const clock = new FilmClock(), el = voice(); clock.hold = 1.3; let now = run(clock, 1, 200); expect(clock.t).toBe(1.3);
    clock.hold = null; clock.voice = { el: el as unknown as HTMLMediaElement, lead: 1.3 }; let before = clock.t;
    now = run(clock, now, 100, () => { if (!el.paused) el.currentTime += 0.02; expect(clock.t).toBeGreaterThanOrEqual(before); before = clock.t; }); expect(el.plays).toBe(1); expect(clock.t).toBeGreaterThan(3);
    el.ended = true; el.paused = true; run(clock, now, 100); expect(el.plays).toBe(1);
  });
  it("goes on without a narration that cannot be loaded", () => { const clock = new FilmClock(); clock.hold = 1.3; const now = run(clock, 1, 200); clock.hold = null; run(clock, now, 100); expect(clock.t).toBeGreaterThan(3); });
  it("keeps the narration when its start is interrupted", async () => {
    const clock = new FilmClock(), el = voice(); el.play = () => Promise.reject(Object.assign(new Error("interrupted"), { name: "AbortError" })); clock.voice = { el: el as unknown as HTMLMediaElement, lead: 0 };
    run(clock, 1, 3); await Promise.resolve(); await Promise.resolve(); expect(clock.voice).not.toBeNull();
  });
});
