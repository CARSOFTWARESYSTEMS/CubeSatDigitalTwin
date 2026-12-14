// The words of the Quantum Lab page (/quantum, owner's brief of 14 Dec 2026). A research proposal: no quantum code
// runs in CubeTwin, so nothing here may read as a result, a benchmark or a finished implementation. Links and the
// statements next to them were checked against the organisations' own pages on the date below.
export const QUANTUM_PATH = "/quantum";
export const LINKS_CHECKED = "2026-12-14";

export interface Ref { label: string; href: string }

export const HERO = {
  eyebrow: "Quantum-Assisted Satellite Digital Engineering",
  title: "CubeTwin Quantum Lab",
  subtitle: "From First Principles to Quantum-Assisted Space Engineering",
  description: "Exploring the intersection of satellite engineering, physics-based digital twins, quantum computing and hybrid computational intelligence to address complex space engineering challenges.",
} as const;

/** Search phrases from the brief, used where the page really covers them (JSON-LD keywords). */
export const QUANTUM_KEYWORDS: readonly string[] = [
  "Quantum Computing for Satellite Engineering", "Quantum-Assisted CubeSat Digital Twin", "Satellite Quantum Computing",
  "Hybrid Quantum-Classical Satellite Engineering", "Quantum Satellite Energy Optimization", "Post-Quantum Satellite Cybersecurity",
  "Quantum Communication Satellite Digital Twin", "Satellite Digital Engineering", "Gamyaa Space Engineering",
];

// ── 02 Why quantum computing ──────────────────────────────────────────────

export const RELATION: readonly { title: string; role: string; body: string }[] = [
  { title: "Satellite engineering", role: "Asks the question", body: "Which loads may run before the next eclipse? Which pass should carry the data? The question, its limits and its safety margins come from the spacecraft." },
  { title: "Classical computing", role: "Does the work today", body: "CubeTwin calculates orbit, sunlight, attitude, power, heat and battery charge on ordinary computers. These physics-based models stay the reference." },
  { title: "Quantum computing", role: "A tool to test", body: "It works with the rules of quantum physics and suits only some kinds of problems. It adds a method next to classical computing. It does not replace it." },
];

export const REASONS: readonly { title: string; kind: string; body: string }[] = [
  { title: "Complex mission optimization", kind: "Optimization", body: "Activities compete for time, power, pointing and data. Every yes-or-no choice doubles the number of possible plans." },
  { title: "Satellite power and energy management", kind: "Optimization", body: "Sunlight, battery charge and loads must balance through every eclipse. Choosing what runs, and when, is a problem with strict limits." },
  { title: "Battery chemistry and advanced materials", kind: "Chemistry", body: "Electrons follow quantum physics. Exact classical calculation becomes too large very quickly, which makes chemistry one of the best-founded long-term uses." },
  { title: "Satellite constellation optimization", kind: "Optimization", body: "Each added satellite multiplies the ways to share targets, links and power while the geometry keeps changing." },
  { title: "Ground station scheduling", kind: "Optimization", body: "Passes are short and can overlap. Classical schedulers do this well, so it is a fair test for any new method." },
  { title: "Autonomous spacecraft operations", kind: "Planning", body: "A spacecraft must decide quickly with little computing power. Quantum methods could only help on the ground, when plans are prepared. The flight computer stays classical." },
  { title: "Future satellite cybersecurity", kind: "Security", body: "A large future quantum computer could break public-key methods in wide use today. Satellites fly for years, so their protection has to change early." },
];

export const LIMITS: readonly { body: string; ref?: Ref }[] = [
  { body: "Quantum processors are still small, and every operation adds errors." },
  { body: "Loading large engineering data into a quantum computer can cost more time than the calculation saves." },
  { body: "QAOA and VQE have no general proof that they beat the best classical methods." },
  { body: "NASA writes that it is too early to use quantum computing in its missions.", ref: { label: "NASA: What is quantum computing?", href: "https://www.nasa.gov/technology/computing/what-is-quantum-computing/" } },
  { body: "No quantum advantage has been shown for any use on this page, and CubeTwin has not run a quantum experiment yet." },
];

