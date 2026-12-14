import Presentation from "../../../packages/experience/src/presentation/Presentation";
import { shareInfo } from "./share";

// NASA imagery served by this site (scripts/build-presentation-earth.py; THIRD_PARTY_NOTICES.md).
const at = (name: string) => `/earth/presentation/${name}.webp`;
const EARTH = {
  high: { day: at("earth-day-viirs-4k"), night: at("earth-night-2k"), region: at("earth-region-viirs-4k"), regionNight: at("earth-region-night"), ground: (id: string) => at(`ground-${id}`) },
  low: { day: at("earth-day-viirs-2k"), night: at("earth-night-2k"), region: at("earth-region-viirs-2k"), regionNight: at("earth-region-night"), ground: (id: string) => at(`ground-${id}-half`) },
};

export default function PresentationPage() {
  return <Presentation earth={EARTH} stills="/presentation/stills" share={shareInfo("/presentation", window.location.hostname)} />;
}
