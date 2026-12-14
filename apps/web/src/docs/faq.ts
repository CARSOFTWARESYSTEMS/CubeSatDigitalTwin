// Questions and answers shown on /about and published as FAQPage JSON-LD from the same data,
// so the structured data always matches the visible text. Answers are plain text.
import type { FaqItem } from "../seo/schema";

export const FAQ: readonly FaqItem[] = [
  {
    q: "What is CubeTwin?",
    a: "CubeTwin (CubeSat Digital Twin) is an interactive spacecraft engineering and research platform. It lets you explore, model and simulate a 3U CubeSat, the fictional CT-REF-3U reference spacecraft, through a 3D model, a Keynote, a Research Framework of 36 Research Studies across 12 Research Modules and an engineering experiment, all driven by a physics-based simulation engine. Each study states whether it is available or planned, and what its results are verified against.",
  },
  {
    q: "Is CubeTwin a digital twin of a real satellite?",
    a: "No. CubeTwin is a Digital Twin research platform at internal maturity M2 (integrated simulation). No physical spacecraft is connected and the reference spacecraft is fictional. An operational, asset-specific digital twin needs data from an identified physical asset, synchronisation and validation for a stated purpose.",
  },
  {
    q: "Which CubeSat subsystems does CubeTwin model?",
    a: "The engine models the orbit, Sun direction and eclipse, kinematic attitude modes, the body-mounted solar array, the battery as an energy reservoir, the electrical power balance with operating modes and safe mode, and a one-node thermal balance. Structure, onboard computer, radio, antenna, ADCS hardware and payload are represented in the 3D model and component registry; their behaviour beyond power demand is planned.",
  },
  {
    q: "How accurate are CubeTwin's models?",
    a: "Every model is numerically verified: independent fixtures, convergence tests, energy closure within 1e-9 Wh per 24 hours and agreement between the TypeScript and Python implementations at relative 1e-9. No model is validated against flight or laboratory data, so results are for preliminary engineering studies, research on modelling methods and engineering education, not for flight decisions.",
  },
  {
    q: "Is CubeTwin flight software?",
    a: "No. CubeTwin is educational and research software with simulation-based engineering models. It is not flight-qualified software and all of its data are simulated.",
  },
  {
    q: "What do I need to use CubeTwin?",
    a: "A current web browser. The 3D views need WebGL; the Keynote, the Research Studies and the experiment fall back to schematics with engine values when WebGL is not available. Nothing needs to be installed. On this website the interactive pages (the platform, the hardware explorer, the battery twin, the Keynote, the Research Studies and the experiment) need a Google sign-in and a demo-access request on WhatsApp; the documentation and the research overview are open to everyone. Downloaded labs need no sign-in.",
  },
  {
    q: "Who is behind CubeTwin?",
    a: "CubeTwin is the research project of Sudarshana Karkala (EV.ENGINEER™; Satellite & Space Systems, Digital Twins, Cybersecurity), Co-Founder and CTO of Gamyaa Aero Systems Private Limited in Bengaluru, India. The researcher profile is at aerospace.ishavasyam.org.",
  },
  {
    q: "Who is Sudarshana Karkala?",
    a: "Sudarshana Karkala is a researcher in Satellite Digital Engineering, spacecraft digital twins and cybersecurity, and Co-Founder and CTO of Gamyaa Aero Systems Private Limited. The research on this site includes CubeTwin, the CubeTwin Quantum Lab, and the Satellite Digital Engineering presentation and film.",
  },
  {
    q: "What does the CubeTwin Quantum Lab study?",
    a: "Where quantum computing could help satellite engineering. Ten research projects are proposed, the first on satellite power and energy. Each one starts from a classical baseline. No quantum experiment has been run yet.",
  },
  {
    q: "Can I download CubeTwin's lab package?",
    a: "Not yet from the website. The first lab package (Lab 01, orientation and energy) is built and tested locally; its download is planned with the public release.",
  },
];
