// What each animated slide shows, where its motion comes from, and what is only an illustration. Shown in the presenter
// notes and the scientific-details panel; `what` is also the screen-reader description, the narration and the still's alt text.
import type { SceneId } from "../../../three/src/cinema/scenes";

export type Basis = "computed" | "computed, time-compressed" | "mixed" | "illustrative";
export interface SceneNote {
  what: string;
  basis: Basis;
  /** Quantities the engine computes for this scene. */
  computed: readonly string[];
  /** Drawn for explanation; not a result. */
  illustrative: readonly string[];
  /** What to say while it plays. */
  say: string;
}

const ORBIT = ["Mission time runs faster than real time", "The position of the continents: the L1 orbit model does not rotate the Earth"];
const FLOW = "The moving light along a conductor shows its direction, not the speed of a current or a signal";

export const SCENE_NOTES: Record<SceneId, SceneNote> = {
  reveal: {
    what: "CT-REF-3U, a three-unit CubeSat, comes out of the Earth's shadow. The Sun rises over the limb and lights the spacecraft above the Arabian Sea and India.",
    basis: "computed, time-compressed",
    computed: ["Circular orbit at 500 km", "Sun direction and the moment of orbital sunrise", "Sun-pointing attitude", "Earth's true size and distance"],
    illustrative: [...ORBIT, "The star field is not a catalogue", "Atmospheric colour is a single-scattering picture, not radiometry"],
    say: "This is the one spacecraft we will follow for the whole talk. Everything you see it do is driven by the same engineering model.",
  },
  "form-factors": {
    what: "Four standard CubeSat sizes stand side by side at the same scale: 1U, 3U, 6U and 12U. Three step back, and CT-REF-3U opens to show its structure, its power wiring, its boards and the data on its stack bus.",
    basis: "illustrative",
    computed: ["Dimensions and positions of the CT-REF-3U parts, from the Hardware Explorer's registry"],
    illustrative: ["The 1U, 6U and 12U are simple outlines at the standard sizes, not designs", FLOW],
    say: "The size is a standard; what goes inside is the engineering. Structure, power, electronics and software share one small volume.",
  },
  mission: {
    what: "An area on the ground, the orbit that reaches it, and then the spacecraft that the task needs: the payload first, then each subsystem in the order in which the need for it arises.",
    basis: "mixed",
    computed: ["Orbit and ground coverage at 10° elevation", "Positions and connections of the parts, from the registry"],
    illustrative: ["The area served is an example, not a customer's requirement", "The other orbits are candidates for a trade study, not results", "The parts fly together to explain their purpose; they are not assembled in orbit"],
    say: "Nothing is on board because it is usual. Each part is there because the mission asks for it.",
  },
  orbit: {
    what: "The camera leaves the spacecraft until its whole orbit is in view. The track is bright in sunlight and dim in the Earth's shadow. Arrows show the directions of the Sun, the Earth and the velocity.",
    basis: "computed, time-compressed",
    computed: ["Position and velocity over one orbit", "Sunlight and eclipse along the track", "Earth-pointing attitude"],
    illustrative: [...ORBIT, "The spacecraft is drawn far larger than life once the whole orbit is in view"],
    say: "One orbit takes about an hour and a half. The eclipse in it sets the size of the battery, the temperatures and the operating plan.",
  },
  exploded: {
    what: "CT-REF-3U turns, opens as a cutaway and then separates into its parts: screws, solar panels, frames, end plates and the stack of boards, each on its own axis.",
    basis: "mixed",
    computed: ["Every part, its size and its position, from the registry", "The order in which the parts separate"],
    illustrative: ["Distances in the exploded view are chosen for the eye", FLOW],
    say: "Every part here has a name, an interface and a place. Remove one and something else stops working.",
  },
  structure: {
    what: "The load path first: rails, frames, rods and screws. Then a vibration mode, drawn far larger than life. Then the temperature of each face through sunlight, eclipse and the next sunrise.",
    basis: "mixed",
    computed: ["Face temperatures from the eight-node thermal network over the mission", "Sunlight and eclipse of the orbit"],
    illustrative: ["The vibration is a representative shape; its amplitude and frequency are not results", "Colours show temperature on the scale of the platform's Temperature view", ...ORBIT],
    say: "The structure carries the launch loads for minutes and the temperature swings for years. Both start from the same parts.",
  },
  power: {
    what: "One orbit of the energy budget. In sunlight the panel that faces the Sun supplies the loads and charges the battery. In eclipse the battery carries the loads alone. After sunrise it charges again.",
    basis: "computed, time-compressed",
    computed: ["Solar power, load and battery power over the orbit", "The panel that faces the Sun in this attitude", "Entry into and exit from eclipse"],
    illustrative: ["Brightness follows the power in each branch; it is not a measurement", FLOW, ...ORBIT],
    say: "Watch the direction of the current change at the edge of the shadow. The whole budget is in that moment.",
  },
  battery: {
    what: "The stack opens around the battery pack: two 18650 cells in series with their link, fuse, protection and current shunt. The pack discharges in eclipse and charges in sunlight. Four packs then stand side by side on a virtual bench.",
    basis: "computed, time-compressed",
    computed: ["State of charge and current over one orbit, from the pack's circuit and BMS model", "Positions of the parts and the path of the current, from the reference circuit"],
    illustrative: ["The glowing level inside a cell shows its state of charge; nothing like it is visible in a real cell", "The four packs show experiments on a virtual bench; the reference spacecraft has one pack", FLOW],
    say: "The pack is small enough to hold in one hand, and it decides whether the spacecraft lives through the night. Our results are simulations; no hardware has been tested.",
  },
  attitude: {
    what: "After release the spacecraft tumbles. Magnetorquers damp the motion, then reaction wheels turn a long face to the Sun and the payload end to the Earth. Two traces follow the ends of the spacecraft.",
    basis: "computed, time-compressed",
    computed: ["Detumbling with the B-dot controller from tip-off rates of 4, −6 and 8 °/s", "Reaction-wheel slews to the Sun and to the Earth", "Gravity-gradient and residual-dipole torques"],
    illustrative: ["The spin is drawn at five times the rate of the model while mission time runs much faster", "Wheel speed is proportional to the stored momentum, not to scale", "The traces are drawn for the eye", ...ORBIT],
    say: "First remove the motion, then point. The magnetorquers are slow and need no propellant; the wheels are fast and fill up.",
  },
  communication: {
    what: "The antenna opens and data travels from the computer to the radio and out. At a ground station at dusk, the antennas follow a moving star. From above, the whole pass is visible with the link in both directions.",
    basis: "mixed",
    computed: ["Pass geometry, with the part of the track above 10° elevation", "The direction in which the station's antennas point", "Dusk at the station while the spacecraft is still in sunlight"],
    illustrative: ["The station and its place are representative", "Arcs show a radio wave passing; their spacing and speed are for the eye", "The spacecraft is drawn far larger than life above the station", ...ORBIT],
    say: "A pass lasts minutes. Everything the mission produced has to fit through it.",
  },
  computer: {
    what: "The computer board at work. Its lines light up as tasks run. A task waits for a lock and misses its deadline, and the supervisor resets the processor. With priority inheritance the same tasks then run on time.",
    basis: "mixed",
    computed: ["The schedule of tasks, the missed deadline and the reset, from the fixed-priority scheduler model", "The same task set with priority inheritance"],
    illustrative: ["Time runs about four times slower than the schedule", "Light on the processor shows how busy it is", FLOW],
    say: "This fault is a classic, known from Mars Pathfinder. The processor was fast enough; the order of the work was wrong.",
  },
  payload: {
    what: "Three examples of what a CubeSat may carry: an imager, a radio receiver and a propulsion module. Then the reference payload goes into CT-REF-3U, and one measurement travels from the sensor through the computer and the radio to the antenna.",
    basis: "illustrative",
    computed: ["The path of the data: every board, connector and cable is in the registry"],
    illustrative: ["The imager, the receiver and the propulsion module are representative and are not part of CT-REF-3U", "The rays in the imager are drawn to its focus", FLOW],
    say: "The payload is the reason for the mission. One measurement crosses the whole spacecraft before anyone on the ground can use it.",
  },
  cubetwin: {
    what: "CubeTwin in three steps: CT-REF-3U with its subsystems and their connections; the same spacecraft as a set of models that run through one orbit; and the tools around it, each with its status.",
    basis: "mixed",
    computed: ["Every part, position and connection, from the registry", "The orbit clock: sunlight and eclipse of one orbit of the reference mission", "Solar power, load and battery charge at the moment the clock shows"],
    illustrative: ["One orbit passes in 6.4 seconds", FLOW, "The blue look marks the models; it is not a measured picture"],
    say: "This is the spacecraft that CubeTwin models. It is an integrated simulation of a reference design. It is not connected to a spacecraft in orbit, and no model in it is validated against hardware yet.",
  },
  assembly: {
    what: "CT-REF-3U goes together in an order that its mechanics allow: the lower plate and the rods, each board with its spacers, the antenna end, the harness, the frames, and last the solar panels and their screws.",
    basis: "illustrative",
    computed: ["Every part and its final position, from the registry"],
    illustrative: ["The order suits this reference design; a project follows its own procedure", "Parts move by themselves and much faster than in an integration room", "The turntable and the bench are generic. Cleanliness, torque and grounding are not shown in full"],
    say: "The order of assembly is a design decision. If a screw cannot be reached, the drawing was wrong.",
  },
  testing: {
    what: "A verification campaign in five places: the bench with a functional test and an injected fault, the shaker, the thermal-vacuum chamber, the anechoic chamber, and the case for delivery.",
    basis: "illustrative",
    computed: ["The spacecraft and its parts, from the registry", "The voltage and current on the supply: the pack model's voltage, and the largest load of the reference mission at that voltage"],
    illustrative: ["The equipment is generic", "Motion, levels and temperatures are examples. No such test has been run on this design", "The vibration is drawn many times larger and far slower than it is"],
    say: "This is what the tests look like, not a record of tests that we have run. Each one asks whether the design survives a place it has not been to.",
  },
  lifecycle: {
    what: "A mission from release to re-entry: the spacecraft leaves its deployer, opens its antenna, stops its tumble, makes power, talks to the ground and works with its payload. At the end it becomes a meteor, and the Sun rises.",
    basis: "mixed",
    computed: ["Orbit, Sun direction and eclipse"],
    illustrative: ["Separation, tumble and re-entry are drawn for explanation", "Years pass between the chapters of this scene", "The deployer is generic", ...ORBIT],
    say: "A responsible mission plans its end before its launch. Re-entry is part of the design.",
  },
};
