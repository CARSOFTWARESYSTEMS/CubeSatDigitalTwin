// The planned curriculum (master brief §11). Only lessons whose status is
// "available" are linked; every other lesson is labelled planned with its release.
export interface LessonEntry { n: number; title: string; status: "available" | "planned"; slug?: string; release?: string }
export interface Chapter { n: number; title: string; lessons: LessonEntry[] }

const P = (n: number, title: string, release = "R2–R6"): LessonEntry => ({ n, title, status: "planned", release });

export const CURRICULUM: Chapter[] = [
  { n: 1, title: "Digital Twin Science", lessons: [P(1, "What is a Digital Twin?"), P(2, "Digital model vs simulator vs emulator vs AI vs Digital Twin"), P(3, "Physics-based, model-based, data-driven and hybrid twins")] },
  { n: 2, title: "Spacecraft Systems Engineering", lessons: [P(4, "What is a satellite? Types, missions and architectures"), P(5, "Interactive CubeSat anatomy and subsystem interfaces"), P(6, "Mission requirements, system budgets and the engineering life cycle")] },
  { n: 3, title: "Building a Physical CubeSat", lessons: [P(7, "Structure, electrical hardware, components and bill of materials"), P(8, "Embedded firmware, sensors, drivers and interfaces"), P(9, "Flight software, ground software and integrated verification")] },
  { n: 4, title: "Orbital Mechanics", lessons: [P(10, "Gravity, Keplerian motion and orbital elements"), P(11, "Coordinate systems, reference frames and numerical propagation"), P(12, "Sunlight, eclipse geometry and perturbations")] },
  {
    n: 5, title: "Solar Energy Engineering", lessons: [
      P(13, "Solar radiation and photovoltaic physics"),
      { n: 14, title: "Why does spacecraft orientation determine energy autonomy? (incidence angle, face geometry, orbit averages)", status: "available", slug: "orientation-energy-autonomy" },
      P(15, "MPPT, conversion efficiency and solar array modelling"),
    ],
  },
  { n: 6, title: "Battery Engineering", lessons: [P(16, "Electrochemistry, capacity, energy and state of charge"), P(17, "Equivalent-circuit models, voltage response and state estimation"), P(18, "Temperature, ageing, state of health and uncertainty")] },
  { n: 7, title: "Electrical Power System", lessons: [P(19, "Generation, conversion, storage and distribution"), P(20, "Mission loads, operating modes and electrical budgets"), P(21, "Eclipse survival, load scheduling and fault propagation")] },
  { n: 8, title: "Thermal Engineering", lessons: [P(22, "Radiation, conduction, absorptivity and emissivity"), P(23, "Lumped thermal models and multi-node networks"), P(24, "Coupled electrical and thermal behaviour")] },
  { n: 9, title: "Attitude, Avionics and Communications", lessons: [P(25, "Attitude dynamics, quaternions, sensors and actuators"), P(26, "Onboard computer, scheduling and mission state machines"), P(27, "Communication links, antennas and ground-station visibility")] },
  { n: 10, title: "Data-driven Digital Twin", lessons: [P(28, "Telemetry acquisition, timestamps, data quality and provenance"), P(29, "Sensor noise, filtering, state estimation and parameter identification"), P(30, "Model calibration, synchronization and residual analysis")] },
  { n: 11, title: "Spacecraft Health and Intelligence", lessons: [P(31, "Failure modes and subsystem fault propagation"), P(32, "Fault detection, isolation and recovery"), P(33, "Physics-constrained AI, prognostics and uncertainty-aware prediction")] },
  { n: 12, title: "Scientific Verification and Research", lessons: [P(34, "Numerical verification, sensitivity and uncertainty analysis"), P(35, "Software-, processor- and hardware-in-the-loop and experimental validation"), P(36, "Reproducible research and independent Digital Twin development")] },
];

if (CURRICULUM.length !== 12 || CURRICULUM.flatMap((c) => c.lessons).length !== 36) throw new Error("The curriculum map must list 12 chapters and 36 lessons.");
