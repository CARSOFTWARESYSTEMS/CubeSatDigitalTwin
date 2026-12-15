// Sign-in and demo access: hosts, gated pages, return paths, session parsing, the WhatsApp request,
// and the vercel.json rewrites that carry /api/auth/* to each host's Intern2026 login host.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  checkSession, demoRequestHref, demoRequestMessage, gateFor, hasDemoAccess, isPublicPath, loginHref, logoutAction,
  parseAccess, parsePreview, parseSession, previewAllowed, protectionFor, requestAccess, requestUrlFor, returnPathFor,
  sanitizeReturnPath, signInSiteFor, startPreview, SIGN_IN_SITES, type PageLocation,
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
  test("the home page, Keynote and the information pages are public", () => {
    for (const p of ["", "/", "/keynote", "/quantum", "/docs", "/docs/battery", "/about", "/contact", "/privacy"]) {
      expect(isPublicPath(p)).toBe(true);
      expect(protectionFor(p)).toBe("public");
      expect(gateFor(EV, p)).toBeNull();
    }
  });

  test("every interactive page, and any address that would open the platform, is gated", () => {
    for (const p of ["/research", "/platform", "/hardware", "/subsystems/battery", "/keynotex", "/presentation", "/concept-design", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival", "/anything", "/researchx", "/docsx"]) {
      expect(isPublicPath(p)).toBe(false);
      expect(gateFor(EV, p)?.host).toBe(EV);
      expect(gateFor(gamyaaHost, p)?.host).toBe(gamyaaHost);
    }
  });

  test("the home page and Keynote are open to anyone; the rest need CubeTwin access, Research Framework with a preview before sign-in", () => {
    for (const p of ["", "/", "/keynote"]) {
      expect(protectionFor(p)).toBe("public");
      expect(gateFor(EV, p)).toBeNull();
      expect(gateFor(gamyaaHost, p)).toBeNull();
    }
    expect(protectionFor("/research")).toBe("members-open");
    for (const p of ["/platform", "/hardware", "/subsystems/battery", "/subsystems/battery/build", "/presentation", "/concept-design", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival", "/anything", "/keynotex"]) {
      expect(protectionFor(p)).toBe("members");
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

  test("CubeTwin access from the session: read as Intern2026 reports it; anything else is no access", () => {
    const access = { app: "cubetwin", state: "granted", source: "membership", plan: "Intern30", activatedAt: 1_000, expiresAt: 2_000, remainingMs: 900, requestedAt: null, previewMs: 120_000, serverTime: 1_100 };
    expect(parseSession({ authenticated: true, user, roles: ["Viewer"], domain: EV, access }, EV)).toEqual({
      kind: "authenticated", user, roles: ["Viewer"], approved: false,
      access: { state: "granted", source: "membership", plan: "Intern30", activatedAt: 1_000, expiresAt: 2_000, remainingMs: 900, requestedAt: null, previewMs: 120_000 },
    });
    expect(parseAccess({ ...access, plan: null, expiresAt: null, remainingMs: null })).toMatchObject({ state: "granted", plan: null, expiresAt: null, remainingMs: null });
    expect(parseAccess({ ...access, source: "platform_admin" })?.source).toBe("platform_admin");
    expect(parseAccess({ ...access, source: "organization" })?.source).toBe("organization");
    expect(parseAccess({ ...access, source: "owner" })?.source).toBeNull();
    for (const state of ["not_configured", "pending", "expired", "rejected", "suspended", "blocked", "revoked"]) expect(parseAccess({ ...access, state })?.state).toBe(state);
    // Another application's answer, an unknown state or no object: no `access` (the gate treats it as no access).
    expect(parseAccess({ ...access, app: "other" })).toBeNull();
    expect(parseAccess({ ...access, state: "approved" })).toBeNull();
    expect(parseAccess("granted")).toBeNull();
    expect(parseSession({ authenticated: true, user, roles: [], domain: EV, access: { ...access, state: "owner" } }, EV)).toEqual({ kind: "authenticated", user, roles: [], approved: false });
    // A preview length out of range falls back to two minutes.
    expect(parseAccess({ ...access, previewMs: 86_400_000 })?.previewMs).toBe(120_000);
  });

  test("the preview is for people without access yet or waiting for approval", () => {
    expect(previewAllowed("not_configured")).toBe(true);
    expect(previewAllowed("pending")).toBe(true);
    for (const s of ["granted", "expired", "rejected", "suspended", "blocked", "revoked"] as const) expect(previewAllowed(s)).toBe(false);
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

  describe("preview and request access", () => {
    afterEach(() => vi.unstubAllGlobals());
    const reply = (status: number, body: unknown) =>
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })));

    test("the preview is a same-origin POST; its time left comes from the server", async () => {
      reply(200, { state: "active", startedAt: 1, endsAt: 120_001, remainingMs: 75_000, durationMs: 120_000, serverTime: 45_001 });
      expect(await startPreview()).toEqual({ state: "active", remainingMs: 75_000, durationMs: 120_000 });
      expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/auth/preview", expect.objectContaining({ method: "POST", cache: "no-store", credentials: "same-origin" }));
    });

    test("an ended, refused or unreadable preview is no preview", async () => {
      expect(parsePreview({ state: "active", remainingMs: 0 })).toEqual({ state: "expired" });
      expect(parsePreview({ state: "active" })).toEqual({ state: "error" });
      expect(parsePreview({ state: "active", remainingMs: 999_999, durationMs: 120_000 })).toEqual({ state: "active", remainingMs: 120_000, durationMs: 120_000 });
      expect(parsePreview({ state: "expired" })).toEqual({ state: "expired" });
      expect(parsePreview({ state: "not_needed" })).toEqual({ state: "not_needed" });
      expect(parsePreview({ state: "unavailable", access: "revoked" })).toEqual({ state: "unavailable", access: "revoked" });
      expect(parsePreview({ state: "open" })).toEqual({ state: "error" });
      reply(403, { error: "forbidden_origin" });
      expect(await startPreview()).toEqual({ state: "error" });
      vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
      expect(await startPreview()).toEqual({ state: "error" });
    });

    test("a request goes to Intern2026 and reports its result; it never grants anything here", async () => {
      reply(200, { result: "created", access: { app: "cubetwin", state: "pending", plan: null, requestedAt: 5, previewMs: 120_000 } });
      expect(await requestAccess()).toEqual({ result: "created", access: expect.objectContaining({ state: "pending", requestedAt: 5 }) });
      expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/auth/request-access", expect.objectContaining({ method: "POST", credentials: "same-origin" }));
      reply(200, { result: "already_pending" });
      expect(await requestAccess()).toEqual({ result: "already_pending", access: null });
      reply(401, { error: "not_signed_in" });
      expect((await requestAccess()).result).toBe("not_signed_in");
      reply(429, { error: "rate_limited" });
      expect((await requestAccess()).result).toBe("rate_limited");
      reply(200, { result: "granted_now" });
      expect((await requestAccess()).result).toBe("error");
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

  test("rewrites /api/auth/{login,callback,session,logout,preview,request-access} on each sign-in host to its login host", () => {
    expect(auth).toEqual(SIGN_IN_SITES.map((s) => ({
      source: "/api/auth/:action(login|callback|session|logout|preview|request-access)",
      has: [{ type: "host", value: { eq: s.host } }],
      destination: `https://${s.loginHost}/api/auth/app/${s.host}/:action`,
    })));
  });

  test("the sign-in rewrites come before every other rewrite", () => {
    expect(config.rewrites.slice(0, auth.length)).toEqual(auth);
  });
});
