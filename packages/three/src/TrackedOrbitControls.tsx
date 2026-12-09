import { useRef, type ComponentProps } from 'react';
import { OrbitControls } from '@react-three/drei';
import { trackEvent } from '../../analytics/src';
import { useAnalyticsEvent, useAnalyticsFeature } from '../../analytics/src/react';
/** Two samples per gesture; no frame listener, coordinates or per-frame events. */
export function TrackedOrbitControls({ modelName = 'spacecraft', ...props }: ComponentProps<typeof OrbitControls> & { modelName?: 'spacecraft' | 'orbit' | 'attitude' }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const start = useRef<{ distance: number; azimuth: number; polar: number } | null>(null);
  useAnalyticsEvent('model_3d_open', { model_name: modelName });
  useAnalyticsFeature(modelName);
  const sample = () => { const c = controls.current; return c ? { distance: c.object.position.distanceTo(c.target), azimuth: c.getAzimuthalAngle(), polar: c.getPolarAngle() } : null; };
  return <OrbitControls {...props} ref={controls} onStart={e => { start.current = sample(); props.onStart?.(e); }} onEnd={e => {
    const a = start.current, b = sample(); start.current = null;
    if (a && b) {
      if (Math.abs(a.distance - b.distance) > Math.max(0.0001, a.distance * 0.001)) trackEvent('model_3d_zoom', { model_name: modelName, interaction_type: 'zoom' });
      else if (Math.abs(a.azimuth - b.azimuth) + Math.abs(a.polar - b.polar) > 0.001) trackEvent('model_3d_rotate', { model_name: modelName, interaction_type: 'rotation' });
      else trackEvent('model_3d_interact', { model_name: modelName });
    }
    props.onEnd?.(e);
  }} />;
}
