"use client";
// Shared parts of every battery-guide lesson: depth gating, the lesson-pattern steps, equations with their symbols,
// real source excerpts, evidence labels and citations. They hold no physics: numbers come from the labs, which call
// the engine.
import { createContext, useContext, useState, type ReactNode } from "react";
import { Code, Tex } from "../ui/primitives";
import { FitEq } from "../learn/kit";
import excerpts from "../generated/battery-excerpts.json";
import type { Evidence, LessonInfo } from "./curriculum";
import { guideReference } from "./references";
import { LEVELS, type Level } from "./progress";

export interface GuideContext { level: Level; lesson: LessonInfo; packs: number | null; inPackage: boolean }
const Ctx = createContext<GuideContext | null>(null);
export const GuideProvider = Ctx.Provider;
export function useGuide(): GuideContext {
  const c = useContext(Ctx);
  if (!c) throw new Error("useGuide() outside a battery-guide lesson");
  return c;
}
const rank = (l: Level) => LEVELS.indexOf(l);

/** Content from a depth level upwards. */
export function Show({ min, children }: { min: Level; children: ReactNode }) {
  return rank(useGuide().level) >= rank(min) ? <>{children}</> : null;
}
/** Content at exactly one depth level. */
export function Only({ level, children }: { level: Level; children: ReactNode }) {
  return useGuide().level === level ? <>{children}</> : null;
}

/** The steps of the lesson pattern a lesson body renders (the shell adds "What are we learning", "Why it matters" and
 *  "Continue"). */
export type StepKind = "hardware" | "principle" | "model" | "experiment" | "explain" | "code" | "evidence";
export const STEP_TITLE: Record<StepKind, string> = {
  hardware: "Explore the hardware", principle: "The physical principle", model: "The mathematical model", experiment: "Experiment: change the inputs, read the results",
  explain: "Why the results changed", code: "The implementation", evidence: "Assumptions, limitations and evidence",
};

/**
 * One step of the lesson. `min` hides it below a depth; a Concept reader sees `concept` instead of the step's body (the
 * plain-words version) and can still open the full step, so nothing is withheld.
 */
export function Step({ kind, title, min, concept, children }: { kind: StepKind; title?: string; min?: Level; concept?: ReactNode; children: ReactNode }) {
  const { level } = useGuide();
  const hidden = min && rank(level) < rank(min);
  if (hidden && !concept) {
    return (
      <section data-analytics-section="battery-guide-parts-section-1" className="bg-step bg-step-folded" id={`step-${kind}`} data-step={kind}>
        <details className="bg-more">
          <summary data-analytics-id="battery-guide-parts-summary-1" data-analytics-event="feature_open">{title ?? STEP_TITLE[kind]} <span className="bg-more-hint">shown from the {min === "research" ? "Research" : "Engineering"} level · open anyway</span></summary>
          <div className="bg-step-body">{children}</div>
        </details>
      </section>
    );
  }
  return (
    <section data-analytics-section="battery-guide-parts-section-2" className="bg-step" id={`step-${kind}`} data-step={kind} aria-labelledby={`step-${kind}-title`}>
      <h2 className="bg-step-title" id={`step-${kind}-title`}>{title ?? STEP_TITLE[kind]}</h2>
      {hidden ? (
        <div className="bg-step-body">
          {concept}
          <details className="bg-more"><summary data-analytics-id="battery-guide-parts-summary-2" data-analytics-event="feature_open">Show the {kind === "model" ? "equations" : "details"}</summary><div className="bg-step-body">{children}</div></details>
        </div>
      ) : <div className="bg-step-body">{children}</div>}
    </section>
  );
}

export function P({ children }: { children: ReactNode }) { return <p className="bg-p">{children}</p>; }

/** A display equation with the meaning of every symbol (symbol, meaning, unit). */
export function Eq({ tex, symbols, note }: { tex: string; symbols?: [string, ReactNode, string][]; note?: ReactNode }) {
  return (
    <div className="bg-eq">
      <FitEq tex={tex} />
      {symbols && symbols.length > 0 && (
        <dl className="bg-sym">
          {symbols.map(([s, m, u]) => <div key={s}><dt><Tex>{s}</Tex></dt><dd>{m}</dd><dd className="ct-mono bg-unit">{u}</dd></div>)}
        </dl>
      )}
      {note && <p className="bg-eq-note">{note}</p>}
    </div>
  );
}

/** Inline mathematics. */
export const M = ({ children }: { children: string }) => <Tex>{children}</Tex>;

