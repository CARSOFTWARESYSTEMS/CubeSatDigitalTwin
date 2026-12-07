// Research Framework registry: the single source for the 12 Research Modules and 36 Research Studies
// (titles and order are the master brief's and are not changed). Pure data, no React: the /research
// page, the study shell, the prerender step, the sitemap and the tests all read this table.
// Internal names keep the original vocabulary (chapter, lesson); everything a reader sees says
// Research Module and Research Study (studyLabel, moduleLabel below), and studies live at /research/<slug>.
//
// Status rules (enforced by learn/curriculum.test.ts):
//  · "available"  the lesson module exists in learn/loaders.ts and has passed the lesson
//                 completion gate (documentation/PREMIUM-TRACEABILITY.md); only these are linked;
//  · "planned"    everything else. Planned lessons keep their stable ID and slug, so their URL
//                 never changes when they ship, but no page links to them yet.

export type LessonStatus = "available" | "planned";

export interface LessonInfo {
  /** Stable short code shown to readers, e.g. "S14" (Research Study 14). */
  id: string;
  n: number;
  chapter: number;
  /** Stable URL slug: /research/<slug> (legacy /lesson/<slug> redirects there). */
  slug: string;
  title: string;
  /** The opening engineering question the lesson answers. */
  question: string;
  status: LessonStatus;
  /** Lessons it builds on (numbers). */
  prerequisites: number[];
}

export interface ChapterInfo {
  n: number;
  title: string;
  /** Short name used on the learning journey. */
  short: string;
  /** One sentence: what the chapter lets a learner do. */
  promise: string;
  lessons: LessonInfo[];
}

type Raw = [n: number, slug: string, title: string, question: string, prerequisites?: number[]];

