// The film's single WebGL canvas. It uses the cinema engine (../cinema) as it is: the same spacecraft, sky, lights and
// image pipeline. What is new here is time: the film's clock belongs to the page, so that picture, voice and captions
// share it, and the next scene is made ready in small steps while the current one plays.
import { Canvas, useFrame, useStore, useThree } from "@react-three/fiber";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { NoToneMapping, PCFShadowMap, Quaternion, Vector2, Vector3, type Material, type Mesh, type MeshPhysicalMaterial, type Object3D, type Texture, type WebGLRenderer } from "three";
import { trackRendererListeners } from "../releaseRenderer";
import { CraftModel, type CraftRig } from "../cinema/craft";
import { HARNESS_MATS } from "../cinema/craftMaterials";
import { Lighting } from "../cinema/light";
import { DEFAULT_GRADE, Pipeline } from "../cinema/pipeline";
import { Sky, type CinemaEarth } from "../cinema/sky";
import { Stage, type SceneDef, type SceneInstance, type Tier } from "../cinema/stage";
import { offsetOf } from "../cinema/temporal";
import { seg } from "../cinema/timeline";
import type { FilmClock } from "./clock";
import { feed } from "./feed";
import { Dissolve } from "./dissolve";
import { keepPictures, loadPictures, picturesOf, turnsOf, setPictureFolder } from "./pictures";
import { durationOf } from "./cues";
import { FILM } from "./film";
import { asPhotographed } from "./earth";
import { quiet } from "./quiet";
import { furnish, ROOM } from "./room";
import { place, shotAt, type Shot } from "./shots";
import type { FilmData } from "./story";

export interface FilmStats { fps: number; worstMs: number; dpr: number; /** Sizes of the drawn and of the built picture, as a part of the screen's. */ scale: number; mid: number; rate: number; calls: number; triangles: number; geometries: number; textures: number; instances: number }
/** One drawn frame, for text that follows the picture. */
export interface FilmFrame { n: number; t: number; /** 1: black, at the beginning and the end of a scene. */ fade: number; stage: Stage; W: number; H: number; /** Stage unit, px, and whether the screen is taller than wide. */ u: number; tall: boolean }
export interface FilmProps {
  n: number;
  /** The scene to make ready next. */
  next: number | null;
  data: FilmData;
  earth: CinemaEarth;
  /** Folder of the film's own pictures. */
  pictures: string;
  clock: FilmClock;
  /** Fades out at the end of the scene: the film goes on by itself. */
  movie: boolean;
  reducedMotion: boolean;
  tier: Tier;
  still: number | null;
  /** The viewer's own turn of the camera while the film is paused: yaw, pitch (rad), distance factor. */
  look: MutableRefObject<{ yaw: number; pitch: number; zoom: number }>;
  onReady: (n: number) => void;
  onFrame: (f: FilmFrame) => void;
  onStats?: (s: FilmStats) => void;
  onLost?: () => void;
}

const SHADOW: Record<Tier, number> = { high: 3072, medium: 2048, low: 1024 }, STEPS: Record<Tier, number> = { high: 10, medium: 9, low: 7 };
/** Largest drawn picture and largest canvas, pixels. */
const PIXELS: Record<Tier, number> = { high: 4.2e6, medium: 2.2e6, low: 1.3e6 }, CANVAS: Record<Tier, number> = { high: 8.4e6, medium: 5e6, low: 3.3e6 };
const FADE_IN = 0.8, FADE_OUT = 0.7, SETTLE = 40;
/** Scene definitions kept ready; the oldest unused ones are let go. */
const KEEP = 7;
/** `size`: the picture drawn in each frame; `mid`: the one built up from several frames and then sharpened onto the screen; both as a part of the screen's. */
interface Quality { size: number; mid: number; rate: 60 | 30 }
/** Building the full picture of a dense screen takes as long as drawing it; three quarters of it look the same after the sharpening. */
const MIDS = [1, 0.85, 0.72] as const, LOW_MID = MIDS[2];
interface Live { inst: SceneInstance; warm: boolean; /** The GPU was timed on this picture; until then `quality` is taken over from another one. */ timed: boolean; /** Drawn once with every part shown: nothing is left to upload in the middle of the scene. */ drawn: boolean; used: number; quality: Quality }

