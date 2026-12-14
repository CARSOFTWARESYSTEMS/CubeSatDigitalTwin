// The presentation's fixed structure, its scene registry and the promises its notes make.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SCENE_IDS, SCENES } from "../../../three/src/cinema/scenes";
import { GROUND } from "../../../three/src/cinema/sky";
import { ARCHITECTURE, PILLARS } from "./architecture-data";
import { hasDetails, hasNotes } from "./Panels";
import { SCENE_NOTES } from "./scene-notes";
import { CHAPTERS, SLIDES, textOf } from "./slides";

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));

describe("presentation", () => {
  it("has 49 slides: two to open, three for each of the 15 chapters, the demo and the thanks", () => {
    expect(SLIDES).toHaveLength(49);
    expect(CHAPTERS).toHaveLength(15);
    expect(SLIDES.map((s, i) => (s.kind === "visual" ? i + 1 : 0)).filter(Boolean)).toEqual([2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44, 47]);
    expect(SLIDES[47]!.kind).toBe("demo");
    expect(SLIDES[48]!.kind).toBe("thanks");
  });
  it("gives each animated slide its own scene, in the registry's order", () => {
    expect(SLIDES.flatMap((s) => (s.kind === "visual" ? [s.scene] : []))).toEqual([...SCENE_IDS]);
    for (const id of SCENE_IDS) expect(SCENES[id].posterS, id).toBeLessThanOrEqual(SCENES[id].revealS);
  });
  it("keeps the slides short", () => {
    for (const s of SLIDES.filter((x) => x.kind === "points" || x.kind === "title")) expect(textOf(s).join(" ").split(/\s+/).length, textOf(s).join(" ")).toBeLessThanOrEqual(40);
  });
  it("says for each scene what is shown, what is computed and what is only an illustration", () => {
    for (const id of SCENE_IDS) {
      const n = SCENE_NOTES[id];
      for (const x of [n.what, n.say, ...n.computed, ...n.illustrative]) expect(x.trim().length, id).toBeGreaterThan(5);
      expect(n.computed.length && n.illustrative.length, id).toBeGreaterThan(0);
    }
    expect(new Set(SCENE_IDS.map((id) => SCENE_NOTES[id].what)).size).toBe(SCENE_IDS.length);
    for (const s of SLIDES.filter((x) => x.kind === "visual")) expect(hasNotes(s) && hasDetails(s)).toBe(true);
  });
  it("makes no claim of an operational or validated twin", () => {
    expect(JSON.stringify([SCENE_NOTES, SLIDES])).not.toMatch(/operational digital twin|flight[- ]proven|validated digital twin/i);
    expect(SCENE_NOTES.cubetwin.say).toMatch(/not connected to a spacecraft in orbit/);
  });
  it("shows CubeTwin's architecture from the source, with an honest status", () => {
    const nodes = ARCHITECTURE.flatMap((l) => l.nodes);
    for (const n of nodes) expect(existsSync(root(n.source)), `${n.label}: ${n.source}`).toBe(true);
    expect(ARCHITECTURE[0].nodes.every((n) => n.status === "reference"), "the hardware is a design").toBe(true);
    expect(ARCHITECTURE[1].nodes.every((n) => n.status === "simulation")).toBe(true);
    expect(nodes.find((n) => n.label === "Hardware connection")!.status).toBe("proposed");
    expect(PILLARS.map(([name]) => name)).toEqual(["Physics", "Mathematics", "Data", "AI", "Cybersecurity", "Research"]);
  });
  it("has a still of every scene and the same ground close-ups as the script that builds them", () => {
    for (const id of SCENE_IDS) expect(existsSync(root(`assets/presentation/stills/${id}.webp`)), id).toBe(true);
    const script = readFileSync(root("scripts/build-presentation-earth.py"), "utf8");
    for (const [id, box] of Object.entries(GROUND)) {
      expect(script, id).toContain(`"${id}": (${box.join(", ")}, `);
      for (const f of [id, `${id}-half`]) expect(existsSync(root(`assets/earth/presentation/ground-${f}.webp`)), f).toBe(true);
    }
    for (const id of SCENE_IDS) for (const g of SCENES[id].ground ?? []) expect(GROUND[g], id).toBeTruthy();
  });
});
