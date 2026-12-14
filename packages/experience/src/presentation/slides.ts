// The single source of the presentation: 49 slides from one table of fifteen chapters (2 opening, 15 × 3, 2 closing).
// Text is the approved wording. Scene behaviour lives in packages/three/src/cinema; notes and references in notes.ts.
import type { SceneId } from "../../../three/src/cinema/scenes";

export const PRESENTATION_PATH = "/presentation";
export const TITLE = "Satellite Digital Engineering";
export const SUBTITLE = "From First Principles to Orbit.";
export const SPEAKER = { name: "Sudarshana Karkala", role: "Co-Founder, CTO", organisation: "GAMYAA Aero Systems Private Limited" } as const;
export const SITE = { prefix: "www.", label: "gamyaa.in", href: "https://www.gamyaa.in/" } as const;
export const EMAIL = "gamyaa.aerosystems@gmail.com";
export const PLACE = "Bengaluru, India";
/** The closing slide: bottom left, bottom right. */
export const FOUNDERS = [{ name: "Purushothama Padmanabha", role: "Founder & CEO", phone: "+91 98866 43942" }, { name: "Sudarshana Karkala", role: "Co-Founder & CTO", phone: "+91 98455 61518" }] as const;

export type Three = readonly [string, string, string];
export interface ChapterDef {
  n: number;
  id: string;
  /** Name used for navigation and notes; the title is what the audience reads. */
  name: string;
  title: string;
  lines: Three;
  points: Three;
  scene: SceneId;
}

const ch = (n: number, id: string, name: string, title: string, lines: Three, points: Three, scene: SceneId): ChapterDef => ({ n, id, name, title, lines, points, scene });

export const CHAPTERS: readonly ChapterDef[] = [
  ch(1, "foundations", "Satellite Engineering Foundations", "Engineering for Space.", ["Understand the science.", "Master the engineering.", "Build a spacecraft."],
    ["Satellite types & CubeSat standards", "Spacecraft bus & mission payload", "Multidisciplinary engineering"], "form-factors"),
  ch(2, "mission", "Mission Design & Systems Engineering", "Everything Begins with a Mission.", ["Define the objective.", "Engineer the requirements.", "Design for mission success."],
    ["Mission objectives & requirements", "System architecture & interfaces", "Engineering budgets & risk"], "mission"),
  ch(3, "physics", "Physics, Mathematics & Orbital Mechanics", "Physics. Mathematics. Space.", ["Understand the fundamental laws.", "Model the physical behaviour.", "Predict the mission environment."],
    ["Classical mechanics & gravity", "Mathematical modelling & orbital dynamics", "Eclipse, radiation & space environment"], "orbit"),
  ch(4, "architecture", "CubeSat System Architecture", "Inside a CubeSat.", ["Every component has a purpose.", "Every subsystem has an interface.", "Every system depends on another."],
    ["Mechanical, power & thermal systems", "Avionics, attitude & communication", "Payload & system integration"], "exploded"),
  ch(5, "structures", "Mechanical & Thermal Engineering", "Built to Survive.", ["Survive the forces of launch.", "Withstand the extremes of space.", "Protect every critical component."],
    ["Structures, materials & mechanisms", "Mechanical loads & vibration", "Heat transfer & thermal control"], "structure"),
  ch(6, "power", "Solar & Electrical Power Systems", "Energy from the Sun.", ["Generate electrical power.", "Manage available energy.", "Sustain the entire spacecraft."],
    ["Photovoltaics & solar generation", "MPPT & power conversion", "Power distribution & energy balance"], "power"),
  ch(7, "battery", "Battery Engineering & Battery Digital Twin", "Surviving the Eclipse.", ["Store the available energy.", "Protect the battery.", "Predict its behaviour."],
    ["Battery cells, pack & BMS", "Charging, discharging & thermal safety", "SOC, SOH & degradation modelling"], "battery"),
  ch(8, "attitude", "Attitude Determination & Control", "Knowing Where to Point.", ["Determine the orientation.", "Control the spacecraft.", "Maintain the required pointing."],
    ["Sensors & attitude estimation", "Reaction wheels & magnetorquers", "Detumbling & pointing control"], "attitude"),
  ch(9, "communication", "Satellite Communication Engineering", "Connecting Space to Earth.", ["Transmit mission information.", "Receive commands from Earth.", "Maintain a reliable connection."],
    ["RF systems, antennas & link budgets", "Telemetry, tracking & telecommand", "Ground stations & data processing"], "communication"),
  ch(10, "computing", "Embedded Systems, Flight Software & Cybersecurity", "The Intelligence on Board.", ["Sense the spacecraft.", "Process and make decisions.", "Operate autonomously and securely."],
    ["Onboard computer & embedded firmware", "Flight software & autonomous control", "Fault recovery & cybersecurity"], "computer"),
  ch(11, "payload", "Payload & Mission Technologies", "Engineering with a Purpose.", ["Observe the world.", "Collect scientific information.", "Create value through space."],
    ["Scientific instruments & sensors", "Payload integration & data acquisition", "Mission-specific technologies & propulsion"], "payload"),
  ch(12, "cubetwin", "CubeTwin Satellite Digital Engineering", "Beyond Simulation.", ["Model the physical spacecraft.", "Predict its system behaviour.", "Connect engineering models to reality."],
    ["Physics-based", "Mathematical model-based", "Data-driven"], "cubetwin"),
  ch(13, "building", "Building a CubeSat from Scratch", "From Design to Reality.", ["Design the components.", "Develop the subsystems.", "Assemble the spacecraft."],
    ["CAD, PCB design & manufacturing", "Hardware, firmware & software development", "Prototyping, assembly & integration"], "assembly"),
  ch(14, "testing", "Testing, Validation & Mission Assurance", "Prove It Before Flight.", ["Verify every requirement.", "Validate every critical behaviour.", "Establish mission readiness."],
    ["Simulation, SIL & HIL testing", "Environmental testing & qualification", "Reliability, safety & mission assurance"], "testing"),
  ch(15, "operations", "Launch, Mission Operations & End of Life", "From Earth to Orbit.", ["Prepare the spacecraft for launch.", "Operate and protect the mission.", "Complete the mission responsibly."],
    ["Launch integration & deployment", "Commissioning & mission operations", "Space sustainability & end of life"], "lifecycle"),
];

