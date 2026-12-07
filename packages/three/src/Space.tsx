// Star field (deterministic) and a Sun disc/glow placed far along the Sun direction.
import { useEffect, useMemo } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, PointsMaterial, SpriteMaterial, Vector3 } from "three";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Radial falloff for one star (Gaussian-like disc, alpha only). */
function starSprite() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  if (!g) return null;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.7, "rgba(255,255,255,0.18)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new CanvasTexture(c);
}

export function Stars({ radius, count = 4000 }: { radius: number; count?: number }) {
  const { geo, mat } = useMemo(() => {
    const rnd = seeded(42);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const z = 2 * rnd() - 1, phi = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z);
      pos.set([radius * s * Math.cos(phi), radius * z, radius * s * Math.sin(phi)], i * 3);
      const b = 0.45 + 0.55 * rnd() ** 3, tint = rnd();
      col.set([b * (tint < 0.15 ? 1 : 0.85), b * 0.9, b * (tint > 0.85 ? 1 : 0.95)], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    // Soft round stars: a hard 1.6 px square point covers one or two pixels depending on where it falls,
    // so stars twinkled as the camera turned (sub-pixel aliasing). A 2.8 px disc with a smooth falloff
    // spreads each star over the same few pixels wherever it lands: its brightness stays steady in motion.
    const m = new PointsMaterial({ size: 2.8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, map: starSprite() });
    return { geo: g, mat: m };
  }, [radius, count]);
  useEffect(() => () => { geo.dispose(); mat.map?.dispose(); mat.dispose(); }, [geo, mat]);
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

export function SunGlow({ direction, distance, size, visible }: { direction: Vector3; distance: number; size: number; visible: boolean }) {
  const mat = useMemo(() => {
    if (typeof document === "undefined") return new SpriteMaterial({ color: "#fff8e1" });
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,255,250,1)");
    grad.addColorStop(0.08, "rgba(255,250,230,1)");
    grad.addColorStop(0.2, "rgba(255,220,160,0.35)");
    grad.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new SpriteMaterial({ map: new CanvasTexture(c), blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  }, []);
  useEffect(() => () => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  const p = direction.clone().normalize().multiplyScalar(distance);
  return <sprite position={p} scale={[size, size, 1]} material={mat} visible={visible} />;
}
