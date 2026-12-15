// @vitest-environment jsdom
// A failed part never empties the page: the 3D hero falls back to its poster, a page whose code is gone
// after a new deployment reloads once, and any other failure shows a notice with Reload.
// Rendered with react-dom directly (the repository has no @testing-library/dom).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Optional, PageBoundary, RELOAD_WINDOW_MS, isChunkLoadError, reloadOnce } from "./boundary";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CHUNK = new TypeError("Failed to fetch dynamically imported module: https://cubetwin.gamyaa.in/assets/HeroStage-DSES3vtB.js");
function Throws({ error }: { error: unknown }): never { throw error; }

let host: HTMLDivElement, root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  window.sessionStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined); // React reports each caught error
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("isChunkLoadError", () => {
  test("knows the browsers' messages for a module that cannot be loaded", () => {
    expect(isChunkLoadError(CHUNK)).toBe(true); // Chrome, Edge
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module: https://x/a.js"))).toBe(true); // Firefox
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true); // Safari
    expect(isChunkLoadError(new Error("Unable to preload CSS for /assets/a.css"))).toBe(true); // Vite
  });
  test("any other error is not one", () => {
    expect(isChunkLoadError(new Error("Error creating WebGL context."))).toBe(false);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });
});

describe("reloadOnce", () => {
  test("reloads once per page and minute", () => {
    const reload = vi.fn();
    expect(reloadOnce(1_000, reload)).toBe(true);
    expect(reloadOnce(2_000, reload)).toBe(false);
    expect(reloadOnce(1_000 + RELOAD_WINDOW_MS, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  test("does not reload when it cannot remember that it did", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const reload = vi.fn();
    expect(reloadOnce(1_000, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("Optional", () => {
  test("a failed part renders its fallback, reports the error, and the rest of the page stays", () => {
    const onError = vi.fn();
    act(() => root.render(
      <div>
        <h1>CubeSat Digital Twin</h1>
        <Optional onError={onError} fallback={<img alt="poster" />}><Throws error={CHUNK} /></Optional>
      </div>,
    ));
    expect(host.querySelector("h1")?.textContent).toBe("CubeSat Digital Twin");
    expect(host.querySelector("img")?.alt).toBe("poster");
    expect(onError).toHaveBeenCalledWith(CHUNK);
  });
  test("renders nothing by default", () => {
    act(() => root.render(<p>text<Optional><Throws error={new Error("WebGL")} /></Optional></p>));
    expect(host.innerHTML).toBe("<p>text</p>");
  });
});

describe("PageBoundary", () => {
  test("a page that fails to open shows the notice with Reload, not an empty screen", () => {
    act(() => root.render(<PageBoundary><Throws error={new Error("boom")} /></PageBoundary>));
    expect(host.querySelector("[role=alert] h1")?.textContent).toBe("This page did not open");
    expect(host.querySelector("button")?.textContent).toBe("Reload");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/");
  });
  test("missing page code reloads once; the same failure again shows the notice", () => {
    window.sessionStorage.setItem("cubetwin.reload", JSON.stringify({ path: window.location.pathname, at: Date.now() }));
    act(() => root.render(<PageBoundary><Throws error={CHUNK} /></PageBoundary>));
    expect(host.querySelector("[role=alert]")).not.toBeNull();
  });
  test("a page that opens renders as it is", () => {
    act(() => root.render(<PageBoundary><main>page</main></PageBoundary>));
    expect(host.innerHTML).toBe("<main>page</main>");
  });
});
