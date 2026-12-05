// Textures drawn from the CT-REF-3U layout tables (no image assets): PCB artwork with
// copper, ENIG pads, solder mask, silkscreen and vias; solar-cell metallisation; cable
// jackets; heater foil. Every texture is generated at runtime from the same data the
// registry publishes, so the board a user sees is the board in the layout table.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { PACKAGES, PC104, PC104_HOLES, partFootprint, STRUCTURE, type BoardDef, type FaceKey, type PlacedPart } from "@cubetwin/core";

const hasCanvas = () => typeof document !== "undefined" && typeof document.createElement === "function";

function canvas(w: number, h: number) {
  if (!hasCanvas()) return null;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  return g ? { c, g } : null;
}

function tex(c: HTMLCanvasElement, srgb = true): CanvasTexture {
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export const MASK = {
  green: { base: "#14482b", copper: "#1d6a3e", silk: "#f3f1e7" },
  black: { base: "#0c0d0f", copper: "#1a1c20", silk: "#eeeeea" },
  blue: { base: "#0f2f5e", copper: "#1a4785", silk: "#f2f4f7" },
} as const;
const ENIG = "#d2ab55";

export interface PadRect { x: number; y: number; w: number; h: number; round?: boolean; drill?: number }

/** Pads of a placed part in board-local mm (centre x, y, size w, h). */
export function partPads(p: PlacedPart): PadRect[] {
  const pkg = PACKAGES[p.pkg]!;
  const [L, W] = pkg.body;
  const pads: PadRect[] = [];
  const l = pkg.leads;
  if (l.kind === "end-cap") {
    const pw = Math.min(L * 0.42, 1.4);
    for (const s of [-1, 1]) pads.push({ x: s * (L / 2 - pw / 2 + 0.1), y: 0, w: pw + 0.2, h: W + 0.15 });
  } else if (l.kind === "gull" && l.perSide && l.pitch && l.span) {
    const n = l.perSide;
    const off = (i: number) => (i - (n - 1) / 2) * l.pitch!;
    const len = Math.max(0.9, (l.span - W) / 2 + 0.3);
    const wid = Math.min(l.pitch * 0.6, 0.6);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) pads.push({ x: off(i), y: s * (l.span / 2 - len / 2 + 0.15), w: wid, h: len });
    if (l.sides === 4) for (let i = 0; i < n; i++) for (const s of [-1, 1]) pads.push({ x: s * (l.span / 2 - len / 2 + 0.15), y: off(i), w: len, h: wid });
  } else if (l.kind === "flat") {
    const n = l.perSide ?? 1, pitch = l.pitch ?? L * 0.5;
    const off = (i: number) => (i - (n - 1) / 2) * pitch;
    if ((l.sides ?? 2) === 2 && n === 1) for (const s of [-1, 1]) pads.push({ x: s * (L / 2 - L * 0.12), y: 0, w: L * 0.3, h: W * 0.85 });
    else {
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) pads.push({ x: off(i), y: s * (W / 2 + 0.05), w: Math.min(pitch * 0.55, 0.45), h: 0.7 });
      if (l.sides === 4) for (let i = 0; i < n; i++) for (const s of [-1, 1]) pads.push({ x: s * (L / 2 + 0.05), y: off(i), w: 0.7, h: Math.min(pitch * 0.55, 0.45) });
      pads.push({ x: 0, y: 0, w: L * 0.55, h: W * 0.55 });
    }
  } else if (l.kind === "pins" && l.perSide && l.pitch) {
    const n = l.perSide;
    for (let i = 0; i < n; i++) for (const s of l.sides === 2 && p.pkg.startsWith("HDR") ? [-1, 1] : [1]) {
      const x = (i - (n - 1) / 2) * l.pitch;
      if (p.pkg.startsWith("HDR")) pads.push({ x, y: s * 1.27, w: 1.7, h: 1.7, round: true, drill: 1.0 });
      else pads.push({ x, y: W / 2 + 0.9, w: 0.6, h: 1.6 });
    }
    if (!p.pkg.startsWith("HDR")) for (const s of [-1, 1]) pads.push({ x: s * (L / 2 + 0.4), y: -W / 2 + 1.2, w: 1.0, h: 2.6 });
  } else {
    pads.push({ x: -L * 0.3, y: -W * 0.3, w: L * 0.3, h: W * 0.3 }, { x: L * 0.3, y: W * 0.3, w: L * 0.3, h: W * 0.3 }, { x: -L * 0.3, y: W * 0.3, w: L * 0.3, h: W * 0.3 }, { x: L * 0.3, y: -W * 0.3, w: L * 0.3, h: W * 0.3 });
  }
  const rot = ((p.rot ?? 0) * Math.PI) / 180, c = Math.cos(rot), s = Math.sin(rot);
  return pads.map((q) => {
    const swap = Math.abs(s) > 0.5;
    return { ...q, x: p.x + q.x * c - q.y * s, y: p.y + q.x * s + q.y * c, w: swap ? q.h : q.w, h: swap ? q.w : q.h };
  });
}

