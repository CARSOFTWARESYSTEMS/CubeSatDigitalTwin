// Sign-in and demo access: hosts, gated pages, return paths, session parsing, the WhatsApp request,
// and the vercel.json rewrites that carry /api/auth/* to each host's Intern2026 login host.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  checkSession, demoRequestHref, demoRequestMessage, gateFor, hasDemoAccess, isPublicPath, loginHref, logoutAction,
  parseSession, requestUrlFor, returnPathFor, sanitizeReturnPath, signInSiteFor, SIGN_IN_SITES, type PageLocation,
} from "./access";

const EV = "cubetwin.ev.engineer";
const gamyaaHost = "cubetwin.gamyaa.in";
const at = (hostname: string, pathname: string, search = "", hash = ""): PageLocation => ({ hostname, pathname, search, hash });

describe("hosts with sign-in", () => {
  test("each CubeTwin host signs in at its own brand's login host (Intern2026 AUTH_PROVIDERS)", () => {
    expect(SIGN_IN_SITES.map((s) => [s.host, s.loginHost])).toEqual([
      [EV, "login.autonomous.ev.engineer"],
      [gamyaaHost, "login.gamyaa.in"],
    ]);
  });

  test("hosts match exactly, ignoring case, a port and a trailing dot", () => {
    expect(signInSiteFor("CubeTwin.EV.Engineer.")?.host).toBe(EV);
    expect(signInSiteFor(`${gamyaaHost}:443`)?.host).toBe(gamyaaHost);
    for (const h of ["localhost", "127.0.0.1", "cubesat-digital-twin-git-main.vercel.app", `x.${EV}`, `${EV}.evil.example`, "", null]) {
      expect(signInSiteFor(h)).toBeNull();
    }
  });
});