// ── 03 Research projects ──────────────────────────────────────────────────

export type Horizon = "Proposed" | "Proposed · long-term";

/** The rendered picture of a project ("Q01" → its file under assets/images/quantum). */
export const projectPicture = (id: string) => `/images/quantum/${id.toLowerCase()}.webp`;

export interface Project {
  /** What the picture above the card shows (assets/images/quantum, rendered by CubeTwin). */
  picture: string;
  id: string;
  title: string;
  horizon: Horizon;
  problem: string;
  approach: string;
  benefits: string;
  /** CubeTwin subsystems and models the study would reuse; hrefs are pages of this site. */
  subsystems: readonly { label: string; href?: string }[];
  methods: readonly string[];
  maturity: string;
  /** Expandable part. */
  investigate: readonly string[];
  compare: string;
  limits: string;
  /** A distinction the reader must not miss. */
  note?: { title: string; body: string };
  levels?: { title: string; rows: readonly { name: string; body: string; state: string }[] };
  refs?: readonly Ref[];
}

const ORBIT = { label: "Orbit and eclipse", href: "/docs/orbit-and-eclipse" };
const EPS = { label: "Electrical power system", href: "/docs/electrical-power-system" };
const BATTERY = { label: "Battery", href: "/docs/battery" };
const SOLAR = { label: "Solar array", href: "/docs/solar-array" };
const ADCS = { label: "Attitude control", href: "/docs/attitude-control" };
const COMMS = { label: "Avionics and communications", href: "/docs/avionics-and-communications" };
const THERMAL = { label: "Thermal control", href: "/docs/thermal-control" };
const ENGINE = { label: "Simulation engine", href: "/docs/simulation-engine" };

