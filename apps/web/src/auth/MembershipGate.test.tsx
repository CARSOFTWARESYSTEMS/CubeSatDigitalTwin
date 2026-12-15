// @vitest-environment jsdom
// CubeTwin access in front of the members' pages: what each answer from Intern2026 shows, the
// two-minute preview and its end, Request access, the expiry of an open page, and the minute's re-check.
// Rendered with react-dom directly (the repository has no @testing-library/dom).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from "vitest";
import { MembershipGate, RECHECK_MS, formatClock, formatLeft, planLabel } from "./MembershipGate";
import { SIGN_IN_SITES } from "./access";

vi.mock("../../../../packages/analytics/src", () => ({ trackEvent: vi.fn(), setUserId: vi.fn(), clearUserId: vi.fn() }));

const site = SIGN_IN_SITES[1]!; // cubetwin.gamyaa.in
const user = { id: "u1", name: "Ada Lovelace", email: "ada@example.com" };
const DAY = 86_400_000;
const access = (state: string, more: Record<string, unknown> = {}) => ({
  app: "cubetwin", state, source: "membership", plan: null, activatedAt: null, expiresAt: null, remainingMs: null, requestedAt: null, previewMs: 120_000, ...more,
});
const signedIn = (a: unknown) => ({ authenticated: true, user, roles: [], domain: site.host, ...(a ? { access: a } : {}) });
const ANON = { authenticated: false };

type Body = unknown | ((url: string) => unknown);
/** Answers per endpoint, in order (the last one repeats). */
function serve(routes: { session?: Body[]; preview?: Body[]; request?: Body[] }) {
  const queues: Record<string, Body[]> = { session: [...(routes.session ?? [])], preview: [...(routes.preview ?? [])], "request-access": [...(routes.request ?? [])] };
  const fetchMock = vi.fn(async (url: string) => {
    const key = url.replace("/api/auth/", "");
    const queue = queues[key];
    if (!queue || queue.length === 0) return new Response("{}", { status: 500, headers: { "content-type": "application/json" } });
    const body = queue.length > 1 ? queue.shift() : queue[0];
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const calls = (m: Mock, endpoint: string) => m.mock.calls.filter(([url]) => url === `/api/auth/${endpoint}`).length;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;

async function gate(path: string, opts: { open?: boolean; renderFirst?: boolean } = {}) {
  window.history.replaceState(null, "", path || "/");
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <MembershipGate site={site} path={path} allowAnonymousPreview={opts.open ?? false} renderFirst={opts.renderFirst}>
        <p>3D platform</p>
      </MembershipGate>,
    );
  });
  await settle();
}
/** Lets pending fetches and their state updates finish. */
async function settle() {
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}
async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  await settle();
}

