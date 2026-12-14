import { CurriculumMap, Keynote, lessonHref, REFERENCE_LESSON_HREF, RESEARCH_HREF } from "@cubetwin/experience";
import { EARTH } from "./earth";
import { shareInfo } from "./share";
import { siteNav } from "./shell";

// Inside a downloaded lab package the app must not link to the package itself.
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
// A hosted public deployment (vercel.json sets VITE_CUBETWIN_HOSTED=1) does not offer the lab ZIP:
// the package is local and unreleased, so the Keynote's closing offers the reference study and the experiment instead.
const HOSTED = import.meta.env.VITE_CUBETWIN_HOSTED === "1";
export const PACKAGE_HREF = IN_PACKAGE || HOSTED ? undefined : "/downloads/cubetwin-lab-01-orientation-energy.zip";

export { EARTH };

export default function KeynotePage() {
  return (
    <Keynote
      earth={EARTH}
      siteNav={siteNav("/keynote", { compact: true })}
      share={shareInfo("/keynote", window.location.hostname)}
      links={{
        tutorial: RESEARCH_HREF,
        lesson: REFERENCE_LESSON_HREF,
        experiment: "/experiment/eclipse-survival",
        localPackage: PACKAGE_HREF,
        // The documentation pages are not part of the lab package.
        docs: IN_PACKAGE ? undefined : "/docs",
        exit: "/",
      }}
    />
  );
}

export function TutorialPage() {
  return <CurriculumMap hrefFor={(slug) => lessonHref({ slug })} />;
}
