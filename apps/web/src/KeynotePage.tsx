import { CurriculumMap, Keynote, OrientationLesson } from "@cubetwin/experience";
import { EARTH } from "./earth";

// Inside a downloaded lab package the app must not link to the package itself.
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
// A hosted public deployment (vercel.json sets VITE_CUBETWIN_HOSTED=1) does not offer the lab ZIP:
// the package is local and unreleased, so the Keynote's closing offers the lesson and the experiment instead.
const HOSTED = import.meta.env.VITE_CUBETWIN_HOSTED === "1";
const PACKAGE_HREF = IN_PACKAGE || HOSTED ? undefined : "/downloads/cubetwin-lab-01-orientation-energy.zip";

export { EARTH };

export default function KeynotePage() {
  return (
    <Keynote
      earth={EARTH}
      links={{
        tutorial: "/tutorial",
        lesson: "/lesson/orientation-energy-autonomy",
        experiment: "/experiment/eclipse-survival",
        localPackage: PACKAGE_HREF,
        // The documentation pages are not part of the lab package.
        docs: IN_PACKAGE ? undefined : "/docs",
        exit: "/",
      }}
    />
  );
}

export function LessonPage() {
  return <OrientationLesson earth={EARTH} packageHref={PACKAGE_HREF} tutorialHref="/tutorial" experimentHref="/experiment/eclipse-survival" keynoteHref="/keynote" />;
}

export function TutorialPage() {
  return <CurriculumMap hrefFor={(slug) => `/lesson/${slug}`} />;
}
