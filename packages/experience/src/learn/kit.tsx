"use client";
// Reusable lesson parts (the "mathematical explanation renderer", "code example viewer",
// "experiment launcher" and value readouts of the learning engine). They hold no physics:
// every number they show is passed in from the engine by the lesson.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../design/icons";
import { Code, Tex, type Source } from "../ui/primitives";

/** A value with its unit and provenance; `m` exposes the unrounded value for browser tests. */
export function Readout({ label, value, unit, d = 2, src = "ENGINE", tone, m, note }: {
  label: ReactNode; value: number; unit?: string; d?: number; src?: Source; tone?: "solar" | "power" | "charge" | "discharge" | "data" | "eclipse" | "fault" | "warning" | "nominal"; m?: string; note?: ReactNode;
}) {
  return (
    <div className="ct-stat ct-readout" data-tone={tone}>
      <span className="ct-stat-label">{tone && <i aria-hidden="true" />}{label}</span>
      <span className="ct-stat-value" data-metric={m} data-value={m ? String(value) : undefined}>{Number.isFinite(value) ? value.toFixed(d) : "—"}{unit && <small>{unit}</small>}</span>
      <span className="ct-readout-src" title={src === "ENGINE" ? "Computed live by the CubeTwin engine for the current parameters" : src === "SPEC" ? "Reference-mission parameter (spec/parameters)" : src}>{src}{note ? <> · {note}</> : null}</span>
    </div>
  );
}

export interface DerivationStep { tex: string; say: ReactNode }

/** A display equation that fits its column. Too wide, it is set smaller (never below `min` (72 %) of its
 *  size, so it stays legible); still too wide, it scrolls, and a fading right edge says there is more
 *  until the reader reaches the end. The scroller is focusable only while it actually scrolls. */
export function FitEq({ tex, min = 0.72 }: { tex: string; min?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    let s = 1;
    const edge = () => {
      const scrolls = o.scrollWidth > o.clientWidth + 2;
      o.toggleAttribute("data-more", scrolls && o.scrollLeft + o.clientWidth < o.scrollWidth - 2);
      if (scrolls) { o.tabIndex = 0; o.setAttribute("aria-label", "Equation, scrolls sideways"); } else { o.removeAttribute("tabindex"); o.removeAttribute("aria-label"); }
    };
    const fit = () => {
      const natural = i.offsetWidth / s, cw = o.clientWidth;
      if (natural > 0 && cw > 0) {
        const next = Math.max(min, Math.min(1, Math.floor((cw / natural) * 1000) / 1000));
        if (Math.abs(next - s) > 0.002) { s = next; i.style.fontSize = s < 1 ? `${s}em` : ""; }
      }
      edge();
    };
    fit();
    o.addEventListener("scroll", edge, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    ro?.observe(o); ro?.observe(i);
    return () => { ro?.disconnect(); o.removeEventListener("scroll", edge); };
  }, [tex, min]);
  return <div ref={outer} className="ct-deriv-eq"><div ref={inner} className="ct-eq-fit"><Tex block>{tex}</Tex></div></div>;
}

/** Equations introduced one step at a time; every step says what it means. */
export function Derivation({ steps, label = "Derivation" }: { steps: DerivationStep[]; label?: string }) {
  const [shown, setShown] = useState(1);
  return (
    <div className="ct-deriv" aria-label={label}>
      <ol>
        {steps.slice(0, shown).map((s, i) => (
          <li key={i} className="ct-fade-in">
            <span className="ct-deriv-n">{i + 1}</span>
            <FitEq tex={s.tex} />
            <p>{s.say}</p>
          </li>
        ))}
      </ol>
      <div className="ct-row">
        {shown < steps.length
          ? <button data-analytics-id="kit-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setShown((n) => n + 1)}>Next step <span className="ct-micro">{shown}/{steps.length}</span></button>
          : <span className="ct-micro">All {steps.length} steps shown</span>}
        {shown < steps.length && <button data-analytics-id="kit-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setShown(steps.length)}>Show all</button>}
        {shown > 1 && <button data-analytics-id="kit-button-3" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setShown(1)}>Start again</button>}
      </div>
    </div>
  );
}

export interface Variable { sym: string; meaning: ReactNode; unit: string; value: ReactNode; source: ReactNode }