const page = () => document.body.textContent?.includes("3D platform") ?? false;
const title = () => document.querySelector("#ct-gate-title")?.textContent ?? null;
const pill = () => document.querySelector<HTMLElement>(".ct-preview-pill");
const chip = () => document.querySelector<HTMLElement>(".ct-access-chip");
const named = (selector: string, name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => e.textContent?.trim() === name) ?? null;
const click = async (el: HTMLElement | null) => { expect(el).not.toBeNull(); await act(async () => { el!.click(); }); await settle(); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
  vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("members", () => {
  const fact = (label: string) =>
    Array.from(document.querySelectorAll(".ct-account-facts div")).find((d) => d.querySelector("dt")?.textContent === label)?.querySelector("dd")?.textContent ?? null;

  test("organisation Admin: the page itself, no preview; the account panel says no expiry", async () => {
    const f = serve({ session: [signedIn(access("granted", { source: "organization" }))] });
    await gate("/platform");
    expect(page()).toBe(true);
    expect(title()).toBeNull();
    expect(pill()).toBeNull();
    expect(calls(f, "preview")).toBe(0);
    expect(chip()?.textContent).toContain("Ada · Organisation Admin");
    expect(chip()?.textContent).not.toContain("left");
    await click(chip()!.querySelector("button"));
    expect(fact("Plan")).toBe("Organisation Admin");
    expect(fact("Start")).toBe("—");
    expect(fact("Expiry")).toBe("No expiry");
    expect(fact("Time left")).toBeNull();
  });

  test("time-limited access: name, email, plan, start, expiry and time left; Sign out", async () => {
    const activatedAt = Date.now() - 18 * DAY, expiresAt = Date.now() + 12 * DAY;
    serve({ session: [signedIn(access("granted", { source: "membership", plan: "Intern30", activatedAt, expiresAt, remainingMs: 12 * DAY }))] });
    await gate("/hardware");
    expect(page()).toBe(true);
    const toggle = chip()!.querySelector("button")!;
    expect(chip()?.textContent).toContain("Ada · Intern30 · 12 days left");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector(".ct-account-name")?.textContent).toBe("Ada Lovelace");
    expect(document.querySelector(".ct-account-email")?.textContent).toBe("ada@example.com");
    expect(fact("Plan")).toBe("Intern30 · 30 days");
    expect(fact("Start")).toMatch(/2026/);
    expect(fact("Expiry")).toMatch(/2026/);
    expect(fact("Time left")).toBe("12 days");
    expect(chip()?.textContent).toContain("Renewal is by an administrator");
    expect(named("button", "Sign out")?.closest("form")?.getAttribute("action")).toBe("/api/auth/logout?return=%2Fhardware");
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(document.querySelector(".ct-account-name")).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  const closeX = () => document.querySelector<HTMLElement>('button[aria-label="Close your account details"]');

  test("the account panel closes with its X and with a click outside", async () => {
    serve({ session: [signedIn(access("granted", { source: "membership", plan: "Intern2", activatedAt: Date.now() - DAY / 2, expiresAt: Date.now() + DAY * 1.5, remainingMs: DAY * 1.5 }))] });
    await gate("/hardware");
    const toggle = chip()!.querySelector<HTMLButtonElement>(".ct-access-chip-toggle")!;
    expect(closeX()).toBeNull();
    await click(toggle);
    await click(closeX());
    expect(document.querySelector(".ct-account-name")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
    expect(closeX()).toBeNull();
    await click(toggle);
    expect(document.querySelector(".ct-account-name")).not.toBeNull();
    await act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(document.querySelector(".ct-account-name")).toBeNull();
  });

  test("Platform Admin and Permanent: no expiry", async () => {
    serve({ session: [signedIn(access("granted", { source: "platform_admin" }))] });
    await gate("/platform");
    expect(chip()?.textContent).toContain("Ada · Platform Admin");
    await act(async () => root?.unmount());
    document.body.innerHTML = "";
    serve({ session: [signedIn(access("granted", { source: "membership", plan: "Permanent", activatedAt: Date.now() - DAY }))] });
    await gate("/platform");
    await click(chip()!.querySelector("button"));
    expect(fact("Plan")).toBe("Permanent");
    expect(fact("Expiry")).toBe("No expiry");
  });

  test("the access ends while the page is open: it closes at the expiry, saying so, and offers a new request", async () => {
    const expiresAt = Date.now() + 90_000;
    serve({ session: [signedIn(access("granted", { plan: "Intern7", expiresAt, remainingMs: 90_000 })), signedIn(access("expired", { plan: "Intern7", expiresAt }))] });
    await gate("/platform");
    expect(page()).toBe(true);
    await advance(91_000);
    expect(page()).toBe(false);
    expect(title()).toBe("Access expired");
    expect(named("button", "Request access again")).not.toBeNull();
  });

  test("a 90-day access outlasts setTimeout's limit: nothing closes early", async () => {
    serve({ session: [signedIn(access("granted", { plan: "Intern90", expiresAt: Date.now() + 90 * DAY, remainingMs: 90 * DAY }))] });
    await gate("/platform");
    await advance(25 * DAY);
    expect(page()).toBe(true);
    expect(title()).toBeNull();
  });

  test("suspended while the page is open: the minute's re-check closes it", async () => {
    const f = serve({ session: [signedIn(access("granted")), signedIn(access("suspended"))] });
    await gate("/platform");
    expect(page()).toBe(true);
    await advance(RECHECK_MS + 10);
    expect(calls(f, "session")).toBe(2);
    expect(page()).toBe(false);
    expect(title()).toBe("Access suspended");
    expect(named("button", "Request access")).toBeNull();
  });
});

describe("signed out", () => {
  test("a members' page asks to sign in first, with no preview", async () => {
    const f = serve({ session: [ANON] });
    await gate("/platform");
    expect(page()).toBe(false);
    expect(title()).toBe("Sign in to open Platform");
    expect(named("a", "Login")?.getAttribute("href")).toBe("/api/auth/login?return=%2Fplatform&trigger=premium_route_required&label=Platform");
    expect(calls(f, "preview")).toBe(0);
  });

  test("the home page opens for the preview with a quiet countdown, then asks to sign in", async () => {
    const f = serve({ session: [ANON], preview: [{ state: "active", remainingMs: 120_000, durationMs: 120_000 }, { state: "expired" }] });
    await gate("", { open: true });
    expect(calls(f, "preview")).toBe(1);
    expect(page()).toBe(true);
    expect(pill()?.textContent).toContain("2:00");
    expect(named("a", "Sign in")).not.toBeNull();
    await advance(45_000);
    expect(pill()?.textContent).toContain("1:15");
    await advance(76_000);
    expect(page()).toBe(false);
    expect(title()).toBe("Your two-minute preview has ended");
  });

  test("a preview already used elsewhere (the server's answer) is not restarted", async () => {
    serve({ session: [ANON], preview: [{ state: "expired" }] });
    await gate("/research", { open: true });
    expect(page()).toBe(false);
    expect(title()).toBe("Your two-minute preview has ended");
  });

  test("a prerendered page renders as prerendered until the answer", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    window.history.replaceState(null, "", "/");
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      root!.render(<MembershipGate site={site} path="" allowAnonymousPreview renderFirst><p>3D platform</p></MembershipGate>);
    });
    expect(page()).toBe(true);
  });
});

