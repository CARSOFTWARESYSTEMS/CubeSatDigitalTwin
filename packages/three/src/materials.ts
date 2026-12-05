// Physically based materials and procedural textures for CT-REF-3U.
// Textures are drawn on canvases at runtime: no downloaded image assets, so the
// model is self-contained, small and freely redistributable.
import {
  CanvasTexture, Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Material,
} from "three";

const hasCanvas = () => typeof document !== "undefined" && typeof document.createElement === "function";

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = true): CanvasTexture | null {
  if (!hasCanvas()) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  draw(ctx);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Deterministic pseudo-random for texture detail (not a scientific PRNG). */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** A multi-junction cell: deep blue with grid fingers, two busbars and cropped corners (alpha). */
export function solarCellTexture() {
  return canvasTexture(256, 384, (g) => {
    const W = 256, H = 384, cut = 26;
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath();
    g.moveTo(cut, 0); g.lineTo(W - cut, 0); g.lineTo(W, cut); g.lineTo(W, H - cut); g.lineTo(W - cut, H); g.lineTo(cut, H); g.lineTo(0, H - cut); g.lineTo(0, cut);
    g.closePath();
    g.clip();
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#152a5c");
    grad.addColorStop(0.5, "#0b1a3f");
    grad.addColorStop(1, "#13285a");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    const rnd = lcg(7);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(${90 + rnd() * 60},${110 + rnd() * 70},${200 + rnd() * 55},${0.05 + rnd() * 0.07})`;
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    g.strokeStyle = "rgba(210,218,230,0.55)";
    g.lineWidth = 1;
    for (let y = 8; y < H; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = "rgba(225,230,238,0.92)";
    g.fillRect(W * 0.3 - 3, 0, 6, H);
    g.fillRect(W * 0.7 - 3, 0, 6, H);
    g.fillRect(0, H - 14, W, 10);
    g.restore();
  });
}

/** Printed circuit board with traces, pads and silkscreen. */
export function pcbTexture(base: string, trace: string, seed: number) {
  return canvasTexture(512, 512, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    const rnd = lcg(seed);
    g.strokeStyle = trace;
    g.lineWidth = 2;
    for (let i = 0; i < 90; i++) {
      let x = rnd() * 512, y = rnd() * 512;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        if (rnd() < 0.5) x += (rnd() - 0.5) * 220; else y += (rnd() - 0.5) * 220;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = "#c9a55a";
    for (let i = 0; i < 140; i++) g.fillRect(rnd() * 512, rnd() * 512, 4, 4);
    g.fillStyle = "rgba(240,240,240,0.55)";
    g.font = "16px monospace";
    g.fillText("CT-REF-3U", 24, 40);
    for (const [x, y] of [[22, 22], [490, 22], [22, 490], [490, 490]] as const) {
      g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fillStyle = "#c9a55a"; g.fill();
      g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fillStyle = "#050505"; g.fill();
    }
  });
}

/** Fine machining marks for aluminium (used as a roughness map). */
export function machinedRoughness() {
  const t = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#7a7a7a";
    g.fillRect(0, 0, 256, 256);
    const rnd = lcg(3);
    for (let y = 0; y < 256; y++) {
      const v = 100 + rnd() * 70;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, 256, 1);
    }
  }, false);
  if (t) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1, 6); }
  return t;
}

export interface MaterialSet {
  aluminium: MeshPhysicalMaterial;
  rail: MeshPhysicalMaterial;
  cell: MeshPhysicalMaterial;
  panelSubstrate: MeshStandardMaterial;
  pcbGreen: MeshStandardMaterial;
  pcbBlack: MeshStandardMaterial;
  pcbBlue: MeshStandardMaterial;
  chip: MeshStandardMaterial;
  connector: MeshStandardMaterial;
  shieldCan: MeshPhysicalMaterial;
  batteryWrap: MeshPhysicalMaterial;
  nickel: MeshStandardMaterial;
  kapton: MeshPhysicalMaterial;
  copper: MeshPhysicalMaterial;
  ferrite: MeshStandardMaterial;
  wheel: MeshPhysicalMaterial;
  tape: MeshPhysicalMaterial;
  glass: MeshPhysicalMaterial;
  cableWhite: MeshStandardMaterial;
  cableOrange: MeshStandardMaterial;
  sensorWhite: MeshStandardMaterial;
}

export function createMaterials(): MaterialSet {
  const rough = machinedRoughness();
  const cellTex = solarCellTexture();
  return {
    aluminium: new MeshPhysicalMaterial({ color: new Color("#c3c9d1"), metalness: 1, roughness: 0.34, roughnessMap: rough ?? undefined, anisotropy: 0.6, envMapIntensity: 1.1 }),
    rail: new MeshPhysicalMaterial({ color: new Color("#8a9099"), metalness: 0.9, roughness: 0.42, envMapIntensity: 1 }),
    cell: new MeshPhysicalMaterial({
      color: new Color("#ffffff"), map: cellTex ?? undefined, transparent: false, alphaTest: 0.5, metalness: 0.25, roughness: 0.32,
      clearcoat: 1, clearcoatRoughness: 0.06, iridescence: 0.35, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 420], envMapIntensity: 1.3,
      ...(cellTex ? {} : { color: new Color("#14285a") }),
    }),
    panelSubstrate: new MeshStandardMaterial({ color: new Color("#14211d"), metalness: 0.1, roughness: 0.6, map: pcbTexture("#132620", "#1e3a31", 11) ?? undefined }),
    pcbGreen: new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.05, roughness: 0.5, map: pcbTexture("#1b5a3a", "#237049", 21) ?? undefined }),
    pcbBlack: new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.05, roughness: 0.45, map: pcbTexture("#121417", "#20242a", 31) ?? undefined }),
    pcbBlue: new MeshStandardMaterial({ color: new Color("#ffffff"), metalness: 0.05, roughness: 0.48, map: pcbTexture("#173a6b", "#1f4a85", 41) ?? undefined }),
    chip: new MeshStandardMaterial({ color: new Color("#101215"), metalness: 0.2, roughness: 0.4 }),
    connector: new MeshStandardMaterial({ color: new Color("#d8b25a"), metalness: 1, roughness: 0.3 }),
    shieldCan: new MeshPhysicalMaterial({ color: new Color("#cdd2d8"), metalness: 1, roughness: 0.22, envMapIntensity: 1.2 }),
    batteryWrap: new MeshPhysicalMaterial({ color: new Color("#2a62c9"), metalness: 0.05, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    nickel: new MeshStandardMaterial({ color: new Color("#d7d9dc"), metalness: 1, roughness: 0.25 }),
    kapton: new MeshPhysicalMaterial({ color: new Color("#d98a1d"), metalness: 0, roughness: 0.25, transmission: 0.35, transparent: true, opacity: 0.85, side: DoubleSide, clearcoat: 0.8 }),
    copper: new MeshPhysicalMaterial({ color: new Color("#c27a45"), metalness: 1, roughness: 0.32, anisotropy: 0.8 }),
    ferrite: new MeshStandardMaterial({ color: new Color("#2a2a2c"), metalness: 0.3, roughness: 0.6 }),
    wheel: new MeshPhysicalMaterial({ color: new Color("#2c3036"), metalness: 0.85, roughness: 0.38, clearcoat: 0.4 }),
    tape: new MeshPhysicalMaterial({ color: new Color("#dfe3e8"), metalness: 1, roughness: 0.18, side: DoubleSide }),
    glass: new MeshPhysicalMaterial({ color: new Color("#0a0f18"), metalness: 0, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6 }),
    cableWhite: new MeshStandardMaterial({ color: new Color("#e9e6df"), metalness: 0, roughness: 0.55 }),
    cableOrange: new MeshStandardMaterial({ color: new Color("#c8641f"), metalness: 0, roughness: 0.5 }),
    sensorWhite: new MeshStandardMaterial({ color: new Color("#f2efe6"), metalness: 0, roughness: 0.6 }),
  };
}

/** A transparent clone for X-ray view (created once per material; needsUpdate set). */
export function xrayVariant(m: Material): Material {
  const c = m.clone();
  c.transparent = true;
  c.opacity = 0.14;
  c.depthWrite = false;
  c.needsUpdate = true;
  return c;
}

export function disposeMaterials(set: MaterialSet) {
  for (const m of Object.values(set)) {
    for (const k of ["map", "roughnessMap"] as const) (m as MeshStandardMaterial)[k]?.dispose();
    m.dispose();
  }
}