describe("gated pages", () => {
  test("the information pages stay public", () => {
    for (const p of ["", "/", "/research", "/quantum", "/docs", "/docs/battery", "/about", "/contact", "/privacy"]) expect(isPublicPath(p)).toBe(true);
  });

  test("every interactive page, and any address that would open the platform, is gated", () => {
    for (const p of ["/platform", "/hardware", "/subsystems/battery", "/keynote", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival", "/anything", "/researchx", "/docsx"]) {
      expect(isPublicPath(p)).toBe(false);
      expect(gateFor(EV, p)?.host).toBe(EV);
    }
  });

  test("hosts without sign-in are never gated (localhost, previews)", () => {
    expect(gateFor("localhost", "/platform")).toBeNull();
    expect(gateFor("cubesat-digital-twin.vercel.app", "/platform")).toBeNull();
  });
});

describe("return paths", () => {
  test("Login returns to the exact page: path, query and #hash", () => {
    expect(returnPathFor(at(EV, "/research/orientation-energy-autonomy", "?level=research&q=a%20b", "#stage-4")))
      .toBe("/research/orientation-energy-autonomy?level=research&q=a%20b#stage-4");
  });

  test("credential-like parameters never go round a sign-in", () => {
    expect(returnPathFor(at(EV, "/platform", "?code=abc&view=orbit&STATE=x&id_token=t", "#top"))).toBe("/platform?view=orbit#top");
  });

  test("a destination that could leave the host is refused", () => {
    for (const raw of ["//evil.example/", "/\\evil.example", "https://evil.example/", "javascript:alert(1)", "/a\nb", ""]) {
      expect(sanitizeReturnPath(raw, EV)).toBeNull();
    }
  });

  test("Login names the trigger and page for the activation record", () => {
    expect(loginHref(at(EV, "/keynote", "", "#chapter-3"), "Keynote"))
      .toBe("/api/auth/login?return=%2Fkeynote%23chapter-3&trigger=premium_route_required&label=Keynote");
    expect(logoutAction(at(EV, "/platform", "?view=orbit"))).toBe("/api/auth/logout?return=%2Fplatform%3Fview%3Dorbit");
  });
});

describe("session", () => {
  const user = { id: "u1", name: "Ada", email: "ada@example.com" };

  test("signed out, signed in with roles, signed in without a membership", () => {
    expect(parseSession({ authenticated: false }, EV)).toEqual({ kind: "anonymous" });
    expect(parseSession({ authenticated: true, user, roles: ["Viewer"], approved: true, domain: EV }, EV)).toEqual({ kind: "authenticated", user, roles: ["Viewer"], approved: true });
    expect(parseSession({ authenticated: true, user, roles: [], domain: EV }, EV)).toEqual({ kind: "authenticated", user, roles: [], approved: false });
    // Approved elsewhere in Intern2026; only a literal true counts (a login host without the field means false).
    expect(parseSession({ authenticated: true, user, roles: [], approved: true, domain: EV }, EV)).toEqual({ kind: "authenticated", user, roles: [], approved: true });
    expect(parseSession({ authenticated: true, user, roles: [], approved: "true", domain: EV }, EV)).toEqual({ kind: "authenticated", user, roles: [], approved: false });
  });

  test("a session for another host, or any other shape, is no session", () => {
    expect(parseSession({ authenticated: true, user, roles: ["Admin"], domain: gamyaaHost }, EV)).toEqual({ kind: "unavailable" });
    expect(parseSession({ error: "unauthorized_domain" }, EV)).toEqual({ kind: "unavailable" });
    expect(parseSession(null, EV)).toEqual({ kind: "unavailable" });
    expect(parseSession("yes", EV)).toEqual({ kind: "unavailable" });
  });

  test("demo access is any role for the host's Partner, or approved anywhere in Intern2026; neither is no access", () => {
    expect(hasDemoAccess(["Viewer"], true)).toBe(true);
    expect(hasDemoAccess(["Platform Admin"], true)).toBe(true);
    expect(hasDemoAccess([], true)).toBe(true);
    expect(hasDemoAccess([], false)).toBe(false);
  });

  describe("checkSession", () => {
    afterEach(() => vi.unstubAllGlobals());
    const reply = (status: number, body: unknown, type = "application/json") =>
      vi.stubGlobal("fetch", vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": type } })));

    test("asks /api/auth/session without caching", async () => {
      reply(200, { authenticated: false });
      expect(await checkSession(EV)).toEqual({ kind: "anonymous" });
      expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/auth/session", expect.objectContaining({ cache: "no-store", credentials: "same-origin" }));
    });

    test("a refusal, an HTML page or a network error is no access", async () => {
      reply(403, { error: "unauthorized_domain" });
      expect(await checkSession(EV)).toEqual({ kind: "unavailable" });
      reply(200, "<!doctype html><title>404</title>", "text/html");
      expect(await checkSession(EV)).toEqual({ kind: "unavailable" });
      vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
      expect(await checkSession(EV)).toEqual({ kind: "unavailable" });
    });
  });
});

describe("WhatsApp demo-access request", () => {
  test("names the page as https on its host, without ad-click or credential parameters", () => {
    expect(requestUrlFor(at(EV, "/platform", "?view=orbit&utm_source=x&gclid=1&code=2", "#top"))).toBe(`https://${EV}/platform?view=orbit#top`);
    expect(requestUrlFor(at(gamyaaHost, "/hardware"))).toBe(`https://${gamyaaHost}/hardware`);
    expect(requestUrlFor(at("localhost", "/platform"))).toBeNull();
  });

  test("the predefined message, word for word (as AutonomousEV's)", () => {
    expect(demoRequestMessage({ url: `https://${EV}/platform`, email: "ada@example.com" })).toBe(
      "Hello Team,\n\nI would like to request demo access to the following platform.\n\n" +
      `URL: https://${EV}/platform\n\nRegistered Email: ada@example.com\n\nKindly provide me with demo access.\n\nThank you.`,
    );
  });

  test("opens WhatsApp Click-to-Chat at +91 91082 06147 with the message filled in", () => {
    const href = demoRequestHref(at(EV, "/keynote"), " ada@example.com ")!;
    const url = new URL(href);
    expect(`${url.origin}${url.pathname}`).toBe("https://wa.me/919108206147");
    expect(url.searchParams.get("text")).toBe(demoRequestMessage({ url: `https://${EV}/keynote`, email: "ada@example.com" }));
  });

  test("never goes out with a placeholder: no email or no sign-in host, no link", () => {
    expect(demoRequestHref(at(EV, "/keynote"), "")).toBeNull();
    expect(demoRequestHref(at(EV, "/keynote"), "not an email")).toBeNull();
    expect(demoRequestHref(at("localhost", "/keynote"), "ada@example.com")).toBeNull();
  });
});

describe("vercel.json", () => {
  type Rewrite = { source: string; has?: { type: string; value: { eq: string } }[]; destination: string };
  const config = JSON.parse(readFileSync(new URL("../../../../vercel.json", import.meta.url), "utf8")) as { rewrites: Rewrite[] };
  const auth = config.rewrites.filter((r) => r.source.startsWith("/api/auth/"));

  test("rewrites /api/auth/{login,callback,session,logout} on each sign-in host to its login host", () => {
    expect(auth).toEqual(SIGN_IN_SITES.map((s) => ({
      source: "/api/auth/:action(login|callback|session|logout)",
      has: [{ type: "host", value: { eq: s.host } }],
      destination: `https://${s.loginHost}/api/auth/app/${s.host}/:action`,
    })));
  });

  test("the sign-in rewrites come before every other rewrite", () => {
    expect(config.rewrites.slice(0, auth.length)).toEqual(auth);
  });
});
