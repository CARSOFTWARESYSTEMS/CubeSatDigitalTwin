// The presentation's single WebGL canvas. One renderer, one spacecraft and one sky serve all sixteen scenes; only the
// active scene's extra hardware is in memory, plus the next one while its chapter is being introduced. The loop stops
// when no scene is shown. Scenes are functions of their own time, so pause, replay and stills are exact.
// The canvas has the screen's own pixels from the first slide to the last. What adapts to the device is chosen while a scene
// is prepared, before anyone sees it: first the size of the picture drawn in each frame, down to a size that still holds the
// fine detail; below that the scene plays at an even 30 frames per second instead, so a slow GPU never makes it soft.
import { Canvas, useFrame, useStore, useThree } from "@react-three/fiber";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { NoToneMapping, PCFShadowMap, Vector2, type Object3D, type WebGLRenderer } from "three";
import { trackRendererListeners } from "../releaseRenderer";
import { CraftModel, type CraftRig } from "./craft";
import { Lighting } from "./light";
import { DEFAULT_GRADE, Pipeline } from "./pipeline";
import { SCENES, type SceneId } from "./scenes";
import { Sky, type CinemaEarth } from "./sky";
import { Stage, type CinemaData, type SceneInstance, type Tier } from "./stage";
import { offsetOf } from "./temporal";

export interface CinemaStats { fps: number; worstMs: number; dpr: number; /** Drawn picture over output, each way. */ scale: number; calls: number; triangles: number; geometries: number; textures: number }
export interface CinemaProps {
  /** Scene on screen, and the one to prepare next. */
  scene: SceneId | null;
  prepare: SceneId | null;
  data: CinemaData;
  earth: CinemaEarth;
  /** Keeps the loop running while the picture fades out. */
  active: boolean;
  playing: boolean;
  /** Change to restart the current scene. */
  replay: number;
  reducedMotion: boolean;
  tier: Tier;
  /** A fixed moment (s) instead of playing: stills and tests. */
  still: number | null;
  /** Called with every drawn frame: text that follows the picture (slide 38). Not called for a frame that is only measured. */
  onFrame?: (id: SceneId, t: number, stage: Stage, size: Vector2) => void;
  onReady: (id: SceneId) => void;
  onProgress?: (k: number) => void;
  onStats?: (s: CinemaStats) => void;
  onLost?: () => void;
}

const SAMPLES: Record<Tier, number> = { high: 2, medium: 2, low: 2 };
const SHADOW: Record<Tier, number> = { high: 3072, medium: 2048, low: 1024 };
const STEPS: Record<Tier, number> = { high: 10, medium: 9, low: 7 };
const FADE_IN_S = 0.9;
/** Largest drawn picture, pixels. */
const PIXELS: Record<Tier, number> = { high: 4.2e6, medium: 2.2e6, low: 1.3e6 };
/** Canvas pixels at most. */
const CANVAS: Record<Tier, number> = { high: 8.4e6, medium: 5e6, low: 3.3e6 };
/** The smallest drawn picture over the canvas, each way: 1.2 pixels for every CSS pixel, or 2 million. A smaller one hardly saves time. */
const leastOf = (dpr: number, pixels: number) => Math.min(1, 1.2 / dpr, Math.sqrt(2e6 / pixels));
/** GPU time, ms, that a frame and its temporal pass may take at each rate: the rest of the interval is for the browser. */
const BUDGET = { 60: { frame: 14, output: 2.8 }, 30: { frame: 25, output: 6 } } as const;
type Rate = keyof typeof BUDGET;
/** The temporal pass works on fewer pixels than the canvas has where it would take longer than that, but not on fewer than this. */
const LEAST_MID = 0.75;
/** How a scene is drawn: the picture that is built up over the canvas, the drawn one over that, and the rate. */
interface Quality { mid: number; scale: number; rate: Rate }
/** Frames added up at one moment before a paused or still picture is complete. */
const SETTLE = 40;

