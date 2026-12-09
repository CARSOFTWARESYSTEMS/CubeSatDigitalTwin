// trackRendererListeners: a disposed renderer leaves no "dispose" listener on objects it shared with others.
import { describe, expect, it } from "vitest";
import { BufferGeometry, EventDispatcher } from "three";
import { trackRendererListeners } from "./releaseRenderer";

const listenerCount = (o: object) => ((o as { _listeners?: Record<string, unknown[]> })._listeners?.dispose ?? []).length;

/** A stand-in renderer: render() registers a per-renderer "dispose" listener on what it draws, as three's does. */
function fakeRenderer() {
  const onDispose = () => {};
  return {
    onDispose,
    disposed: 0,
    render(obj: EventDispatcher<{ dispose: object }>) { if (!obj.hasEventListener("dispose", onDispose)) obj.addEventListener("dispose", onDispose); },
    dispose() { this.disposed++; },
  };
}

describe("trackRendererListeners", () => {
  it("removes the renderer's dispose listeners from shared objects when the renderer is disposed", () => {
    const shared = new BufferGeometry();
    const a = fakeRenderer(), b = fakeRenderer();
    trackRendererListeners(a); trackRendererListeners(b);
    a.render(shared); b.render(shared);
    expect(listenerCount(shared)).toBe(2);
    a.dispose();
    expect(a.disposed).toBe(1);
    expect(shared.hasEventListener("dispose", a.onDispose)).toBe(false);
    expect(shared.hasEventListener("dispose", b.onDispose)).toBe(true); // the live renderer is untouched
    b.dispose();
    expect(listenerCount(shared)).toBe(0);
  });

  it("leaves listeners added outside the renderer's calls alone", () => {
    const shared = new BufferGeometry();
    const own = () => {};
    shared.addEventListener("dispose", own);
    const a = fakeRenderer();
    trackRendererListeners(a);
    a.render(shared);
    a.dispose();
    expect(shared.hasEventListener("dispose", own)).toBe(true);
    expect(shared.hasEventListener("dispose", a.onDispose)).toBe(false);
  });

  it("is idempotent per renderer and keeps the renderer's return values", () => {
    const a = { render: () => 7, dispose: () => "done" };
    trackRendererListeners(a); trackRendererListeners(a);
    expect(a.render()).toBe(7);
    expect(a.dispose()).toBe("done");
  });
});