export const PROJECTS: readonly Project[] = [
  {
    id: "Q01", picture: "CT-REF-3U above the Earth with sunlight on its solar cells", title: "Quantum-Assisted Satellite Power & Energy Digital Twin", horizon: "Proposed",
    problem: "A CubeSat must decide when its payload, radio and heaters may run. Sunlight comes and goes, and the battery has to survive every eclipse.",
    approach: "Write the energy plan as a small set of yes-or-no choices with limits (a QUBO). Solve it with classical methods first, then with QAOA on a simulator. Run every plan through the existing CubeTwin battery and power models.",
    benefits: "Plans that use more of the available sunlight and stay inside the battery limits, and a fair answer to whether a quantum method helps at all.",
    subsystems: [{ label: "Battery Digital Twin", href: "/subsystems/battery" }, EPS, SOLAR, ORBIT],
    methods: ["QUBO", "QAOA", "Mixed-integer programming", "Simulated annealing", "OR-Tools", "Qiskit Aer"],
    maturity: "The battery and power models exist and are numerically verified. They are not validated against a flown spacecraft. The quantum part is a proposal.",
    investigate: ["Solar power generation", "Battery charging and discharging", "Eclipse survival", "Electrical Power System (EPS)", "Payload power allocation", "Energy-aware mission scheduling", "Battery state-of-charge limits"],
    compare: "Every method gets the same problem, the same limits and the same computing time. We compare solution quality, broken limits, run time and resources with exact and approximate classical solvers.",
    limits: "Only small plans, with tens of choices, fit on a simulator. Battery voltage and temperature must be simplified for the circuit and then checked with the full model.",
  },
  {
    id: "Q02", picture: "CT-REF-3U pointing its camera at the ground during an observation", title: "Quantum-Assisted Satellite Mission Planning", horizon: "Proposed",
    problem: "Observations, turns, downlinks and charging compete for the same minutes. The spacecraft cannot do everything.",
    approach: "Describe activities as choices with rules for time, power and pointing. Compare classical planners with quantum-assisted ones on the same small plans.",
    benefits: "Clear trade-offs between science, energy and data, in plans that can be explained and repeated.",
    subsystems: [ADCS, EPS, COMMS, ENGINE],
    methods: ["Constraint programming", "QUBO", "QAOA", "Quantum annealing"],
    maturity: "NASA has studied quantum and hybrid methods for planning and scheduling. CubeTwin has no quantum planner.",
    investigate: ["Scientific payload operations", "Mission activity scheduling", "Attitude manoeuvres", "Communication windows", "Mission resource allocation", "Competing mission objectives"],
    compare: "Each plan is run in the CubeTwin simulation. A plan counts only if it keeps all power, pointing and time limits.",
    limits: "Rules become penalty terms in the circuit. If they are weighted badly, the method returns plans that break the rules.",
    refs: [{ label: "NASA Planning & Scheduling Group", href: "https://www.nasa.gov/intelligent-systems-division/autonomous-systems-and-robotics/planning-and-scheduling-group/" }],
  },
  {
    id: "Q03", picture: "A ground antenna at dusk while a satellite passes above the horizon", title: "Quantum-Assisted Ground Station Scheduling", horizon: "Proposed",
    problem: "A satellite in low orbit sees a ground station for only minutes in each pass. Several satellites may want the same antenna.",
    approach: "Take the visibility windows from orbital mechanics, turn conflicts into a graph, and choose passes with a classical scheduler and with QAOA.",
    benefits: "More of the important data on the ground, with fewer conflicts between satellites.",
    subsystems: [ORBIT, COMMS],
    methods: ["Interval scheduling", "Maximum weighted independent set", "OR-Tools CP-SAT", "QAOA"],
    maturity: "The German Aerospace Center studies quantum methods for this task. In CubeTwin it is a proposal.",
    investigate: ["Satellite visibility windows", "Ground station availability", "Communication conflicts", "Data downlink prioritization", "Multi-satellite communication scheduling"],
    compare: "The classical schedule is the baseline. We compare delivered data value, missed passes and computing time.",
    limits: "Classical solvers already handle real schedules well. An improvement would have to be shown on large, realistic cases.",
    refs: [{ label: "DLR QMPC: Quantum Mission Planning Challenges", href: "https://qci.dlr.de/en/qmpc/" }],
  },
  {
    id: "Q04", picture: "A command on its way from the night side of the Earth to the spacecraft, through three checks", title: "Post-Quantum Satellite Cybersecurity", horizon: "Proposed",
    problem: "Cryptography protects commands, telemetry and software updates. A large future quantum computer could break the public-key methods in wide use today.",
    approach: "Measure the standard post-quantum algorithms on small processors of the kind a CubeSat carries: time, memory, energy and extra bytes on a slow radio link.",
    benefits: "Satellites that stay protected for a long mission, with a known cost in battery, memory and bandwidth.",
    subsystems: [COMMS, EPS, BATTERY],
    methods: ["ML-KEM (FIPS 203)", "ML-DSA (FIPS 204)", "SLH-DSA (FIPS 205)"],
    maturity: "The three NIST standards are final since August 2024. Nothing has been implemented or measured in CubeTwin.",
    investigate: ["Satellite command authentication", "Secure telemetry", "Cryptographic key establishment", "Firmware updates", "Ground-to-space communication", "Embedded processor performance", "Battery and bandwidth overhead"],
    compare: "The same messages are protected with today's elliptic-curve methods and with the new standards, on the same processor and link.",
    limits: "The new signatures are larger: 2,420 bytes for ML-DSA-44 and 7,856 bytes for SLH-DSA-128s, against 64 bytes for Ed25519. On a slow link this matters.",
    note: { title: "It runs on ordinary computers", body: "Post-quantum cryptography is mathematics for conventional computing hardware. It needs no quantum computer and no quantum link." },
    refs: [
      { label: "NIST FIPS 203: ML-KEM, key establishment", href: "https://csrc.nist.gov/pubs/fips/203/final" },
      { label: "NIST FIPS 204: ML-DSA, digital signatures", href: "https://csrc.nist.gov/pubs/fips/204/final" },
      { label: "NIST FIPS 205: SLH-DSA, hash-based signatures", href: "https://csrc.nist.gov/pubs/fips/205/final" },
    ],
  },
  {
    id: "Q05", picture: "A few satellites in two orbits around the Earth", title: "Quantum-Assisted Satellite Constellation Optimization", horizon: "Proposed",
    problem: "Many satellites must share targets, links and power while their geometry changes every minute.",
    approach: "Split the problem into smaller coverage and assignment tasks. Solve all of them classically and test a quantum-assisted method on the hardest ones.",
    benefits: "Better coverage from the same number of satellites, and a clear picture of which part of the problem is hard.",
    subsystems: [ORBIT, COMMS, EPS],
    methods: ["Set covering", "Assignment and network flow", "QUBO decomposition", "QAOA"],
    maturity: "An ESA study lists mission planning for mixed constellations as a possible use. CubeTwin models one spacecraft today.",
    investigate: ["Multi-satellite coordination", "Orbital coverage optimization", "Task allocation", "Inter-satellite communication scheduling", "Constellation resource management"],
    compare: "Coverage, revisit time and energy use are compared with a classical solution of the same constellation.",
    limits: "A multi-satellite model has to be built first. Splitting a problem into parts can also lose the best overall answer.",
    refs: [{ label: "ESA: Quantum Computing for Earth Observation study (PDF)", href: "https://eo4society.esa.int/wp-content/uploads/2024/01/QC4EO-study-Executive-Summary.pdf" }],
  },
  {
    id: "Q06", picture: "The two lithium-ion cells of CT-REF-3U on the battery board", title: "Quantum Battery Chemistry Research", horizon: "Proposed · long-term",
    problem: "Battery limits begin with electrons and atoms: how lithium moves, how electrolytes break down and how electrodes age.",
    approach: "Start with very small molecules. Calculate their lowest energy with VQE on a simulator and compare it with exact classical chemistry. Study battery materials later.",
    benefits: "A better understanding of battery materials, and over time better input data for battery models.",
    subsystems: [{ label: "Battery Digital Twin", href: "/subsystems/battery" }, BATTERY],
    methods: ["VQE", "Quantum phase estimation", "Density functional theory", "Coupled cluster", "PennyLane"],
    maturity: "Early research worldwide. The German Aerospace Center simulates battery materials on quantum computers. CubeTwin has no chemistry model.",
    investigate: ["Battery molecular structures", "Electrode materials", "Electrolyte chemistry", "Material properties", "Energy storage research"],
    compare: "For small molecules the exact classical answer is known. A quantum result is accepted only if it reaches that answer within a stated error.",
    limits: "Today's devices handle small molecules only. A real electrode needs many more reliable qubits than exist today.",
    levels: {
      title: "Three kinds of battery simulation",
      rows: [
        { name: "Battery pack", body: "Cells in a circuit: voltage, current, charge and temperature.", state: "In CubeTwin today, classical" },
        { name: "Electrochemical", body: "Ions and reactions inside one cell, for example with PyBaMM.", state: "Classical computer" },
        { name: "Molecular", body: "Electrons in molecules and crystals. Here quantum computers may help.", state: "Proposed research" },
      ],
    },
    refs: [{ label: "DLR BASIQ: battery materials simulation", href: "https://qci.dlr.de/en/basiq/" }, { label: "PyBaMM", href: "https://pybamm.org/" }],
  },
  {
    id: "Q07", picture: "Sunlight moving across the solar cells of CT-REF-3U", title: "Quantum Materials & Solar Cell Research", horizon: "Proposed · long-term",
    problem: "Solar cells lose power through heat and radiation in orbit. The causes lie in the electronic structure of the semiconductor.",
    approach: "Use established classical materials methods first. Then look for small parts of the problem, such as a single defect, where a quantum algorithm could add accuracy.",
    benefits: "A better view of why space solar cells age, and which materials are worth testing in a laboratory.",
    subsystems: [SOLAR, THERMAL],
    methods: ["Density functional theory", "Many-body methods", "VQE", "Excited-state algorithms"],
    maturity: "Early research. CubeTwin uses one fixed cell efficiency and has no material model.",
    investigate: ["Photovoltaic materials", "Semiconductor properties", "Solar cell efficiency", "Advanced spacecraft materials", "Radiation-resistant materials"],
    compare: "Results are compared with published laboratory data and with classical materials calculations.",
    limits: "No calculation replaces a radiation test. A material result would reach the spacecraft model only after laboratory confirmation.",
  },
  {
    id: "Q08", picture: "The orbit of CT-REF-3U around the Earth, from sunlight into shadow", title: "Quantum-Assisted Orbital & Trajectory Optimization", horizon: "Proposed",
    problem: "Changing an orbit costs fuel, and the fuel is fixed at launch. The order and the time of manoeuvres change the total.",
    approach: "Conventional orbital mechanics calculates every orbit and every fuel cost. A quantum-assisted method may only choose between options, such as the order of manoeuvres.",
    benefits: "More mission from the same fuel, and a clear separation between physics and search.",
    subsystems: [ORBIT, ADCS, EPS],
    methods: ["Lambert solvers", "Direct optimization", "Branch and bound", "QUBO", "QAOA"],
    maturity: "Proposed. CT-REF-3U has no thrusters, so the study needs a second reference mission.",
    investigate: ["Mission trajectory optimization", "Orbital transfer planning", "Manoeuvre scheduling", "Fuel consumption optimization", "Multiple mission constraints"],
    compare: "Every chosen sequence is recalculated with classical orbital mechanics. Total fuel and time are compared with a classical search.",
    limits: "Smooth, continuous trajectories suit classical methods well. Only the choice between separate options fits current quantum algorithms.",
    note: { title: "Orbital mechanics stays the authority", body: "No quantum result changes an orbit calculation. The conventional physics model decides if a trajectory is possible." },
  },
  {
    id: "Q09", picture: "CT-REF-3U above a ground station on the night side of the Earth", title: "Quantum Communication Satellite Digital Twin", horizon: "Proposed · long-term",
    problem: "A satellite can share a secret key by sending single photons to the ground. Most photons are lost, and clouds, daylight and pointing errors stop the link.",
    approach: "Build a classical simulation of the optical link: geometry, beam spread, atmosphere and detector noise. Estimate how much key one pass could deliver.",
    benefits: "A safe way to study when a quantum key link would work, before any hardware is bought.",
    subsystems: [ORBIT, ADCS, COMMS],
    methods: ["BB84 with decoy states", "Entanglement-based QKD", "Optical link budget", "Atmospheric turbulence models"],
    maturity: "Shown in orbit by other teams since 2017. CubeTwin has no optical link model.",
    investigate: ["Quantum Key Distribution (QKD)", "Satellite-to-ground optical communication", "Photon transmission", "Atmospheric attenuation", "Optical link budgets", "Quantum communication limitations"],
    compare: "The simulated link is compared with published results of real missions.",
    limits: "A CubeSat carries only a small telescope and must point it very precisely. The key protects data; it does not make the data link faster.",
    note: { title: "Communication, not computing", body: "Quantum communication sends quantum states to share a key. It performs no calculation and needs no quantum computer." },
    refs: [
      { label: "ESA: EAGLE-1", href: "https://resilience.esa.int/archives/partnership-projects/eagle-1" },
      { label: "Nature 2017: Satellite-to-ground quantum key distribution", href: "https://www.nature.com/articles/nature23655" },
    ],
  },
  {
    id: "Q10", picture: "The optics of the CT-REF-3U payload, cut open, with light passing to the sensor", title: "Quantum Sensor Digital Twin", horizon: "Proposed · long-term",
    problem: "Navigation, timing and gravity measurement need very stable sensors. Ordinary sensors drift with time and temperature.",
    approach: "Model sensor noise and drift with classical mathematics. Then study how a quantum sensor with published performance would change navigation and science.",
    benefits: "Clear requirements for future payloads: how good a sensor has to be before it changes the mission.",
    subsystems: [ADCS, ORBIT, THERMAL],
    methods: ["Allan deviation", "Kalman filter", "Atom interferometer phase model", "Sensor noise models"],
    maturity: "A long-term direction. Atomic clocks fly on navigation satellites today; other quantum sensors are mostly experiments.",
    investigate: ["Atomic clocks", "Quantum magnetometers", "Atom interferometers", "Precision navigation", "Gravity measurements", "Space-based scientific instruments"],
    compare: "The sensor model is compared with published laboratory and flight data.",
    limits: "Size, power and vibration decide if such a sensor fits a small satellite. CubeTwin cannot answer that without measured data.",
    refs: [{ label: "NASA Cold Atom Laboratory", href: "https://science.nasa.gov/mission/cold-atom-laboratory/" }],
  },
];

