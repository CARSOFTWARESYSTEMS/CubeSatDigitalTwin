"use client";
// Presenter notes and scientific details of a scene, from manifest.ts, notes.ts and references.ts.
import { Tex } from "../ui/primitives";
import { CAPABILITY, chapterOf, sceneOf, spokenOf } from "./manifest";
import { NOTES } from "./notes";
import { REFERENCES, type Reference } from "./references";

const List = ({ title, items }: { title: string; items?: readonly string[] | undefined }) => (items?.length ? <><h3>{title}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></> : null);
function Status({ n }: { n: number }) { const [name, text] = CAPABILITY[sceneOf(n).basis]; return <p className="cd-status"><b>{name}</b><span>{text}</span></p>; }

export function NotesPanel({ n }: { n: number }) {
  const s = sceneOf(n), x = NOTES[n], c = chapterOf(n), said = spokenOf(n);
  return (
    <>
      <h2>{s.name}</h2><p>{c.n > 0 && c.n < 16 ? `Chapter ${c.n}. ${c.title}` : c.title}</p>
      {x?.point && <p className="cd-say">{x.point}</p>}
      {said.length > 0 && <><h3>Narration</h3><p>{said.join(" ")}</p></>}
      <h3>On screen</h3><p>{s.what}</p>
      <Status n={n} />
      <List title="If they ask" items={x?.ask} />
    </>
  );
}
export function DetailsPanel({ n, onExplore }: { n: number; onExplore?: () => void }) {
  const s = sceneOf(n), x = NOTES[n], refs: Reference[] = (x?.refs ?? []).map((id) => REFERENCES[id]);
  return (
    <>
      <h2>{s.name}</h2>
      <Status n={n} />
      {x?.science?.map((p) => <p key={p}>{p}</p>)}
      {x?.maths?.map(([tex, why]) => <div key={tex}><Tex block>{tex}</Tex><p>{why}</p></div>)}
      <List title="Computed by CubeTwin" items={x?.computed} />
      <List title="Drawn for explanation" items={x?.drawn} />
      <List title="Limits" items={x?.limits} />
      {s.explore && onExplore && <div className="cd-actions"><button type="button" data-analytics-id="concept-design-button-20" data-analytics-event="feature_use" onClick={() => onExplore()}>Explore live: {s.explore[1]}</button></div>}
      {refs.length > 0 && <><h3>References</h3><ul>{refs.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>. {r.by}.</li>)}</ul></>}
    </>
  );
}
