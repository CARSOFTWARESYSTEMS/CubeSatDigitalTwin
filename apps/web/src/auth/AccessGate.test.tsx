// @vitest-environment jsdom
// The gate in front of the interactive pages: what each session answer shows, the Request Demo Access
// dialog after sign-in, WhatsApp and the visitor's return, and the analytics it sends.
// Rendered with react-dom directly (the repository has no @testing-library/dom).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from "vitest";
import { clearUserId, setUserId, trackEvent } from "../../../../packages/analytics/src";
import { AccessGate } from "./AccessGate";
import { SIGN_IN_SITES } from "./access";
import { DEMO_STORAGE_KEYS, accountTag } from "./demoState";

vi.mock("../../../../packages/analytics/src", () => ({ trackEvent: vi.fn(), setUserId: vi.fn(), clearUserId: vi.fn() }));

const site = SIGN_IN_SITES[0]!; // cubetwin.ev.engineer
const user = { id: "u1", name: "Ada", email: "ada@example.com" };
const NO_ROLE = { authenticated: true, user, roles: [], domain: site.host };
const MEMBER = { ...NO_ROLE, roles: ["Viewer"] };
/** No role for this host's Partner, but an Admin approved this email elsewhere in Intern2026. */
const APPROVED_ELSEWHERE = { ...NO_ROLE, approved: true };
const PAGE_URL = `https://${site.host}/platform?view=orbit#top`;
const MESSAGE = `Hello Team,\n\nI would like to request demo access to the following platform.\n\nURL: ${PAGE_URL}\n\nRegistered Email: ada@example.com\n\nKindly provide me with demo access.\n\nThank you.`;