// ── 04 Architecture ───────────────────────────────────────────────────────

export interface Layer { n: number; title: string; items: readonly string[]; proposed?: boolean; out?: string }

export const LAYERS: readonly Layer[] = [
  { n: 1, title: "CubeTwin Engineering Platform", items: ["Satellite hardware", "Orbital mechanics", "Battery Digital Twin", "Electrical Power System", "Mission simulation", "Telemetry and engineering data"], out: "Data" },
  { n: 2, title: "Engineering Problem Formulation", items: ["Mission objectives", "Physical constraints", "Mathematical models", "Optimization variables"], out: "One problem, two ways to solve it" },
  { n: 3, title: "Classical Computing Engine", items: ["Python", "NumPy", "SciPy", "Google OR-Tools", "PyBaMM"], out: "Baseline answer" },
  { n: 4, title: "Quantum Computing Engine", items: ["Qiskit", "Qiskit Aer", "PennyLane", "Quantum circuit simulation", "QAOA", "VQE", "Optional future quantum processor"], proposed: true, out: "Candidate answer" },
  { n: 5, title: "Scientific Validation & Benchmarking", items: ["Solution accuracy", "Computational performance", "Constraint satisfaction", "Computational resource requirements", "Reproducibility", "Classical versus quantum comparison"], out: "Checked result" },
  { n: 6, title: "CubeTwin Digital Twin Visualization", items: ["Satellite operational behaviour", "Energy consumption", "Mission performance", "Scientific results"], out: "Decisions and better models" },
];

