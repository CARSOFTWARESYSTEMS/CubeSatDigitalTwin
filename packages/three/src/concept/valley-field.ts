// A fictional river valley, 10 km across: heights, roads, forest and the morning's shadows on a grid. It is computed in the
// film's worker; the picture (scenes/valley.ts) reads it as a texture. Units are metres; x east, z south. Not a real place.
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; }
function fbm(x: number, y: number, n: number) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 5.7; a *= 0.5; } return s / t; }

export const CELLS = 512, SIZE = 10240;
/** Direction to the morning Sun (x, y up, z). */
export const SUN = (() => { const e = (11 * Math.PI) / 180, a = (28 * Math.PI) / 180; return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)] as const; })();
/** The river's middle line. */
export const riverX = (z: number) => 460 * Math.sin(z / 1180 + 0.5) + 170 * Math.sin(z / 540 + 2.2);
const slopeOf = (z: number) => (460 / 1180) * Math.cos(z / 1180 + 0.5) + (170 / 540) * Math.cos(z / 540 + 2.2);
export const riverD = (x: number, z: number) => Math.abs(x - riverX(z)) / Math.sqrt(1 + slopeOf(z) ** 2);
/** Two roads along the valley, the lower one through the village, and one across the river. */
export const LOWER = (z: number) => riverX(z * 0.97) * 0.86 + 560 + 50 * Math.sin(z / 610), UPPER = (z: number) => riverX(z) * 0.7 + 1180 + 110 * Math.sin(z / 830 + 1);
export const BRIDGE_Z = -420, VILLAGE = [LOWER(420) + 60, 420] as const;
const along = (f: (z: number) => number, x: number, z: number) => Math.abs(x - f(z)) / Math.sqrt(1 + ((f(z + 5) - f(z - 5)) / 10) ** 2);
export const roadD = (x: number, z: number) => Math.min(along(LOWER, x, z), along(UPPER, x, z), x > riverX(BRIDGE_Z) - 1500 && x < UPPER(BRIDGE_Z) ? Math.abs(z - BRIDGE_Z) : 1e4);

export function heightAt(x: number, z: number): number {
  const d = riverD(x, z), side = x > riverX(z) ? 1 : -1;
  const floor = 1.5 + 3.5 * smooth(60, 1050, d) + 2.2 * (fbm(x / 330, z / 330, 3) - 0.5) * smooth(70, 320, d) + 0.9 * smooth(95, 70, d) * smooth(50, 70, d);
  const w = 930 + 420 * (noise(z / 1300 + (side > 0 ? 40 : 0), side * 3) - 0.35), k = smooth(w, w + 2900, d), ridge = 1 - Math.abs(2 * fbm(x / 1900 + 3.3, z / 1900 + 8.1, 5) - 1);
  let h = floor + k * (190 + 520 * ridge * ridge) + smooth(w - 100, w + 900, d) * 60 * (fbm(x / 420, z / 420, 4) - 0.3);
  h += 420 * smooth(3500, 5100, Math.abs(z)) * (0.5 + 0.8 * fbm(x / 1100, z / 1100, 4)) * smooth(0, 700, d + 500 * smooth(4300, 5000, Math.abs(z)));
  h -= 6 * Math.exp(-((d / 58) ** 4));
  // The roads lie on a low bank; the village on slightly higher ground.
  const r = roadD(x, z); if (r < 30 && d > 75) h += 0.7 * smooth(28, 10, r) * (1 - smooth(30, 60, h));
  const v = Math.hypot(x - VILLAGE[0], (z - VILLAGE[1]) * 0.7); h += 0.9 * smooth(330, 130, v) * smooth(90, 260, d);
  return h;
}
const forestAt = (x: number, z: number, h: number) => { const d = riverD(x, z), n = fbm(x / 520 + 9, z / 520 + 4, 4), slope = smooth(10, 60, h) * smooth(0.36, 0.52, n + 0.12 * smooth(60, 260, h)), bank = smooth(150, 100, d) * smooth(62, 84, d) * smooth(0.5, 0.62, noise(x / 90, z / 90)) * 0.75; return Math.max(slope, bank) * (roadD(x, z) < 22 ? 0 : 1); };

