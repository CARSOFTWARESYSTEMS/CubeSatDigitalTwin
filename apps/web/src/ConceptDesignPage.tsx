import ConceptDesign from "../../../packages/experience/src/concept/ConceptDesign";
import { shareInfo } from "./share";

// NASA imagery served by this site, shared with the Presentation (scripts/build-presentation-earth.py; THIRD_PARTY_NOTICES.md).
const at = (name: string) => `/earth/presentation/${name}.webp`;
const EARTH = {
  high: { day: at("earth-day-viirs-4k"), night: at("earth-night-2k"), region: at("earth-region-viirs-4k"), regionNight: at("earth-region-night"), ground: (id: string) => at(`ground-${id}`) },
  low: { day: at("earth-day-viirs-2k"), night: at("earth-night-2k"), region: at("earth-region-viirs-2k"), regionNight: at("earth-region-night"), ground: (id: string) => at(`ground-${id}-half`) },
};

export default function ConceptDesignPage() {
  return <ConceptDesign earth={EARTH} audio="/concept-design/audio" stills="/concept-design/stills" pictures="/concept-design/plates" share={shareInfo("/concept-design", window.location.hostname)} />;
}