describe("signed in without access", () => {
  test("the preview, with Request access in the countdown; the request goes to Intern2026", async () => {
    const f = serve({
      session: [signedIn(access("not_configured"))],
      preview: [{ state: "active", remainingMs: 60_000, durationMs: 120_000 }],
      request: [{ result: "created", access: access("pending", { requestedAt: Date.now() }) }],
    });
    await gate("/presentation");
    expect(page()).toBe(true);
    expect(pill()?.textContent).toContain("1:00");
    await click(named("button", "Request access"));
    expect(calls(f, "request-access")).toBe(1);
    expect(pill()?.textContent).toContain("Request sent");
    expect(named("button", "Request access")).toBeNull();
  });

  test("after the preview: Access not configured, then Request access shows Access request pending", async () => {
    serve({
      session: [signedIn(access("not_configured"))],
      preview: [{ state: "expired" }],
      request: [{ result: "created", access: access("pending", { requestedAt: Date.now() }) }],
    });
    await gate("/concept-design");
    expect(page()).toBe(false);
    expect(title()).toBe("Access not configured for CubeTwin");
    expect(document.body.textContent).toContain("Your two-minute preview has ended.");
    expect(document.body.textContent).toContain("ada@example.com");
    expect(document.body.textContent).toContain("gamyaa.aerosystems@gmail.com");
    expect(named("button", "Sign out")?.closest("form")?.getAttribute("action")).toBe("/api/auth/logout?return=%2Fconcept-design");
    await click(named("button", "Request access"));
    expect(title()).toBe("Access request pending");
  });

  test("a request already waiting: pending, re-checked every minute, opens on approval", async () => {
    const f = serve({
      session: [signedIn(access("pending", { requestedAt: Date.now() - DAY })), signedIn(access("granted", { plan: "Intern90", expiresAt: Date.now() + 90 * DAY, remainingMs: 90 * DAY }))],
      preview: [{ state: "expired" }],
    });
    await gate("/experiment/eclipse-survival");
    expect(title()).toBe("Access request pending");
    expect(named("button", "Request access")).toBeNull();
    await advance(RECHECK_MS + 10);
    expect(calls(f, "session")).toBe(2);
    expect(page()).toBe(true);
    expect(chip()?.textContent).toContain("Intern90");
  });

  test("expired: no preview; request access again", async () => {
    const f = serve({
      session: [signedIn(access("expired", { plan: "Intern30", expiresAt: Date.now() - DAY }))],
      request: [{ result: "renewal_requested", access: access("pending", { requestedAt: Date.now() }) }],
    });
    await gate("/platform");
    expect(calls(f, "preview")).toBe(0);
    expect(title()).toBe("Access expired");
    expect(document.body.textContent).toContain("Intern30");
    await click(named("button", "Request access again"));
    expect(calls(f, "request-access")).toBe(1);
    expect(title()).toBe("Access request pending");
  });

  test.each([
    ["rejected", "Access request not approved"],
    ["suspended", "Access suspended"],
    ["blocked", "Access suspended"],
    ["revoked", "Access revoked"],
  ])("%s: its screen, no preview, no request", async (state, heading) => {
    const f = serve({ session: [signedIn(access(state))] });
    await gate("/platform");
    expect(calls(f, "preview")).toBe(0);
    expect(page()).toBe(false);
    expect(title()).toBe(heading);
    expect(named("button", "Request access")).toBeNull();
    expect(named("button", "Sign out")).not.toBeNull();
  });
});

