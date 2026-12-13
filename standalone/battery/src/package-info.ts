// The package's licence, organisation and researcher, from package.json ("cubetwin"): one place, read by the About /
// Contact Us page, the Licence page and the footer (the release script reads the same fields).
import pkg from "../package.json";

export const VERSION = pkg.version;
export const LICENCE = pkg.cubetwin.licence;
export const ORGANISATION = pkg.cubetwin.organisation;
export const RESEARCHER = pkg.cubetwin.researcher;
/** The licence is in force only once the owner has approved it and the copyright holder is verified. */
export const LICENCE_IN_FORCE = LICENCE.status === "approved" && LICENCE.copyrightVerified;
export const LICENCE_PATH = "/licence";
export const COPYRIGHT_LINE = `© 2026 ${ORGANISATION.name}, ${ORGANISATION.location}.`;