/** How every future result must be labelled. The counts are today's: nothing has been run. */
export const EVIDENCE: readonly { title: string; body: string }[] = [
  { title: "Simulated circuit", body: "A quantum circuit calculated on an ordinary computer. It shows the method, not the speed of a quantum computer." },
  { title: "Quantum hardware run", body: "A circuit executed on a real quantum processor, published with the processor, the date and the number of runs." },
  { title: "Validated engineering result", body: "An answer that passed the classical physics models and agrees with measured engineering data." },
];

// ── 05 First principles ───────────────────────────────────────────────────

export type StageFigure = "bit" | "wave" | "qubit" | "gate" | "circuit" | "algorithm" | "hybrid" | "satellite";
export const STAGES: readonly { title: string; figure: StageFigure; body: string }[] = [
  { title: "Classical Computing", figure: "bit", body: "Computers store information as bits. A bit is 0 or 1. All CubeTwin models run this way." },
  { title: "Quantum Physics", figure: "wave", body: "Electrons and photons behave like waves. Waves can add up, and they can cancel each other." },
  { title: "Qubits", figure: "qubit", body: "A qubit can be in a combination of 0 and 1. A measurement always gives one answer, 0 or 1." },
  { title: "Quantum Gates", figure: "gate", body: "A gate turns the state of a qubit in an exact way. The H gate turns 0 into an equal mix of 0 and 1." },
  { title: "Quantum Circuits", figure: "circuit", body: "Gates in a row form a circuit. A gate on two qubits can link them, so their measured answers belong together." },
  { title: "Quantum Algorithms", figure: "algorithm", body: "An algorithm lets wrong answers cancel, so good answers become more likely. It does not simply try everything at once." },
  { title: "Hybrid Computing", figure: "hybrid", body: "A classical computer prepares the problem, adjusts the circuit and checks the answer. The quantum part is one step in a loop." },
  { title: "Satellite Engineering Applications", figure: "satellite", body: "The answer becomes a plan for power, passes or manoeuvres. CubeTwin's physics models decide if the plan is safe." },
];

