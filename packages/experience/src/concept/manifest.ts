// The film in one table: 49 scenes in five acts and fifteen chapters. The words on screen, what each picture shows and
// how far it can be trusted are here; the spoken text is script.json, the pictures are packages/three/src/concept/film.ts,
// and details, notes and references are notes.ts.
import { cue } from "../../../three/src/concept/cues";
import script from "./script.json";

export const TITLE = "Satellite Digital Engineering", SUBTITLE = "From an Idea on Earth to a Mission in Space.";
export const RESEARCHER = { name: "Sudarshana Karkala", role: "Co-Founder, CTO", company: "Gamyaa Aero Systems Private Limited" } as const;
/** The last scene: the company's contact details and the founders, as on the Presentation's slide 49. */
export const CLOSING = {
  site: "gamyaa.in", href: "https://www.gamyaa.in/", email: "gamyaa.aerosystems@gmail.com", place: "Bengaluru, India",
  founders: [{ name: "Purushothama Padmanabha", role: "Founder & CEO", phone: "+91 98866 43942" }, { name: "Sudarshana Karkala", role: "Co-Founder & CTO", phone: "+91 98455 61518" }],
} as const;
export const LAST = 49, DEMO = 48;

/** What stands behind a picture (the brief's capability classes). No scene is physically validated. */
export type Capability = "implemented" | "simulated" | "illustrative" | "experimental" | "proposed";
export const CAPABILITY: Record<Capability, [string, string]> = {
  implemented: ["Implemented", "The geometry or function exists in CubeTwin and is shown as it is."],
  simulated: ["Simulated", "The behaviour is computed by CubeTwin's models. No physical spacecraft is connected."],
  illustrative: ["Illustrative", "The picture explains an engineering idea. It is not the result of a calculation."],
  experimental: ["Experimental", "A research function with limited verification."],
  proposed: ["Proposed", "A target for research. CubeTwin does not do this with a real spacecraft today."],
};

export interface Act { n: number; title: string; question: string; from: number; to: number }
export const ACTS: readonly Act[] = [
  { n: 1, title: "The Mission", question: "Why are we going to space?", from: 1, to: 11 },
  { n: 2, title: "The Digital Spacecraft", question: "How do we engineer the spacecraft?", from: 12, to: 23 },
  { n: 3, title: "The Mission Rehearsal", question: "How do we know the spacecraft will survive?", from: 24, to: 32 },
  { n: 4, title: "Beyond Earth", question: "How does the spacecraft function in space?", from: 33, to: 41 },
  { n: 5, title: "The Mission Guardian", question: "How do we protect and sustain the mission?", from: 42, to: 49 },
];
export interface Chapter { n: number; title: string; from: number; to: number }
/** 0: opening; 16: closing. */
export const CHAPTERS: readonly Chapter[] = [
  { n: 0, title: "Opening", from: 1, to: 2 }, { n: 1, title: "A problem worth solving", from: 3, to: 5 }, { n: 2, title: "From idea to mission", from: 6, to: 8 }, { n: 3, title: "Engineering the requirements", from: 9, to: 11 },
  { n: 4, title: "Build it before building it", from: 12, to: 14 }, { n: 5, title: "The anatomy of a spacecraft", from: 15, to: 17 }, { n: 6, title: "Engineering the physical spacecraft", from: 18, to: 20 }, { n: 7, title: "Giving the spacecraft intelligence", from: 21, to: 23 },
  { n: 8, title: "Experience the future", from: 24, to: 26 }, { n: 9, title: "Protecting the mission digitally", from: 27, to: 29 }, { n: 10, title: "Ready for flight", from: 30, to: 32 },
  { n: 11, title: "The launch", from: 33, to: 35 }, { n: 12, title: "Hello, Earth", from: 36, to: 38 }, { n: 13, title: "A day in the life of a satellite", from: 39, to: 41 },
  { n: 14, title: "The invisible failure", from: 42, to: 44 }, { n: 15, title: "Protecting the spacecraft", from: 45, to: 47 }, { n: 16, title: "Closing", from: 48, to: 49 },
];
export const chapterOf = (n: number) => CHAPTERS.find((c) => n >= c.from && n <= c.to)!;
export const actOf = (n: number) => ACTS.find((a) => n >= a.from && n <= a.to)!;

export interface SceneInfo {
  n: number;
  /** Name in the scene list. */
  name: string;
  /** Words on the screen, each from its moment in the scene. Never more than three. */
  text: readonly (readonly [words: string, from: number, to?: number])[];
  /** `line`: each entry on its own line; otherwise they run on as one sentence. */
  stack?: boolean;
  basis: Capability;
  /** Short clarifications in the picture: what is simulated or made for the film, and where a real image comes from. Each with its time in the scene. */
  tags: readonly (readonly [text: string, from: number, to?: number])[];
  /** Description for screen readers and the still's alternative text. */
  what: string;
  /** Where the audience can look further, live, and come back. */
  explore?: readonly [href: string, label: string];
}

