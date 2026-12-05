// The React tree around every page. main.tsx (browser) and entry-server.tsx (build-time
// prerender) both use it, so a prerendered page and its hydration have the same structure.
import { StrictMode, Suspense, type ReactNode } from "react";

export function Root({ children }: { children: ReactNode }) {
  return (
    <StrictMode>
      <Suspense fallback={<div style={{ minHeight: "100vh", background: "#03060b" }} />}>{children}</Suspense>
    </StrictMode>
  );
}
