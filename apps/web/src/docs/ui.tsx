// Building blocks of the documentation pages. Tables read the engine's own registries
// (components, models, parameters), so the pages describe exactly what the code implements.
import katex from "katex";
import type { ReactNode } from "react";
import { componentById, MODEL_REGISTRY, parameterAnnotation, type ComponentSpec } from "@cubetwin/core";
import { IMAGES, type ImageKey } from "../seo/images";
import { referenceByKey } from "./references";

/** LaTeX rendered with KaTeX (HTML for display, MathML for assistive technology and crawlers). */
export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = katex.renderToString(tex, { displayMode: block, throwOnError: false, output: "htmlAndMathml" });
  return block ? <div data-analytics-id="equation" data-analytics-view="equation_view" className="dx-eq" dangerouslySetInnerHTML={{ __html: html }} /> : <span className="dx-tex" dangerouslySetInnerHTML={{ __html: html }} />;
}

export type Capability = "implemented" | "experimental" | "planned";
const CAP_LABEL: Record<Capability, string> = { implemented: "Implemented", experimental: "Experimental", planned: "Planned" };

export const Badge = ({ kind }: { kind: Capability }) => <span className={`dx-badge ${kind}`}>{CAP_LABEL[kind]}</span>;

/** What exists in this release, what is a demonstration, and what is on the roadmap. */
export function StatusPanel({ implemented, experimental = [], planned = [] }: { implemented: ReactNode[]; experimental?: ReactNode[]; planned?: ReactNode[] }) {
  const col = (kind: Capability, items: ReactNode[]) => items.length ? (
    <div className="dx-status-col">
      <h3><Badge kind={kind} /></h3>
      <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  ) : null;
  return (
    <section data-analytics-section="ui-section-1" className="dx-status" aria-label="Capability status in CubeTwin R1">
      {col("implemented", implemented)}{col("experimental", experimental)}{col("planned", planned)}
    </section>
  );
}