/** Board outline in board-local mm. */
export function boardSize(b: BoardDef): [number, number] {
  return b.outline === "pc104" ? [PC104.lengthMm, PC104.widthMm] : [83, 83];
}

/**
 * Colour map and roughness/metalness map of a board's top side, from its layout table.
 * Returns null without a DOM (tests, SSR).
 */
export function boardTextures(b: BoardDef, pxPerMm = 10.5): { map: Texture; orm: Texture } | null {
  const [L, W] = boardSize(b);
  const Wpx = Math.round(L * pxPerMm), Hpx = Math.round(W * pxPerMm);
  const cv = canvas(Wpx, Hpx), om = canvas(Wpx, Hpx);
  if (!cv || !om) return null;
  const { g } = cv, o = om.g;
  const k = pxPerMm;
  const X = (x: number) => (x + L / 2) * k, Y = (y: number) => (W / 2 - y) * k;
  const mask = MASK[b.mask];
  const rnd = lcg(b.id.length * 977 + b.z * 13);

  // Mask over the ground pour (lighter), isolation gaps in the bare-laminate tone.
  g.fillStyle = mask.copper; g.fillRect(0, 0, Wpx, Hpx);
  o.fillStyle = "rgb(0,110,0)"; o.fillRect(0, 0, Wpx, Hpx); // G = roughness 0.43, B = metalness 0
  g.fillStyle = mask.base;
  const edge = 0.6 * k;
  g.fillRect(0, 0, Wpx, edge); g.fillRect(0, Hpx - edge, Wpx, edge); g.fillRect(0, 0, edge, Hpx); g.fillRect(Wpx - edge, 0, edge, Hpx);

  const top = b.parts.filter((p) => (p.side ?? "top") === "top");
  // Clearance around every footprint.
  for (const p of top) {
    const [fx, fy] = partFootprint(p);
    g.fillStyle = mask.base;
    g.fillRect(X(p.x - fx / 2 - 0.5), Y(p.y + fy / 2 + 0.5), (fx + 1) * k, (fy + 1) * k);
  }

  // Traces: per net, a Manhattan spanning tree between part centres (representative routing).
  const nets = new Map<string, PlacedPart[]>();
  for (const p of top) for (const n of p.nets) if (n !== "GND") nets.set(n, [...(nets.get(n) ?? []), p]);
  const traces: [number, number, number, number, number][] = [];
  for (const [net, parts] of nets) {
    if (parts.length < 2) continue;
    const w = net === "VBAT" || net.startsWith("SA_") || net.startsWith("SW_") || net.startsWith("VOUT_") || net.startsWith("ISNS_") ? 1.1 : net === "5V" || net === "3V3" || net.startsWith("LSW") ? 0.6 : 0.25;
    const inTree = [parts[0]!];
    const rest = parts.slice(1);
    while (rest.length) {
      let bi = 0, bj = 0, bd = Infinity;
      rest.forEach((r, i) => inTree.forEach((t, j) => { const d = Math.abs(r.x - t.x) + Math.abs(r.y - t.y); if (d < bd) { bd = d; bi = i; bj = j; } }));
      const a = rest.splice(bi, 1)[0]!, c = inTree[bj]!;
      inTree.push(a);
      if (bd > 60) continue; // long nets go through inner layers
      const elbowX = rnd() < 0.5;
      traces.push([a.x, a.y, elbowX ? c.x : a.x, elbowX ? a.y : c.y, w], [elbowX ? c.x : a.x, elbowX ? a.y : c.y, c.x, c.y, w]);
    }
  }
  g.lineCap = "round";
  for (const [x1, y1, x2, y2, w] of traces) { g.strokeStyle = mask.base; g.lineWidth = (w + 0.5) * k; g.beginPath(); g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke(); }
  for (const [x1, y1, x2, y2, w] of traces) { g.strokeStyle = mask.copper; g.lineWidth = w * k; g.beginPath(); g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke(); }
  // Vias at trace elbows and a stitching pattern in free pour.
  const via = (x: number, y: number) => {
    g.fillStyle = "#b8b8b0"; g.beginPath(); g.arc(X(x), Y(y), 0.32 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#202020"; g.beginPath(); g.arc(X(x), Y(y), 0.15 * k, 0, Math.PI * 2); g.fill();
  };
  traces.forEach(([, , x2, y2], i) => { if (i % 3 === 0) via(x2 + 0.8, y2 + 0.8); });
  const occupied = (x: number, y: number) => top.some((p) => { const [fx, fy] = partFootprint(p); return Math.abs(x - p.x) < fx / 2 + 1.2 && Math.abs(y - p.y) < fy / 2 + 1.2; })
    || PC104_HOLES.some(([hx, hy]) => Math.hypot(x - hx, y - hy) < 5) || traces.some(([x1, y1, x2, y2, w]) => x >= Math.min(x1, x2) - w - 0.8 && x <= Math.max(x1, x2) + w + 0.8 && y >= Math.min(y1, y2) - w - 0.8 && y <= Math.max(y1, y2) + w + 0.8);
  for (let x = -L / 2 + 3; x < L / 2 - 2; x += 4.5) for (let y = -W / 2 + 3; y < W / 2 - 2; y += 4.5) if (!occupied(x, y) && rnd() < 0.55) via(x, y);

  // Pads (ENIG, exposed): colour + low roughness, full metalness.
  for (const p of top) for (const q of partPads(p)) {
    g.fillStyle = ENIG; o.fillStyle = "rgb(0,60,255)";
    if (q.round) {
      for (const [ctx] of [[g], [o]] as const) { ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), (q.w / 2) * k, 0, Math.PI * 2); ctx.fill(); }
      if (q.drill) { g.fillStyle = "#121212"; g.beginPath(); g.arc(X(q.x), Y(q.y), (q.drill / 2) * k, 0, Math.PI * 2); g.fill(); }
    } else {
      g.fillRect(X(q.x - q.w / 2), Y(q.y + q.h / 2), q.w * k, q.h * k);
      o.fillRect(X(q.x - q.w / 2), Y(q.y + q.h / 2), q.w * k, q.h * k);
    }
  }
  // Mounting holes (PC/104 pattern): plated ring and drill.
  if (b.outline === "pc104") for (const [hx, hy] of PC104_HOLES) {
    g.fillStyle = ENIG; g.beginPath(); g.arc(X(hx), Y(hy), (PC104.padDiameterMm / 2) * k, 0, Math.PI * 2); g.fill();
    o.fillStyle = "rgb(0,60,255)"; o.beginPath(); o.arc(X(hx), Y(hy), (PC104.padDiameterMm / 2) * k, 0, Math.PI * 2); o.fill();
    g.fillStyle = "#050505"; g.beginPath(); g.arc(X(hx), Y(hy), (PC104.holeDiameterMm / 2) * k, 0, Math.PI * 2); g.fill();
  }
  // Fiducials.
  for (const [fx, fy] of [[-L / 2 + 4, W / 2 - 9], [L / 2 - 9, -W / 2 + 4], [L / 2 - 4, W / 2 - 14]] as const) {
    g.fillStyle = mask.base; g.beginPath(); g.arc(X(fx), Y(fy), 1.5 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = ENIG; g.beginPath(); g.arc(X(fx), Y(fy), 0.5 * k, 0, Math.PI * 2); g.fill();
  }

  // Silkscreen: outlines, reference designators, pin-1 marks, banner, board name.
  g.strokeStyle = mask.silk; g.fillStyle = mask.silk; g.lineWidth = Math.max(1, 0.15 * k);
  const font = (mm: number, weight = 600) => `${weight} ${Math.round(mm * k)}px "Helvetica Neue", Arial, sans-serif`;
  for (const p of top) {
    const [fx, fy] = partFootprint(p);
    const pkg = PACKAGES[p.pkg]!;
    if (p.shielded) continue;
    if (fx > 2.2 || fy > 2.2) g.strokeRect(X(p.x - fx / 2 - 0.35), Y(p.y + fy / 2 + 0.35), (fx + 0.7) * k, (fy + 0.7) * k);
    if (pkg.pin1) { g.beginPath(); g.arc(X(p.x - fx / 2 - 0.9), Y(p.y + fy / 2 + 0.1), 0.3 * k, 0, Math.PI * 2); g.fill(); }
    const size = fx > 8 ? 1.4 : fx > 2.5 ? 1.0 : 0.8;
    g.font = font(size);
    g.textAlign = "center"; g.textBaseline = "bottom";
    if (!p.pkg.startsWith("HDR")) g.fillText(p.ref, X(p.x), Y(p.y + fy / 2 + 0.45));
  }
  for (const p of top.filter((x) => x.pkg.startsWith("HDR"))) {
    g.font = font(1.3); g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(p.ref === "J901" ? "H1" : "H2", X(34.2), Y(p.y));
    g.beginPath(); g.moveTo(X(-34), Y(p.y - 2.9)); g.lineTo(X(-34), Y(p.y + 2.9)); g.stroke();
  }
  g.font = font(1.25, 700); g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("CT-REF-3U · EDUCATIONAL REFERENCE DESIGN · NOT FOR FLIGHT", X(0), Y(-W / 2 + (b.outline === "pc104" ? 2.1 : 3)));
  g.font = font(2.6, 800); g.textAlign = "left";
  const nameAt: Record<string, [number, number]> = { eps: [-44, -24], battery: [-44, 40.5], obc: [-12, -18], adcs: [-28, -16], "radio-uhf": [-26, -12], "payload-hm": [-34, -14], "antenna-uhf": [-20, 30] };
  const [nx, ny] = nameAt[b.id] ?? [-40, -20];
  g.fillText(b.silk, X(nx), Y(ny));
  g.font = font(1.1); g.fillText("CERN-OHL-P-2.0 · REV A", X(nx), Y(ny - 3.2));

  const map = tex(cv.c);
  const orm = tex(om.c, false);
  return { map, orm };
}

