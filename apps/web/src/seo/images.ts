// Static images for search, social previews and the documentation pages. Every picture is a
// render or screenshot of CubeTwin itself (scripts/build-seo-images.mjs drives the real
// platform in Chromium); none is stock or AI-generated. Earth imagery in renders: NASA Blue
// Marble / Black Marble (public domain, THIRD_PARTY_NOTICES.md). Sizes are checked against the
// files by apps/web/src/seo/seo.test.ts.

export interface SeoImage {
  /** Public path (served from assets/). */
  path: string;
  width: number;
  height: number;
  type: "image/webp" | "image/png" | "image/jpeg";
  /** Alternative text: what the picture shows. */
  alt: string;
  /** Caption shown under the figure and used as schema.org caption. */
  caption: string;
}

const EARTH = "Earth imagery: NASA.";

export const IMAGES = {
  cover: {
    path: "/images/seo/cubetwin-cubesat-digital-twin.webp", width: 1600, height: 900, type: "image/webp",
    alt: "CubeTwin product cover: the CT-REF-3U 3U CubeSat, with body-mounted solar cells and deployed UHF antennas, rendered by the CubeTwin engine in orbit above Earth, beside the title CubeTwin, CubeSat Digital Twin.",
    caption: `CubeTwin — CubeSat Digital Twin. The CT-REF-3U reference spacecraft rendered by the CubeTwin engine. ${EARTH}`,
  },
  subsystems: {
    path: "/images/seo/cubetwin-satellite-subsystems.webp", width: 1600, height: 900, type: "image/webp",
    alt: "X-ray view of the CT-REF-3U CubeSat in CubeTwin showing the internal board stack, the two-cell battery and the harness, beside a list of its subsystems and components from the CubeTwin component registry.",
    caption: `Satellite subsystems of CT-REF-3U: structure, electrical power, avionics, attitude determination and control, communications, thermal control and payload, as listed in the CubeTwin component registry. ${EARTH}`,
  },
  exploded: {
    path: "/images/seo/cubetwin-exploded-view.webp", width: 1600, height: 900, type: "image/webp",
    alt: "Exploded view of the CT-REF-3U 3U CubeSat in CubeTwin: the four solar panels lifted away from the aluminium frame to reveal the board stack, the two-cell battery and the end-cap antenna board.",
    caption: `Exploded view of CT-REF-3U in the CubeTwin platform. Dimensions are engineering-informed educational values, not a manufacturer's drawing. ${EARTH}`,
  },
  platform: {
    path: "/images/seo/cubetwin-engineering-platform.webp", width: 1600, height: 900, type: "image/webp",
    alt: "The CubeTwin engineering platform: scenario, attitude and view controls on the left, the 3D CubeSat with live engine telemetry in the centre, and the run summary with the component list on the right.",
    caption: "The CubeTwin platform at /platform: every number on screen is computed by the CubeTwin engine (simulated data, not flight software).",
  },
  og: {
    path: "/images/seo/cubetwin-og-image.png", width: 1200, height: 630, type: "image/png",
    alt: "CubeTwin — CubeSat Digital Twin: the CT-REF-3U reference CubeSat rendered by the CubeTwin engine above Earth, with the line From First Principles to Digital Twins.",
    caption: `CubeTwin — CubeSat Digital Twin. From First Principles to Digital Twins. ${EARTH}`,
  },
  // Link previews of the pages people share (scripts/build-share-images.mjs).
  shareQuantum: {
    path: "/images/seo/cubetwin-share-quantum.jpg", width: 1200, height: 630, type: "image/jpeg",
    alt: "CubeTwin Quantum Lab: quantum computing for satellite engineering, by Sudarshana Karkala, Gamyaa Aero Systems. The CT-REF-3U CubeSat above Earth.",
    caption: `CubeTwin Quantum Lab. ${EARTH}`,
  },
  sharePresentation: {
    path: "/images/seo/cubetwin-share-presentation.jpg", width: 1200, height: 630, type: "image/jpeg",
    alt: "Satellite Digital Engineering, from first principles to orbit: a presentation in 49 slides by Sudarshana Karkala, Gamyaa Aero Systems. The CT-REF-3U CubeSat above Earth.",
    caption: `Satellite Digital Engineering, the presentation. ${EARTH}`,
  },
  shareConcept: {
    path: "/images/seo/cubetwin-share-concept-design.jpg", width: 1200, height: 630, type: "image/jpeg",
    alt: "Concept Design, from an idea on Earth to a mission in space: a film in 49 scenes by Sudarshana Karkala, Gamyaa Aero Systems. The CT-REF-3U CubeSat at orbital sunrise.",
    caption: `Concept Design, the film. ${EARTH}`,
  },
  shareKeynote: {
    path: "/images/seo/cubetwin-share-keynote.jpg", width: 1200, height: 630, type: "image/jpeg",
    alt: "Digital Twin Keynote on orbit, sunlight, eclipse and energy, by Sudarshana Karkala, Gamyaa Aero Systems. The CT-REF-3U CubeSat above Earth.",
    caption: `The CubeTwin Keynote. ${EARTH}`,
  },
  logo: {
    path: "/images/seo/cubetwin-logo.png", width: 512, height: 512, type: "image/png",
    alt: "CubeTwin logo: a 3U CubeSat glyph with blue solar faces and two antennas.",
    caption: "CubeTwin logo.",
  },
  heroPoster: {
    path: "/landing/hero-poster.webp", width: 1920, height: 1200, type: "image/webp",
    alt: "The CT-REF-3U reference CubeSat in orbit above Earth, lit by the Sun, rendered by the CubeTwin engine.",
    caption: `CT-REF-3U reference spacecraft, rendered by the CubeTwin engine. ${EARTH}`,
  },
  quantum: {
    path: "/images/seo/cubetwin-quantum-lab.webp", width: 1920, height: 1200, type: "image/webp",
    alt: "The CT-REF-3U reference CubeSat in orbit above Earth, lit by the Sun, rendered by the CubeTwin engine for the Quantum Lab page.",
    caption: `CT-REF-3U reference spacecraft, rendered by the CubeTwin engine. The quantum work is proposed and runs on the ground, not in the spacecraft. ${EARTH}`,
  },
  portrait: {
    path: "/landing/researcher/sudarshana-karkala.webp", width: 960, height: 1200, type: "image/webp",
    alt: "Portrait of Sudarshana Karkala",
    caption: "Sudarshana Karkala, researcher behind CubeTwin.",
  },
  faceNormals: {
    path: "/images/docs/cubetwin-solar-face-normals.webp", width: 1600, height: 900, type: "image/webp",
    alt: "CubeTwin platform with face normals and cos θ shown: arrows from each solar face of the CT-REF-3U CubeSat and the Sun vector, with the incidence cosine of each face.",
    caption: `Face normals and incidence cosines in the CubeTwin platform. Each long face produces power in proportion to cos θ between its normal and the Sun direction. ${EARTH}`,
  },
  thermal: {
    path: "/images/docs/cubetwin-thermal-one-node.webp", width: 1600, height: 900, type: "image/webp",
    alt: "CubeTwin platform in thermal view: the CT-REF-3U CubeSat tinted by the one-node L1 model's mean spacecraft temperature.",
    caption: `Thermal view (L1 one-node model): the whole spacecraft at one mean temperature. Not a component temperature or a finite-element result. ${EARTH}`,
  },
  orbit: {
    path: "/images/docs/cubetwin-orbit-eclipse.webp", width: 1600, height: 900, type: "image/webp",
    alt: "CubeTwin orbit view: Earth with the CT-REF-3U orbit track, the spacecraft position and the eclipse arc computed by the cylindrical-shadow model.",
    caption: `Orbit view of the 500 km reference orbit with sunlight and eclipse computed by the CubeTwin engine. ${EARTH}`,
  },
  experiment: {
    path: "/images/docs/cubetwin-eclipse-survival-experiment.webp", width: 1600, height: 900, type: "image/webp",
    alt: "The CubeTwin eclipse-survival experiment: the question Will the spacecraft survive its next eclipse, scenario, duration, attitude and battery controls, and the survival answers and energy metrics computed by the engine.",
    caption: "The eclipse-survival experiment at /experiment/eclipse-survival: scenarios, durations from one orbit to 14 days, and four survival questions answered by the engine (simulated data).",
  },
} as const satisfies Record<string, SeoImage>;

export type ImageKey = keyof typeof IMAGES;
