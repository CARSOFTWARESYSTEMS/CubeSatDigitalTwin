"use client";
// The frame every guide experiment shares: physical concept, inputs with units and limits, a Reset, an explicit Run
// with a stale indicator for the expensive ones, computed outputs, and the model's provenance and limitations.
import { useId, type ReactNode } from "react";
import { LineChart, type Series } from "../../ui/primitives";
import type { Evidence } from "../curriculum";
import { EvidenceTags } from "../parts";

export interface LabFrameProps {
  title: string;
  /** One or two sentences: the physical concept under test. */
  concept: ReactNode;
  evidence: readonly Evidence[];
  /** Which model computes the outputs (id and a phrase), shown in the footer. */
  model: ReactNode;
  inputs?: ReactNode;
  children: ReactNode;
  onReset?: () => void;
  /** Explicit run for expensive experiments: the label, whether results are stale, and the handler. */
  run?: { onRun: () => void; stale: boolean; busy?: boolean; label?: string; disabled?: boolean };
  limits?: ReactNode;
  className?: string;
}

export function LabFrame({ title, concept, evidence, model, inputs, children, onReset, run, limits, className }: LabFrameProps) {
  const id = useId();
  return (
    <section data-analytics-section="battery-guide-kit-section-1" className={`bg-lab${className ? ` ${className}` : ""}`} aria-labelledby={`${id}-t`}>
      <header className="bg-lab-head">
        <div className="bg-lab-head-main">
          <p className="bg-lab-kicker">Interactive experiment</p>
          <h3 className="bg-lab-title" id={`${id}-t`}>{title}</h3>
          <p className="bg-lab-concept">{concept}</p>
        </div>
        <EvidenceTags items={evidence} />
      </header>
      {inputs && (
        <div className="bg-lab-inputs" role="group" aria-label={`${title}: inputs`}>
          {inputs}
          {(onReset || run) && (
            <div className="bg-lab-actions">
              {run && <button data-analytics-id="battery-guide-kit-button-1" data-analytics-event="feature_use" type="button" className="ct-btn primary small" onClick={run.onRun} disabled={run.busy || run.disabled}>{run.busy ? "Running…" : run.stale ? `${run.label ?? "Run"} · inputs changed` : run.label ?? "Run"}</button>}
              {onReset && <button data-analytics-id="battery-guide-kit-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={onReset}>Reset to defaults</button>}
            </div>
          )}
        </div>
      )}
      {run?.stale && <p className="bg-stale" role="status">The results below are for the previous inputs. Press {run.label ?? "Run"} to update them.</p>}
      <div className="bg-lab-out">{children}</div>
      <footer className="bg-lab-foot">
        <p><b>Model</b> · {model}</p>
        {limits && <div className="bg-lab-limits"><b>Limits</b> · {limits}</div>}
      </footer>
    </section>
  );
}

/** A number input with its unit and limits; values outside the limits are clamped and the limits stated. */
export function Num({ label, unit, value, onChange, min, max, step = 1, hint, wide }: {
  label: string; unit?: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; hint?: string; wide?: boolean;
}) {
  const id = useId();
  return (
    <label className={`bg-num${wide ? " wide" : ""}`} htmlFor={id}>
      <span className="bg-num-label">{label}{unit && <small> ({unit})</small>}</span>
      <input data-analytics-id="battery-guide-kit-input-1" data-analytics-event="parameter_change" id={id} type="number" inputMode="decimal" value={Number.isFinite(value) ? value : ""} min={min} max={max} step={step}
        onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }} />
      <span className="bg-num-hint">{hint ?? `${min} to ${max}${unit ? ` ${unit}` : ""}`}</span>
    </label>
  );
}

/** A range slider with its value, unit and limits. */
export function Range({ label, unit, value, onChange, min, max, step, format }: { label: string; unit?: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; format?: (v: number) => string }) {
  const fill = `${((value - min) / (max - min || 1)) * 100}%`;
  return (
    <label className="ct-field bg-range">
      <span className="ct-field-head">{label}<output>{format ? format(value) : value}{unit ? ` ${unit}` : ""}</output></span>
      <input data-analytics-id="battery-guide-kit-input-2" data-analytics-event="parameter_change" className="ct-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ ["--ct-fill" as string]: fill }} />
      <span className="bg-num-hint">{min} to {max}{unit ? ` ${unit}` : ""}</span>
    </label>
  );
}

/** A segmented choice (radio group). */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="bg-seg-wrap">
      <span className="bg-num-label">{label}</span>
      <div className="ct-seg bg-seg" role="radiogroup" aria-label={label}>
        {options.map(([k, l]) => <button data-analytics-id="battery-guide-kit-button-3" data-analytics-event="feature_use" key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}>{l}</button>)}
      </div>
    </div>
  );
}

/** A switch with a visible state word. */
export function Toggle({ label, on, onChange, words = ["off", "on"] }: { label: string; on: boolean; onChange: (v: boolean) => void; words?: [string, string] }) {
  return (
    <button data-analytics-id="battery-guide-kit-button-4" data-analytics-event="feature_use" type="button" className={`bg-toggle${on ? " on" : ""}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="bg-toggle-k">{label}</span><span className="bg-toggle-v">{on ? words[1] : words[0]}</span>
    </button>
  );
}

/** A computed value with unit and an optional note; `tone` adds a scientific colour, always with the word. */
export function Out({ label, value, unit, d = 3, note, tone, text }: { label: string; value?: number; unit?: string; d?: number; note?: ReactNode; tone?: "fault" | "warning" | "nominal" | "charge" | "discharge" | "data" | "solar"; text?: string }) {
  return (
    <div className="bg-out" data-tone={tone}>
      <span className="bg-out-label">{label}</span>
      <span className="bg-out-value ct-mono">{text ?? (value !== undefined && Number.isFinite(value) ? value.toFixed(d) : "—")}{unit && !text && <small> {unit}</small>}</span>
      {note && <span className="bg-out-note">{note}</span>}
    </div>
  );
}
export const Outs = ({ children }: { children: ReactNode }) => <div className="bg-outs">{children}</div>;

/** A chart that follows its container; `summary` is the text alternative read by assistive technology. */
export function Plot({ title, summary, ...p }: { title: string; summary: string; series: Series[]; xLabel: string; yLabel: string; yUnit?: string; xUnit?: string; yMin?: number; yMax?: number; xMin?: number; xMax?: number; height?: number; cursor?: number; thresholds?: { y: number; label: string; color: string }[]; bands?: { from: number; to: number }[]; yDigits?: number }) {
  return (
    <figure className="bg-plot">
      <figcaption className="bg-plot-cap">{title}</figcaption>
      <LineChart title={title} fluid height={p.height ?? 220} table {...p} />
      <p className="ct-sr">{summary}</p>
    </figure>
  );
}

/** Thins a long series to at most n points (keeps first and last). */
export function thin<T>(xs: readonly T[], n = 600): T[] {
  if (xs.length <= n) return [...xs];
  const k = Math.ceil(xs.length / n);
  const out = xs.filter((_, i) => i % k === 0);
  if (out[out.length - 1] !== xs[xs.length - 1]) out.push(xs[xs.length - 1]!);
  return out;
}

export const fmt = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "—");

/** Saves text as a file (a dataset or a parameter file); nothing leaves the browser. */
export function saveText(name: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV with "# key: value" provenance lines (read back by parseTimeSeriesCsv); one implementation, in synthetic.ts. */
export { provenanceCsv } from "../synthetic";