const s = (n: number, name: string, text: readonly (string | readonly [string, number, number?])[], basis: Capability, what: string, { tag, ...more }: Partial<Pick<SceneInfo, "stack" | "explore">> & { tag?: string | SceneInfo["tags"] } = {}): SceneInfo =>
  ({ n, name, text: text.map((x) => (typeof x === "string" ? [x, 0.9] as const : x)), basis, what, tags: typeof tag === "string" ? [[tag, 1.2]] : tag ?? [], ...more });
const HARDWARE = ["/hardware", "Hardware Explorer"] as const, PLATFORM = ["/platform", "CubeTwin platform"] as const, BATTERY = ["/subsystems/battery?ws=hardware&packs=2#battery", "Battery Digital Twin"] as const, OPERATE = ["/subsystems/battery?ws=operate&packs=2#battery", "Battery Digital Twin"] as const, ECLIPSE = ["/experiment/eclipse-survival", "Eclipse experiment"] as const;
const SIM = "Simulated data", FICTION = "Place made for the film", ASSAM = "Assam, India, 28 May 2022. Image: Copernicus Sentinel-2", TWICE = "Assam, India, 15 February and 28 May 2022. Images: Copernicus Sentinel-2";

export const SCENES: readonly SceneInfo[] = [
  s(1, "Opening title", [], "illustrative", "The Earth's limb before sunrise, with the film's title, its subtitle and the researcher's name."),
  s(2, "A satellite in orbit", [], "simulated", "CT-REF-3U, a three-unit CubeSat, comes out of the Earth's shadow. The Sun rises over the limb and lights its solar panels.", { explore: HARDWARE }),
  s(3, "It began on Earth", [["It began on Earth.", 1.4]], "illustrative", "Morning in a river valley: fields, a village, a road and a bridge, seen from the hillside.", { tag: FICTION }),
  s(4, "The problem", [], "illustrative", "The same valley in heavy rain. The river leaves its bed and covers the lower fields and the road. From the village, only the nearest water can be seen.", { tag: FICTION }),
  s(5, "The bigger picture", [["What if we could see the bigger picture?", cue(5, 0, 0.55)]], "illustrative", "The camera climbs from the valley through rain and cloud until a whole flooded region is in view, in a real satellite image, and then the curve of the Earth.", { tag: [[FICTION, 1.2, 4.4], [ASSAM, 6.4, 11.2]] }),
  s(6, "An idea becomes a mission", ["An idea becomes a mission."], "simulated", "A region marked on the Earth, candidate orbits above it, and the orbit that is chosen."),
  s(7, "Define the mission", [], "simulated", "One pass told as a story: the spacecraft observes the region, stores the image, meets a ground station later in its orbit and sends the data down.", { tag: [[ASSAM, cue(7, 1, 0.32) + 0.5, cue(7, 2) - 0.4], [ASSAM, cue(7, 3) + 0.4]] }),
  s(8, "Define success", [["Coverage.", cue(8, 1)], ["Image quality.", cue(8, 2)], ["Data delivery.", cue(8, 3)]], "illustrative", "A flooded region in a real satellite image, measured three ways: the strip that one pass covers, the size of one picture element, and the time until the map arrives.", { stack: true, tag: ASSAM }),
  s(9, "What must we build?", ["What must we build?"], "implemented", "The payload alone in space. Each subsystem that it needs arrives in turn and connects, until the spacecraft is complete.", { explore: HARDWARE }),
  s(10, "Analyse before designing", [], "simulated", "The open spacecraft beside four limits of its orbit. A more demanding payload is chosen, and the energy left over in every orbit shrinks.", { explore: PLATFORM }),
  s(11, "Everything is connected", ["Everything is connected."], "illustrative", "A line runs from the ground to the camera, and on to pointing, power, software and structure. Each need lights the part that answers it.", { tag: [[TWICE, cue(11, 3) + 0.2, cue(11, 4) - 0.6]] }),
  s(12, "Build it digitally first", ["What if we could build it digitally first?"], "implemented", "The spacecraft takes form as a digital model: first its shape, then its connections, then its behaviour.", { explore: PLATFORM }),
  s(13, "CubeTwin", [["CubeTwin", cue(13, 0) - 0.4]], "implemented", "The spacecraft comes out of the dark. A plane passes through it and turns hardware into models, which then run together through one orbit.", { explore: PLATFORM }),
  s(14, "Physics. Mathematics. Data.", [["Physics.", cue(14, 5)], ["Mathematics.", cue(14, 5, 0.42)], ["Data.", cue(14, 5, 0.72)]], "simulated", "Five phenomena and the equation behind each: gravity and the orbit, sunlight and power, stored energy, heat and temperature, rotation and direction."),
  s(15, "One spacecraft", ["One spacecraft."], "implemented", "The complete spacecraft turns slowly in the light: solar panels, payload opening, four tape antennas.", { explore: HARDWARE }),
  s(16, "Inside a CubeSat", [], "implemented", "The spacecraft opens and comes apart along its own assembly order: frame, power board, computer, radio, battery, wheels, payload, panels and fasteners.", { explore: HARDWARE }),
  s(17, "One interconnected system", ["One interconnected system."], "implemented", "The spacecraft closes. Through its skin, power, commands and data run along the real routes of its wiring.", { explore: HARDWARE }),
  s(18, "From models to machines", ["From models to machines."], "illustrative", "The computer board as a drawing, as a model and as a finished board, which then takes its place in the stack.", { explore: HARDWARE }),
  s(19, "The energy of survival", [], "simulated", "The battery pack opens: two cells, the fuse, the protection circuit and its sensors. Then the spacecraft flies through the Earth's shadow on that energy alone.", { explore: BATTERY }),
  s(20, "Engineering with confidence", [["Design.", 0.9], ["Understand.", cue(20, 0, 0.5)], ["Refine.", cue(20, 2)]], "illustrative", "Battery designs side by side, the chosen one assembled, and the result on a test bench. The measurements lead back to the model."),
  s(21, "Hardware alone is not enough", ["Hardware alone is not enough."], "implemented", "The onboard computer up close: processor, memory, sensors and the lines that join it to the other boards.", { explore: HARDWARE }),
  s(22, "From sensors to software", [], "illustrative", "One measurement becomes a movement: sensor, electrical interface, driver, firmware, flight software, command, reaction wheel, and the sensor again."),
  s(23, "Sense. Decide. Act.", [["Sense.", cue(23, 1, 0.22)], ["Decide.", cue(23, 1, 0.5)], ["Act.", cue(23, 1, 0.74)]], "simulated", "The spacecraft enters the Earth's shadow. Its battery falls below a limit, and the flight rules change the mode without any contact with the ground.", { tag: SIM, explore: ECLIPSE }),
  s(24, "The challenge of space", ["We cannot simply repair a spacecraft in orbit."], "simulated", "The camera leaves the spacecraft behind until it is a point of light above the Earth."),
  s(25, "Rehearse the mission", ["Experience the mission before launch."], "simulated", "The digital spacecraft flies the same orbits four times: as planned, colder, with a weak panel and without a ground contact. Each run draws its own battery line.", { tag: SIM, explore: PLATFORM }),
  s(26, "The invisible failure", [], "simulated", "In the Earth's shadow the battery line leaves the expected one and falls towards the reserve: an extra load that should be off.", { tag: SIM, explore: ECLIPSE }),
  s(27, "Not every threat is physical", ["Not every threat is physical."], "illustrative", "A radio link between the spacecraft and its ground station over the dark Earth. A second, unknown sender appears."),
  s(28, "Protect the command path", [], "proposed", "A command passes three gates: who sent it, was it changed, is it allowed now. A second command fails the first gate and goes no further.", { tag: "Design concept" }),
  s(29, "Security by design", ["Security by design."], "proposed", "Five layers from the ground to the spacecraft: ground system, link, software, operations, monitoring.", { tag: "Design concept" }),
  s(30, "Simulation is not flight qualification", [["Digital confidence.", 0.9], ["Physical evidence.", cue(30, 1, 0.4)]], "illustrative", "One spacecraft in two halves: model on one side, hardware on the other. The border between them moves as the evidence grows."),
  s(31, "Prove the spacecraft", [], "illustrative", "Assembly, vibration, thermal vacuum, the antenna chamber and the test bench, one after the other.", { tag: "Representative laboratory" }),
  s(32, "Ready for launch", [["Ready for launch.", cue(32, 1, 0.4)]], "illustrative", "The finished spacecraft goes into its transport case while the review gates pass, from concept to flight readiness.", { tag: "Representative sequence" }),
  s(33, "The day has arrived", ["The day has arrived."], "illustrative", "The spacecraft slides on its rails into a generic deployer, and the door closes.", { tag: "Generic deployer" }),
  s(34, "Beyond Earth", [], "illustrative", "A launch at dusk, seen from high above: a point of fire climbs out of the cloud, bends over the horizon and fades into orbit.", { tag: "Illustration, not a real launch" }),
  s(35, "Deployment", [], "illustrative", "In orbit the deployer's door opens, a spring pushes the spacecraft out, and the two drift apart above the Earth.", { tag: "Illustration" }),
  s(36, "Alone in space", [["Alone in space.", 1.4]], "simulated", "The spacecraft tumbles slowly above the night side, with no light on the ground below."),
  s(37, "Bringing the spacecraft to life", [], "simulated", "Power, computer, antennas, then the magnetic coils: the tumble fades and the panels turn to the Sun.", { tag: "Representative sequence" }),
  s(38, "Hello, Earth", [["Hello, Earth.", cue(38, 1)]], "simulated", "A ground station at dusk turns its antennas to a moving star. The first values arrive beside the values that the model predicts.", { tag: [[FICTION, 1.2, cue(38, 2) - 0.6], ["Simulated telemetry", cue(38, 2)]] }),
  s(39, "Life in orbit", ["Life in orbit."], "simulated", "One whole orbit: sunlight, shadow and contact, with the battery and the temperature following.", { tag: SIM, explore: PLATFORM }),
  s(40, "Information from space", [], "illustrative", "Light enters the payload, the image crosses the computer into memory and goes to the radio. On the ground it becomes a map of the water and of a road above it, drawn over a real satellite image.", { tag: [[ASSAM, cue(40, 2, 0.5)]] }),
  s(41, "Beyond one mission", [["Connect.", cue(41, 1)], ["Observe.", cue(41, 2)], ["Understand.", cue(41, 3)]], "illustrative", "Other problems and other spacecraft: messages from remote sensors, instruments for the weather, images of the same fields on two dates.", { tag: [[TWICE, cue(41, 3), cue(41, 4, 0.9)]] }),
  s(42, "Something has gone wrong", [], "simulated", "The same orbit, the same shadow. The received battery values leave the predicted line.", { tag: "Simulated telemetry", explore: OPERATE }),
  s(43, "What went wrong?", ["What went wrong?"], "simulated", "Five explanations, each run through the model and laid over the received values. Only the extra load follows them.", { tag: "Simulated telemetry", explore: OPERATE }),
  s(44, "Understand. Simulate. Recover.", [["Understand.", 0.8], ["Simulate.", cue(44, 0, 0.35)], ["Recover.", cue(44, 3)]], "simulated", "Three answers are tried in the model. One is approved and sent; the load drops and the battery recovers.", { tag: "Simulated. Recovery with a real spacecraft is research", explore: OPERATE }),
  s(45, "Space is not empty", [["Space is not empty.", cue(45, 1) - 0.3]], "illustrative", "The spacecraft alone above the Earth. Then the tracked objects appear, until the orbits around the planet can be seen in points of light.", { tag: "Representative distribution, not a catalogue" }),
  s(46, "Protect the mission", [["Protect the spacecraft.", 0.8], ["Protect the mission.", cue(46, 1)]], "illustrative", "Two orbits cross. Each predicted position carries an ellipsoid of uncertainty, which shrinks as new tracking arrives.", { stack: true, tag: "Illustration" }),
  s(47, "Back to where it all began", [["Back to where it all began.", 1.6, cue(47, 2) - 0.4], ["Satellite Digital Engineering.", cue(47, 5)]], "illustrative", "The valley after the flood, with the map laid over it. Then the spacecraft's last light over the dark Earth, and a sunrise.", { tag: [[FICTION, 1.2, cue(47, 2) - 0.4]] }),
  s(48, "Live demo", ["LIVE DEMO"], "implemented", "The words LIVE DEMO, with links to the hardware, the battery twin and the simulation."),
  s(49, "Thank you", ["Thank you."], "illustrative", "The words Thank you, with the company's name and address and the two founders, on a dark blue background."),
];
export const sceneOf = (n: number) => SCENES[n - 1]!;

/** The spoken sentences of a scene, in the order of its cues. */
export const spokenOf = (n: number): string[] => ((script.scenes[n - 1]?.say ?? []) as (string | number)[]).filter((x): x is string => typeof x === "string");

export const DEMOS: readonly (readonly [string, string])[] = [["/hardware", "Hardware Explorer"], ["/subsystems/battery?ws=operate&packs=2#battery", "Battery Digital Twin"], ["/platform", "Orbit and energy simulation"]];

export const parseHash = (h: string): number | null => { const m = /^#(\d{1,2})$/.exec(h); if (!m) return null; const n = +m[1]!; return n >= 1 && n <= LAST ? n : null; };
export const clampScene = (n: number) => Math.max(1, Math.min(LAST, Math.round(n)));
/** Name and picture as sentences; some names end with a full stop of their own. */
export const spoken = (x: SceneInfo) => `${x.name.replace(/\.$/, "")}. ${x.what}`;
export const labelOf = (x: SceneInfo) => `Scene ${x.n} of ${LAST}. ${spoken(x)}`;