function answer(...bodies: unknown[]) {
  const queue = [...bodies];
  const fetchMock = vi.fn(async () => {
    const body = queue.length > 1 ? queue.shift() : queue[0];
    return body instanceof Response ? body : new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;

async function gate() {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => {
    root!.render(<AccessGate site={site} path="/platform"><p>3D platform</p></AccessGate>);
  });
}
async function unmount() {
  await act(async () => root?.unmount());
  root = null;
}

const leafText = (t: string) => Array.from(document.querySelectorAll("body *")).find((e) => e.children.length === 0 && e.textContent === t) ?? null;
const named = (selector: string, name: string, within: ParentNode = document) =>
  Array.from(within.querySelectorAll<HTMLElement>(selector)).find((e) => e.textContent?.trim() === name) ?? null;
const click = async (el: HTMLElement | null) => { expect(el).not.toBeNull(); await act(async () => { el!.click(); }); };
const dialog = () => document.querySelector<HTMLDialogElement>("dialog.ct-demo-dialog[open]");
const inDialog = (selector: string, name: string) => { const d = dialog(); expect(d, "an open dialog").not.toBeNull(); return named(selector, name, d!); };
const gateCard = () => document.querySelector<HTMLElement>(".ct-gate")!;
const events = () => (trackEvent as Mock).mock.calls.map(([name, params]) => ({ name: name as string, params: params as Record<string, string> }));
const names = () => events().map((e) => e.name);

/** A WhatsApp tab the browser allows. */
const allowNewTabs = () => vi.spyOn(window, "open").mockReturnValue({} as Window);
const returningFromLogin = () =>
  window.sessionStorage.setItem(DEMO_STORAGE_KEYS.loginPending, JSON.stringify({ path: "/platform", at: Date.now() - 20_000 }));
async function leaveAndComeBack() {
  await act(async () => { window.dispatchEvent(new Event("blur")); });
  await act(async () => { window.dispatchEvent(new Event("focus")); });
}

beforeEach(() => {
  window.history.replaceState(null, "", "/platform?view=orbit#top");
  window.sessionStorage.clear();
  window.localStorage.clear();
  (trackEvent as Mock).mockClear();
  (setUserId as Mock).mockClear();
  (clearUserId as Mock).mockClear();
});
afterEach(async () => {
  await unmount();
  document.body.innerHTML = "";
  document.documentElement.style.overflow = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("signed out", () => {
  test("Login goes back to the exact page; the click is remembered and counted", async () => {
    answer({ authenticated: false });
    await gate();
    expect(leafText("3D platform")).toBeNull();
    const login = named("a", "Login")!;
    expect(login.getAttribute("href")).toBe("/api/auth/login?return=%2Fplatform%3Fview%3Dorbit%23top&trigger=premium_route_required&label=Platform");
    expect(document.body.textContent).toMatch(/login\.autonomous\.ev\.engineer/);

    const stop = (e: Event) => e.preventDefault(); // jsdom does not navigate
    document.addEventListener("click", stop);
    await click(login);
    document.removeEventListener("click", stop);
    expect(JSON.parse(window.sessionStorage.getItem(DEMO_STORAGE_KEYS.loginPending)!)).toMatchObject({ path: "/platform" });
    expect(events()).toEqual([{ name: "demo_login_started", params: { platform_name: "platform", authentication_provider: "google", access_status: "signed_out" } }]);
  });

  test("a cancelled sign-in comes back to Login, saying so", async () => {
    returningFromLogin();
    answer({ authenticated: false });
    await gate();
    expect(named("a", "Login")).not.toBeNull();
    expect(gateCard().textContent).toContain("Sign-in wasn’t completed.");
    expect(window.sessionStorage.getItem(DEMO_STORAGE_KEYS.loginPending)).toBeNull();
  });
});

describe("signed in with a role", () => {
  test("the page itself, with no dialog", async () => {
    answer(MEMBER);
    await gate();
    expect(leafText("3D platform")).not.toBeNull();
    expect(document.querySelector("#ct-gate-title")).toBeNull();
    expect(dialog()).toBeNull();
  });

  test("an email approved anywhere in Intern2026: the page itself, no WhatsApp request, no greeting", async () => {
    returningFromLogin();
    answer(APPROVED_ELSEWHERE);
    await gate();
    expect(leafText("3D platform")).not.toBeNull();
    expect(document.querySelector("#ct-gate-title")).toBeNull();
    expect(dialog()).toBeNull();
    expect(document.querySelector(".ct-demo-greeting")).toBeNull();
    expect(events()).toEqual([{ name: "demo_login_success", params: expect.objectContaining({ access_status: "granted" }) }]);
  });

  test("back from Login with access: straight to the page", async () => {
    returningFromLogin();
    answer(MEMBER);
    await gate();
    expect(leafText("3D platform")).not.toBeNull();
    expect(dialog()).toBeNull();
    expect(events()).toEqual([{ name: "demo_login_success", params: expect.objectContaining({ access_status: "granted" }) }]);
  });
});

describe("signed in without demo access", () => {
  test("back from Login: Authentication successful, and the request with the email, page and URL", async () => {
    returningFromLogin();
    answer(NO_ROLE);
    await gate();
    expect(leafText("3D platform")).toBeNull();
    const d = dialog()!;
    expect(d).not.toBeNull();
    expect(named("span", "Authentication successful", d)).not.toBeNull();
    expect(named("h2", "Request Demo Access", d)).not.toBeNull();
    expect(d.textContent).toContain("You are one step away from requesting access to our engineering platform.");
    expect(named("dd", "ada@example.com", d)).not.toBeNull();
    expect(named("dd", "CubeTwin Platform", d)).not.toBeNull();
    expect(named("dd", PAGE_URL, d)).not.toBeNull();
    expect(d.textContent).toContain("Send the predefined message in WhatsApp and return to this page. Your login session will remain active.");
    expect(d.textContent).toContain("Nothing is sent until you press Send in WhatsApp.");
    expect(names()).toEqual(["demo_login_success", "demo_access_modal_viewed"]);
    expect(events()[0]!.params.access_status).toBe("demo_required");
    // The page behind it says who is signed in, too.
    expect(gateCard().textContent).toContain("Authentication successful · ada@example.com");
  });

  test("already signed in (no Login click): the same request, as Signed in", async () => {
    answer(NO_ROLE);
    await gate();
    expect(named("span", "Signed in", dialog()!)).not.toBeNull();
    expect(names()).toEqual(["demo_access_modal_viewed"]);
  });

  test("Request Demo Access via WhatsApp opens WhatsApp in a new tab with the message; the page stays", async () => {
    answer(NO_ROLE);
    const open = allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    const [href, target] = open.mock.calls[0]!;
    expect(String(href)).toMatch(/^https:\/\/wa\.me\/919108206147\?text=/);
    expect(new URL(String(href)).searchParams.get("text")).toBe(MESSAGE);
    expect(target).toBe("_blank");
    // Neutral: nothing claims the message was sent.
    expect(dialog()!.textContent).toContain("If you have sent your WhatsApp request, our team will review it.");
    expect(inDialog("button", "Continue to Website")).not.toBeNull();
    expect(inDialog("button", "Open WhatsApp again")).not.toBeNull();
    expect(gateCard().querySelector(".ct-gate-status")!.textContent).toBe("If you have sent your WhatsApp request, our team will review it.");
    expect(names()).toContain("demo_whatsapp_clicked");
    expect(names().some((n) => /sent/.test(n))).toBe(false);
  });

  test("where the browser refuses a new tab, WhatsApp opens in this one", async () => {
    answer(NO_ROLE);
    vi.spyOn(window, "open").mockReturnValue(null);
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, hostname: window.location.hostname, pathname: "/platform", search: "?view=orbit", hash: "#top", assign });
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    expect(new URL(String(assign.mock.calls[0]![0])).searchParams.get("text")).toBe(MESSAGE);
  });

  test("coming back from WhatsApp re-reads the session; an approval opens the page and is greeted once", async () => {
    const fetchMock = answer(NO_ROLE, NO_ROLE, MEMBER);
    allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await leaveAndComeBack();
    expect(names()).toContain("demo_website_returned");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(leafText("3D platform")).toBeNull();
    await click(named("button", "Check access again", gateCard()));
    expect(leafText("3D platform")).not.toBeNull();
    expect(document.querySelector(".ct-demo-greeting")!.textContent).toBe("Demo access approved. Welcome to CubeTwin Platform.");
    expect(names().at(-1)).toBe("demo_access_granted");
    expect(window.localStorage.getItem(DEMO_STORAGE_KEYS.requested)).toBeNull();
  });

  test("Check access again without an approval says so, neutrally", async () => {
    answer(NO_ROLE);
    allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await click(named("button", "Check access again", gateCard()));
    expect(dialog()!.textContent).toContain("Demo access hasn’t been approved yet. If you have sent your WhatsApp request, our team will review it.");
  });

  test("Continue to Website after the WhatsApp request opens the page: a demo request, not a gate", async () => {
    answer(NO_ROLE);
    allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await leaveAndComeBack();
    expect(leafText("3D platform")).toBeNull();
    expect(dialog()!.textContent).toContain("Our team will reply on WhatsApp to schedule your demo.");
    expect(inDialog("button", "Check access again")).toBeNull();
    await click(inDialog("button", "Continue to Website"));
    expect(leafText("3D platform")).not.toBeNull();
    expect(dialog()).toBeNull();
    expect(document.documentElement.style.overflow).toBe("");
    // Not an approval: no greeting, no demo_access_granted.
    expect(document.querySelector(".ct-demo-greeting")).toBeNull();
    expect(names()).not.toContain("demo_access_granted");
    // The browser keeps a one-way tag of the account, never the email or the id.
    expect(window.localStorage.getItem(DEMO_STORAGE_KEYS.continued)).toMatch(/^\{"[0-9a-f]{8}":\d+\}$/);
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toMatch(/@|wa\.me|text=|"u1"/);
  });

  test("once continued, the account's pages open on later visits; another account and day 31 get the request", async () => {
    window.localStorage.setItem(DEMO_STORAGE_KEYS.continued, JSON.stringify({ [accountTag("u1")]: Date.now() - 60_000 }));
    answer(NO_ROLE);
    await gate();
    expect(leafText("3D platform")).not.toBeNull();
    expect(dialog()).toBeNull();
    await unmount();

    answer({ ...NO_ROLE, user: { id: "u2", name: "Ravi", email: "ravi@example.com" } });
    await gate();
    expect(leafText("3D platform")).toBeNull();
    expect(named("h2", "Request Demo Access", gateCard())).not.toBeNull();
    await unmount();

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60_000);
    answer(NO_ROLE);
    await gate();
    expect(leafText("3D platform")).toBeNull();
  });

  test("Return to website before any request keeps the page closed", async () => {
    answer(NO_ROLE);
    await gate();
    await click(inDialog("button", "Return to website"));
    expect(leafText("3D platform")).toBeNull();
    expect(window.localStorage.getItem(DEMO_STORAGE_KEYS.continued)).toBeNull();
  });

  test("an approval after Continue to Website is still greeted once", async () => {
    window.localStorage.setItem(DEMO_STORAGE_KEYS.continued, JSON.stringify({ [accountTag("u1")]: Date.now() - 60_000 }));
    window.localStorage.setItem(DEMO_STORAGE_KEYS.requested, JSON.stringify({ "/platform": Date.now() - 60_000 }));
    answer(NO_ROLE);
    await gate();
    expect(leafText("3D platform")).not.toBeNull();
    expect(document.querySelector(".ct-demo-greeting")).toBeNull();
    await unmount();
    answer(MEMBER);
    await gate();
    expect(document.querySelector(".ct-demo-greeting")!.textContent).toBe("Demo access approved. Welcome to CubeTwin Platform.");
    expect(names().filter((n) => n === "demo_access_granted")).toHaveLength(1);
  });

  test("a reload while away in WhatsApp (phones) counts as coming back and reopens the dialog with Continue to Website", async () => {
    answer(NO_ROLE);
    allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await unmount();
    (trackEvent as Mock).mockClear();
    await gate();
    // The status after WhatsApp, not the request again: no second "viewed".
    expect(names()).toEqual(["demo_website_returned"]);
    expect(dialog()!.textContent).toContain("If you have sent your WhatsApp request, our team will review it.");
    expect(gateCard().querySelector(".ct-gate-status")!.textContent).toBe("If you have sent your WhatsApp request, our team will review it.");
    await click(inDialog("button", "Continue to Website"));
    expect(leafText("3D platform")).not.toBeNull();
  });

  test("closing the dialog after WhatsApp leaves Continue to Website on the card; a later load doesn't reopen it", async () => {
    answer(NO_ROLE);
    allowNewTabs();
    await gate();
    expect(named("button", "Continue to Website", gateCard())).toBeNull();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await leaveAndComeBack();
    await click(document.querySelector<HTMLElement>(".ct-demo-close"));
    expect(dialog()).toBeNull();
    await unmount();
    await gate();
    expect(dialog()).toBeNull();
    expect(leafText("3D platform")).toBeNull();
    await click(named("button", "Continue to Website", gateCard()));
    expect(leafText("3D platform")).not.toBeNull();
  });

  test("the dialog opens by itself once per page per tab; the card reopens it", async () => {
    answer(NO_ROLE);
    await gate();
    await click(inDialog("button", "Return to website"));
    expect(dialog()).toBeNull();
    await unmount();
    await gate();
    expect(dialog()).toBeNull();
    await click(named("button", "Request Demo Access", gateCard()));
    expect(dialog()).not.toBeNull();
  });

  test("Escape closes it, scrolling comes back, and focus returns", async () => {
    answer(NO_ROLE);
    await gate();
    await unmount();
    window.sessionStorage.setItem(DEMO_STORAGE_KEYS.dialogShown, JSON.stringify(["/platform"]));
    await gate();
    const opener = named("button", "Request Demo Access", gateCard())!;
    await click(opener);
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.activeElement?.classList.contains("ct-demo-panel")).toBe(true);
    await act(async () => { dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(dialog()).toBeNull();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.activeElement).toBe(opener);
  });

  test("Use another account signs out back to this page", async () => {
    answer(NO_ROLE);
    await gate();
    const form = named("button", "Use another account")!.closest("form")!;
    expect(form.getAttribute("method")).toBe("post");
    expect(form.getAttribute("action")).toBe("/api/auth/logout?return=%2Fplatform%3Fview%3Dorbit%23top");
  });

  test("coming back to the tab later reads the roles again", async () => {
    answer(NO_ROLE, MEMBER);
    await gate();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 20_000);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(leafText("3D platform")).not.toBeNull();
  });

  test("no WhatsApp link anywhere: the request is a button, so the email never reaches a link tracker", async () => {
    answer(NO_ROLE);
    await gate();
    for (const a of Array.from(document.querySelectorAll("a"))) expect(a.getAttribute("href") ?? "").not.toContain("wa.me");
    expect(dialog()!.hasAttribute("data-analytics-private")).toBe(true);
  });

  test("no event carries the email, the URL, its query, the message or the WhatsApp link", async () => {
    returningFromLogin();
    answer(NO_ROLE, NO_ROLE, MEMBER);
    allowNewTabs();
    await gate();
    await click(inDialog("button", "Request Demo Access via WhatsApp"));
    await leaveAndComeBack();
    await click(named("button", "Check access again", gateCard()));
    expect(names()).toEqual(["demo_login_success", "demo_access_modal_viewed", "demo_whatsapp_clicked", "demo_website_returned", "demo_access_granted"]);
    for (const { params } of events()) expect(Object.keys(params).sort()).toEqual(["access_status", "authentication_provider", "platform_name"]);
    const sent = JSON.stringify(events());
    for (const leak of ["ada", "@", "wa.me", "text=", "view=orbit", "Hello Team", "https://"]) expect(sent).not.toContain(leak);
  });
});