// ── 06 Technology stack ───────────────────────────────────────────────────

export const STACK: readonly { name: string; role: string; body: string; href: string; state: string }[] = [
  { name: "Qiskit", role: "Quantum circuits", body: "Builds quantum circuits and prepares them for a simulator or a processor.", href: "https://www.ibm.com/quantum/qiskit", state: "Proposed" },
  { name: "Qiskit Aer", role: "Quantum simulator", body: "Runs circuits on a normal computer, with or without realistic noise.", href: "https://github.com/Qiskit/qiskit-aer", state: "Proposed" },
  { name: "PennyLane", role: "Hybrid programs", body: "Connects quantum circuits with machine learning and quantum chemistry.", href: "https://pennylane.ai/", state: "Proposed" },
  { name: "Google Cirq", role: "Quantum circuits", body: "A second circuit library, useful to repeat an experiment independently.", href: "https://quantumai.google/cirq", state: "Proposed" },
  { name: "Google OR-Tools", role: "Classical optimization", body: "Solves scheduling and constraint problems. It gives the baseline that a quantum method must beat.", href: "https://developers.google.com/optimization", state: "Proposed" },
  { name: "PyBaMM", role: "Battery physics", body: "Simulates the inside of a battery cell on a classical computer.", href: "https://www.pybamm.org/", state: "Used in CubeTwin battery experiments" },
];

