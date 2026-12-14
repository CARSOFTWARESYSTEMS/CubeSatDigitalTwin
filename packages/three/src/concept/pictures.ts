// Pictures that belong to the film alone (assets/concept-design/plates): rendered landscapes and real satellite images.
// A scene names them; the director loads them before it builds the scene and lets them go with it.
import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Texture } from "three";
import type { SceneDef, Tier } from "../cinema/stage";

/** A scene of the film that needs pictures of its own. */
export interface PictureScene extends SceneDef { pictures: (tier: Tier) => readonly string[]; /** How far the viewer may turn it, rad: a picture has no other side. */ turns?: number }
export const turnsOf = (d: SceneDef): number => ("pictures" in d ? (d as PictureScene).turns ?? 0 : Infinity);
export const picturesOf = (d: SceneDef, tier: Tier): readonly string[] => (d as Partial<PictureScene>).pictures?.(tier) ?? [];

const kept = new Map<string, Texture>();
let folder = "";
export const setPictureFolder = (f: string) => { folder = f; };
/** The loaded picture; a grey pixel stands in for one that could not be loaded, so that the film goes on. */
export const picture = (name: string): Texture => kept.get(name) ?? blank();

let none: Texture | null = null;
function blank(): Texture { if (!none) { none = new Texture(typeof ImageData === "undefined" ? undefined : new ImageData(new Uint8ClampedArray([128, 128, 128, 255]), 1, 1)); none.needsUpdate = true; } return none; }

/** Loads and decodes away from the main thread. Colours stay as they are in the file: the shaders know what they mean. */
export async function loadPictures(names: readonly string[], anisotropy: number): Promise<Texture[]> {
  return (await Promise.all(names.filter((n) => !kept.has(n)).map(async (n) => {
    for (let k = 0; k < 2; k++) try {
      const r = await fetch(`${folder}/${n}.webp`); if (!r.ok) throw new Error(String(r.status));
      const image = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      const t = new Texture(image); t.flipY = false; t.colorSpace = NoColorSpace; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = anisotropy; t.needsUpdate = true;
      kept.set(n, t); return t;
    } catch { /* once more, then without */ }
    return null;
  }))).filter((t) => t !== null);
}
/** Lets go of every picture that none of these scenes uses. */
export function keepPictures(names: ReadonlySet<string>) {
  for (const [n, t] of kept) if (!names.has(n)) { t.dispose(); (t.image as ImageBitmap).close(); kept.delete(n); }
}
