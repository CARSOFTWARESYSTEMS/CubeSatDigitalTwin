// Host-based co-branding. The site is one build served on several domains; on the Gamyaa domain
// the navigation shows the Gamyaa logo next to "CubeTwin" (owner's request, 6 Dec 2026).
// Everything else (content, science, routes) is identical on every host.
//
// Prerendered HTML carries the default brand; the client switches after hydration through
// useSyncExternalStore's server snapshot, so there is no hydration mismatch.
// Development only: ?brand=gamyaa (or ?brand=cubetwin) previews a brand on localhost for this tab.
import { useSyncExternalStore } from "react";

export type Brand = "cubetwin" | "gamyaa";

/** Hosts that show the Gamyaa co-brand. Exact host names only. */
export const GAMYAA_HOSTS: readonly string[] = ["cubetwin.gamyaa.in"];

export function brandForHost(hostname: string): Brand {
  return GAMYAA_HOSTS.includes(hostname.toLowerCase().replace(/\.$/, "")) ? "gamyaa" : "cubetwin";
}

const DEV_KEY = "cubetwin.dev-brand";

function detect(): Brand {
  try {
    if (import.meta.env?.DEV) {
      const q = new URLSearchParams(window.location.search).get("brand");
      if (q === "gamyaa" || q === "cubetwin") window.sessionStorage.setItem(DEV_KEY, q);
      const dev = window.sessionStorage.getItem(DEV_KEY);
      if (dev === "gamyaa" || dev === "cubetwin") return dev;
    }
    return brandForHost(window.location.hostname);
  } catch {
    return "cubetwin";
  }
}

const subscribe = () => () => {};

/** The brand of the current host ("cubetwin" during prerender and on every other host). */
export function useBrand(): Brand {
  return useSyncExternalStore(subscribe, detect, () => "cubetwin");
}
