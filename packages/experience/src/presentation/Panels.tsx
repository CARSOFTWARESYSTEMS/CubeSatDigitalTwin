"use client";
// Presenter notes and scientific details for the slide on screen, from notes.ts, scene-notes.ts, references.ts and the
// engine's own model registry. No text of its own.
import { MODEL_REGISTRY } from "@cubetwin/core";
import { Tex } from "../ui/primitives";
import { ARCHITECTURE, PILLARS, STATUS_TEXT } from "./architecture-data";
import { GENERAL_NOTES, NOTES } from "./notes";
import { referenceById } from "./references";
import { SCENE_NOTES } from "./scene-notes";
import { chapterOf, type Slide } from "./slides";

const List = ({ title, items }: { title: string; items: readonly string[] }) => (items.length ? <><h3>{title}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></> : null);

export function speakFor(s: Slide): string {
  const c = chapterOf(s), n = c && NOTES[c.id];
  if (s.kind === "visual") return SCENE_NOTES[s.scene].say;
  if (s.kind === "title") return n?.say.title ?? "";
  if (s.kind === "points") return n?.say.points ?? "";
  return GENERAL_NOTES[s.kind];
}

/** Whether there is anything to read for this slide; without it the two buttons are switched off. */
export const hasNotes = (s: Slide) => speakFor(s) !== "";
export const hasDetails = (s: Slide) => { const c = chapterOf(s); return s.kind === "visual" || !c || !!NOTES[c.id]; };

export function SceneBasis({ slide }: { slide: Slide }) {
  if (slide.kind !== "visual") return null;
  const v = SCENE_NOTES[slide.scene];
  return (
    <>
      <h3>On screen</h3>
      <p>{v.what}</p>
      <p className="ps-kind">This animation is {v.basis === "mixed" ? "partly computed and partly illustrative" : v.basis}.</p>
      <List title="Computed by the engine" items={v.computed} />
      <List title="Illustrative" items={v.illustrative} />
    </>
  );
}

/** Slide 38: every name on the picture with its status, and the six research pillars. */
function ArchitectureTable() {
  return (
    <>
      {ARCHITECTURE.map((l) => (
        <section key={l.title} data-analytics-section="presentation-section-4">
          <h3>{l.title}</h3>
          <p>{l.note}</p>
          <table><tbody>{l.nodes.map((n) => <tr key={n.label}><td>{n.label}</td><td>{STATUS_TEXT[n.status]}</td></tr>)}</tbody></table>
        </section>
      ))}
      <h3>Research pillars</h3>
      <table><tbody>{PILLARS.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
    </>
  );
}

export function NotesPanel({ slide }: { slide: Slide }) {
  const c = chapterOf(slide), n = c && NOTES[c.id];
  return (
    <>
      <h2>{c ? c.name : "Presenter notes"}</h2>
      <p className="ps-say">{speakFor(slide)}</p>
      <SceneBasis slide={slide} />
      {n && (
        <>
          <List title="Physics and principles" items={n.physics} />
          <List title="Hardware" items={n.hardware} />
          <List title="Interfaces" items={n.interfaces} />
          <List title="Design considerations" items={n.design} />
          <List title="In practice" items={n.practice} />
          <List title="Evidence" items={n.validation} />
          <List title="Limits" items={n.limitations} />
        </>
      )}
    </>
  );
}

export function DetailsPanel({ slide }: { slide: Slide }) {
  const c = chapterOf(slide), n = c && NOTES[c.id];
  const models = n ? MODEL_REGISTRY.filter((m) => n.models.includes(m.id)) : [];
  const refs = (n?.refs ?? []).map(referenceById).filter((r) => r !== null);
  return (
    <>
      <h2>Scientific details</h2>
      {c && <p>{c.name}</p>}
      <SceneBasis slide={slide} />
      {slide.kind === "visual" && slide.scene === "cubetwin" && <ArchitectureTable />}
      {!!n?.equations.length && <><h3>Equations</h3>{n.equations.map((e) => <div key={e.label}><p>{e.label}</p><Tex block>{e.tex}</Tex>{e.note && <p>{e.note}</p>}</div>)}</>}
      {models.map((m) => (
        <section key={m.id} data-analytics-section="presentation-section-1">
          <h3>Model in CubeTwin: {m.name}</h3>
          <p><b>Use.</b> {m.intendedUse}</p>
          <p><b>Limits.</b> {m.limitations.join("; ")}.</p>
          <p><b>Verification.</b> {m.verification} <b>Validation.</b> {m.validation}</p>
        </section>
      ))}
      {n && <List title="Limits" items={n.limitations} />}
      {!!refs.length && <><h3>References</h3><ul>{refs.map((r) => <li key={r.id}>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.cite}</a> : r.cite} <span>{r.status}</span></li>)}</ul></>}
      {!c && <p>{GENERAL_NOTES[slide.kind === "demo" ? "demo" : slide.kind === "thanks" ? "thanks" : "opening"]}</p>}
    </>
  );
}
