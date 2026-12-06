// Host-based co-branding. The site is one build served on several domains (owner's requests,
// 6 Dec 2026): on cubetwin.gamyaa.in the navigation shows the Gamyaa logo next to "CubeTwin"; on
// cubetwin.ev.engineer it shows the text logo "EV.ENGINEER™ | CubeTwin"; every other host keeps the
// plain CubeTwin brand.
// Everything else (content, science, routes) is identical on every host.
//
// Prerendered HTML carries the default brand; the client switches after hydration through
// useSyncExternalStore's server snapshot, so there is no hydration mismatch.
// Development only: ?brand=gamyaa, ?brand=evengineer or ?brand=cubetwin previews a brand on localhost for this tab.
import { useSyncExternalStore } from "react";

export type Brand = "cubetwin" | "gamyaa" | "evengineer";
const BRANDS: readonly Brand[] = ["cubetwin", "gamyaa", "evengineer"];

/** Co-branded hosts. Exact host names only. */
export const BRAND_HOSTS: Readonly<Record<string, Brand>> = { "cubetwin.gamyaa.in": "gamyaa", "cubetwin.ev.engineer": "evengineer" };

export function brandForHost(hostname: string): Brand {
  return BRAND_HOSTS[hostname.toLowerCase().replace(/\.$/, "")] ?? "cubetwin";
}

const DEV_KEY = "cubetwin.dev-brand";

function detect(): Brand {
  try {
    if (import.meta.env?.DEV) {
      const q = new URLSearchParams(window.location.search).get("brand");
      if (q && (BRANDS as readonly string[]).includes(q)) window.sessionStorage.setItem(DEV_KEY, q);
      const dev = window.sessionStorage.getItem(DEV_KEY) as Brand | null;
      if (dev && BRANDS.includes(dev)) return dev;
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