describe("GA4 User-ID", () => {
  test("signed in: an opaque 32-hex id, never the email or the account id; the same for the same account", async () => {
    answer(NO_ROLE);
    await gate();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const [id] = (setUserId as Mock).mock.calls[0]!;
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(id).not.toContain("u1");
    await unmount();
    answer(MEMBER);
    await gate();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect((setUserId as Mock).mock.calls.at(-1)![0]).toBe(id);
  });

  test("signed out clears it; no answer leaves it alone", async () => {
    answer({ authenticated: false });
    await gate();
    expect(clearUserId).toHaveBeenCalled();
    await unmount();
    (clearUserId as Mock).mockClear();
    answer(new Response("{}", { status: 503, headers: { "content-type": "application/json" } }));
    await gate();
    expect(clearUserId).not.toHaveBeenCalled();
    expect(setUserId).not.toHaveBeenCalled();
  });
});

describe("no usable answer", () => {
  test("is no access, with a retry", async () => {
    answer(new Response(JSON.stringify({ error: "unauthorized_domain" }), { status: 403, headers: { "content-type": "application/json" } }));
    await gate();
    expect(leafText("3D platform")).toBeNull();
    expect(named("h2", "Sign-in isn't available right now")).not.toBeNull();
    expect(named("button", "Try again")).not.toBeNull();
  });

  test("a session for the other CubeTwin host does not open this one", async () => {
    answer({ ...MEMBER, domain: "cubetwin.gamyaa.in" });
    await gate();
    expect(leafText("3D platform")).toBeNull();
  });
});
