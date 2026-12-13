// The licence and its companion documents inside the app, offline: the files are part of the build (Vite ?raw
// imports of the package's own LICENSE, DISCLAIMER.md, THIRD_PARTY_NOTICES.md, COPYRIGHT.md and TRADEMARKS.md).
import { useEffect, type ReactNode } from "react";
import DocText from "@repo/packages/experience/src/battery-twin/DocText";
import LICENSE_TEXT from "../LICENSE?raw";
import DISCLAIMER from "../DISCLAIMER.md?raw";
import NOTICES from "../THIRD_PARTY_NOTICES.md?raw";
import COPYRIGHT from "../COPYRIGHT.md?raw";
import TRADEMARKS from "../TRADEMARKS.md?raw";
import { LICENCE, LICENCE_IN_FORCE, LICENCE_PATH } from "./package-info";
import "./about.css";

const DOCS = [
  { key: "licence", label: "Licence", file: "LICENSE", text: LICENSE_TEXT.split("\n").slice(2).join("\n") },
  { key: "disclaimer", label: "Engineering disclaimer", file: "DISCLAIMER.md", text: DISCLAIMER },
  { key: "notices", label: "Third-party notices", file: "THIRD_PARTY_NOTICES.md", text: NOTICES },
  { key: "copyright", label: "Copyright", file: "COPYRIGHT.md", text: COPYRIGHT },
  { key: "trademarks", label: "Trademarks", file: "TRADEMARKS.md", text: TRADEMARKS },
] as const;

export default function Licence({ nav }: { nav?: ReactNode }) {
  const want = new URLSearchParams(window.location.search).get("doc");
  const doc = DOCS.find((d) => d.key === want) ?? DOCS[0];
  useEffect(() => { document.title = `${doc.label} · CubeTwin — Battery Digital Twin`; }, [doc]);
  return (
    <div className="ab-page">
      {nav}
      <main className="ab ab-doc-page" id="main">
        <header className="ab-head">
          <p className="ct-eyebrow">CubeTwin — Battery Digital Twin · Licence</p>
          <h1 className="ct-h2">{doc.key === "licence" ? LICENCE.name : doc.label}</h1>
          {doc.key === "licence" && <p className="ab-licence-tag">Version {LICENCE.version} · For Educational Use Only · Commercial Use Prohibited</p>}
          {!LICENCE_IN_FORCE && <p className="ab-status" role="note">Draft, pending the copyright holder's approval: not yet in force. See LICENSE-NOTICE.md in the package folder.</p>}
        </header>
        <nav className="ab-doc-nav" aria-label="Licence documents">
          {DOCS.map((d) => <a key={d.key} className={`ct-btn small${d.key === doc.key ? " primary" : ""}`} href={`${LICENCE_PATH}?doc=${d.key}`} aria-current={d.key === doc.key ? "page" : undefined}>{d.label}</a>)}
        </nav>
        <article className="ab-doc ct-glass" aria-label={doc.label}>
          <DocText text={doc.text} skipTitle />
          <p className="ct-small ab-doc-file">File in the package folder: <code className="ct-mono">{doc.file}</code></p>
        </article>
      </main>
    </div>
  );
}
