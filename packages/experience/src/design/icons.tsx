// Line icons for the design system (24 × 24, 1.6 px stroke, currentColor). Drawn for CubeTwin;
// every icon is decorative (aria-hidden) and always sits next to a text label or an aria-label.
import type { ReactNode, SVGProps } from "react";

function I({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...p}>
      {children}
    </svg>
  );
}

export const Icon = {
  /** The CubeTwin mark: a 3U CubeSat seen from above one corner, two panels lit. */
  Mark: (p: SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" {...p}>
      <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0b0d11" stroke="rgba(255,255,255,0.16)" />
      <path d="M16 6.2 22.6 9.8 16 13.4 9.4 9.8Z" fill="#c9ced6" />
      <path d="M9.4 9.8 16 13.4V27L9.4 23.4Z" fill="#ff8a3d" />
      <path d="M16 13.4 22.6 9.8V23.4L16 27Z" fill="#7a3a12" />
      <path d="M9.4 14.3 16 17.9M9.4 18.8 16 22.4M16 17.9l6.6-3.6M16 22.4l6.6-3.6" stroke="#0b0d11" strokeWidth="0.8" />
      <path d="M16 6.2 22.6 9.8V23.4L16 27 9.4 23.4V9.8ZM9.4 9.8 16 13.4l6.6-3.6M16 13.4V27" fill="none" stroke="#f5f6f8" strokeWidth="0.9" strokeLinejoin="round" />
    </svg>
  ),
  Spacecraft: () => <I><path d="M9 4h6v16H9z" /><path d="M9 9H3v6h6M15 9h6v6h-6" /><path d="M5 9v6M19 9v6" /></I>,
  Orbit: () => <I><circle cx="12" cy="12" r="3.2" /><ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-25 12 12)" /><circle cx="19.6" cy="8.4" r="1.2" fill="currentColor" /></I>,
  Explode: () => <I><path d="M8 3h8v4H8zM8 10h8v4H8zM8 17h8v4H8z" /><path d="M4 5h2M4 12h2M4 19h2M18 5h2M18 12h2M18 19h2" /></I>,
  Xray: () => <I><rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="2.5 2.5" /><rect x="8.5" y="8.5" width="7" height="7" rx="1" /></I>,
  Bolt: () => <I><path d="M13 2 5 13.5h6L10 22l9-12h-6z" /></I>,
  Sun: () => <I><circle cx="12" cy="12" r="4" /><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" /></I>,
  Thermal: () => <I><path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" /><path d="M12 16.5V9" /></I>,
  Normals: () => <I><path d="M4 19h16" /><path d="M12 19V5" /><path d="m8.5 8.5 3.5-3.5 3.5 3.5" /></I>,
  Layers: () => <I><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></I>,
  Play: () => <I><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" /></I>,
  Pause: () => <I><path d="M7 4.5h3.2v15H7zM13.8 4.5H17v15h-3.2z" fill="currentColor" stroke="none" /></I>,
  Step: () => <I><path d="M5 5v14l9-7z" fill="currentColor" stroke="none" /><path d="M18 5v14" strokeWidth={2.2} /></I>,
  Reset: () => <I><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4.5v4h4" /></I>,
  Expand: () => <I><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></I>,
  Close: () => <I><path d="M6 6l12 12M18 6 6 18" /></I>,
  Menu: () => <I><path d="M4 8h16M4 16h16" /></I>,
  Arrow: () => <I><path d="M5 12h14M13 6l6 6-6 6" /></I>,
  ArrowUpRight: () => <I><path d="M7 17 17 7M8 7h9v9" /></I>,
  Check: () => <I><path d="m5 12.5 4.5 4.5L19 7.5" /></I>,
  Info: () => <I><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></I>,
  Battery: () => <I><rect x="3" y="7" width="16" height="10" rx="2.5" /><path d="M21 10.5v3" /><path d="M6 10v4M9 10v4" /></I>,
  Signal: () => <I><path d="M12 13v8" /><circle cx="12" cy="11" r="1.6" /><path d="M8 7.5a5.5 5.5 0 0 0 0 7M16 7.5a5.5 5.5 0 0 1 0 7M5 4.5a9.5 9.5 0 0 0 0 13M19 4.5a9.5 9.5 0 0 1 0 13" /></I>,
  Alert: () => <I><path d="M12 3 2.5 20h19z" /><path d="M12 9.5v5M12 17.2v.01" /></I>,
  Cube: () => <I><path d="m12 2.8 8 4.6v9.2l-8 4.6-8-4.6V7.4z" /><path d="m4 7.4 8 4.6 8-4.6M12 12v9.2" /></I>,
  Camera: () => <I><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></I>,
  Gauge: () => <I><path d="M4.5 17a8 8 0 1 1 15 0" /><path d="m12 13 4-4" /></I>,
  Book: () => <I><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5" /></I>,
  Flask: () => <I><path d="M9.5 3h5M10 3v6L4.8 18.5A1.8 1.8 0 0 0 6.4 21h11.2a1.8 1.8 0 0 0 1.6-2.5L14 9V3" /><path d="M7.5 15h9" /></I>,
  Code: () => <I><path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15" /></I>,
  Sigma: () => <I><path d="M18 5H6l6.5 7L6 19h12" /></I>,
  Eye: () => <I><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></I>,
  Search: () => <I><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></I>,
  Lock: () => <I><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></I>,
  Spark: () => <I><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" /></I>,
};
