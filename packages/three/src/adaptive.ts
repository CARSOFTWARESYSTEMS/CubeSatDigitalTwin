// Adaptive rendering for the 3D stages. Start at the tier's maximum pixel ratio and step
// down (to 1) when drei's PerformanceMonitor sees the frame rate fall below the display's
// refresh bounds. If the frame rate still declines at a pixel ratio of 1, switch to
// economy shading: the solar cells drop their thin-film iridescence, the most expensive
// fragment feature in the scene (measured: 48–52 fps with it, 59.7 without, /platform at
// 1440 × 900 on a loaded M1). Economy shading stays for the session, so the shaders
// compile once instead of flip-flopping.
import { useCallback, useRef, useState } from "react";

export type Shading = "full" | "economy";

export function useAdaptiveQuality(maxDpr: number) {
  const [dpr, setDprState] = useState(maxDpr);
  const [shading, setShading] = useState<Shading>("full");
  const now = useRef(maxDpr);
  const setDpr = useCallback((v: number) => { now.current = v; setDprState(v); }, []);
  const onDecline = useCallback(() => {
    if (now.current <= 1) setShading("economy");
    else setDpr(Math.max(1, now.current - 0.25));
  }, [setDpr]);
  const onIncline = useCallback(() => setDpr(Math.min(maxDpr, now.current + 0.25)), [maxDpr, setDpr]);
  const onFallback = useCallback(() => { setDpr(1); setShading("economy"); }, [setDpr]);
  return { dpr, shading, onDecline, onIncline, onFallback };
}