/** IEEE half floats, so that every device can filter the texture. */
const F = new Float32Array(1), I = new Uint32Array(F.buffer);
const half = (v: number) => { F[0] = v; const x = I[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 1023; return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | m; };

export interface Valley { /** Height (m), distance to the next road (m), forest 0–1, sunlight 0–1. */ field: Uint16Array; trees: Float32Array; houses: Float32Array }
export function computeValley(): Valley {
  const N = CELLS, H = new Float32Array(N * N), at = (i: number) => ((i + 0.5) / N - 0.5) * SIZE, field = new Uint16Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = heightAt(at(i), at(j));
  const sample = (x: number, z: number) => { const u = Math.max(0, Math.min(N - 1.001, (x / SIZE + 0.5) * N - 0.5)), v = Math.max(0, Math.min(N - 1.001, (z / SIZE + 0.5) * N - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (H[j * N + i]! * (1 - a) + H[j * N + i + 1]! * a) * (1 - b) + (H[(j + 1) * N + i]! * (1 - a) + H[(j + 1) * N + i + 1]! * a) * b; };
  const light = new Float32Array(N * N), s = Math.hypot(SUN[0], SUN[2]), dx = SUN[0] / s, dz = SUN[2] / s, rise = SUN[1] / s;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), h = H[j * N + i]!; let clear = 1;
    for (let d = 40, k = 0; k < 26; k++, d *= 1.17) { const a = x + dx * d, b = z + dz * d; if (Math.abs(a) > SIZE / 2 || Math.abs(b) > SIZE / 2) break; clear = Math.min(clear, 0.5 + (h + 2 + d * rise - sample(a, b)) / (0.07 * d + 4)); if (clear <= 0) break; }
    light[j * N + i] = Math.max(0, Math.min(1, clear));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, x = at(i), z = at(j); field.set([half(H[q]!), half(Math.min(999, roadD(x, z))), half(forestAt(x, z, H[q]!)), half(light[q]!)], q * 4); }
  let r = 9; const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  // Trees: in the forests near the places from which the film looks, along the river and between some of the fields.
  const trees: number[] = []; let tries = 0;
  while (trees.length < 9000 * 4 && tries++ < 400000) {
    const x = (rnd() - 0.5) * 6400, z = (rnd() - 0.5) * 8200, h = sample(x, z), hedge = h < 14 && riverD(x, z) > 110 && rnd() < 0.012;
    if (!hedge && rnd() > forestAt(x, z, h) * (h < 12 ? 1 : 0.55)) continue; if (Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) < 60 || roadD(x, z) < 14 || Math.abs(riverX(z) - x) < 62) continue;
    trees.push(x, h, z, 6 + 8 * rnd());
  }
  const houses: number[] = []; tries = 0;
  while (houses.length < 92 * 6 && tries++ < 6000) {
    const a = rnd() * Math.PI * 2, q = 40 + 270 * rnd() ** 0.8, x = VILLAGE[0] + Math.cos(a) * q * 0.8, z = VILLAGE[1] + Math.sin(a) * q * 1.35; let free = roadD(x, z) > 13 && riverD(x, z) > 190;
    for (let i = 0; free && i < houses.length; i += 6) free = Math.hypot(houses[i]! - x, houses[i + 2]! - z) > 19;
    if (free) houses.push(x, sample(x, z), z, Math.atan2(LOWER(z + 5) - LOWER(z - 5), 10) + (rnd() < 0.3 ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.3, 0.85 + 0.5 * rnd(), rnd());
  }
  return { field, trees: Float32Array.from(trees), houses: Float32Array.from(houses) };
}