/** Key facts as a definition list (short, quotable answers). */
export function Facts({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="dx-facts">
      {items.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

export function Figure({ image, priority = false }: { image: ImageKey; priority?: boolean }) {
  const im = IMAGES[image];
  return (
    <figure className="dx-figure">
      <img src={im.path} alt={im.alt} width={im.width} height={im.height} loading={priority ? "eager" : "lazy"} decoding="async" {...(priority ? { fetchPriority: "high" as const } : {})} />
      <figcaption>{im.caption}</figcaption>
    </figure>
  );
}

export function Table({ head, rows, caption, className }: { head: ReactNode[]; rows: ReactNode[][]; caption?: string; className?: string }) {
  return (
    <div className="dx-table-wrap">
      <table className={`dx-table${className ? ` ${className}` : ""}`}>
        {caption && <caption>{caption}</caption>}
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Symbols of a model: symbol, meaning, unit. */
export function Symbols({ rows }: { rows: [string, string, string][] }) {
  return <Table className="dx-symbols" head={["Symbol", "Meaning", "Unit"]} rows={rows.map(([s, m, u]) => [<Tex tex={s} />, m, u])} />;
}

const SOURCE_LABEL: Record<string, string> = { assumption: "Assumption", cited: "Cited", derived: "Derived", measured: "Measured" };
const fmtValue = (v: unknown) => (Array.isArray(v) ? v.join(" × ") : v === null ? "none" : typeof v === "boolean" ? (v ? "on" : "off") : String(v));

/** Reference-mission parameters with unit and provenance, read from spec/parameters/reference-3u.json. */
export function Params({ rows }: { rows: [key: string, label: string][] }) {
  return (
    <Table
      caption="CT-REF-3U reference values (spec/parameters/reference-3u.json). Educational values, not manufacturer or flight limits."
      head={["Parameter", "Value", "Source"]}
      rows={rows.map(([key, label]) => {
        const [section, k] = key.split(".") as [string, string];
        const a = parameterAnnotation(section, k);
        if (!a) throw new Error(`Unknown parameter ${key}`);
        const unit = a.unit && a.unit !== "-" ? ` ${a.unit.replace("m2", "m²").replace("W/m2", "W/m²").replace("degC", "°C")}` : "";
        return [<>{label} <code>{key}</code></>, `${fmtValue(a.value)}${unit}`, `${SOURCE_LABEL[a.source] ?? a.source}${a.ref ? ` (${a.ref})` : ""}`];
      })}
    />
  );
}

const components = (ids: readonly string[]) => ids.map((id) => { const c = componentById(id); if (!c) throw new Error(`Unknown component ${id}`); return c; });
const SUBSYSTEM: Record<ComponentSpec["subsystem"], string> = { structure: "Structure", power: "Electrical power", avionics: "Avionics", adcs: "ADCS", comms: "Communications", thermal: "Thermal", payload: "Payload" };
export const subsystemName = (s: ComponentSpec["subsystem"]) => SUBSYSTEM[s];

/** Components from the engineering graph (packages/core/src/components.ts). */
export function Components({ ids }: { ids: readonly string[] }) {
  return (
    <Table
      head={["Component", "Purpose", "Envelope (mm)", "Physical principles"]}
      rows={components(ids).map((c) => [<>{c.name}<br /><code>{c.id}</code></>, c.purpose, c.envelopeMm.join(" × "), c.principles.join("; ")])}
    />
  );
}

export function Interfaces({ ids }: { ids: readonly string[] }) {
  return (
    <Table
      head={["From", "Kind", "Interface", "To"]}
      rows={components(ids).flatMap((c) => c.interfaces.map((i) => [c.name, i.kind.toUpperCase(), i.label, componentById(i.to)?.name ?? i.to]))}
    />
  );
}

export function FailureModes({ ids }: { ids: readonly string[] }) {
  return <Table head={["Component", "Catalogued failure modes"]} rows={components(ids).map((c) => [c.name, c.failureModes.join("; ")])} />;
}

/** A model's credibility card from the model registry (mirrors spec/models/*.md). */
export function ModelCard({ id }: { id: string }) {
  const m = MODEL_REGISTRY.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown model ${id}`);
  return (
    <div className="dx-card">
      <p className="dx-card-head"><strong>{m.name}</strong> <code>{m.id}</code> v{m.version}</p>
      <dl className="dx-card-grid">
        <div><dt>Intended use</dt><dd>{m.intendedUse}</dd></div>
        <div><dt>Assumptions</dt><dd><ul>{m.assumptions.map((x) => <li key={x}>{x}</li>)}</ul></dd></div>
        <div><dt>Limitations</dt><dd><ul>{m.limitations.map((x) => <li key={x}>{x}</li>)}</ul></dd></div>
        <div><dt>Verification</dt><dd>{m.verification === "verified (G2)" ? "Verified (G2): independent fixtures pass in the TypeScript and Python implementations" : m.verification}</dd></div>
        <div><dt>Validation</dt><dd>None. No measured data from an identified spacecraft exists (internal maturity M2).</dd></div>
        <div><dt>Specification</dt><dd><code>{m.spec}</code> · TypeScript <code>{m.sourceTs}</code> · Python <code>{m.sourcePy}</code></dd></div>
      </dl>
    </div>
  );
}

/** The registry's own equations for a model. */
export function ModelEquations({ id }: { id: string }) {
  const m = MODEL_REGISTRY.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown model ${id}`);
  return <>{m.equations.map((e) => <Tex key={e} tex={e} block />)}</>;
}

export function Refs({ keys }: { keys: readonly string[] }) {
  return (
    <ol className="dx-refs">
      {keys.map((k) => {
        const r = referenceByKey(k);
        if (!r) throw new Error(`Unknown reference ${k}`);
        return (
          <li key={k}>
            <span className="dx-ref-key">{r.key}</span> {r.citation} {r.url && <a href={r.url} rel="noopener" target="_blank">{r.url.replace(/^https:\/\//, "")}<span className="lp-sr"> (opens in a new tab)</span></a>}
            <span className="dx-ref-use"> Used for: {r.supports} <em>{r.status}.</em></span>
          </li>
        );
      })}
    </ol>
  );
}

/** Links to the interactive pages where the reader can run the model. */
export function TryIt({ links }: { links: { href: string; label: string; note: string; cta: string }[] }) {
  return (
    <ul className="dx-try">
      {links.map((l) => (
        <li key={l.href + l.label}>
          <a href={l.href} data-cta={l.cta}><strong>{l.label}</strong><span>{l.note}</span></a>
        </li>
      ))}
    </ul>
  );
}
