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
// About, Contact, Privacy, 404) ship no app: their HTML carries every host's logo (AllBrandsContext)
// and one line in <head> (hostBrandScript) marks <html data-brand> on a co-branded host before the
// page is drawn, so CSS shows that host's logo with no flash (owner's request, 15 Dec 2026).
// Development only: ?brand=gamyaa, ?brand=evengineer or ?brand=cubetwin previews a brand on localhost for this tab.
import { createContext, useSyncExternalStore } from "react";

export type Brand = "cubetwin" | "gamyaa" | "evengineer";
const BRANDS: readonly Brand[] = ["cubetwin", "gamyaa", "evengineer"];

const isBrand = (v: unknown): v is Brand => typeof v === "string" && (BRANDS as readonly string[]).includes(v);

/** The brand of every host not listed in BRAND_HOSTS, and of the prerendered HTML. EV.ENGINEER unless the
 *  build sets VITE_CUBETWIN_BRAND (scripts/package.mjs passes the "brand" of app.config.json). */
export const DEFAULT_BRAND: Brand = isBrand(import.meta.env?.VITE_CUBETWIN_BRAND) ? import.meta.env.VITE_CUBETWIN_BRAND : "evengineer";

/** Hosts whose brand differs from the default. Exact host names only. */
export const BRAND_HOSTS: Readonly<Record<string, Brand>> = { "cubetwin.gamyaa.in": "gamyaa" };

/** The brands some host shows instead of the default, each once. */
export const HOST_BRANDS: readonly Brand[] = [...new Set(Object.values(BRAND_HOSTS))].filter((b) => b !== DEFAULT_BRAND);

/** Set by the static-page renderer: the top-left logo and the footer mark are rendered for the default brand
 *  and every HOST_BRANDS brand, each marked data-host-brand, and CSS shows the one <html data-brand> names
 *  (the default when none). */
export const AllBrandsContext = createContext(false);

/** The inline <head> script of a static page: on a host listed in BRAND_HOSTS with a brand other than
 *  the default, it sets <html data-brand="…">. It runs before <body> is parsed; it never throws. */
export function hostBrandScript(): string {
  const hosts = Object.fromEntries(Object.entries(BRAND_HOSTS).filter(([, b]) => b !== DEFAULT_BRAND));
  return `<script>(function(){try{var b=${JSON.stringify(hosts)}[location.hostname.toLowerCase().replace(/\\.$/,"")];if(b)document.documentElement.setAttribute("data-brand",b)}catch(e){}})()</script>`;
}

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
