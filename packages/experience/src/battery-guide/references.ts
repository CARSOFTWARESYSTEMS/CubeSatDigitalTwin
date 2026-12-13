// References of the battery engineering guide. Entries already in CubeTwin's verified register (learn/references.ts,
// documentation/11-REFERENCES.md) are reused as they are; battery-specific entries were opened on 13 December 2026
// (DOI resolver and publisher or official page). "Verified": title, authors, journal, volume and first page seen.
// "Not verified": the publisher page could not be read; such an entry is never used to support a number.
import { REFERENCES, type Reference } from "../learn/references";

export interface GuideReference { key: string; citation: string; supports: string; status: "Verified" | "Partly verified" | "Not verified"; url?: string }

const OWN: readonly GuideReference[] = [
  {
    key: "Chen2020", status: "Verified",
    citation: "Chen, C.-H., Brosa Planella, F., O'Regan, K., Gastol, D., Widanage, W. D., Kendrick, E. (2020). Development of Experimental Techniques for Parameterization of Multi-scale Lithium-ion Battery Models. J. Electrochem. Soc. 167(8), 080534.",
    supports: "Electrode open-circuit potential fits (via PyBaMM's Chen2020 parameter set) behind the representative OCV–SOC table; the PyBaMM reference cell's parameters. Not data of the CT-REF-3U cell.",
    url: "https://doi.org/10.1149/1945-7111/ab9050",
  },
  {
    key: "Sulzer2021", status: "Verified",
    citation: "Sulzer, V., Marquis, S. G., Timms, R., Robinson, M., Chapman, S. J. (2021). Python Battery Mathematical Modelling (PyBaMM). Journal of Open Research Software 9(1), 14.",
    supports: "The PyBaMM framework used by the optional research service.",
    url: "https://doi.org/10.5334/jors.309",
  },
  {
    key: "Doyle1993", status: "Verified",
    citation: "Doyle, M., Fuller, T. F., Newman, J. (1993). Modeling of Galvanostatic Charge and Discharge of the Lithium/Polymer/Insertion Cell. J. Electrochem. Soc. 140(6), 1526.",
    supports: "The pseudo-two-dimensional (Doyle–Fuller–Newman) porous-electrode model.",
    url: "https://doi.org/10.1149/1.2221597",
  },
  {
    key: "Marquis2019", status: "Verified",
    citation: "Marquis, S. G., Sulzer, V., Timms, R., Please, C. P., Chapman, S. J. (2019). An Asymptotic Derivation of a Single Particle Model with Electrolyte. J. Electrochem. Soc. 166(15), A3693.",
    supports: "The single particle model with electrolyte (SPMe) as a reduction of the DFN model.",
    url: "https://doi.org/10.1149/2.0341915jes",
  },
  {
    key: "Bernardi1985", status: "Verified",
    citation: "Bernardi, D., Pawlikowski, E., Newman, J. (1985). A General Energy Balance for Battery Systems. J. Electrochem. Soc. 132(1), 5.",
    supports: "Irreversible (overpotential) and reversible (entropic) heat terms of a cell energy balance; only the irreversible part is computed here.",
    url: "https://doi.org/10.1149/1.2113792",
  },
  {
    key: "GEVS", status: "Verified",
    citation: "NASA Goddard Space Flight Center. General Environmental Verification Standard (GEVS) for GSFC Flight Programs and Projects, GSFC-STD-7000, Revision B, 28 April 2021.",
    supports: "An example of an environmental verification standard (vibration, thermal vacuum and other tests). Named for orientation only; no compliance is claimed.",
    url: "https://standards.nasa.gov/standard/GSFC/GSFC-STD-7000",
  },
  {
    key: "PyBaMM-docs", status: "Verified",
    citation: "PyBaMM documentation (docs.pybamm.org, stable version 26.12 when read on 13 December 2026).",
    supports: "Model options, parameter sets and solver documentation of PyBaMM. The research service pins PyBaMM 26.11.",
    url: "https://docs.pybamm.org/en/stable/",
  },
  {
    key: "Schmalstieg2014", status: "Not verified",
    citation: "Schmalstieg, J., Käbitz, S., Ecker, M., Sauer, D. U. (2014). A holistic aging model for Li(NiMnCo)O2 based 18650 lithium-ion batteries. J. Power Sources 257 (DOI 10.1016/j.jpowsour.2014.02.012).",
    supports: "Named in the ageing model's source as the origin of its functional form (calendar fade ∝ √t with Arrhenius and SOC stress, cycle fade ∝ throughput). The publisher page could not be read; no coefficient is taken from it.",
    url: "https://doi.org/10.1016/j.jpowsour.2014.02.012",
  },
];

// What the guide uses a register entry for, where that differs from the register's own note.
const GUIDE_USE: Record<string, string> = {
  "SST-SoA": "Its Power chapter (generation, energy storage, power management and distribution) as an overview of small-spacecraft electrical power subsystems; no number is taken from it here.",
};
const fromRegister = (r: Reference): GuideReference => ({ key: r.key, citation: r.citation, supports: GUIDE_USE[r.key] ? `${r.supports} In this guide: ${GUIDE_USE[r.key]}` : r.supports, status: r.status, url: r.url });

/** All references the guide can cite: its own battery entries and CubeTwin's verified register. */
export const GUIDE_REFERENCES: readonly GuideReference[] = [...OWN, ...REFERENCES.map(fromRegister)];
export const guideReference = (key: string) => GUIDE_REFERENCES.find((r) => r.key === key) ?? null;