export type Slide = { n: number; chapter: number } & (
  | { kind: "opening" } | { kind: "title" } | { kind: "points" } | { kind: "visual"; scene: SceneId } | { kind: "demo" } | { kind: "thanks" });

/** Chapter 0 is the opening; chapter 16 the closing. */
export const SLIDES: readonly Slide[] = [
  { n: 1, chapter: 0, kind: "opening" }, { n: 2, chapter: 0, kind: "visual", scene: "reveal" },
  ...CHAPTERS.flatMap((c): Slide[] => [
    { n: 3 * c.n, chapter: c.n, kind: "title" }, { n: 3 * c.n + 1, chapter: c.n, kind: "points" }, { n: 3 * c.n + 2, chapter: c.n, kind: "visual", scene: c.scene },
  ]),
  { n: 48, chapter: 16, kind: "demo" }, { n: 49, chapter: 16, kind: "thanks" },
];
export const LAST_SLIDE = SLIDES.length;

export const chapterOf = (s: Slide): ChapterDef | null => CHAPTERS[s.chapter - 1] ?? null;
export const firstSlideOf = (chapter: number) => (chapter === 0 ? 1 : chapter === 16 ? 48 : 3 * chapter);

/** What the audience reads on a slide, in order (also the transcript and the narration). */
export function textOf(s: Slide): string[] {
  const c = chapterOf(s);
  switch (s.kind) {
    case "opening": return [TITLE, SUBTITLE, SPEAKER.name, SPEAKER.role, SPEAKER.organisation];
    case "title": return [c!.title, ...c!.lines];
    case "points": return [c!.title, ...c!.points];
    case "demo": return ["LIVE DEMO"];
    case "thanks": return ["Thank you.", SPEAKER.organisation, SITE.prefix + SITE.label, EMAIL, PLACE, ...FOUNDERS.flatMap((f) => [f.name, f.role, f.phone])];
    case "visual": return [];
  }
}

export const slideNumber = (x: number) => Math.max(1, Math.min(LAST_SLIDE, Math.round(x)));
/** "#14" → 14; anything else → null. */
export function parseSlideHash(hash: string): number | null {
  const m = hash.match(/^#?(\d{1,2})$/);
  return m && +m[1]! >= 1 && +m[1]! <= LAST_SLIDE ? +m[1]! : null;
}

export interface DemoLink { label: string; href: string }
/** Existing pages of the platform opened from LIVE DEMO. */
export const DEMOS: readonly DemoLink[] = [
  { label: "Hardware Explorer", href: "/hardware" },
  { label: "Integrated simulation", href: "/platform" },
  { label: "Battery Digital Twin", href: "/subsystems/battery" },
  { label: "Experiment", href: "/experiment/eclipse-survival" },
  { label: "Research", href: "/research" },
];
