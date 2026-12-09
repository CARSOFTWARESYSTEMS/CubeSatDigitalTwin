// @vitest-environment jsdom
// The gate in front of the interactive pages: what each session answer shows.
// Rendered with react-dom directly (the repository has no @testing-library/dom).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AccessGate } from "./AccessGate";
import { SIGN_IN_SITES } from "./access";

const site = SIGN_IN_SITES[0]!; // cubetwin.ev.engineer
const user = { id: "u1", name: "Ada", email: "ada@example.com" };

function answer(...bodies: unknown[]) {
  const queue = [...bodies];
  vi.stubGlobal("fetch", vi.fn(async () => {
    const body = queue.length > 1 ? queue.shift() : queue[0];
    return body instanceof Response ? body : new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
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

const text = (t: string) => Array.from(document.querySelectorAll("body *")).find((e) => e.children.length === 0 && e.textContent === t) ?? null;
const byText = (t: RegExp) => document.body.textContent!.match(t);
const named = (selector: string, name: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => e.textContent === name) ?? null;
const click = async (el: HTMLElement | null) => { expect(el).not.toBeNull(); await act(async () => { el!.click(); }); };
const screen = {
  queryByText: text,
  getByText: (t: string | RegExp) => { const hit = typeof t === "string" ? text(t) : byText(t); expect(hit, String(t)).toBeTruthy(); return hit; },
  link: (name: string) => named("a", name),
  button: (name: string) => named("button", name),
  heading: (name: string) => named("h1, h2", name),
};

beforeEach(() => {
  window.history.replaceState(null, "", "/platform?view=orbit#top");
  window.sessionStorage.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccessGate", () => {
  test("signed out: Login back to the exact page, and no platform", async () => {
    answer({ authenticated: false });
    await gate();
    expect(screen.queryByText("3D platform")).toBeNull();
    const login = screen.link("Login")!;
    expect(login.getAttribute("href")).toBe("/api/auth/login?return=%2Fplatform%3Fview%3Dorbit%23top&trigger=premium_route_required&label=Platform");
    expect(screen.getByText(/login\.autonomous\.ev\.engineer/)).toBeTruthy();
  });

  test("signed in with a role: the page itself", async () => {
    answer({ authenticated: true, user, roles: ["Viewer"], domain: site.host });
    await gate();
    expect(screen.getByText("3D platform")).toBeTruthy();
    expect(document.querySelector("#ct-gate-title")).toBeNull();
  });

  test("signed in without a membership: the WhatsApp request with the email, page and URL", async () => {
    answer({ authenticated: true, user, roles: [], domain: site.host });
    await gate();
    expect(screen.queryByText("3D platform")).toBeNull();
    expect(screen.heading("Request demo access")).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(screen.getByText(`https://${site.host}/platform?view=orbit#top`)).toBeTruthy();

    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await click(screen.button("Request Demo Access via WhatsApp"));
    const [href, target, features] = open.mock.calls[0]!;
    expect(String(href)).toMatch(/^https:\/\/wa\.me\/919108206147\?text=/);
    expect(new URL(String(href)).searchParams.get("text")).toContain(`URL: https://${site.host}/platform?view=orbit#top`);
    expect(new URL(String(href)).searchParams.get("text")).toContain("Registered Email: ada@example.com");
    expect([target, features]).toEqual(["_blank", "noopener,noreferrer"]);
    // Neutral: nothing claims the message was sent.
    expect(document.querySelector(".ct-gate-status")!.textContent).toBe("If you have sent your WhatsApp request, our team will review it.");

    const other = screen.button("Use another account")!.closest("form")!;
    expect(other.getAttribute("method")).toBe("post");
    expect(other.getAttribute("action")).toBe("/api/auth/logout?return=%2Fplatform%3Fview%3Dorbit%23top");
  });

  test("the request is a button, not a link: analytics never sees the email", async () => {
    answer({ authenticated: true, user, roles: [], domain: site.host });
    await gate();
    for (const a of Array.from(document.querySelectorAll("a"))) expect(a.getAttribute("href") ?? "").not.toContain("wa.me");
  });

  test("Check access again opens the page once the membership is approved", async () => {
    answer({ authenticated: true, user, roles: [], domain: site.host }, { authenticated: true, user, roles: ["Viewer"], domain: site.host });
    await gate();
    expect(screen.queryByText("3D platform")).toBeNull();
    await click(screen.button("Check access again"));
    expect(screen.getByText("3D platform")).toBeTruthy();
  });

  test("coming back to the tab reads the roles again", async () => {
    answer({ authenticated: true, user, roles: [], domain: site.host }, { authenticated: true, user, roles: ["Admin"], domain: site.host });
    await gate();
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getByText("3D platform")).toBeTruthy();
  });

  test("no usable answer is no access, with a retry", async () => {
    answer(new Response(JSON.stringify({ error: "unauthorized_domain" }), { status: 403, headers: { "content-type": "application/json" } }));
    await gate();
    expect(screen.queryByText("3D platform")).toBeNull();
    expect(screen.heading("Sign-in isn't available right now")).toBeTruthy();
    expect(screen.button("Try again")).toBeTruthy();
  });

  test("a session for the other CubeTwin host does not open this one", async () => {
    answer({ authenticated: true, user, roles: ["Admin"], domain: "cubetwin.gamyaa.in" });
    await gate();
    expect(screen.queryByText("3D platform")).toBeNull();
  });
});
