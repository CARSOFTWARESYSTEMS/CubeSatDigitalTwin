// The top-left logo and the footer mark on the static pages (About, Docs, Contact, Privacy, 404) follows the host, as on
// the app pages (owner's request, 15 Dec 2026). Static pages ship no app: their HTML carries both logos
// and one inline <head> line marks <html data-brand> on cubetwin.gamyaa.in (design/brand.ts).
import { describe, expect, it } from "vitest";
import { renderPage } from "./entry-server";
import { ROUTES } from "./seo/routes";
import { hostBrandScript } from "../../../packages/experience/src/design/brand";

/** Runs the <head> line as a browser would on `hostname`; returns <html data-brand> (null when unset). */
function brandAttr(hostname: string): string | null {
  const attrs: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } } };
  const code = hostBrandScript().replace(/^<script>/, "").replace(/<\/script>$/, "");
  new Function("location", "document", code)({ hostname }, document);
  return attrs["data-brand"] ?? null;
}

const logos = (html: string) => [...html.matchAll(/<a class="ct-nav-brand[^"]*"[^>]*>/g)].map((m) => m[0]);

describe("host logo on static pages", () => {
  it("the <head> line marks Gamyaa on cubetwin.gamyaa.in only", () => {
    expect(brandAttr("cubetwin.gamyaa.in")).toBe("gamyaa");
    expect(brandAttr("CubeTwin.Gamyaa.in.")).toBe("gamyaa");
    for (const h of ["cubetwin.ev.engineer", "localhost", "127.0.0.1", "gamyaa.in", "www.cubetwin.gamyaa.in"]) expect(brandAttr(h), h).toBeNull();
  });

  it("the <head> line is a plain inline script that never throws", () => {
    const s = hostBrandScript();
    expect(s.startsWith("<script>") && s.endsWith("</script>")).toBe(true);
    expect(s.slice(8, -9)).not.toContain("</");
    expect(() => new Function("location", "document", s.slice(8, -9))(undefined, undefined)).not.toThrow();
  });

  it("every static page carries the EV.ENGINEER logo (shown by default) and the Gamyaa logo (shown on its host)", () => {
    const pages = [...ROUTES.filter((r) => r.render === "static").map((r) => r.path), "/404"];
    expect(pages).toEqual(expect.arrayContaining(["/about", "/contact", "/docs", "/privacy", "/docs/battery"]));
    for (const path of pages) {
      const a = logos(renderPage(path));
      expect(a, path).toHaveLength(2);
      expect(a[0], path).toContain('class="ct-nav-brand evengineer"');
      expect(a[0], path).toContain('data-host-brand="default"');
      expect(a[1], path).toContain('class="ct-nav-brand gamyaa"');
      expect(a[1], path).toContain('data-host-brand="gamyaa"');
    }
  });

  it("every static page carries both footer marks: EV.ENGINEER™ by default, Gamyaa on its host", () => {
    for (const path of ["/about", "/contact", "/docs", "/docs/battery", "/privacy", "/404"]) {
      const marks = [...renderPage(path).matchAll(/<p class="lp-footer-mark"[^>]*>(.*?)<\/p>/g)];
      expect(marks.map((m) => m[0].match(/data-host-brand="([a-z]+)"/)?.[1]), path).toEqual(["default", "gamyaa"]);
      expect(marks[0]![1], path).toBe("EV.ENGINEER™");
      expect(marks[1]![1], path).toBe('<b class="ct-brand-name">Gamyaa</b>');
    }
  });

  it("app pages keep a single footer mark, switched by React after loading", () => {
    for (const path of ["/", "/quantum"]) {
      const marks = [...renderPage(path).matchAll(/<p class="lp-footer-mark"[^>]*>/g)];
      expect(marks, path).toHaveLength(1);
      expect(marks[0]![0], path).not.toContain("data-host-brand");
    }
  });

  it("app pages keep a single logo, switched by React after loading", () => {
    for (const path of ["/", "/research", "/quantum"]) {
      const a = logos(renderPage(path));
      expect(a, path).toHaveLength(1);
      expect(a[0], path).not.toContain("data-host-brand");
    }
  });
});
