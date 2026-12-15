// The home page's topic line (Physics · Mathematics · Data · Quantum AI · Cybersecurity): "Quantum AI" opens the
// Quantum Lab on the same host (owner's request, 15 Dec 2026); the other topics stay plain words.
import { describe, expect, it } from "vitest";
import { renderPage } from "../entry-server";
import { FOUNDATION, FOUNDATION_LINKS } from "./content";
import { QUANTUM_PATH } from "../quantum/content";

describe("home page topic line", () => {
  const line = renderPage("/").match(/<p aria-label="Scientific foundation:[^"]*">([\s\S]*?)<\/p>/)?.[1] ?? "";
  it("keeps the five topics in order", () => {
    expect(FOUNDATION).toEqual(["Physics", "Mathematics", "Data", "Quantum AI", "Cybersecurity"]);
    expect([...line.matchAll(/<(?:span|a)[^>]*>([^<]+)<\/(?:span|a)>/g)].map((m) => m[1])).toEqual([...FOUNDATION]);
  });
  it("links Quantum AI, by a relative address, to the Quantum Lab; nothing else", () => {
    expect(FOUNDATION_LINKS).toEqual({ "Quantum AI": QUANTUM_PATH });
    expect(QUANTUM_PATH).toBe("/quantum");
    expect([...line.matchAll(/<a [^>]*>/g)].map((m) => m[0])).toEqual(['<a class="lp-foundation-link" href="/quantum">']);
  });
});
