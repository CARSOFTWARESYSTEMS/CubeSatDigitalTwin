// The curriculum map as its own light page: it imports only the curriculum, not the Keynote.
// Published as static HTML (no JavaScript needed). The breadcrumb is the only addition to the
// experience package's CurriculumMap, which is shared with AutonomousEV and stays unchanged.
import CurriculumMap from "../../../packages/experience/src/lesson/CurriculumMap";
import { routeMeta } from "./seo/routes";

export default function TutorialPage() {
  return (
    <>
      <nav className="tutorial-crumbs" aria-label="Breadcrumb">
        <ol><li><a href="/">Home</a></li><li><span aria-current="page">{routeMeta("/tutorial")!.label}</span></li></ol>
      </nav>
      <CurriculumMap hrefFor={(slug) => `/lesson/${slug}`} />
    </>
  );
}
