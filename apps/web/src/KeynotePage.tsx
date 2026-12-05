import { CurriculumMap, Keynote, OrientationLesson } from "@cubetwin/experience";
import { EARTH } from "./earth";

// Inside a downloaded lab package the app must not link to the package itself.
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
const PACKAGE_HREF = IN_PACKAGE ? undefined : "/downloads/cubetwin-lab-01-orientation-energy.zip";

export { EARTH };

export default function KeynotePage() {
  return (
    <Keynote
      earth={EARTH}
      links={{
        tutorial: "/tutorial",
        localPackage: PACKAGE_HREF,
        exit: "/",
      }}
    />
  );
}

export function LessonPage() {
  return <OrientationLesson earth={EARTH} packageHref={PACKAGE_HREF} tutorialHref="/tutorial" />;
}

export function TutorialPage() {
  return <CurriculumMap hrefFor={(slug) => `/lesson/${slug}`} />;
}