const SIZE = new Vector2(), OUT = new Vector2(), SHIFT = new Vector2(), FRACTION = new Vector2(), ARM = new Vector3(), SIDE = new Vector3(), TURN = new Quaternion();
const frameOf = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()));
const defsOf = (n: number | null) => (n === null ? [] : [...new Set(FILM[n - 1]!.shots.map((s) => s.def))]);

/** Shows every part of these, also outside the picture, for a compile or a first draw; the answer undoes it. */
function reveal(...roots: Object3D[]): () => void {
  const hidden: Object3D[] = [], culled: Object3D[] = [];
  for (const r of roots) r.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  return () => { hidden.forEach((o) => { o.visible = false; }); culled.forEach((o) => { o.frustumCulled = true; }); };
}

/** One object for every material in these, so that each program can be compiled on its own. */
function users(...roots: Object3D[]): Object3D[] {
  const seen = new Set<Material>(), list: Object3D[] = [];
  for (const r of roots) r.traverse((o) => { const m = (o as { material?: Material | Material[] }).material; if (!m) return; const all = Array.isArray(m) ? m : [m]; if (all.some((x) => !seen.has(x))) { all.forEach((x) => seen.add(x)); list.push(o); } });
  return list;
}

/** Turns the camera about the point it looks at; the picture itself does not change. */
function turn(st: Stage, yaw: number, pitch: number, zoom: number) {
  if (!yaw && !pitch && zoom === 1) return;
  const c = st.cam; ARM.copy(c.pos).sub(c.look);
  SIDE.crossVectors(st.camUp, ARM).normalize();
  TURN.setFromAxisAngle(SIDE, -pitch); ARM.applyQuaternion(TURN); TURN.setFromAxisAngle(st.camUp, yaw); ARM.applyQuaternion(TURN).multiplyScalar(zoom);
  c.pos.copy(c.look).add(ARM);
}

/**
 * The skin and the harness change between solid and clear. three.js compiles a solid material so that it ignores its
 * opacity, and may compile it again at any time; without that define one program serves both states.
 */
/** The solar cells. Real ones carry a coating against reflections; without it, close under a lamp, they would look white instead of blue. */
function cellsOf(rig: CraftRig) {
  const all = new Set<MeshPhysicalMaterial>([rig.mats.base.cell as MeshPhysicalMaterial]);
  rig.root.traverse((o) => { const m = (o as Mesh).material; for (const x of (Array.isArray(m) ? m : m ? [m] : []) as MeshPhysicalMaterial[]) if (x.isMeshPhysicalMaterial && x.iridescenceIOR === 1.38 && x.clearcoat === 1) all.add(x); });
  return [...all].filter(Boolean).map((m) => ({ m, metal: m.metalness, film: m.iridescence }));
}
function clearable(rig: CraftRig) {
  for (const m of [...rig.mats.shellList, ...HARNESS_MATS.map((k) => rig.mats.base[k])] as Material[]) {
    if (m.userData.cdClear) continue;
    const before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, gl) => { before.call(m, s, gl); s.fragmentShader = `#undef OPAQUE\n${s.fragmentShader}`; };
    m.customProgramCacheKey = () => `${key}-clear`; m.userData.cdClear = true; m.needsUpdate = true;
  }
  // Where hardware turns into model the engine draws a bright cyan line; here it is a thin, pale one.
  const line = "vec3( 0.30, 0.72, 1.0 ) * ctEdge * 1.3", thin = "vec3( 0.62, 0.80, 0.94 ) * ctEdge * ctEdge * 0.42", own = new Set<Material>();
  rig.root.traverse((o) => { const m = (o as Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x.userData.ctCinema && !x.userData.cdLine) own.add(x); });
  for (const m of own) {
    const before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, gl) => { before.call(m, s, gl); s.fragmentShader = s.fragmentShader.replace(line, thin); };
    m.customProgramCacheKey = () => `${key}-film`; m.userData.cdLine = true; m.needsUpdate = true;
  }
  // Solder mask as it is under a lamp: a deep colour below a thin, glossy layer. The engine's is made for a brighter page.
  rig.root.traverse((o) => { const m = (o as Mesh).material as MeshPhysicalMaterial | undefined; if (m?.isMeshPhysicalMaterial && m.map && m.clearcoat === 0.45 && m.clearcoatRoughness === 0.28) { m.color.setRGB(0.50, 0.46, 0.50); m.clearcoat = 0.8; m.clearcoatRoughness = 0.14; } });
}