/** Triple-junction cell metallisation drawn to the cell's own layout (40 × 80 mm, two chamfers). */
export function cellTexture() {
  const cv = canvas(1024, 512);
  if (!cv) return null;
  const { g, c } = cv;
  const k = 1024 / STRUCTURE.panel.cellLength; // px per mm (80 mm across)
  const H = 512;
  const grad = g.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, "#1b2450"); grad.addColorStop(0.45, "#121a3d"); grad.addColorStop(1, "#1d2a5a");
  g.fillStyle = grad; g.fillRect(0, 0, 1024, H);
  const rnd = lcg(91);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${70 + rnd() * 50},${80 + rnd() * 60},${170 + rnd() * 60},${0.025 + rnd() * 0.04})`; g.fillRect(rnd() * 1024, rnd() * H, 2 + rnd() * 6, 2 + rnd() * 6); }
  // Grid fingers perpendicular to the busbar (busbar along the top 80 mm edge).
  g.strokeStyle = "rgba(205,212,224,0.78)"; g.lineWidth = 1.2;
  for (let x = 0.9 * k; x < 80 * k; x += 1.15 * k) { g.beginPath(); g.moveTo(x, 2.2 * k); g.lineTo(x, H - 0.6 * k); g.stroke(); }
  g.fillStyle = "rgba(228,232,238,0.96)";
  g.fillRect(0, 0, 1024, 2.0 * k);
  // Contact pads on the busbar under the three interconnects.
  for (const u of [0.2, 0.5, 0.8]) g.fillRect(u * 1024 - 3.2 * k, 0, 6.4 * k, 2.6 * k);
  // Bypass-diode cut-out region lives in the chamfer (geometry), nothing to draw.
  const t = tex(c);
  return t;
}

/** Panel substrate (black mask) with string traces, silkscreen and the sensor footprints. */
export function panelTexture(face: FaceKey, label: string) {
  const P = STRUCTURE.panel;
  const k = 6;
  const cv = canvas(Math.round(P.width * k), Math.round(P.length * k));
  if (!cv) return null;
  const { g, c } = cv;
  const X = (u: number) => (u + P.width / 2) * k, Y = (z: number) => (P.length / 2 - z) * k;
  g.fillStyle = MASK.black.copper; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = MASK.black.base; g.fillRect(0, 0, c.width, 0.8 * k); g.fillRect(0, c.height - 0.8 * k, c.width, 0.8 * k);
  // String return trace along one edge and the sensor traces near +Z.
  g.strokeStyle = "#24272c"; g.lineWidth = 1.6 * k; g.beginPath(); g.moveTo(X(-39.5), Y(-130)); g.lineTo(X(-39.5), Y(130)); g.stroke();
  g.lineWidth = 0.4 * k; g.beginPath(); g.moveTo(X(0), Y(136)); g.lineTo(X(0), Y(126)); g.moveTo(X(14), Y(138)); g.lineTo(X(14), Y(126)); g.stroke();
  g.fillStyle = ENIG;
  for (const [u, z] of [[-2.2, 140], [2.2, 140], [13.2, 140], [14.8, 140]]) g.fillRect(X(u!) - 0.7 * k, Y(z!) - 1.2 * k, 1.4 * k, 2.4 * k);
  // Screw holes (8) with plated rings.
  for (const z of [-158, -128, 128, 158]) for (const u of [-38.5, 38.5]) {
    g.fillStyle = ENIG; g.beginPath(); g.arc(X(u), Y(z), 2.6 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#050505"; g.beginPath(); g.arc(X(u), Y(z), 1.4 * k, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = MASK.black.silk;
  g.font = `700 ${Math.round(2.2 * k)}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = "center";
  g.fillText(`SA-${face.toUpperCase()} · 6S1P · ${label}`, X(0), Y(-145));
  g.font = `600 ${Math.round(1.3 * k)}px "Helvetica Neue", Arial, sans-serif`;
  g.fillText("CT-REF-3U · NOT FOR FLIGHT · CERN-OHL-P-2.0", X(0), Y(-150));
  g.fillText("PD1", X(0), Y(145)); g.fillText("RT1", X(14), Y(144.5));
  g.font = `700 ${Math.round(1.8 * k)}px "Helvetica Neue", Arial, sans-serif`;
  g.fillText("+", X(-34), Y(126)); g.fillText("−", X(-34), Y(-126));
  return tex(c);
}

