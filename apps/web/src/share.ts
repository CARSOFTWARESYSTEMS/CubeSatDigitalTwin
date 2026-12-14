// The address, the words and the preview picture of the pages people share (Keynote, Presentation, Concept Design).
// The page passes this to its player; inside a downloaded lab package there is no public page, so no Share button.
import { gateFor, signInSiteFor } from "./auth/access";
import { IMAGES } from "./seo/images";
import { routeMeta } from "./seo/routes";
import type { ShareInfo } from "../../../packages/experience/src/ui/share";

/** The address of the site for links that leave it. A local server or a preview deployment shares the public one. */
export const PUBLIC_ORIGIN = "https://cubetwin.ev.engineer";

const WORDS: Record<string, readonly [title: string, text: string]> = {
  "/keynote": ["CubeTwin Digital Twin Keynote", "Orbit, sunlight, eclipse and energy in ten interactive chapters, by Sudarshana Karkala."],
  "/presentation": ["Satellite Digital Engineering", "From first principles to orbit: 49 slides with animated 3D scenes, by Sudarshana Karkala."],
  "/concept-design": ["Concept Design: Satellite Digital Engineering", "From an idea on Earth to a mission in space: a 3D film in 49 scenes, by Sudarshana Karkala."],
};

export function shareInfo(path: string, host: string): ShareInfo | undefined {
  const words = WORDS[path], share = routeMeta(path)?.share;
  if (!words || import.meta.env?.VITE_CUBETWIN_PACKAGE === "1") return undefined;
  const site = signInSiteFor(host), origin = site ? `https://${site.host}` : PUBLIC_ORIGIN;
  return {
    url: `${origin}${path}`, title: words[0], text: words[1], picture: share && IMAGES[share].path,
    note: gateFor(site?.host ?? new URL(PUBLIC_ORIGIN).hostname, path) ? "People sign in on the site before they can open this page." : undefined,
  };
}
