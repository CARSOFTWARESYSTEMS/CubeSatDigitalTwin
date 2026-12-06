// The reference register of documentation/11-REFERENCES.md (verified 4 December 2026), as data.
// "Verified": the bibliographic facts and the specific claim were seen in the source.
// "Partly verified": the source exists but one detail could not be seen; never used for a number.
// Links are only those recorded in the register.

export type RefStatus = "Verified" | "Partly verified";

export interface Reference {
  key: string;
  citation: string;
  /** What CubeTwin uses it for. */
  supports: string;
  status: RefStatus;
  url?: string;
  group: "standard" | "science";
}

export const REFERENCES: readonly Reference[] = [
  {
    key: "NASA-STD-7009B", group: "standard", status: "Verified",
    citation: "NASA Office of the Chief Engineer. Standard for Models and Simulations, NASA-STD-7009B, approved 5 March 2024.",
    supports: "Definitions of verification and validation; the structure of CubeTwin's model credibility cards. No compliance with the standard is claimed.",
    url: "https://standards.nasa.gov/sites/default/files/standards/NASA/B/1/NASA-STD-7009B-Final-3-5-2024.pdf",
  },
  {
    key: "CDS 14.1", group: "standard", status: "Verified",
    citation: "The CubeSat Program, Cal Poly San Luis Obispo. CubeSat Design Specification (1U–12U), Rev. 14.1, CP-CDS-R14.1, February 2022.",
    supports: "3U envelope (100 × 100 × 340.5 mm) and the 6.00 kg typical maximum 3U mass (Table 1, §2.2.10).",
    url: "https://www.nasa.gov/wp-content/uploads/2018/01/cubesatdesignspecificationrev14_12022-02-09.pdf",
  },
  {
    key: "SST-SoA", group: "standard", status: "Verified",
    citation: "NASA Ames Research Center. State-of-the-Art Small Spacecraft Technology, NTRS 20250000142, 2025 (online Power chapter, 2026).",
    supports: "Multi-junction space cells: nominal efficiency 30 %, high 34 %. CubeTwin's 0.28 cell efficiency is a conservative assumption below the nominal value.",
    url: "https://ntrs.nasa.gov/citations/20250000142",
  },
  {
    key: "WGS 84", group: "standard", status: "Partly verified",
    citation: "National Geospatial-Intelligence Agency. Department of Defense World Geodetic System 1984, NGA.STND.0036_1.0.0_WGS84, 2014.",
    supports: "a = 6378137.0 m and GM = 3.986004418 × 10¹⁴ m³/s², used in a spherical-Earth model.",
    url: "https://earth-info.nga.mil/GandG/wgs84/",
  },
  {
    key: "NASA-HDBK-7009", group: "standard", status: "Partly verified",
    citation: "NASA. Handbook for Models and Simulations: An Implementation Guide for NASA-STD-7009B, NASA-HDBK-7009 Rev. B.",
    supports: "Implementation guidance; not used for any number.",
    url: "https://standards.nasa.gov/standard/nasa/nasa-hdbk-7009",
  },
  {
    key: "NASA SE Handbook", group: "standard", status: "Partly verified",
    citation: "NASA. NASA Systems Engineering Handbook, NASA/SP-2016-6105 Rev 2.",
    supports: "Life-cycle vocabulary used in the Keynote.",
    url: "https://ntrs.nasa.gov/citations/20170001761",
  },
  {
    key: "KoppLean2011", group: "science", status: "Verified",
    citation: "Kopp, G., Lean, J. L. (2011). A new, lower value of total solar irradiance: Evidence and climate significance. Geophysical Research Letters 38, L01706.",
    supports: "Total solar irradiance 1360.8 ± 0.5 W/m² at the 2008 solar minimum, hence S = 1361 W/m².",
    url: "https://doi.org/10.1029/2010GL045777",
  },
  {
    key: "USNO-Sun", group: "science", status: "Verified",
    citation: "U.S. Naval Observatory, Astronomical Applications Department. Computing Approximate Solar Coordinates.",
    supports: "Sun-position formulae used verbatim in the Sun model; about 1 arcminute accuracy within two centuries of 2000.",
    url: "https://aa.usno.navy.mil/faq/sun_approx",
  },
  {
    key: "USNO-Seasons", group: "science", status: "Verified",
    citation: "U.S. Naval Observatory. Earth's Seasons and Apsides (2024 and 2027, UT).",
    supports: "Independent test instants for the Sun model: equinoxes and the June 2027 solstice.",
  },
  {
    key: "Rickman2023", group: "science", status: "Verified",
    citation: "Rickman, S. L. (2023). Introduction to On-Orbit Thermal Environments. NASA Engineering and Safety Center, Thermal and Fluids Analysis Workshop (TFAWS), College Park, MD.",
    supports: "Albedo 0.3 and planetary infrared 236 W/m²; the β-angle definition; umbral eclipse entry for low circular orbits.",
  },
  {
    key: "Kritzinger2018", group: "science", status: "Verified",
    citation: "Kritzinger, W., Karner, M., Traar, G., Henjes, J., Sihn, W. (2018). Digital Twin in manufacturing: A categorical literature review and classification. IFAC-PapersOnLine 51(11), 1016–1022.",
    supports: "Digital model, digital shadow and digital twin distinguished by the level of data integration.",
    url: "https://doi.org/10.1016/j.ifacol.2018.08.474",
  },
  {
    key: "NASEM2024", group: "science", status: "Verified",
    citation: "National Academies of Sciences, Engineering, and Medicine (2024). Foundational Research Gaps and Future Directions for Digital Twins. The National Academies Press.",
    supports: "Definition of a digital twin and the role of verification, validation and uncertainty quantification (VVUQ).",
    url: "https://doi.org/10.17226/26894",
  },
];

export const referenceByKey = (key: string) => REFERENCES.find((r) => r.key === key || r.key.replace(/\s/g, "") === key.replace(/\s/g, ""));
