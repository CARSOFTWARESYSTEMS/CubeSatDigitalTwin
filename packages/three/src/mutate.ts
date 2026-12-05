// Frame-loop and scene writes go through these plain functions. three.js objects
// are mutable by design; keeping the writes here makes it explicit that render
// state is being updated imperatively (and satisfies the React Compiler rules,
// which forbid writing to values obtained from hooks inside components).
import type { Color, Material, Mesh, MeshStandardMaterial, Object3D, Scene, Texture } from "three";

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
