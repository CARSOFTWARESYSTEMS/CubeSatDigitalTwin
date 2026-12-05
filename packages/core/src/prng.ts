// Seeded pseudo-random numbers: xoshiro128** (Blackman & Vigna), seeded with
// splitmix32. Specified exactly so the Python reference reproduces the stream.
export function xoshiro128ss(seed: number): () => number {
  let x = seed >>> 0;
  const split = () => {
    x = (x + 0x9e3779b9) >>> 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  let a = split(), b = split(), c = split(), d = split();
  return () => {
    const result = Math.imul(rotl(Math.imul(b, 5) >>> 0, 7), 9) >>> 0;
    const t = (b << 9) >>> 0;
    c ^= a; d ^= b; b ^= c; a ^= d;
    c = (c ^ t) >>> 0;
    d = rotl(d >>> 0, 11);
    a >>>= 0; b >>>= 0;
    return result / 4294967296;
  };
}
const rotl = (v: number, k: number) => ((v << k) | (v >>> (32 - k))) >>> 0;
