// Lets an unmounted stage's renderer be garbage-collected.
//
// While a three.js renderer draws a geometry, material, texture or render target for the first time it adds
// a "dispose" listener to that object, and removes it only when the object is disposed. The stages share
// some objects across mounts (the hardware geometry kept at module level, and three.js's own DFG look-up
// texture), which are never disposed, so every renderer that ever drew them stayed reachable through its
// listener after its canvas unmounted: about 0.3 MB of JavaScript heap per remount (GPU objects were
// released; the WebGL context is lost on unmount).
//
// trackRendererListeners(gl) records the "dispose" listeners added while this renderer is drawing and
// removes exactly those when the renderer is disposed (R3F disposes it after the canvas unmounts and the
// render loop for it has stopped). Other renderers, and the shared objects themselves, are untouched.
// Public three.js API only: EventDispatcher add/removeEventListener and the renderer's own methods.
import { EventDispatcher } from "three";

type Listener = (event: { type: string; target: unknown }) => void;
type Target = { removeEventListener(type: string, listener: Listener): void };

type Tracked = { targets: WeakRef<Target>[]; seen: WeakSet<object>; listeners: WeakMap<object, Set<Listener>>; pruneAt: number };

let recording: Tracked | null = null;
let patched = false;

function patchEventDispatcher(): void {
  if (patched) return;
  patched = true;
  const proto = EventDispatcher.prototype as unknown as { addEventListener: (type: string, listener: Listener) => void };
  const add = proto.addEventListener;
  proto.addEventListener = function (this: object, type: string, listener: Listener) {
    const r = recording;
    if (r && type === "dispose") {
      let set = r.listeners.get(this);
      if (!set) { set = new Set(); r.listeners.set(this, set); }
      set.add(listener);
      if (!r.seen.has(this)) {
        r.seen.add(this);
        r.targets.push(new WeakRef(this as unknown as Target));
        if (r.targets.length >= r.pruneAt) { // drop objects already collected; keeps the list bounded
          r.targets = r.targets.filter((t) => t.deref() !== undefined);
          r.pruneAt = Math.max(256, r.targets.length * 2);
        }
      }
    }
    return add.call(this, type, listener);
  };
}

/** The renderer methods that can make it upload an object (and so add a "dispose" listener to it). */
const ENTRY_POINTS = ["render", "compile", "compileAsync", "initTexture", "initRenderTarget", "setRenderTarget", "copyTextureToTexture", "copyFramebufferToTexture"] as const;

/** Call once per renderer, e.g. in a Canvas's onCreated. Idempotent per renderer. */
export function trackRendererListeners(gl: object): void {
  const r = gl as { [k: string]: unknown; dispose?: () => unknown; __ctReleaseTracked?: boolean };
  if (r.__ctReleaseTracked || typeof r.dispose !== "function") return;
  r.__ctReleaseTracked = true;
  patchEventDispatcher();
  const rec: Tracked = { targets: [], seen: new WeakSet(), listeners: new WeakMap(), pruneAt: 256 };
  for (const name of ENTRY_POINTS) {
    const f = r[name];
    if (typeof f !== "function") continue;
    r[name] = function (this: unknown, ...args: unknown[]) {
      const outer = recording;
      recording = rec;
      try { return (f as (...a: unknown[]) => unknown).apply(gl, args); } finally { recording = outer; }
    };
  }
  const dispose = r.dispose;
  r.dispose = function (this: unknown) {
    const out = dispose.apply(gl);
    for (const ref of rec.targets) {
      const t = ref.deref();
      const set = t && rec.listeners.get(t);
      if (t && set) for (const l of set) t.removeEventListener("dispose", l);
    }
    rec.targets = [];
    rec.listeners = new WeakMap();
    rec.seen = new WeakSet();
    return out;
  };
}
