// The React tree around every page. main.tsx (browser) and entry-server.tsx (build-time
// prerender) both use it, so a prerendered page and its hydration have the same structure.
// It also carries the one site-wide floating WhatsApp button (outside Suspense: it shows while a
// page loads). PageBoundary (boundary.tsx) keeps a page that fails to open from leaving an empty screen.
import { StrictMode, Suspense, type ReactNode } from "react";
import { PageBoundary } from "./boundary";
import { WhatsAppFab } from "./contact/WhatsApp";

export function Root({ children }: { children: ReactNode }) {
  return (
    <StrictMode>
      <PageBoundary>
        <Suspense fallback={<div style={{ minHeight: "100vh", background: "#03060b" }} />}>{children}</Suspense>
      </PageBoundary>
      <WhatsAppFab />
    </StrictMode>
  );
}
