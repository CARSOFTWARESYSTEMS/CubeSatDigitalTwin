"use client";
// The shared site navigation (Phase 1 fix, documentation/PREMIUM-NAVIGATION-RCA.md).
//
// Root cause of "Keynote / Lesson / Experiment / Tutorial are not clickable on a laptop": the
// links were not covered by anything; they were 43–69 × 15 px bare text runs (below the WCAG 2.2
// 24 × 24 px minimum), each page had its own ad-hoc link set (the Keynote, lesson, tutorial and
// experiment did not offer the other destinations at all), and a full-screen stage hid every link.
//
// This component is the permanent fix:
//  · one table of destinations (nav.ts) rendered on every page;
//  · every target is at least 40 px tall and 44 px wide, with a visible focus ring;
//  · the bar is a fixed layer above every 3D stage (--ct-z-nav); stages are isolated stacking
//    contexts (.ct-stage), so no canvas, HUD or label can rise above it;
//  · the bar itself is pointer-transparent; only its controls take input, so it never blocks
//    the page underneath (no invisible overlay);
//  · plain <a href> links: middle-click, ⌘-click, "open in new tab", back/forward and direct
//    URLs all behave natively; the narrow-window menu is a <details> element, so it also works
//    on the prerendered pages that ship no JavaScript;
//  · a compact variant is rendered inside full-screen frames (NavSlot), so navigation stays
//    reachable while a stage is full screen.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { navKeyFor, SITE_LINKS, type NavLink } from "./nav";
import { AllBrandsContext, DEFAULT_BRAND, HOST_BRANDS, useBrand, type Brand } from "./brand";

export interface SiteNavProps {
  /** Current pathname; marks the matching destination with aria-current="page". */
  path: string;
  /** overlay: transparent bar over an immersive stage · solid: glass bar for reading pages ·
   *  auto: overlay at the top of the page, solid once the page scrolls (cinematic openings). */
  variant?: "overlay" | "solid" | "auto";
  /** Fold every destination into the menu (inside full-screen frames). */
  compact?: boolean;
  /** Right-hand action, e.g. Continue learning. */
  cta?: ReactNode;
  /** Page-specific extra links shown in the menu after the destinations (e.g. landing sections). */
  extra?: { label: string; href: string }[];
  /** Small label after the wordmark. */
  context?: string;
  links?: readonly NavLink[];
  /** Position: fixed (default) or sticky (inside a scrolling document flow). */
  position?: "fixed" | "static";
  className?: string;
}

export default function SiteNav({ path, variant = "overlay", compact, cta, extra, context, links = SITE_LINKS, position = "fixed", className }: SiteNavProps) {
  const current = navKeyFor(path);
  const brand = useBrand();
  // Static pages (no app on the client) carry every host's logo; CSS shows the right one (brand.ts).
  const allBrands = useContext(AllBrandsContext);
  const menu = useRef<HTMLDetailsElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (variant !== "auto") return;
    const on = () => setScrolled(window.scrollY > 32);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [variant]);
  // Close the menu on Escape or on an outside click (progressive enhancement: it works without JS too).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && menu.current?.open) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } };
    const onDown = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, []);
  const cls = ["ct-nav", brand !== "cubetwin" ? "cobrand" : "", variant === "solid" || (variant === "auto" && scrolled) ? "solid" : "", compact ? "compact" : "", position === "static" ? "static" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <header className={cls} data-nav="site">
      {allBrands
        ? [DEFAULT_BRAND, ...HOST_BRANDS].map((b) => <BrandLink key={b} brand={b} context={context} hostBrand={b === DEFAULT_BRAND ? "default" : b} />)
        : <BrandLink brand={brand} context={context} />}
      <nav className="ct-nav-pill" aria-label="Main">
        {links.map((l) => (
          <a key={l.key} className="ct-nav-link" href={l.href} title={l.title} data-cta={l.cta} aria-current={current === l.key ? "page" : undefined}>{l.label}</a>
        ))}
      </nav>
      <div className="ct-nav-end">
        {cta}
        <details className="ct-nav-menu" ref={menu}>
          <summary data-analytics-id="site-nav-summary-1" data-analytics-event="feature_open" aria-label="Menu"><Icon.Menu /></summary>
          <nav className="ct-nav-sheet" aria-label="Main (menu)">
            {links.map((l) => (
              <a key={l.key} href={l.href} data-cta={l.cta} aria-current={current === l.key ? "page" : undefined} onClick={() => { if (menu.current) menu.current.open = false; }}>
                {l.label}<Icon.Arrow />
              </a>
            ))}
            {extra && extra.length > 0 && <><hr /><small>On this page</small>{extra.map((x) => <a key={x.href} href={x.href} onClick={() => { if (menu.current) menu.current.open = false; }}>{x.label}</a>)}</>}
          </nav>
        </details>
      </div>
    </header>
  );
}

/** The top-left logo of one brand. hostBrand marks the copies on a static page (see AllBrandsContext). */
function BrandLink({ brand, context, hostBrand }: { brand: Brand; context?: string; hostBrand?: string }) {
  const ctx = context && <small className="ct-nav-context">{context}</small>;
  if (brand === "gamyaa") return (
    <a className="ct-nav-brand gamyaa" href="/" aria-label="Gamyaa CubeTwin home" data-host-brand={hostBrand}>
      <img className="ct-nav-gm-mark" src="/brand/gamyaa/gamyaa-mark-light.svg" alt="" aria-hidden="true" width={36} height={30} />
      <img className="ct-nav-gm-word" src="/brand/gamyaa/gamyaa-wordmark-light.svg" alt="Gamyaa" width={116} height={12} />
      <i className="ct-nav-gm-sep" aria-hidden="true" />
      <span>CubeTwin</span>
      {ctx}
    </a>
  );
  if (brand === "evengineer") return (
    <a className="ct-nav-brand evengineer" href="/" aria-label="EV.ENGINEER CubeTwin home" data-host-brand={hostBrand}>
      <span className="ct-nav-ev-word">EV.ENGINEER<sup>™</sup></span>
      <i className="ct-nav-gm-sep" aria-hidden="true" />
      <span>CubeTwin</span>
      {ctx}
    </a>
  );
  return (
    <a className="ct-nav-brand" href="/" aria-label="CubeTwin home" data-host-brand={hostBrand}>
      <Icon.Mark />
      <span>CubeTwin</span>
      {ctx}
    </a>
  );
}

/**
 * The navigation for the current page, provided once near the root of each page. Full-screen
 * frames render it in its compact form, so leaving full screen is never the only way out.
 */
const NavSlot = createContext<((compact: boolean) => ReactNode) | null>(null);
export function NavProvider({ render, children }: { render: (compact: boolean) => ReactNode; children: ReactNode }) {
  return <NavSlot.Provider value={render}>{children}</NavSlot.Provider>;
}
export function useNavSlot() { return useContext(NavSlot); }