export function VarTable({ rows, caption }: { rows: Variable[]; caption: string }) {
  return (
    <div className="ct-table-wrap">
      <table className="ct-table ct-vars-table">
        <caption className="ct-sr">{caption}</caption>
        <thead><tr><th scope="col">Symbol</th><th scope="col">Meaning</th><th scope="col">Unit</th><th scope="col">Value</th><th scope="col">Source</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.sym}><td><Tex>{r.sym}</Tex></td><td>{r.meaning}</td><td className="ct-mono">{r.unit}</td><td className="num">{r.value}</td><td className="ct-small">{r.source}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface Excerpt { code: string; path: string; firstLine: number }

/** The real source of a model, TypeScript and Python, from generated/excerpts.json. */
export function CodeTabs({ ts, py, extra }: { ts: Excerpt; py?: Excerpt; extra?: { label: string; lang: string; excerpt: Excerpt }[] }) {
  const tabs = [{ label: "TypeScript", lang: "TypeScript", excerpt: ts }, ...(py ? [{ label: "Python", lang: "Python", excerpt: py }] : []), ...(extra ?? [])];
  const [i, setI] = useState(0);
  const t = tabs[i]!;
  return (
    <div className="ct-code">
      <div className="ct-seg" role="tablist" aria-label="Implementation language">
        {tabs.map((x, k) => <button data-analytics-id="kit-button-4" data-analytics-event="tab_select" key={x.label} type="button" role="tab" aria-selected={k === i} aria-checked={k === i} onClick={() => setI(k)}>{x.label}</button>)}
      </div>
      <div role="tabpanel"><Code code={t.excerpt.code} path={t.excerpt.path} firstLine={t.excerpt.firstLine} lang={t.lang} /></div>
    </div>
  );
}

/** Assumptions, limitations and honest statements, visually distinct from teaching text. */
export function Note({ kind, title, children }: { kind: "assumption" | "limitation" | "insight" | "honest" | "warning"; title?: string; children: ReactNode }) {
  const label = title ?? { assumption: "Assumption", limitation: "Where the model stops", insight: "Key idea", honest: "What this is not", warning: "Watch out" }[kind];
  const icon = kind === "insight" ? <Icon.Spark /> : kind === "warning" ? <Icon.Alert /> : <Icon.Info />;
  return (
    <aside className={`ct-note ${kind}`}>
      <p className="ct-note-title">{icon}{label}</p>
      <div>{children}</div>
    </aside>
  );
}

/** A launcher into another part of the platform (experiment, platform view, Keynote chapter). */
export function Launch({ href, title, children, kind = "experiment" }: { href: string; title: string; children: ReactNode; kind?: "experiment" | "platform" | "keynote" | "hardware" | "lesson" }) {
  const icon = { experiment: <Icon.Flask />, platform: <Icon.Spacecraft />, keynote: <Icon.Eye />, hardware: <Icon.Cube />, lesson: <Icon.Book /> }[kind];
  return (
    <a className="ct-launch" href={href}>
      <span className="ct-launch-icon">{icon}</span>
      <span><b>{title}</b><span>{children}</span></span>
      <Icon.ArrowUpRight />
    </a>
  );
}

/** A labelled slider bound to a number. */
export function Slider({ label, value, min, max, step, onChange, format, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string; hint?: string }) {
  const fill = `${((value - min) / (max - min || 1)) * 100}%`;
  return (
    <label className="ct-field">
      <span className="ct-field-head">{label}<output>{format ? format(value) : value}</output></span>
      <input data-analytics-id="kit-input-1" data-analytics-event="parameter_change" className="ct-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ ["--ct-fill" as string]: fill }} aria-describedby={hint ? undefined : undefined} />
      {hint && <span className="ct-small">{hint}</span>}
    </label>
  );
}

/** A small "reveal one idea at a time" list for the Understand stage. */
export function Ideas({ items }: { items: { key: string; title: string; body: ReactNode; visual?: ReactNode }[] }) {
  const [open, setOpen] = useState(items[0]?.key ?? "");
  return (
    <div className="ct-ideas">
      <div className="ct-ideas-list" role="tablist" aria-label="Ideas">
        {items.map((it, i) => (
          <button data-analytics-id="kit-button-5" data-analytics-event="tab_select" key={it.key} type="button" role="tab" aria-selected={open === it.key} onClick={() => setOpen(it.key)}>
            <span>{i + 1}</span>{it.title}
          </button>
        ))}
      </div>
      {items.filter((it) => it.key === open).map((it) => (
        <div key={it.key} className="ct-ideas-panel ct-fade-in" role="tabpanel">
          {it.visual && <div className="ct-ideas-visual">{it.visual}</div>}
          <div className="ct-body">{it.body}</div>
        </div>
      ))}
    </div>
  );
}
