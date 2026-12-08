// Host-based co-branding. The site is one build served on several domains (owner's requests,
// 6 Dec 2026; default changed 8 Dec 2026, decision D25): the navigation's top-left logo is the text
// logo "EV.ENGINEER™ | CubeTwin" by default (every host, the prerendered HTML and the apps; a build can
// choose another default through VITE_CUBETWIN_BRAND, set from app.config.json by scripts/package.mjs); on
// cubetwin.gamyaa.in it is the Gamyaa logo next to "CubeTwin" instead. The plain CubeTwin brand
// (cube mark + "CubeTwin") is kept for a host that should carry no co-brand; none does today.
// Everything else (content, science, routes) is identical on every host.
//
// Prerendered HTML carries the default brand; the client switches after hydration through
// useSyncExternalStore's server snapshot, so there is no hydration mismatch. Static pages (docs,
// About, Contact) ship no JavaScript, so they always show the default brand.
// Development only: ?brand=gamyaa, ?brand=evengineer or ?brand=cubetwin previews a brand on localhost for this tab.
import { useSyncExternalStore } from "react";

export type Brand = "cubetwin" | "gamyaa" | "evengineer";
const BRANDS: readonly Brand[] = ["cubetwin", "gamyaa", "evengineer"];

const isBrand = (v: unknown): v is Brand => typeof v === "string" && (BRANDS as readonly string[]).includes(v);

/** The brand of every host not listed in BRAND_HOSTS, and of the prerendered HTML. EV.ENGINEER unless the
 *  build sets VITE_CUBETWIN_BRAND (scripts/package.mjs passes the "brand" of app.config.json). */
export const DEFAULT_BRAND: Brand = isBrand(import.meta.env?.VITE_CUBETWIN_BRAND) ? import.meta.env.VITE_CUBETWIN_BRAND : "evengineer";

/** Hosts whose brand differs from the default. Exact host names only. */
export const BRAND_HOSTS: Readonly<Record<string, Brand>> = { "cubetwin.gamyaa.in": "gamyaa" };

export function brandForHost(hostname: string): Brand {
  return BRAND_HOSTS[hostname.toLowerCase().replace(/\.$/, "")] ?? DEFAULT_BRAND;
}

const DEV_KEY = "cubetwin.dev-brand";

function detect(): Brand {
  try {
    if (import.meta.env?.DEV) {
      const q = new URLSearchParams(window.location.search).get("brand");
      if (isBrand(q)) window.sessionStorage.setItem(DEV_KEY, q);
      const dev = window.sessionStorage.getItem(DEV_KEY);
      if (isBrand(dev)) return dev;
    }
    return brandForHost(window.location.hostname);
  } catch {
    return DEFAULT_BRAND;
  }
}

const subscribe = () => () => {};

/** The brand of the current host (DEFAULT_BRAND during prerender and on every unlisted host). */
export function useBrand(): Brand {
  return useSyncExternalStore(subscribe, detect, () => DEFAULT_BRAND);
}
