// The package's licence, names and notices agree with each other and with package.json (cubetwin), and the copyright
// line stays hidden until the copyright holder is verified. Runs in the CubeTwin repository and inside the package.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Footer from "./Footer";
import { ABOUT } from "./About";
import { COPYRIGHT_LINE, LICENCE, LICENCE_IN_FORCE, ORGANISATION, RESEARCHER, VERSION } from "./package-info";

const at = (p: string) => new URL(`../${p}`, import.meta.url);
/** Text files compare by content: a Windows checkout may have CRLF line ends. */
const read = (p: string) => readFileSync(at(p), "utf8").replace(/\r\n/g, "\n");
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));

describe("licence and names: one source, every document agrees", () => {
  it("package.json and its lock name the licence file and the same version", () => {
    expect(pkg.license).toBe("SEE LICENSE IN LICENSE");
    expect(LICENCE.file).toBe("LICENSE");
    expect(lock.version).toBe(VERSION);
    expect(lock.packages[""].version).toBe(VERSION);
    expect(lock.packages[""].license).toBe(pkg.license);
  });

  it("LICENSE opens with the licence's name and version and says it is not open source", () => {
    const [name, version] = read("LICENSE").split("\n");
    expect(name).toBe(LICENCE.name);
    expect(version).toBe(`Version ${LICENCE.version}`);
    expect(read("LICENSE")).toContain("It is not an open-source licence.");
    expect(read("LICENSE-NOTICE.md")).toContain(`${LICENCE.name}, version ${LICENCE.version}`);
  });

  it("a licence not yet approved is marked draft everywhere and blocks public distribution", () => {
    if (LICENCE_IN_FORCE) return;
    expect(LICENCE.publicDistribution).toBe(false);
    expect(read("LICENSE")).toContain("STATUS: DRAFT, NOT IN FORCE");
    expect(read("LICENSE-NOTICE.md")).toContain("**Status: draft, not in force. Public distribution is blocked**");
    expect(read("README.md")).toContain("**Status: draft, not in force**");
  });

  it("rights already granted are kept, not withdrawn", () => {
    const licence = read("LICENSE");
    expect(licence).toContain("licenses/REPOSITORY-LICENSE-MIT.txt");
    expect(licence).toContain("CERN-OHL-P-2.0");
    // In the package the repository's MIT licence is a file; in the repository the release script copies it there.
    const files = JSON.parse(read("package-files.json"));
    if (existsSync(at("packages/core/src"))) expect(read("licenses/REPOSITORY-LICENSE-MIT.txt")).toMatch(/^MIT License/);
    else expect(files.preserve.LICENSE).toBe("licenses/REPOSITORY-LICENSE-MIT.txt");
  });

  it("the organisation and the researcher are named the same in the app, the README and the citation", () => {
    expect(ORGANISATION).toMatchObject({ name: "Gamyaa Aero Systems Private Limited", location: "Bangalore, India", url: "https://www.gamyaa.in/" });
    expect(RESEARCHER).toMatchObject({ name: "Sudarshana Karkala", designation: "Co-Founder, CTO", organisation: ORGANISATION.name });
    expect(ABOUT.company.name).toBe(ORGANISATION.name);
    expect(ABOUT.researcher.designation).toBe(RESEARCHER.designation);
    expect(ABOUT.researcher.identity.url).toBe("https://ev.engineer/");
    expect(ABOUT.researcher.profile.url).toBe("https://aerospace.gamyaa.in/about/sudarshana-karkala");
    expect(ABOUT.project.url).toBe("https://cubetwin.gamyaa.in/hardware#battery");
    expect(ABOUT.contact.url).toBe("https://cubetwin.gamyaa.in/contact");
    expect(read("README.md")).toContain(`${ORGANISATION.name}, ${ORGANISATION.location}`);
    expect(read("README.md")).toContain(`${RESEARCHER.name}, ${RESEARCHER.designation}, ${ORGANISATION.name}`);
    const cff = read("CITATION.cff");
    expect(cff).toContain(`version: ${VERSION}\n`);
    expect(cff).toContain(`affiliation: "${ORGANISATION.name}, ${ORGANISATION.location}"`);
    expect(read("RELEASE-NOTES.md")).toContain(`## ${VERSION} `);
  });

  it("a confirmed copyright holder is the licensor and the copyright notice names it", () => {
    if (!LICENCE.copyrightVerified) return;
    const holder = `${ORGANISATION.name}, ${ORGANISATION.location}`;
    expect(read("LICENSE")).toContain(`Licensor: ${holder}`);
    expect(read("LICENSE")).toContain(`Copyright © 2026 ${holder}.`);
    expect(read("COPYRIGHT.md")).toContain(`**Copyright holder: ${holder}**`);
    expect(read("COPYRIGHT.md")).toContain(`Copyright © 2026 ${holder}.`);
    expect(read("LICENSE-NOTICE.md")).toContain(`**Copyright holder:** ${holder}`);
  });

  it("the footer shows the copyright line only once the copyright holder is verified", () => {
    const html = renderToStaticMarkup(createElement(Footer));
    expect(html.replace(/<[^>]+>/g, "")).toContain("For Educational Use Only · Commercial Use Prohibited · Licence");
    expect(html.includes(COPYRIGHT_LINE)).toBe(LICENCE.copyrightVerified);
    expect(COPYRIGHT_LINE).toBe("© 2026 Gamyaa Aero Systems Private Limited, Bangalore, India.");
  });

  it("the third-party notices list every package package-lock.json installs", () => {
    const notices = read("THIRD_PARTY_NOTICES.md");
    const missing = Object.entries(lock.packages as Record<string, { version?: string }>)
      .filter(([key]) => key.startsWith("node_modules/"))
      .map(([key, v]) => `| ${key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length)} | ${v.version} |`)
      .filter((row) => !notices.includes(row));
    expect(missing).toEqual([]);
  });
});
