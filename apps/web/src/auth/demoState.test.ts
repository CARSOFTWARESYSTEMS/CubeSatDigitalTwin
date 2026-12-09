// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  DEMO_REQUEST_MEMORY_MS, DEMO_STORAGE_KEYS, LOGIN_PENDING_MS, accountTag, continuedFor, dialogShownFor, markContinued, markDialogShown, markLoginPending, markWhatsAppOpened,
  markWhatsAppReturned, openWhatsApp, takeLoginPending, takeRequestFor, whatsAppVisitFor,
} from "./demoState";

const NOW = 1_800_000_000_000;

beforeEach(() => { window.sessionStorage.clear(); window.localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("a Login click on its way back", () => {
  test("counts only for the page it left from, only for 10 minutes, and only once", () => {
    markLoginPending("/platform", NOW);
    expect(takeLoginPending("/hardware", NOW + 1000)).toBe(false);
    expect(window.sessionStorage.getItem(DEMO_STORAGE_KEYS.loginPending)).toBeNull();

    markLoginPending("/platform", NOW);
    expect(takeLoginPending("/platform", NOW + LOGIN_PENDING_MS + 1)).toBe(false);

    markLoginPending("/platform", NOW);
    expect(takeLoginPending("/platform", NOW + 1000)).toBe(true);
    expect(takeLoginPending("/platform", NOW + 2000)).toBe(false);
  });

  test("ignores anything malformed", () => {
    window.sessionStorage.setItem(DEMO_STORAGE_KEYS.loginPending, "{not json");
    expect(takeLoginPending("/platform", NOW)).toBe(false);
    window.sessionStorage.setItem(DEMO_STORAGE_KEYS.loginPending, JSON.stringify({ path: "/platform", at: "soon" }));
    expect(takeLoginPending("/platform", NOW)).toBe(false);
  });
});

describe("the dialog, WhatsApp and the approval greeting", () => {
  test("the dialog is remembered per page", () => {
    markDialogShown("/platform");
    expect(dialogShownFor("/platform")).toBe(true);
    expect(dialogShownFor("/hardware")).toBe(false);
  });

  test("a WhatsApp visit is per page and is marked returned once", () => {
    markWhatsAppOpened("/platform", NOW);
    expect(whatsAppVisitFor("/platform")).toEqual({ at: NOW, returned: false });
    expect(whatsAppVisitFor("/hardware")).toBeNull();
    markWhatsAppReturned("/platform");
    expect(whatsAppVisitFor("/platform")).toEqual({ at: NOW, returned: true });
  });

  test("a request is greeted on approval within 30 days, once", () => {
    markWhatsAppOpened("/platform", NOW);
    markWhatsAppOpened("/hardware", NOW);
    expect(takeRequestFor("/platform", NOW + 1000)).toBe(true);
    expect(takeRequestFor("/platform", NOW + 2000)).toBe(false);
    expect(takeRequestFor("/hardware", NOW + DEMO_REQUEST_MEMORY_MS + 1)).toBe(false);
    expect(window.localStorage.getItem(DEMO_STORAGE_KEYS.requested)).toBeNull();
  });

  test("never stores an email, a message or a link", () => {
    markLoginPending("/platform", NOW);
    markDialogShown("/platform");
    markWhatsAppOpened("/platform", NOW);
    const stored = JSON.stringify({ ...window.sessionStorage, ...window.localStorage });
    for (const leak of ["@", "wa.me", "Hello", "http"]) expect(stored).not.toContain(leak);
  });

  test("storage that throws (private modes) changes nothing visible", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    expect(() => markLoginPending("/platform", NOW)).not.toThrow();
    expect(takeLoginPending("/platform", NOW)).toBe(false);
    expect(dialogShownFor("/platform")).toBe(false);
    expect(() => markWhatsAppOpened("/platform", NOW)).not.toThrow();
    expect(takeRequestFor("/platform", NOW)).toBe(false);
  });
});

describe("opening WhatsApp", () => {
  test("in a new tab, cut off from this page", () => {
    const tab = { opener: {} } as unknown as Window;
    const open = vi.spyOn(window, "open").mockReturnValue(tab);
    expect(openWhatsApp("https://wa.me/919108206147?text=x")).toBe("new-tab");
    expect(open).toHaveBeenCalledWith("https://wa.me/919108206147?text=x", "_blank");
    expect(tab.opener).toBeNull();
  });

  test("in this tab where a new one is refused", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    expect(openWhatsApp("https://wa.me/919108206147?text=x")).toBe("this-tab");
    expect(assign).toHaveBeenCalledWith("https://wa.me/919108206147?text=x");
  });
});

describe("requested, then Continue to Website", () => {
  test("remembers the account for 30 days, by a one-way tag only", () => {
    expect(continuedFor("uid-1", NOW)).toBe(false);
    markContinued("uid-1", NOW);
    expect(continuedFor("uid-1", NOW + 1000)).toBe(true);
    expect(continuedFor("uid-2", NOW + 1000)).toBe(false);
    expect(continuedFor(null, NOW)).toBe(false);
    expect(continuedFor("uid-1", NOW + DEMO_REQUEST_MEMORY_MS)).toBe(false);
    const stored = window.localStorage.getItem(DEMO_STORAGE_KEYS.continued)!;
    expect(stored).not.toContain("uid-1");
    expect(JSON.parse(stored)).toEqual({ [accountTag("uid-1")]: NOW });
  });

  test("tags accounts apart, stably, the same as AutonomousEV", () => {
    expect(accountTag("uid-1")).toMatch(/^[0-9a-f]{8}$/);
    expect(accountTag("uid-1")).toBe(accountTag("uid-1"));
    expect(accountTag("uid-1")).not.toBe(accountTag("uid-2"));
  });

  test("survives unreadable storage", () => {
    window.localStorage.setItem(DEMO_STORAGE_KEYS.continued, "not json");
    expect(continuedFor("uid-1", NOW)).toBe(false);
    markContinued("uid-1", NOW);
    expect(continuedFor("uid-1", NOW)).toBe(true);
  });
});
