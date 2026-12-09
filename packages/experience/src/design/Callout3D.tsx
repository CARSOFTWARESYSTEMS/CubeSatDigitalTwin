"use client";
// A white callout card that points at a component of the 3D spacecraft (the reference image's
// "Solar Panel A-02" card, done honestly: the text is the component's registry entry and a live
// engine value). The projector runs inside the canvas and writes the card's position directly to
// the DOM each frame (no React state per frame), so the card follows the part as the camera moves.
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, type ReactNode, type RefObject } from "react";
import { Vector3, type Object3D } from "three";

/** Inside the <Canvas>: projects `anchor` and places the card and its leader line. */
export function CalloutProjector({ anchor, card, leader, insetLeft = 12, insetRight = 12 }: {
  anchor: Object3D | null; card: RefObject<HTMLDivElement | null>; leader: RefObject<SVGLineElement | null>;
  /** Screen areas the card must not enter (px), e.g. side panels over a full-bleed stage. */
  insetLeft?: number; insetRight?: number;
}) {
  const { camera, size } = useThree();
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const el = card.current, ln = leader.current;
    if (!el) return;
    if (!anchor) { el.style.opacity = "0"; if (ln) ln.style.opacity = "0"; return; }
    anchor.getWorldPosition(v).project(camera);
    const behind = v.z > 1;
    const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
    // The card sits up and to the side of the part, away from the nearer edge.
    const lo = insetLeft, hi = size.width - insetRight;
    const right = x < lo + (hi - lo) * 0.62;
    const cw = el.offsetWidth || 280, ch = el.offsetHeight || 64;
    const cx = Math.min(hi - cw - 12, Math.max(lo + 12, right ? x + 70 : x - 70 - cw));
    const cy = Math.min(size.height - ch - 12, Math.max(12, y - 110));
    el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
    el.style.opacity = behind ? "0" : "1";
    if (ln) {
      ln.setAttribute("x1", x.toFixed(1)); ln.setAttribute("y1", y.toFixed(1));
      ln.setAttribute("x2", (right ? cx : cx + cw).toFixed(1)); ln.setAttribute("y2", (cy + ch / 2).toFixed(1));
      ln.style.opacity = behind ? "0" : "1";
    }
  });
  return null;
}

/** Outside the canvas: the card and its leader line (positioned by CalloutProjector). */
export function CalloutLayer({ card, leader, icon, title, detail, onClose, children }: {
  card: RefObject<HTMLDivElement | null>; leader: RefObject<SVGLineElement | null>; icon: ReactNode; title: string; detail: ReactNode; onClose: () => void; children?: ReactNode;
}) {
  return (
    <>
      <svg className="ct-leader" width="100%" height="100%" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
        <line ref={leader} stroke="#fff" strokeWidth={1.2} strokeOpacity={0.85} style={{ opacity: 0 }} />
      </svg>
      <div ref={card} className="ct-callout" style={{ opacity: 0 }} role="status" aria-live="polite">
        <span className="ct-callout-icon">{icon}</span>
        <span><b>{title}</b><span>{detail}</span>{children}</span>
        <button data-analytics-id="callout3d-button-1" data-analytics-event="feature_use" type="button" onClick={onClose} aria-label={`Close ${title}`}>×</button>
      </div>
    </>
  );
}