type ExcerptKey = keyof typeof excerpts;
/** The real source of an engine function (generated from "#region excerpt:<key>" by scripts/build-excerpts.mjs). */
export function Excerpt({ k, caption }: { k: ExcerptKey; caption?: ReactNode }) {
  const e = excerpts[k].ts;
  return (
    <div className="bg-excerpt">
      {caption && <p className="bg-excerpt-cap">{caption}</p>}
      <Code code={e.code} path={e.path} firstLine={e.firstLine} lang="TypeScript" />
    </div>
  );
}

/** A file of the implementation, by path (and optionally a symbol), for the reader to open in the repository or package. */
export function SrcRef({ path, symbol, children }: { path: string; symbol?: string; children?: ReactNode }) {
  return <span className="bg-src"><code className="ct-mono">{path}</code>{symbol && <> · <code className="ct-mono">{symbol}</code></>}{children && <> · {children}</>}</span>;
}

const EVIDENCE_NOTE: Record<Evidence, string> = {
  "SIMULATED": "Computed by the CubeTwin engine for the current inputs; not measured.",
  "CONCEPTUAL MODEL": "An explanatory picture or diagram; not a simulation and not to scale where stated.",
  "REFERENCE-CELL MODEL": "PyBaMM with a published reference cell's parameters, not the CT-REF-3U battery.",
  "PHYSICAL BATTERY NOT CONNECTED": "No physical battery, sensor or telemetry link is connected to this twin.",
  "NUMERICALLY VERIFIED": "The implementation is checked against conservation laws, closed forms or independent solvers by automated tests.",
  "SYNTHETIC": "Engine output passed through a stated noise model to exercise a method; not a measurement.",
  "EDUCATIONAL CALCULATION": "A simple formula for learning, identified as such and compared with the engine where possible.",
  "REPRESENTATIVE PARAMETERS": "Parameters are stated assumptions or typical values, not fitted to the reference battery.",
  "FUTURE CONTRACT": "A proposed interface for later work; no hardware implements it.",
  "REGISTRY GEOMETRY": "Geometry and parts from the CT-REF-3U hardware registry (a fictional reference design; generic package outlines).",
};
const EVIDENCE_TONE: Partial<Record<Evidence, string>> = { "SIMULATED": "data", "NUMERICALLY VERIFIED": "nominal", "PHYSICAL BATTERY NOT CONNECTED": "", "SYNTHETIC": "warning", "REFERENCE-CELL MODEL": "warning", "FUTURE CONTRACT": "warning" };

export function EvidenceTags({ items, explain }: { items: readonly Evidence[]; explain?: boolean }) {
  if (explain) {
    return (
      <dl className="bg-evidence">
        {items.map((e) => <div key={e}><dt><span className={`ct-chip ${EVIDENCE_TONE[e] ?? ""}`}><i />{e}</span></dt><dd>{EVIDENCE_NOTE[e]}</dd></div>)}
      </dl>
    );
  }
  return <div className="bg-tags">{items.map((e) => <span key={e} className={`ct-chip ${EVIDENCE_TONE[e] ?? ""}`} title={EVIDENCE_NOTE[e]}><i />{e}</span>)}</div>;
}

/** An inline citation of a guide reference. */
export function Cite({ k }: { k: string }) {
  const r = guideReference(k);
  if (!r) return <span className="bg-cite">[{k}]</span>;
  return <a className="bg-cite" href={`#ref-${k.replace(/\s/g, "")}`} title={r.citation}>[{k}]</a>;
}

/** A short engineering callout (assumption, limitation, insight or an honest statement). */
export function Callout({ kind, title, children }: { kind: "assumption" | "limitation" | "insight" | "honest" | "warning"; title?: string; children: ReactNode }) {
  const label = title ?? { assumption: "Assumption", limitation: "Where the model stops", insight: "Key idea", honest: "What this is not", warning: "Safety" }[kind];
  return <aside className={`ct-note ${kind} bg-callout`}><p className="ct-note-title">{label}</p><div>{children}</div></aside>;
}

/** A list of assumptions and limitations, numbered, for the evidence step. */
export function Limits({ items }: { items: ReactNode[] }) {
  return <ul className="bg-limits">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/** A compact reveal ("Explain this result") used inside labs. */
export function Reveal({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-reveal">
      <button data-analytics-id="battery-guide-parts-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Hide" : label}</button>
      {open && <div className="bg-reveal-body">{children}</div>}
    </div>
  );
}