function Director({ p, rig, n, next, data, earth, tier }: { p: MutableRefObject<FilmProps>; rig: CraftRig | null } & Pick<FilmProps, "n" | "next" | "data" | "earth" | "tier">) {
  const gl = useThree((s) => s.gl) as WebGLRenderer, store = useStore();
  const [earthReady, setEarthReady] = useState(false);
  const world = useMemo(() => {
    const pipeline = new Pipeline(2), dissolve = new Dissolve(), sky = asPhotographed(new Sky(STEPS[tier], tier === "low" ? 1600 : 5200, () => setEarthReady(true))), light = new Lighting(gl, SHADOW[tier]);
    return { pipeline, dissolve, sky, light, stage: new Stage(sky, light, pipeline.grade, data, tier, DEFAULT_GRADE) };
  }, [gl, tier, data]);
  const live = useRef(new Map<SceneDef, Live>()), tick = useRef(0);
  const f = useRef({ n: 0, same: 0, at: -1, key: "", clock: 0, slow: 0, good: 0, scene: 0, manual: false, entered: 0, black: 0, def: null as SceneDef | null, /** The last time the picture was made smaller: how fast it was before, and what it was. */ tried: null as { fps: number; was: Quality; of: Live } | null, stuck: false });
  const stats = useRef({ n: 0, acc: 0, worst: 0 });
  /** What the GPU was measured to manage; a new scene starts from here. */
  const base = useRef<Quality | null>(null);
  /** The next scene is being made ready: what that costs says nothing about the scene on screen. */
  const busy = useRef(false);

  useMemo(() => setPictureFolder(p.current.pictures), [p]);
  const cells = useRef<ReturnType<typeof cellsOf>>([]);
  /** The room around the hardware; every scene but the title waits for it. */
  const room = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { let here = true, undo: (() => void) | null = null; room.current = furnish(gl, world.light, world.stage.studio, () => here).then((u) => { if (here) undo = u; else u?.(); }, () => undefined); return () => { here = false; undo?.(); }; }, [world, gl]);
  useEffect(() => { world.sky.load(earth, Math.min(8, gl.capabilities.getMaxAnisotropy())); }, [world, earth, gl]);
  useEffect(() => {
    if (!rig) return;
    clearable(rig); cells.current = cellsOf(rig); world.stage.craft = rig; const home = rig.root.parent; world.stage.scene.add(rig.root);
    return () => { home?.add(rig.root); };
  }, [world, rig]);
  useEffect(() => { const l = live.current; return () => { l.forEach((x) => x.inst.dispose?.()); l.clear(); world.pipeline.dispose(); world.dissolve.dispose(); world.sky.dispose(); world.light.dispose(); world.stage.studio.dispose(); keepPictures(new Set()); }; }, [world]);

  /** Sets the picture of one definition at its own time. */
  const compose = useCallback((def: SceneDef, time: number, shift?: Vector2, o?: { frame?: Shot["frame"]; rest: number; fade: number; look?: { yaw: number; pitch: number; zoom: number }; id: string; t: number }) => {
    const { stage, pipeline } = world, x = live.current.get(def);
    if (!x || !stage.craft) return false;
    const css = gl.getSize(SIZE); stage.aspect = css.x / Math.max(1, css.y);
    live.current.forEach((y, d) => { y.inst.root.visible = d === def; });
    place(stage, x.inst, time); stage.grade.bloom *= 0.6; if (stage.light.setting === "orbit") { stage.light.envIntensity *= 1.35; stage.light.key.intensity *= 1.15; }
    const inside = stage.light.setting === "studio"; for (const c of cells.current) { c.m.metalness = c.metal * (inside ? 0.15 : 1); c.m.iridescence = c.film * (inside ? 0.2 : 1); c.m.specularIntensity = inside ? 0.18 : 1; c.m.clearcoat = inside ? 0.28 : 1; }
    if (o) {
      // A shot that has come to rest keeps a slow breath of motion; a paused one can be looked at from another side.
      const ease = Math.min(1, o.rest / 2), l = o.look;
      const most = turnsOf(def);
      if (most === Infinity) turn(stage, 0.0036 * o.rest * ease + (l?.yaw ?? 0), l?.pitch ?? 0, l?.zoom ?? 1);
      else if (most > 0 && l) turn(stage, most * Math.tanh(l.yaw), most * Math.tanh(l.pitch), Math.min(1.06, Math.max(0.7, l.zoom)));
      stage.grade.fade = 1 - (1 - stage.grade.fade) * (1 - o.fade);
    }
    stage.craft.mats.shared.uLod.value = Math.log2(pipeline.scale) - 0.4; stage.sky.fine = 0.8 * pipeline.scale;
    stage.view.t = o?.t ?? time; stage.view.id = o?.id ?? def.id;
    const g = o?.frame; if (g && stage.tall < 1) { const k = (1 - stage.tall) * (g.till ? 1 - seg(o?.t ?? 0, g.till[0], g.till[1]) : 1), w = 1000 * (1 + k * ((g.wide ?? 1) - 1)), e = (1000 - w) / 2; stage.camera.setViewOffset(1000, 1000, e - k * (g.right ?? 0) * w, e + k * (g.up ?? 0) * w, w, w); } else if (stage.camera.view?.enabled) stage.camera.clearViewOffset();
    stage.commit(gl.getPixelRatio() * pipeline.mid * pipeline.scale, shift);
    // A first scene at night would leave the materials without any shadow map to read.
    if (!stage.light.key.shadow.map) stage.light.key.shadow.needsUpdate = true;
    return true;
  }, [world, gl]);

  const draw = useCallback((sceneN: number, t: number, opening: number) => {
    const { stage, pipeline } = world, q = p.current, s = FILM[sceneN - 1]!, x = f.current, shot = shotAt(s, t), D = durationOf(sceneN);
    const l = live.current.get(shot.shot.def); if (!l?.warm) return false;
    l.used = ++tick.current;
    const exact = q.still !== null || q.reducedMotion || x.manual, out = gl.getDrawingBufferSize(OUT);
    // One size of the built picture for the whole scene: it starts again when that changes.
    pipeline.mid = exact ? 1 : Math.min(...s.shots.map((y) => live.current.get(y.def)?.quality.mid ?? 1));
    pipeline.scale = exact ? Math.min(1, Math.sqrt(PIXELS[tier] / (out.x * out.y))) : Math.min(1, l.quality.size / pipeline.mid);
    const main = pipeline.target(out.x, out.y), key = `${sceneN}|${out.x}|${out.y}|${q.look.current.yaw}|${q.look.current.pitch}|${q.look.current.zoom}`;
    x.same = x.at === t && x.key === key ? x.same + 1 : 0; x.at = t; x.key = key;
    const shift = offsetOf(x.n++, SHIFT), follows = FILM[sceneN]?.enter === "cut";
    const ending = q.movie && !exact && sceneN < 48 && !follows ? seg(t, D - FADE_OUT, D - 0.04) : 0, fade = Math.max(opening, ending);
    gl.info.reset();
    if (!compose(shot.shot.def, shot.time, FRACTION.set(shift.x / main.width, shift.y / main.height), { frame: shot.shot.frame, rest: shot.rest, fade, look: q.look.current, id: `${sceneN}/${shot.index}`, t: shot.time + 0.001 * shot.rest })) return false;
    pipeline.render(gl, stage.scene, stage.camera, shift, stage.view, stage.last, stage.view.cutFrom(stage.last));
    stage.last.copy(stage.view);
    if (shot.mix > 0) world.dissolve.lay(gl, `${sceneN}/${shot.index - 1}`, shot.mix * (1 - ending));
    if (shot.last) world.dissolve.keep(gl, `${sceneN}/${shot.index}`);
    const css = gl.getSize(SIZE), tall = css.y > css.x;
    q.onFrame({ n: sceneN, t, fade, stage, W: css.x, H: css.y, tall, u: tall ? Math.min(css.x / 430, css.y / 800) : Math.min(css.x / 1440, css.y / 810) });
    return true;
  }, [world, gl, compose, p, tier]);

  useEffect(() => store.subscribe((a, b) => { if ((a.size !== b.size || a.viewport.dpr !== b.viewport.dpr) && f.current.scene) draw(f.current.scene, Math.max(0, f.current.at), 0); }), [store, draw]);

  /** Times a frame of a scene at three sizes; the largest picture that keeps the rate follows. */
  const measure = useCallback((def: SceneDef, times: number, at: readonly number[]): Quality => {
    const { pipeline, stage } = world, out = gl.getDrawingBufferSize(OUT), pixels = out.x * out.y, most = Math.min(1, Math.sqrt(PIXELS[tier] / pixels)), least = Math.min(most, 1.2 / gl.getPixelRatio(), Math.sqrt(1.7e6 / pixels)), half = 0.5 * most;
    const cost = (mid: number, size: number, t: number) => {
      pipeline.mid = mid; pipeline.scale = size / mid; let best = 1e9;
      for (let i = 0; i < times; i++) { compose(def, t, FRACTION.set(0, 0)); const t0 = performance.now(); pipeline.render(gl, stage.scene, stage.camera, SHIFT.set(0, 0), stage.view, stage.view, false, false); const sent = performance.now() - t0; pipeline.finish(gl); best = Math.min(best, performance.now() - t0 - 0.6 * sent); }
      return best;
    };
    let found: Quality = { size: most, mid: 1, rate: 60 };
    for (const t of at) {
      // per: time of the drawn pixels; flat: of the built ones; rest: of what depends on neither.
      const large = cost(1, most, t), small = cost(1, half, t), low = cost(LOW_MID, half, t), per = Math.max(0.01, (large - small) / (most * most - half * half)), flat = Math.max(0, (small - low) / (1 - LOW_MID * LOW_MID)), rest = Math.max(0, small - flat - per * half * half);
      const sizeAt = (mid: number, ms: number) => Math.min(most, mid, Math.sqrt(Math.max(0, (ms - rest - flat * mid * mid) / per)));
      const best = (ms: number) => MIDS.map((mid) => ({ mid, size: sizeAt(mid, ms) })).filter((x) => x.size >= Math.min(least, x.mid)).sort((x, y) => y.size + 0.4 * y.mid - x.size - 0.4 * x.mid)[0];
      const a60 = best(12), q: Quality = a60 ? { ...a60, rate: 60 } : { ...(best(19) ?? { mid: LOW_MID, size: Math.min(LOW_MID, least) }), rate: 30 };
      found = { rate: Math.min(q.rate, found.rate) as 60 | 30, mid: Math.min(q.mid, found.mid), size: q.rate < found.rate ? q.size : q.rate > found.rate ? found.size : Math.min(q.size, found.size) };
    }
    pipeline.mid = 1; stage.last.t = 1e9;
    return found;
  }, [world, gl, tier, compose]);

  /** The first draw of a scene with every part shown; the GPU prepares its programs and buffers then, which takes up to half a second. */
  const first = useCallback((def: SceneDef) => {
    const { pipeline, stage } = world, x = live.current.get(def); if (!x || x.drawn || !stage.craft) return;
    const scale = pipeline.scale; compose(def, Math.min(def.posterS, 1e6)); const back = reveal(x.inst.root, stage.craft.root);
    pipeline.scale = 0.25; pipeline.warm(gl, stage.scene, stage.camera); back(); pipeline.scale = scale; x.drawn = true;
  }, [world, gl, compose]);
  const time = useCallback((def: SceneDef, times: number, at: readonly number[]) => {
    const x = live.current.get(def), q = p.current; if (!x || x.timed || q.still !== null || q.reducedMotion) return;
    x.quality = measure(def, times, at); x.timed = true;
    if (!base.current || x.quality.rate < base.current.rate) base.current = { ...x.quality };
  }, [measure, p]);

  // Builds what the current and the next scene need, in steps that each fit between two frames.
  useEffect(() => {
    if (!rig || !earthReady) return;
    let off = false;
    const { stage, pipeline } = world, now = defsOf(n), later = defsOf(next), wanted = [...new Set([...now, ...later])];
    const grounds = [...new Set(wanted.flatMap((d) => d.ground ?? []))];
    const ready = (d: SceneDef) => live.current.get(d)?.warm === true;
    const build = async (def: SceneDef, urgent: boolean) => {
      if (ready(def)) return;
      const pause = () => (urgent ? Promise.resolve() : frameOf());
      await pause(); if (off) return;
      const own = await loadPictures(picturesOf(def, tier), Math.min(8, gl.capabilities.getMaxAnisotropy())); if (off) return;
      if (!urgent) for (const t of own) { await feed(gl, t, frameOf, () => off); if (off) return; }
      let x = live.current.get(def);
      if (!x) { x = { inst: def.create(stage), warm: false, timed: false, drawn: false, used: ++tick.current, quality: { ...(base.current ?? { size: 0.75, mid: 1, rate: 60 }) } }; quiet(x.inst.root); x.inst.root.visible = false; stage.scene.add(x.inst.root); live.current.set(def, x); }
      const mine = x, gone = () => off || live.current.get(def) !== mine, at = Math.min(def.posterS, 1e6), out = gl.getDrawingBufferSize(OUT);
      const compile = (o: Object3D = stage.scene) => { const keep = gl.getRenderTarget(); gl.setRenderTarget(pipeline.target(out.x, out.y)); const c = gl.compileAsync(o, stage.camera, stage.scene).catch(() => undefined); gl.setRenderTarget(keep); return c; };
      // Many programs handed over at once stop the picture of the playing scene for up to half a second; one by one they do not.
      if (!urgent) for (const o of users(stage.scene, mine.inst.root)) {
        compose(def, at); const had = gl.info.programs?.length, kids = o.children; o.children = [];
        const c = compile(o); o.children = kids; if (gl.info.programs?.length === had) continue;
        await c; await frameOf(); if (gone()) return;
      }
      await pause(); if (gone()) return;
      compose(def, at); await compile(); if (gone()) return;
      world.sky.upload(gl); await pause(); if (gone()) return;
      // Once with every part shown, so that nothing is compiled or uploaded in the middle of the scene.
      compose(def, at);
      const back = reveal(mine.inst.root, stage.craft.root), all = compile(); await all.then(() => undefined); back();
      if (gone()) return;
      await pause(); if (gone()) return;
      // The first draw and the timing hold the GPU for a moment. Behind a playing scene that would be seen, so for a scene
      // made ready ahead both wait for the black before it begins.
      if (urgent || p.current.still !== null || p.current.reducedMotion || (next !== null && FILM[next - 1]!.enter === "cut")) first(def);
      if (urgent) time(def, 4, [at, 0.4 * def.revealS]);
      mine.warm = true;
    };
    void (async () => {
      await world.sky.grounds([...new Set([...now.flatMap((d) => d.ground ?? []), ...grounds])]); if (n !== 1) await room.current; if (off) return;
      for (const d of now) { await build(d, true); if (off) return; }
      p.current.onReady(n);
      // The next scene waits until this one has settled.
      await new Promise((ok) => setTimeout(ok, p.current.still !== null ? 0 : 1800));
      // The sky keeps its close-ups to itself; it is shared with the Presentation page and stays as it is.
      for (const t of (world.sky as unknown as { close: Map<string, Texture> }).close.values()) { await feed(gl, t, frameOf, () => off); if (off) return; }
      busy.current = true; for (const d of later) { if (off) return; await build(d, false); } busy.current = false;
      if (!off && next !== null) p.current.onReady(next);
      const spare = [...live.current].filter(([d]) => !wanted.includes(d)).sort((a, b) => a[1].used - b[1].used);
      while (!off && live.current.size > KEEP && spare.length) { const [d, x] = spare.shift()!; x.inst.root.removeFromParent(); x.inst.dispose?.(); live.current.delete(d); await frameOf(); }
      if (!off) keepPictures(new Set([...ROOM, ...[...live.current.keys(), ...wanted].flatMap((d) => picturesOf(d, tier))]));
    })();
    return () => { off = true; busy.current = false; };
  }, [n, next, rig, earthReady, world, gl, compose, first, time, p]);

  // Stills and tests: one finished moment (`settle`) or exactly one frame (`step`).
  useEffect(() => {
    if (p.current.still === null) return;
    const w = window as unknown as { __cdFrame?: { settle: (t: number) => boolean; step: (t: number) => void } };
    w.__cdFrame = {
      settle: (t) => { f.current.manual = true; world.stage.last.t = 1e9; let ok = false; for (let i = 0; i < SETTLE; i++) ok = draw(p.current.n, t, 0); return ok; },
      step: (t) => { f.current.manual = true; draw(p.current.n, t, 0); },
    };
    Object.assign(window, { __cdTimes: (x: number) => ({ poster: FILM[x - 1]!.posterS, length: durationOf(x) }) });
    return () => { delete w.__cdFrame; };
  }, [world, draw, p]);

  useFrame(() => {
    const q = p.current, x = f.current, st = stats.current; if (x.manual) return;
    const now = Number(document.timeline?.currentTime ?? performance.now()), s = FILM[q.n - 1]!, fixed = q.still !== null || q.reducedMotion;
    // A scene begins when everything in it is ready: its time waits.
    if (!s.shots.every((y) => live.current.get(y.def)?.warm)) return;
    const entered = x.scene !== q.n;
    if (entered && !fixed) {
      const fresh = s.shots.map((y) => y.def).filter((d) => { const y = live.current.get(d)!; return !y.timed || !y.drawn; });
      if (fresh.length && (s.enter !== "cut" || fresh.some((d) => !live.current.get(d)!.drawn))) {
        if (x.black !== q.n) { x.black = q.n; gl.setRenderTarget(null); gl.setClearColor(0x000000, 1); gl.clear(); return; }
        const d = fresh[0]!, poster = Math.min(d.posterS, 1e6); first(d); time(d, 2, picturesOf(d, tier).length ? [poster, 0.25 * poster] : [poster]); // a landscape is heavier at its beginning
        gl.setRenderTarget(null); return;
      }
      // The camera goes straight on: so does the picture's size.
      const from = live.current.get(x.def!); if (from) for (const d of fresh) live.current.get(d)!.quality = { ...from.quality };
    }
    const t = q.still ?? (q.reducedMotion ? s.posterS : q.clock.advance(now)), l = live.current.get(shotAt(s, t).shot.def);
    if (!l?.warm) return;
    const dt = x.clock ? Math.max(0, now - x.clock) / 1000 : 1 / 60;
    // One rate for the whole scene: a change between two shots would be felt.
    const rate = s.shots.some((y) => live.current.get(y.def)?.quality.rate === 30) ? 30 : 60;
    if (!entered && dt < (rate === 30 ? 0.0265 : 0.0105)) return;
    x.clock = now;
    x.def = shotAt(s, t).shot.def;
    if (entered) { world.dissolve.drop(); x.tried = null; x.stuck = false; x.scene = q.n; x.entered = t; x.slow = x.good = 0; world.stage.last.t = 1e9; stats.current = { n: 0, acc: 0, worst: 0 }; }
    if (!entered && x.at === t && x.same > SETTLE && q.look.current.yaw === 0 && q.look.current.pitch === 0) return; // complete: nothing left to add
    draw(q.n, t, fixed || s.enter === "cut" ? 0 : 1 - seg(t, x.entered, x.entered + FADE_IN));
    if (entered) return;
    st.n++; st.acc += dt; if (st.n > 4) st.worst = Math.max(st.worst, dt);
    if (st.acc < 1) return;
    const i = gl.info, fps = st.n / st.acc;
    q.onStats?.({ fps, worstMs: st.worst * 1000, dpr: gl.getPixelRatio(), scale: l.quality.size, mid: world.pipeline.mid, rate, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, instances: live.current.size });
    st.n = 0; st.acc = 0; st.worst = 0;
    if (fixed || busy.current || !q.clock.playing || fps >= 0.87 * rate) { x.slow = 0; return; }
    x.slow += fps < 0.75 * rate ? 1.5 : 1; if (x.slow < 3) return;
    x.slow = 0;
    // A smaller picture that is no faster: the time goes elsewhere (another program, the processor). Then it stays sharp.
    if (x.tried && x.tried.of === l && fps < 1.05 * x.tried.fps) { Object.assign(l.quality, x.tried.was); x.tried = null; x.stuck = true; return; }
    if (x.stuck) return;
    if (l.quality.rate === 60) { l.quality.rate = 30; x.tried = null; if (base.current) base.current.rate = 30; return; }
    x.tried = { fps, was: { ...l.quality }, of: l };
    const mid = world.pipeline.mid, next = MIDS.find((m) => m < mid - 0.01);
    if (next) { l.quality.mid = next; l.quality.size = Math.min(next, l.quality.size); } else l.quality.size = Math.max(0.4, l.quality.size * 0.85);
  }, 1);
  return null;
}

function Film(props: FilmProps) {
  const [rig, setRig] = useState<CraftRig | null>(null), craft = useMemo(() => <CraftModel onReady={setRig} />, []), p = useRef(props);
  useLayoutEffect(() => { p.current = props; });
  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => { const f = () => setView({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(CANVAS[props.tier] / Math.max(1, view.w * view.h))));
  return (
    <Canvas frameloop="always" dpr={dpr} shadows={{ type: PCFShadowMap }} gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false }} style={{ pointerEvents: "none" }} aria-hidden="true"
      onCreated={({ gl }) => {
        trackRendererListeners(gl); gl.toneMapping = NoToneMapping; gl.localClippingEnabled = true; gl.info.autoReset = false;
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); p.current.onLost?.(); });
      }}>
      {craft}
      <Director p={p} rig={rig} n={props.n} next={props.next} data={props.data} earth={props.earth} tier={props.tier} />
    </Canvas>
  );
}
/** The page around it changes many times a second; the picture does not depend on that. */
export default memo(Film);