const RAW: { n: number; title: string; short: string; promise: string; lessons: Raw[] }[] = [
  {
    n: 1, title: "Digital Twin Science", short: "Digital Twin Science",
    promise: "Say precisely what a Digital Twin is, what it is not, and how its models can be built.",
    lessons: [
      [1, "what-is-a-digital-twin", "What is a Digital Twin?", "When does a model of a spacecraft become its twin?"],
      [2, "model-simulator-emulator-twin", "Digital model vs simulator vs emulator vs AI vs Digital Twin", "Which tool answers which engineering question, and which cannot?", [1]],
      [3, "physics-data-hybrid-twins", "Physics-based, model-based, data-driven and hybrid twins", "If you can measure the battery, why model it at all?", [2]],
    ],
  },
  {
    n: 2, title: "Spacecraft Systems Engineering", short: "Spacecraft Systems",
    promise: "Read a spacecraft as a system of subsystems, interfaces and budgets.",
    lessons: [
      [4, "what-is-a-satellite", "What is a satellite? Types, missions and architectures", "Why do satellites with different missions look so different?"],
      [5, "cubesat-anatomy-interfaces", "Interactive CubeSat anatomy and subsystem interfaces", "What is inside a 3U CubeSat, and how does each part depend on the others?", [4]],
      [6, "requirements-budgets-lifecycle", "Mission requirements, system budgets and the engineering life cycle", "How does a mission requirement turn into a mass, power and data budget?", [5]],
    ],
  },
  {
    n: 3, title: "Building a Physical CubeSat", short: "Physical CubeSat",
    promise: "Follow the hardware, firmware and software that make a real CubeSat.",
    lessons: [
      [7, "structure-hardware-bom", "Structure, electrical hardware, components and bill of materials", "What does it take to assemble a 3U CubeSat, part by part?", [5]],
      [8, "firmware-sensors-interfaces", "Embedded firmware, sensors, drivers and interfaces", "How does a temperature become a number in the flight computer?", [7]],
      [9, "flight-ground-software-verification", "Flight software, ground software and integrated verification", "How does a command travel from the ground to a switch on the spacecraft, and how do we test it?", [8]],
    ],
  },
  {
    n: 4, title: "Orbital Mechanics", short: "Orbital Mechanics",
    promise: "Predict where the spacecraft is, how fast it moves and when it sees the Sun.",
    lessons: [
      [10, "gravity-kepler-orbital-elements", "Gravity, Keplerian motion and orbital elements", "Why does a spacecraft 500 km up circle Earth in about 95 minutes?"],
      [11, "frames-and-propagation", "Coordinate systems, reference frames and numerical propagation", "Where is the spacecraft, and in whose coordinates?", [10]],
      [12, "sunlight-eclipse-perturbations", "Sunlight, eclipse geometry and perturbations", "How long is the night on a low Earth orbit, and what changes it?", [10, 11]],
    ],
  },
  {
    n: 5, title: "Solar Energy Engineering", short: "Solar Energy",
    promise: "Turn sunlight into a defensible power estimate.",
    lessons: [
      [13, "solar-radiation-photovoltaics", "Solar radiation and photovoltaic physics", "How much of the Sun's 1361 W/m² can a solar cell turn into electricity?", [12]],
      [14, "orientation-energy-autonomy", "Why does spacecraft orientation determine energy autonomy?", "Why does spacecraft orientation determine energy autonomy?", [12, 13]],
      [15, "mppt-solar-array-modelling", "MPPT, conversion efficiency and solar array modelling", "Why does an array deliver less than its cells could, and how do we get it back?", [13, 14]],
    ],
  },
  {
    n: 6, title: "Battery Engineering", short: "Battery",
    promise: "Account for every watt-hour that enters and leaves the battery.",
    lessons: [
      [16, "battery-capacity-energy-soc", "Electrochemistry, capacity, energy and state of charge", "What does \"20 Wh, 80 % charged\" actually mean?"],
      [17, "equivalent-circuit-state-estimation", "Equivalent-circuit models, voltage response and state estimation", "Why does the battery voltage drop the moment the radio transmits?", [16]],
      [18, "battery-temperature-ageing-uncertainty", "Temperature, ageing, state of health and uncertainty", "How much sooner does an aged battery run out, and how sure are we?", [16, 17]],
    ],
  },
  {
    n: 7, title: "Electrical Power System", short: "EPS",
    promise: "Balance generation, storage and loads across an orbit and a mission.",
    lessons: [
      [19, "power-generation-to-distribution", "Generation, conversion, storage and distribution", "Where does every watt go between the solar cell and the radio?", [14, 16]],
      [20, "loads-modes-electrical-budgets", "Mission loads, operating modes and electrical budgets", "Can the spacecraft afford its payload on every orbit?", [19]],
      [21, "eclipse-survival-load-scheduling", "Eclipse survival, load scheduling and fault propagation", "Will the spacecraft survive its next eclipse, and the next fifty?", [20]],
    ],
  },
  {
    n: 8, title: "Thermal Engineering", short: "Thermal",
    promise: "Predict how hot or cold the spacecraft gets, and why.",
    lessons: [
      [22, "radiation-conduction-optical-properties", "Radiation, conduction, absorptivity and emissivity", "Why can a spacecraft in full sunlight still freeze?", [12]],
      [23, "lumped-thermal-networks", "Lumped thermal models and multi-node networks", "When is one temperature enough to describe a spacecraft?", [22]],
      [24, "coupled-electrical-thermal", "Coupled electrical and thermal behaviour", "How do power and temperature push on each other in orbit?", [21, 23]],
    ],
  },
  {
    n: 9, title: "Attitude, Avionics and Communications", short: "Attitude & Avionics",
    promise: "Point the spacecraft, run its software and talk to it from the ground.",
    lessons: [
      [25, "attitude-quaternions-sensors-actuators", "Attitude dynamics, quaternions, sensors and actuators", "How does a spacecraft know which way it faces, and turn itself?", [11]],
      [26, "obc-scheduling-state-machines", "Onboard computer, scheduling and mission state machines", "Who decides, on board, when to switch the payload off?", [20]],
      [27, "communication-links-ground-visibility", "Communication links, antennas and ground-station visibility", "When can the ground hear the spacecraft, and how much can it send?", [10, 11]],
    ],
  },
  {
    n: 10, title: "Data-driven Digital Twin", short: "Data-driven Twin",
    promise: "Connect models to data honestly: timestamps, noise, estimation and calibration.",
    lessons: [
      [28, "telemetry-timestamps-provenance", "Telemetry acquisition, timestamps, data quality and provenance", "Can you trust a telemetry point without knowing where and when it came from?", [9]],
      [29, "noise-filtering-estimation", "Sensor noise, filtering, state estimation and parameter identification", "How do you estimate what you cannot measure directly?", [17, 28]],
      [30, "calibration-synchronization-residuals", "Model calibration, synchronization and residual analysis", "How do you know when the model and the spacecraft disagree?", [29]],
    ],
  },
  {
    n: 11, title: "Spacecraft Health and Intelligence", short: "Spacecraft Intelligence",
    promise: "Detect, isolate and recover from faults, and predict them with stated uncertainty.",
    lessons: [
      [31, "failure-modes-fault-propagation", "Failure modes and subsystem fault propagation", "How does one degraded battery cell become a mission-level problem?", [21]],
      [32, "fault-detection-isolation-recovery", "Fault detection, isolation and recovery", "What should the spacecraft do, on its own, when something goes wrong?", [26, 31]],
      [33, "physics-constrained-ai-prognostics", "Physics-constrained AI, prognostics and uncertainty-aware prediction", "Where does AI help a Digital Twin, and where must physics constrain it?", [3, 30, 32]],
    ],
  },
  {
    n: 12, title: "Scientific Verification and Research", short: "Research",
    promise: "Show that the twin is credible, and build your own.",
    lessons: [
      [34, "verification-sensitivity-uncertainty", "Numerical verification, sensitivity and uncertainty analysis", "How do you know the simulation computes what the equations say?", [12, 21]],
      [35, "sil-pil-hil-validation", "Software-, processor- and hardware-in-the-loop and experimental validation", "How do you test flight software before there is a spacecraft?", [9, 34]],
      [36, "reproducible-research-capstone", "Reproducible research and independent Digital Twin development", "Can you build, verify and defend your own CubeSat Digital Twin prototype?", [34, 35]],
    ],
  },
];