/** Twisted-pair or coax jacket stripes (repeat along the tube). */
export function jacketTexture(a: string, b: string, stripes = 2) {
  const cv = canvas(128, 32);
  if (!cv) return null;
  const { g, c } = cv;
  g.fillStyle = a; g.fillRect(0, 0, 128, 32);
  g.strokeStyle = b; g.lineWidth = 10;
  for (let i = -2; i < stripes * 2 + 2; i++) { g.beginPath(); g.moveTo(i * 32, 32); g.lineTo(i * 32 + 32, 0); g.stroke(); }
  const t = tex(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Copper winding turns (torquer rods, air coil). */
export function windingTexture() {
  const cv = canvas(256, 64);
  if (!cv) return null;
  const { g, c } = cv;
  g.fillStyle = "#b8703c"; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 4) { g.fillStyle = "rgba(255,214,170,0.35)"; g.fillRect(x, 0, 1.5, 64); g.fillStyle = "rgba(60,25,8,0.45)"; g.fillRect(x + 3, 0, 1, 64); }
  const t = tex(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Polyimide heater foil with its serpentine element. */
export function heaterTexture() {
  const cv = canvas(512, 256);
  if (!cv) return null;
  const { g, c } = cv;
  g.fillStyle = "#c27412"; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "rgba(120,52,10,0.85)"; g.lineWidth = 5;
  g.beginPath();
  let x = 20;
  g.moveTo(x, 20);
  while (x < 492) { g.lineTo(x, 236); x += 18; g.lineTo(x, 236); g.lineTo(x, 20); x += 18; g.lineTo(x, 20); }
  g.stroke();
  g.fillStyle = "rgba(255,240,200,0.75)"; g.font = "600 18px Arial"; g.fillText("HTR1 · 1 W", 24, 248);
  return tex(c);
}

/** 18650 wrap with a generic, non-brand label. */
export function cellWrapTexture() {
  const cv = canvas(512, 256);
  if (!cv) return null;
  const { g, c } = cv;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#0f5c76"); grad.addColorStop(0.5, "#137897"); grad.addColorStop(1, "#0f5c76");
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "rgba(240,248,252,0.92)"; g.font = "700 26px 'Helvetica Neue', Arial"; g.textAlign = "center";
  g.fillText("Li-ion 18650 · 3.6 V · 2.8 Ah", 256, 118);
  g.font = "600 17px 'Helvetica Neue', Arial"; g.fillText("CT-REF-3U REPRESENTATIVE CELL · NO PART NUMBER", 256, 150);
  g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(0, 40, 512, 6); g.fillRect(0, 210, 512, 6);
  return tex(c);
}

/** Top of a 2 × 26 stack-through header: socket openings. */
export function headerTopTexture() {
  const cv = canvas(1040, 80);
  if (!cv) return null;
  const { g, c } = cv;
  g.fillStyle = "#151517"; g.fillRect(0, 0, 1040, 80);
  for (let i = 0; i < 26; i++) for (const r of [0, 1]) {
    const x = 20 + i * 40, y = 20 + r * 40;
    g.fillStyle = "#050505"; g.fillRect(x - 9, y - 9, 18, 18);
    g.fillStyle = "#8a6d2e"; g.fillRect(x - 3, y - 3, 6, 6);
  }
  return tex(c);
}

/** "REMOVE BEFORE FLIGHT" streamer. */
export function rbfTexture() {
  const cv = canvas(512, 96);
  if (!cv) return null;
  const { g, c } = cv;
  g.fillStyle = "#c8102e"; g.fillRect(0, 0, 512, 96);
  g.fillStyle = "#ffffff"; g.font = "800 40px 'Helvetica Neue', Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("REMOVE BEFORE FLIGHT", 256, 50);
  return tex(c);
}

/** Fine machining marks for aluminium (roughness map). */
export function machinedRoughness() {
  const cv = canvas(256, 256);
  if (!cv) return null;
  const { g, c } = cv;
  const rnd = lcg(3);
  for (let y = 0; y < 256; y++) { const v = 95 + rnd() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 256, 1); }
  const t = tex(c, false);
  t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1, 6);
  return t;
}
