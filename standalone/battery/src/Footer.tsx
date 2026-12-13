// The package's footer on every page. The copyright line appears only once the copyright holder is confirmed
// (package.json cubetwin.licence.copyrightVerified).
import { COPYRIGHT_LINE, LICENCE, LICENCE_IN_FORCE, LICENCE_PATH } from "./package-info";

export default function Footer() {
  return (
    <footer className="pkg-foot">
      {LICENCE.copyrightVerified && <p>{COPYRIGHT_LINE}</p>}
      <p className="pkg-foot-use">
        <span>For Educational Use Only</span><span className="pkg-foot-dot"> · </span><span>Commercial Use Prohibited</span>
        <span className="pkg-foot-lic"><span className="pkg-foot-dot"> · </span><a href={LICENCE_PATH}>Licence</a>{!LICENCE_IN_FORCE && " (draft, pending approval)"}</span>
      </p>
    </footer>
  );
}
