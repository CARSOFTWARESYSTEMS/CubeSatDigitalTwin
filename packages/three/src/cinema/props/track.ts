// Lines drawn at a constant width on screen: orbit tracks and traces. The points come from the engine's trajectory.
import { Color, Mesh, SphereGeometry, MeshBasicMaterial, type ColorRepresentation, type Vector3 } from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

export class Track {
  readonly line: Line2;
  readonly mat: LineMaterial;
  private readonly count: number;
  constructor(points: readonly Vector3[], colours: (i: number) => ColorRepresentation, widthPx = 2.2) {
    const geo = new LineGeometry(), pos: number[] = [], col: number[] = [], c = new Color();
    points.forEach((p, i) => { pos.push(p.x, p.y, p.z); c.set(colours(i)); col.push(c.r, c.g, c.b); });
    geo.setPositions(pos); geo.setColors(col);
    this.count = points.length - 1;
    this.mat = new LineMaterial({ vertexColors: true, linewidth: widthPx, transparent: true, depthWrite: false, toneMapped: false });
    this.line = new Line2(geo, this.mat); this.line.frustumCulled = false; this.line.renderOrder = 4;
  }
  /** k: opacity; from/to: the part of the track drawn, 0–1. */
  set(k: number, to = 1, from = 0) {
    const a = Math.floor(from * this.count), b = Math.max(a, Math.round(to * this.count));
    this.line.visible = k > 0.004 && b > a; this.mat.opacity = k;
    const g = this.line.geometry as LineGeometry; g.instanceCount = b; // drawn from the start; `from` only matters for closed traces
  }
  dispose() { this.line.geometry.dispose(); this.mat.dispose(); }
}

/** An invisible globe in the depth buffer, so that tracks pass behind the Earth. */
export function occluder(radius = 1) {
  const m = new Mesh(new SphereGeometry(radius, 96, 64), new MeshBasicMaterial({ colorWrite: false }));
  m.renderOrder = -900;
  return m;
}