/**
 * Lessons that have passed the completion gate. A lesson is added here only when its module is
 * implemented, its calculations are verified, its layouts and links are checked and its screenshots
 * are inspected (documentation/PREMIUM-TRACEABILITY.md). Nothing else is ever linked.
 */
export const ACCEPTED_LESSONS: ReadonlySet<number> = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);

export const CHAPTERS: readonly ChapterInfo[] = RAW.map((c) => ({
  n: c.n, title: c.title, short: c.short, promise: c.promise,
  lessons: c.lessons.map(([n, slug, title, question, prerequisites]) => ({
    id: `S${String(n).padStart(2, "0")}`, n, chapter: c.n, slug, title, question, prerequisites: prerequisites ?? [],
    status: ACCEPTED_LESSONS.has(n) ? "available" : "planned",
  })),
}));

export const LESSONS: readonly LessonInfo[] = CHAPTERS.flatMap((c) => c.lessons);
export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug) ?? null;
export const lessonByNumber = (n: number) => LESSONS.find((l) => l.n === n) ?? null;
export const chapterOf = (l: LessonInfo) => CHAPTERS.find((c) => c.n === l.chapter)!;
export const AVAILABLE_LESSONS = LESSONS.filter((l) => l.status === "available");
/** The Research Framework page; every study lives under it. */
export const RESEARCH_HREF = "/research";
export const lessonHref = (l: Pick<LessonInfo, "slug">) => `${RESEARCH_HREF}/${l.slug}`;
const pad2 = (n: number) => String(n).padStart(2, "0");
/** "Research Study 14" (full) or "Study 14" (short, where the module context is already shown). */
export const studyLabel = (l: Pick<LessonInfo, "n">, short = false) => `${short ? "Study" : "Research Study"} ${pad2(l.n)}`;
/** "Research Module 05" (full) or "Module 05". */
export const moduleLabel = (n: number, short = false) => `${short ? "Module" : "Research Module"} ${pad2(n)}`;

/** Previous and next lesson in curriculum order (planned ones included: they are shown, not linked). */
export function neighbours(n: number) {
  const i = LESSONS.findIndex((l) => l.n === n);
  return { prev: i > 0 ? LESSONS[i - 1]! : null, next: i >= 0 && i < LESSONS.length - 1 ? LESSONS[i + 1]! : null };
}

/** Next available lesson after n (for "Continue"), or null. */
export const nextAvailable = (n: number) => AVAILABLE_LESSONS.find((l) => l.n > n) ?? null;

if (CHAPTERS.length !== 12 || LESSONS.length !== 36) throw new Error("The curriculum must list 12 chapters and 36 lessons.");
if (new Set(LESSONS.map((l) => l.slug)).size !== 36) throw new Error("Lesson slugs must be unique.");
