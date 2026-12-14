// Public documents behind the scientific details. Titles, issues and addresses were checked on 14 December 2026. A document
// is named here because it helps the reader; it does not mean that its publisher knows or endorses this film.
export interface Reference { title: string; by: string; url: string }
export const REFERENCES = {
  seh: { title: "Systems Engineering Handbook, SP-2016-6105 Rev 2", by: "NASA", url: "https://www.nasa.gov/wp-content/uploads/2018/09/nasa_systems_engineering_handbook_0.pdf" },
  soa: { title: "State-of-the-Art Small Spacecraft Technology, May 2026", by: "NASA", url: "https://www.nasa.gov/wp-content/uploads/2026/05/soa-2026.pdf" },
  c101: { title: "CubeSat 101: Basic Concepts and Processes for First-Time CubeSat Developers", by: "NASA CubeSat Launch Initiative", url: "https://www.nasa.gov/wp-content/uploads/2017/03/nasa_csli_cubesat_101_508.pdf" },
  cds: { title: "CubeSat Design Specification, Rev 14.1", by: "The CubeSat Program, Cal Poly", url: "https://www.nasa.gov/wp-content/uploads/2018/01/cubesatdesignspecificationrev14_12022-02-09.pdf" },
  gravity: { title: "Basics of Space Flight, Chapter 3: Gravity and Mechanics", by: "NASA Science", url: "https://science.nasa.gov/learn/basics-of-space-flight/chapter3-1/" },
  orbits: { title: "Basics of Space Flight, Chapter 5: Planetary Orbits", by: "NASA Science", url: "https://science.nasa.gov/learn/basics-of-space-flight/chapter5-1/" },
  twin: { title: "Digital Twin: Definition and Value, December 2020", by: "AIAA and AIA", url: "https://www.aia-aerospace.org/publications/digital-twin-definition-value-an-aiaa-and-aia-position-paper/" },
  models: { title: "NASA-STD-7009B, Standard for Models and Simulations", by: "NASA", url: "https://standards.nasa.gov/sites/default/files/standards/NASA/B/1/NASA-STD-7009B-Final-3-5-2024.pdf" },
  gevs: { title: "GSFC-STD-7000B, General Environmental Verification Standard", by: "NASA Goddard Space Flight Center", url: "https://standards.nasa.gov/standard/GSFC/GSFC-STD-7000" },
  testing: { title: "ECSS-E-ST-10-03C Rev.1, Testing", by: "European Cooperation for Space Standardization", url: "https://ecss.nl/standard/ecss-e-st-10-03c-rev-1-testing-31-may-2022/" },
  adcs: { title: "Fundamentals of Spacecraft Attitude Determination and Control", by: "F. L. Markley and J. L. Crassidis, Springer", url: "https://www.springer.com/978-1-4939-0801-1" },
  battery: { title: "Analysis of a Modified Equivalent Circuit Model for Lithium-Ion Battery Modules in CubeSats", by: "J. J. Liu, Air Force Institute of Technology", url: "https://scholar.afit.edu/etd/436" },
  cfs: { title: "core Flight System", by: "NASA Goddard Space Flight Center", url: "https://cfs.gsfc.nasa.gov/" },
  packet: { title: "Space Packet Protocol, CCSDS 133.0-B-2", by: "CCSDS", url: "https://ccsds.org/Pubs/133x0b2e2.pdf" },
  sdls: { title: "Space Data Link Security Protocol, CCSDS 355.0-B-2", by: "CCSDS", url: "https://ccsds.org/Pubs/355x0b2.pdf" },
  nist: { title: "IR 8401, Satellite Ground Segment: Applying the Cybersecurity Framework to Satellite Command and Control", by: "NIST", url: "https://csrc.nist.gov/pubs/ir/8401/final" },
  cara: { title: "Spacecraft Conjunction Assessment and Collision Avoidance Best Practices Handbook, SP-20230002470 Rev 1", by: "NASA", url: "https://ntrs.nasa.gov/citations/20230002470" },
  debris: { title: "Space Environment Report", by: "ESA Space Debris Office", url: "https://www.sdo.esoc.esa.int/environment_report/Space_Environment_Report_latest.pdf" },
  drag: { title: "Satellite Drag", by: "NOAA Space Weather Prediction Center", url: "https://www.swpc.noaa.gov/impacts/satellite-drag" },
  flood: { title: "Effectiveness of Sentinel-1 and Sentinel-2 for flood detection assessment in Europe", by: "A. Tarpanelli, A. C. Mondini and S. Camici, Natural Hazards and Earth System Sciences 22 (2022)", url: "https://nhess.copernicus.org/articles/22/2473/2022/nhess-22-2473-2022.pdf" },
  inspace: { title: "Norms, Guidelines and Procedures for the Indian Space Policy 2023, NGP 2024", by: "IN-SPACe", url: "https://www.inspace.gov.in/sys_attachment.do?sys_id=5d532e37877102503b0f0d060cbb35cf" },
  itu: { title: "Small Satellites Support", by: "ITU Radiocommunication Bureau", url: "https://www.itu.int/en/ITU-R/space/support/smallsat/Pages/default.aspx" },
} as const satisfies Record<string, Reference>;
export type RefId = keyof typeof REFERENCES;