function Director({ p, rig, scene, prepare, data, earth, tier }: { p: MutableRefObject<CinemaProps>; rig: CraftRig | null } & Pick<CinemaProps, "scene" | "prepare" | "data" | "earth" | "tier">) {
  const gl = useThree((s) => s.gl) as WebGLRenderer;
  const invalidate = useThree((s) => s.invalidate);
  const [earthReady, setEarthReady] = useState(false);
  const world = useMemo(() => {
    const pipeline = new Pipeline(SAMPLES[tier]);
    const sky = new Sky(STEPS[tier], tier === "low" ? 1600 : 5200, () => setEarthReady(true));
    const light = new Lighting(gl, SHADOW[tier]);
    return { pipeline, sky, light, stage: new Stage(sky, light, pipeline.grade, data, tier, DEFAULT_GRADE) };
  }, [gl, tier, data]);
  const live = useRef(new Map<SceneId, SceneInstance>());
  const t = useRef(0);
  const shown = useRef<{ id: SceneId | null; replay: number }>({ id: null, replay: 0 });
  const warm = useRef(new Set<SceneId>());
  const stats = useRef({ n: 0, acc: 0, worst: 0 });
  /** The last frame put on screen, so that it can be repeated (resize) or left alone (nothing moves). */
  const frame = useRef({ n: 0, same: 0, at: -1, id: "", clock: 0, slow: 0, manual: false });
  const quality = useRef(new Map<SceneId, Quality>());
  /** Shortest time of the temporal pass so far, ms. Another program can only make a measurement longer, so it is repeated. */
  const output = useRef(1e9);
  /** How much longer frames took in play than when they were measured, so that the next scenes start at a rate they can keep. Forgotten little by little. */
  const strain = useRef(1);
  const store = useStore();

  useEffect(() => { world.sky.load(earth, Math.min(8, gl.capabilities.getMaxAnisotropy())); }, [world, earth, gl]);
  useEffect(() => {
    if (!rig) return;
    world.stage.craft = rig;
    const home = rig.root.parent;
    world.stage.scene.add(rig.root); // drawn by the stage's own scene; React still owns the parts
    return () => { home?.add(rig.root); };
  }, [world, rig]);
  useEffect(() => {
    const instances = live.current, ready = warm.current;
    return () => { instances.forEach((i) => i.dispose?.()); instances.clear(); ready.clear(); world.pipeline.dispose(); world.sky.dispose(); world.light.dispose(); world.stage.studio.dispose(); };
  }, [world]);

  /** Sets the whole picture for one moment of a scene; the shift is the frame's sub-pixel offset. */
  const compose = useCallback((id: SceneId, at: number, fade: number, shift?: Vector2) => {
    const { stage, pipeline } = world, inst = live.current.get(id);
    if (!inst || !stage.craft) return false;
    const css = gl.getSize(SIZE);
    stage.aspect = css.x / Math.max(1, css.y);
    stage.begin();
    live.current.forEach((x, k) => { x.root.visible = k === id; });
    inst.update(at, stage);
    stage.grade.fade = 1 - (1 - stage.grade.fade) * (1 - fade);
    stage.craft.mats.shared.uLod.value = Math.log2(pipeline.scale) - 0.4; stage.sky.fine = 0.8 * pipeline.scale;
    stage.view.t = at; stage.view.id = id;
    stage.commit(gl.getPixelRatio() * pipeline.mid * pipeline.scale, shift);
    return true;
  }, [world, gl]);

  const draw = useCallback((id: SceneId, at: number, fade: number) => {
    const { stage, pipeline } = world, f = frame.current, out = gl.getDrawingBufferSize(OUT), main = pipeline.target(out.x, out.y);
    f.same = f.at === at && f.id === `${id}|${out.x}|${out.y}` ? f.same + 1 : 0; f.at = at; f.id = `${id}|${out.x}|${out.y}`;
    const shift = offsetOf(f.n++, SHIFT);
    gl.info.reset();
    if (!compose(id, at, fade, FRACTION.set(shift.x / main.width, shift.y / main.height))) return;
    pipeline.render(gl, stage.scene, stage.camera, shift, stage.view, stage.last, stage.view.cutFrom(stage.last));
    stage.last.copy(stage.view);
    p.current.onFrame?.(id, at, stage, gl.getSize(SIZE));
  }, [world, gl, compose, p]);

  // A change of the window's size clears the canvas: the picture is repeated at once, so no empty frame is shown.
  useEffect(() => store.subscribe((a, b) => {
    const s = shown.current.id;
    if ((a.size !== b.size || a.viewport.dpr !== b.viewport.dpr) && s && p.current.scene === s && warm.current.has(s)) draw(s, Math.max(0, frame.current.at), 0);
  }), [store, draw, p]);

  /** Draws three moments of a scene off screen at two sizes and times them: the largest size that keeps 60 fps follows. */
  const fit = useCallback((id: SceneId) => {
    const { pipeline, stage } = world, out = gl.getDrawingBufferSize(OUT), pixels = out.x * out.y, least = leastOf(gl.getPixelRatio(), pixels), def = SCENES[id];
    const midAt = (rate: Rate) => Math.max(LEAST_MID, Math.min(1, Math.sqrt(BUDGET[rate].output / Math.max(0.2, output.current)))), mostAt = (mid: number) => Math.min(1, Math.sqrt(PIXELS[tier] / pixels) / mid);
    pipeline.mid = midAt(60); const most = mostAt(pipeline.mid);
    const cost = (scale: number, at: number) => {
      pipeline.scale = scale; let best = 1e9;
      for (let i = 0; i < 5; i++) {
        compose(id, at, 0, FRACTION.set(0, 0));
        const t0 = performance.now(); pipeline.render(gl, stage.scene, stage.camera, SHIFT.set(0, 0), stage.view, stage.view, false, false); const sent = performance.now() - t0;
        pipeline.finish(gl); best = Math.min(best, performance.now() - t0 - 0.6 * sent); // the GPU starts while the commands are still being sent
      }
      return best;
    };
    let found: Quality = { mid: pipeline.mid, scale: most, rate: 60 };
    for (const at of [def.posterS, 0.45 * def.revealS, 0.97 * def.revealS]) {
      const small = cost(most * 0.5, at), large = cost(most, at), per = Math.max(0.01, (large - small) / 0.75), base = Math.max(0, small - 0.25 * per);
      // per: time of the largest picture's pixels; base: everything that does not depend on its size.
      const at60 = most * Math.sqrt(Math.max(0, (BUDGET[60].frame / strain.current - base) / per)), mid = midAt(30), more = output.current * (mid ** 2 - pipeline.mid ** 2);
      const at30 = (most * pipeline.mid * Math.sqrt(Math.max(0, (BUDGET[30].frame - base - more) / per))) / mid;
      const q: Quality = at60 * pipeline.mid >= Math.min(least, most * pipeline.mid) ? { mid: pipeline.mid, scale: Math.min(most, at60), rate: 60 } : { mid, scale: Math.max(least / mid, Math.min(mostAt(mid), at30)), rate: 30 };
      if (q.rate < found.rate || (q.rate === found.rate && q.scale < found.scale)) found = q;
    }
    // Another program can only make a measurement longer: the better of two counts.
    const known = quality.current.get(id);
    if (!known || found.rate > known.rate || (found.rate === known.rate && found.scale * found.mid > known.scale * known.mid)) quality.current.set(id, found);
    return found.rate === 30 || found.scale < 0.9 * most;
  }, [world, gl, tier, compose]);

  // Builds the current and the next scene, drops the others, and compiles, uploads and measures ahead of use.
  useEffect(() => {
    if (!rig || !earthReady) return;
    let off = false;
    const { stage, pipeline } = world;
    const keep = [scene, prepare].filter((x): x is SceneId => x !== null);
    live.current.forEach((inst, id) => { if (!keep.includes(id)) { inst.root.removeFromParent(); inst.dispose?.(); live.current.delete(id); warm.current.delete(id); } });
    const grounds = [...new Set(keep.flatMap((id) => SCENES[id].ground ?? []))];
    const build = async (id: SceneId) => {
      if (!live.current.has(id)) { const inst = SCENES[id].create(stage); stage.scene.add(inst.root); live.current.set(id, inst); }
      if (!warm.current.has(id)) {
        const inst = live.current.get(id)!;
        compose(id, SCENES[id].posterS, 0);
        // How many pixels this GPU can build up from frame to frame.
        const before = { mid: pipeline.mid, scale: pipeline.scale };
        if (output.current > BUDGET[60].output) { output.current = Math.min(output.current, pipeline.outputCost(gl, stage.view)); pipeline.mid = before.mid; pipeline.scale = before.scale; }
        const out = gl.getDrawingBufferSize(OUT);
        // Shaders depend on the target they are drawn into, so they are compiled for the pipeline's own.
        const keepTarget = gl.getRenderTarget(); gl.setRenderTarget(pipeline.target(out.x, out.y));
        const compiled = gl.compileAsync(stage.scene, stage.camera).catch(() => undefined); gl.setRenderTarget(keepTarget);
        await compiled;
        if (off || live.current.get(id) !== inst) return;
        world.sky.upload(gl);
        // Once with every part of the scene shown, so that nothing is compiled or uploaded in the middle of it.
        compose(id, SCENES[id].posterS, 0);
        const hidden: Object3D[] = [], culled: Object3D[] = [];
        for (const r of [inst.root, stage.craft.root]) r.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
        pipeline.scale = 0.25;
        const all = gl.compileAsync(stage.scene, stage.camera).catch(() => undefined);
        pipeline.warm(gl, stage.scene, stage.camera);
        hidden.forEach((o) => { o.visible = false; }); culled.forEach((o) => { o.frustumCulled = true; });
        await all;
        if (off || live.current.get(id) !== inst) return;
        quality.current.delete(id); strain.current = 1 + (strain.current - 1) * 0.85;
        // Below the best, a second opinion: a measurement beside other work comes out too long.
        if (fit(id)) { await new Promise((ok) => setTimeout(ok, 120)); if (off || live.current.get(id) !== inst) return; fit(id); }
        if (shown.current.id && shown.current.id !== id && p.current.scene === shown.current.id) Object.assign(pipeline, before);
        warm.current.add(id);
      }
      if (!off) { p.current.onReady(id); invalidate(); }
    };
    void (async () => { await world.sky.grounds(grounds); for (const id of keep) { if (off) return; await build(id); } })();
    return () => { off = true; };
  }, [scene, prepare, rig, earthReady, world, gl, tier, compose, fit, invalidate, p]);

  // Stills and tests: one call draws one finished moment (`settle`), or exactly one frame of the film (`step`).
  useEffect(() => {
    if (p.current.still === null) return;
    const w = window as unknown as { __ctFrame?: { settle: (t: number) => void; step: (t: number) => void; reveal: () => number } }, id = () => p.current.scene!;
    w.__ctFrame = {
      settle: (at) => { frame.current.manual = true; if (warm.current.has(id())) { world.stage.last.t = 1e9; for (let i = 0; i < SETTLE; i++) draw(id(), at, 0); } },
      step: (at) => { frame.current.manual = true; if (warm.current.has(id())) draw(id(), at, 0); },
      reveal: () => SCENES[id()].revealS,
    };
    return () => { delete w.__ctFrame; };
  }, [world, draw, p]);

  useFrame(() => {
    const q = p.current, id = q.scene, f = frame.current, { pipeline } = world;
    if (!id || !warm.current.has(id) || f.manual) return;
    const s = shown.current, st = stats.current, best = quality.current.get(id)!;
    // The time of the screen's refresh, not of this call: equal steps give even motion. Refreshes between two frames are left out evenly.
    const now = Number(document.timeline?.currentTime ?? performance.now()), dt = f.clock ? Math.max(0, now - f.clock) / 1000 : 1 / 60;
    if (s.id === id && s.replay === q.replay && dt < (best.rate === 30 ? 0.0265 : 0.0105)) return;
    f.clock = now;
    if (s.id !== id || s.replay !== q.replay) {
      shown.current = { id, replay: q.replay }; t.current = 0; stats.current = { n: 0, acc: 0, worst: 0 };
      world.stage.last.t = 1e9; // a new shot
      // A picture that stands still has the time for every pixel.
      if (q.still !== null || q.reducedMotion) { pipeline.mid = 1; pipeline.scale = Math.min(1, Math.sqrt(PIXELS[tier] / (gl.getDrawingBufferSize(OUT).x * OUT.y))); } else { pipeline.mid = best.mid; pipeline.scale = best.scale; }
      f.slow = 0;
      draw(id, q.still ?? (q.reducedMotion ? SCENES[id].posterS : 0), q.still !== null || q.reducedMotion ? 0 : 1);
      return;
    }
    const def = SCENES[id], moving = q.still === null && !q.reducedMotion && q.playing;
    if (moving) t.current += Math.min(dt, 0.05);
    const at = q.still ?? (q.reducedMotion ? def.posterS : t.current);
    if (!moving && f.at === at && f.same > SETTLE) return; // complete: nothing left to add
    draw(id, at, q.still !== null || q.reducedMotion ? 0 : 1 - Math.min(1, t.current / FADE_IN_S));
    q.onProgress?.(Math.min(1, at / def.revealS));
    st.n++; st.acc += dt; if (st.n > 4) st.worst = Math.max(st.worst, dt);
    if (st.acc < 1) return;
    const i = gl.info, fps = st.n / st.acc, drawn = pipeline.scale;
    q.onStats?.({ fps, worstMs: st.worst * 1000, dpr: gl.getPixelRatio(), scale: pipeline.mid * drawn, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures });
    st.n = 0; st.acc = 0; st.worst = 0;
    if (!moving) return;
    // The measurement is almost always right. If the device slows down later (a laptop that saves power runs its GPU at a
    // third of its speed), the scene goes on at 30 frames with the same picture; only if that is too much does it get smaller.
    if (fps >= 0.87 * best.rate) { f.slow = 0; return; }
    if (++f.slow < 2) return;
    f.slow = 0;
    if (best.rate === 60) { best.rate = 30; strain.current = Math.max(strain.current, Math.min(1.7, 66 / fps)); } else pipeline.scale = best.scale = Math.max(Math.min(best.scale, leastOf(gl.getPixelRatio(), gl.getDrawingBufferSize(OUT).x * OUT.y) / pipeline.mid), best.scale * 0.85);
  }, 1);
  return null;
}
const SIZE = new Vector2(), OUT = new Vector2(), SHIFT = new Vector2(), FRACTION = new Vector2();

function Cinema(props: CinemaProps) {
  const [rig, setRig] = useState<CraftRig | null>(null);
  const craft = useMemo(() => <CraftModel onReady={setRig} />, []);
  const p = useRef(props);
  useLayoutEffect(() => { p.current = props; });
  // The canvas fills the window, pixel for pixel.
  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => { const f = () => setView({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(CANVAS[props.tier] / Math.max(1, view.w * view.h))));
  return (
    <Canvas
      frameloop={props.active ? "always" : "never"}
      dpr={dpr}
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false }}
      onCreated={({ gl }) => {
        trackRendererListeners(gl);
        gl.toneMapping = NoToneMapping; gl.localClippingEnabled = true; gl.info.autoReset = false;
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); p.current.onLost?.(); });
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      {craft}
      <Director p={p} rig={rig} scene={props.scene} prepare={props.prepare} data={props.data} earth={props.earth} tier={props.tier} />
    </Canvas>
  );
}
/** The page around it changes many times a second (progress line); the picture does not depend on that. */
export default memo(Cinema);