// ── 07 Research landscape ─────────────────────────────────────────────────

export const LANDSCAPE: readonly { name: string; place: string; body: string; links: readonly Ref[] }[] = [
  { name: "NASA Quantum Laboratory (QuAIL)", place: "USA", body: "Studies where quantum computing could serve future missions, including planning and scheduling. Its full name today is Quantum Application and Information Laboratory; it was founded as the Quantum Artificial Intelligence Laboratory.", links: [{ label: "QuAIL at NASA Ames", href: "https://www.nasa.gov/intelligent-systems-division/discovery-and-systems-health/nasa-quail/" }] },
  { name: "European Space Agency (ESA)", place: "Europe", body: "Explores quantum computing for Earth observation and develops EAGLE-1, a European satellite system for quantum key distribution.", links: [{ label: "Quantum computing for Earth observation", href: "https://www.esa.int/Applications/Observing_the_Earth/ESA_brings_quantum_computing_to_Earth_observation" }, { label: "EAGLE-1", href: "https://resilience.esa.int/archives/partnership-projects/eagle-1" }] },
  { name: "German Aerospace Center (DLR)", place: "Germany", body: "Runs the DLR Quantum Computing Initiative, with projects on mission planning and on battery materials.", links: [{ label: "DLR Quantum Computing Initiative", href: "https://qci.dlr.de/en/" }] },
  { name: "National Quantum Mission", place: "India", body: "A national programme of the Department of Science and Technology, with four hubs: computing, communication, sensing and metrology, and materials and devices.", links: [{ label: "Department of Science and Technology", href: "https://dst.gov.in/national-quantum-mission-nqm" }] },
  { name: "Indian Space Research Organisation (ISRO)", place: "India", body: "Demonstrated quantum key distribution through open air over 300 metres as a step towards satellite-based quantum communication.", links: [{ label: "Free-space QKD demonstration", href: "https://www.isro.gov.in/Quantum%20Key%20Distribution%20(QKD).html" }] },
  { name: "Indian Institute of Science (IISc)", place: "Bengaluru", body: "Home of the IISc Quantum Technology Initiative and host of the National Quantum Mission's computing hub.", links: [{ label: "IISc Quantum Technology Initiative", href: "https://iqti.iisc.ac.in/" }] },
  { name: "Raman Research Institute", place: "Bengaluru", body: "Its Quantum Information and Computing Lab works on secure quantum communication with satellites, together with ISRO.", links: [{ label: "QuIC Lab", href: "https://www.rri.res.in/quic/" }] },
  { name: "IIT Madras, IIT Bombay and IIT Delhi", place: "India", body: "Hosts of the mission's hubs for quantum communication (Madras), sensing and metrology (Bombay), and materials and devices (Delhi).", links: [{ label: "Government of India: the four hubs", href: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298218" }, { label: "Quantum research at IIT Madras", href: "https://ioe.iitm.ac.in/project/quantum-information-communication-and-computing/" }] },
];

// ── 08 Roadmap and 09 vision ──────────────────────────────────────────────

export const PHASES: readonly { title: string; items: readonly string[] }[] = [
  { title: "Foundations", items: ["Quantum computing fundamentals", "Research problem formulation", "Local quantum simulation", "Classical optimization benchmarks"] },
  { title: "Satellite Power & Energy", items: ["Battery Digital Twin integration", "Energy optimization", "Hybrid quantum-classical algorithms"] },
  { title: "Mission Intelligence", items: ["Mission planning", "Ground station scheduling", "Constellation optimization"] },
  { title: "Quantum-Safe Space Systems", items: ["Post-quantum cybersecurity", "Secure communication research"] },
  { title: "Advanced Quantum Research", items: ["Battery chemistry", "Solar cell materials", "Quantum communication", "Quantum sensing", "Optional real quantum processor experiments"] },
];

export const VISION: readonly string[] = ["Satellite Engineering", "Physics-Based Digital Twins", "Artificial Intelligence", "Quantum-Assisted Engineering", "Intelligent & Autonomous Space Systems"];

// ── Questions and answers ─────────────────────────────────────────────────
// Visible on the page and repeated as FAQPage data for search engines and AI assistants: each answer stands alone.

export const QUESTIONS: readonly { q: string; a: string }[] = [
  { q: "What is the CubeTwin Quantum Lab?", a: "The CubeTwin Quantum Lab is a proposed research initiative of Gamyaa. It studies where quantum computing could help satellite engineering, with ten projects on CubeSat energy, mission planning, ground stations, security, constellations, materials, trajectories, quantum communication and sensors. Every project starts with a classical baseline." },
  { q: "Who leads the research?", a: "Sudarshana Karkala, Co-Founder and CTO of Gamyaa Aero Systems Private Limited in Bengaluru, India, and the researcher behind CubeTwin. The research covers Satellite Digital Engineering, spacecraft Digital Twins and cybersecurity." },
  { q: "What is Satellite Digital Engineering?", a: "Satellite Digital Engineering designs, tests and operates a satellite through connected digital models before and after the hardware exists. CubeTwin applies it to a 3U CubeSat: orbit, sunlight, power, battery, heat and attitude are calculated together from the laws of physics." },
  { q: "Does CubeTwin use a quantum computer today?", a: "No. CubeTwin runs on ordinary computers, and no quantum experiment has been run. The first experiments would use a quantum simulator on an ordinary computer. No quantum advantage has been shown for any project on this page." },
  { q: "Would a quantum computer fly on the satellite?", a: "No. The quantum calculation would run on the ground. The spacecraft keeps a conventional flight computer and receives only a plan that classical physics models have checked." },
  { q: "How can a university or a company take part?", a: "Contact Sudarshana Karkala through the CubeTwin contact page or on WhatsApp. Research collaboration is welcome, for example on benchmarks and laboratory validation." },
];