describe("no usable answer", () => {
  test("a login host that doesn't report CubeTwin access yet is no access", async () => {
    serve({ session: [signedIn(null)] });
    await gate("/platform");
    expect(page()).toBe(false);
    expect(title()).toBe("Sign-in isn't available right now");
  });

  test("a refusal or a network error is no access; Try again asks again", async () => {
    const f = serve({ session: [new Response("{}", { status: 503 }), signedIn(access("granted"))] });
    await gate("/platform");
    expect(title()).toBe("Sign-in isn't available right now");
    await click(named("button", "Try again"));
    expect(calls(f, "session")).toBe(2);
    expect(page()).toBe(true);
  });
});

describe("formatting", () => {
  test("plan labels", () => {
    expect(planLabel({ plan: "Intern2", source: "membership" })).toBe("Intern2 · 2 days");
    expect(planLabel({ plan: "Intern90", source: "membership" })).toBe("Intern90 · 90 days");
    expect(planLabel({ plan: "Permanent", source: "membership" })).toBe("Permanent");
    expect(planLabel({ plan: null, source: "organization" })).toBe("Organisation Admin");
    expect(planLabel({ plan: "Intern7", source: "platform_admin" })).toBe("Platform Admin");
  });

  test("countdown and time left", () => {
    expect(formatClock(120_000)).toBe("2:00");
    expect(formatClock(59_001)).toBe("1:00");
    expect(formatClock(0)).toBe("0:00");
    expect(formatLeft(12 * DAY + 5_000)).toBe("12 days");
    expect(formatLeft(30 * DAY - 2_000)).toBe("30 days"); // just activated: not "29 days"
    expect(formatLeft(2 * DAY + 13 * 3_600_000)).toBe("3 days");
    expect(formatLeft(DAY + 6 * 3_600_000)).toBe("1 day 6 h");
    expect(formatLeft(DAY)).toBe("1 day");
    expect(formatLeft(5 * 3_600_000 + 20 * 60_000)).toBe("5 h 20 min");
    expect(formatLeft(14 * 60_000)).toBe("14 min");
    expect(formatLeft(30_000)).toBe("less than a minute");
  });
});
