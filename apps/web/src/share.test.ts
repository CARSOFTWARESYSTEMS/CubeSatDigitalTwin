// The Share buttons of the Keynote, the Presentation and Concept Design: where the links lead and what they say.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHARE_TARGETS, shareUrl } from "../../../packages/experience/src/ui/share";
import { gateFor } from "./auth/access";
import { PUBLIC_ORIGIN, shareInfo } from "./share";
import { ROUTES } from "./seo/routes";

const PAGES = ["/keynote", "/presentation", "/concept-design"];

describe("shared links", () => {
  it("lead to the public site: the viewer's own domain, or the main one from a local server or a preview", () => {
    for (const path of PAGES) {
      expect(shareInfo(path, "cubetwin.gamyaa.in")!.url).toBe(`https://cubetwin.gamyaa.in${path}`);
      expect(shareInfo(path, "cubetwin.ev.engineer")!.url).toBe(`https://cubetwin.ev.engineer${path}`);
      for (const host of ["localhost", "127.0.0.1", "cube-sat-digital-twin-abc.vercel.app"]) expect(shareInfo(path, host)!.url).toBe(`${PUBLIC_ORIGIN}${path}`);
      expect(ROUTES.some((r) => r.path === path)).toBe(true);
    }
  });
  it("carry the place on screen only when the viewer chooses it", () => {
    const info = shareInfo("/presentation", "localhost")!;
    expect(shareUrl(info, null)).toBe(`${PUBLIC_ORIGIN}/presentation`);
    expect(shareUrl(info, { label: "Slide 14", hash: "#14" })).toBe(`${PUBLIC_ORIGIN}/presentation#14`);
  });
  it("put the whole address, with its place, into every way of sending", () => {
    const info = shareInfo("/concept-design", "localhost")!, url = shareUrl(info, { label: "Scene 7", hash: "#7" });
    expect(SHARE_TARGETS.map((t) => t.id)).toEqual(["whatsapp", "linkedin", "email"]);
    for (const t of SHARE_TARGETS) {
      const href = t.href(info, url);
      expect(new URL(href).hash, t.id).toBe(""); // "#7" is part of the message, not of WhatsApp's or LinkedIn's address
      expect(decodeURIComponent(href)).toContain(url);
      expect(href).not.toMatch(/\s/);
    }
  });
  it("name the researcher, and say so when people have to sign in", () => {
    for (const path of PAGES) {
      const info = shareInfo(path, "cubetwin.gamyaa.in")!;
      expect(info.text).toContain("Sudarshana Karkala");
      expect(info.picture).toMatch(/^\/images\/seo\/cubetwin-share-.+\.jpg$/);
      expect(Boolean(info.note)).toBe(gateFor("cubetwin.gamyaa.in", path) !== null);
    }
    expect(shareInfo("/docs", "localhost")).toBeUndefined();
  });
});

describe("full screen on the three pages", () => {
  const read = (f: string) => readFileSync(new URL(`../../../packages/experience/src/${f}`, import.meta.url), "utf8");
  it("comes from one place, so that the three cannot drift apart again", () => {
    for (const f of ["keynote/Keynote.tsx", "presentation/Presentation.tsx", "concept/ConceptDesign.tsx"]) {
      expect(read(f), f).toContain("usePageFullscreen(");
      expect(read(f), f).not.toMatch(/requestFullscreen|exitFullscreen|fullscreenElement/);
    }
  });
});
