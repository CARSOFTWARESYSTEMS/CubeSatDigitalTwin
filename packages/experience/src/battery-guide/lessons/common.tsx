"use client";
// Pieces every lesson body shares: the lesson's own lab (from the curriculum), links into the twin's workspaces, and
// the standard evidence step.
import type { ReactNode } from "react";
import type { Evidence } from "../curriculum";
import { twinHref } from "../curriculum";
import { Lab } from "../labs";
import { EvidenceTags, Limits, Step, useGuide } from "../parts";

/** The lesson's main interactive experiment (lab and preset from the curriculum). */
export function TheLab() {
  const { lesson } = useGuide();
  return <Lab id={lesson.lab} preset={lesson.preset} />;
}

/** The lesson's experiment step. */
export function ExperimentStep({ children, after }: { children?: ReactNode; after?: ReactNode }) {
  return (
    <Step kind="experiment">
      {children}
      <TheLab />
      {after}
    </Step>
  );
}

/** Links into the Hardware and Operate workspaces of the twin, keeping the bench size. */
export function TwinLinks({ part, packs }: { part?: string; packs?: number }) {
  const g = useGuide();
  const n = packs ?? g.packs;
  return (
    <p className="bg-links">
      <a className="ct-btn small" href={twinHref("hardware", n, part)}>Open in the Hardware workspace</a>
      <a className="ct-btn small" href={twinHref("operate", n)}>Open the Operate workspace{n && n > 1 ? ` · ${n} packs` : ""}</a>
    </p>
  );
}

/** Step 10 of the pattern: what the results rest on, what they do not show, and the evidence labels. */
export function EvidenceStep({ items, extra, evidence }: { items: ReactNode[]; extra?: ReactNode; evidence?: readonly Evidence[] }) {
  const { lesson } = useGuide();
  return (
    <Step kind="evidence">
      <EvidenceTags items={evidence ?? lesson.evidence} explain />
      <Limits items={items} />
      {extra}
    </Step>
  );
}
