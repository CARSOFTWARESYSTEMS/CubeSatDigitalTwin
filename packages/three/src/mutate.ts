// Frame-loop and scene writes go through these plain functions. three.js objects
// are mutable by design; keeping the writes here makes it explicit that render
// state is being updated imperatively (and satisfies the React Compiler rules,
// which forbid writing to values obtained from hooks inside components).
import type { Color, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Plane, Scene, Texture, WebGLRenderer } from "three";

export function setVisible(o: Object3D, v: boolean) { o.visible = v; }
export function setOpacity(m: Material, v: number) { m.opacity = v; }
export function setTextureOffsetX(t: Texture, x: number) { t.offset.x = x; }
export function setSceneEnvironment(scene: Scene, env: Texture | null, intensity: number, background: Color | null) {
  scene.environment = env;
  scene.environmentIntensity = intensity;
  scene.background = background;
}

/**
 * Give every mesh under root one shared material (the one-node thermal view), or
 * restore each mesh's own material when `mat` is null. Meshes marked
 * userData.keepMaterial (power-flow dashes, selection borders) are left alone.
 */
export function applyUniformMaterial(root: Object3D, mat: MeshStandardMaterial | null, color: string | null) {
  if (mat && color) { mat.color.set(color); mat.emissive.set(color); }
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || m.userData.keepMaterial) return;
    if (mat) {
      if (m.material !== mat) { m.userData.ownMaterial = m.material; m.material = mat; }
    } else if (m.userData.ownMaterial !== undefined) {
      m.material = m.userData.ownMaterial as Material;
      delete m.userData.ownMaterial;
    }
  });
}

export function setElementTransform(el: HTMLElement, transform: string, opacity: string) {
  el.style.transform = transform;
  el.style.opacity = opacity;
}

/**
 * Material overrides for a whole subtree (thermal colour, isolate ghosting) and per-mesh
 * visibility. `pick` returns the override for a mesh given its own material, or null to
 * restore it. If React replaced a mesh's material since the last pass, that becomes its own.
 */
export function applyMaterialOverrides(
  root: Object3D,
  pick: (mesh: Mesh, own: Material | Material[]) => Material | Material[] | null,
  visible?: (mesh: Mesh) => boolean,
) {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || m.userData.keepMaterial) return;
    if (m.userData.overrideMaterial !== undefined && m.material !== m.userData.overrideMaterial) {
      delete m.userData.ownMaterial;
      delete m.userData.overrideMaterial;
    }
    const own = (m.userData.ownMaterial ?? m.material) as Material | Material[];
    const next = pick(m, own);
    if (next && next !== own) {
      m.userData.ownMaterial = own;
      m.userData.overrideMaterial = next;
      m.material = next;
    } else if (m.userData.ownMaterial !== undefined) {
      m.material = own;
      delete m.userData.ownMaterial;
      delete m.userData.overrideMaterial;
    }
    if (visible) m.visible = visible(m);
  });
}

export function setLocalClipping(gl: WebGLRenderer, on: boolean) { gl.localClippingEnabled = on; }

/** World-space clipping planes from body-frame planes and the body group's world matrix. */
export function updateClipPlanes(world: Plane[], local: Plane[], matrixWorld: Matrix4) {
  world.forEach((p, i) => p.copy(local[i]!).applyMatrix4(matrixWorld));
}

/** Body-frame cut plane through the origin with normal (nx, ny, 0). */
export function setPlane(p: Plane, nx: number, ny: number) { p.normal.set(nx, ny, 0); p.constant = 0; }
