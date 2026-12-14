import { durationOf, FILM_S } from "../../../three/src/concept/cues";
/** Length of the film up to the live demo, as shown on the button. */
export const MINUTES = Math.round((FILM_S - durationOf(48) - durationOf(49)) / 60);
