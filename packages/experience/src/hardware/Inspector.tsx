import { useAnalyticsEvent, useAnalyticsFeature } from "../../../analytics/src/react";
// Component Engineering Inspector: everything the registry knows about one record, in 15 tabs.
// Values carry their provenance; nothing here is computed except live ENGINE telemetry,
// which is read from the L1 engine run the page already holds.
import { useMemo, type ReactNode } from "react";
import {
  CLASS_TEMPLATES, MODEL_REGISTRY, PACKAGES, functionalPath, hardwareById, massProperties, physicalPath, type HardwareRecord, type MissionParameters, type SimulationResult,
} from "@cubetwin/core";
import { Badge, Tex, V } from "../ui/primitives";
import Schematic from "./Schematic";
import {
  BEHAVIOUR_SCALE, GEOMETRY_BASIS, REFERENCE_TITLES, ROOT_ID, VISUAL_SCALE, engineTelemetry, geometryBasis, interfacesOf, kindLabel, levelName, parameterValue, physicalChildren,
} from "./model";

export const TABS = [
  "Overview", "Hardware", "Internal construction", "Specifications", "Interfaces", "Schematic", "Physics", "Mathematics",
  "Behaviour", "Firmware", "Telemetry", "Faults", "Source", "Verification", "References",
] as const;
export type Tab = (typeof TABS)[number];

/** The 15 sections in four families, so a reader sees at most six at a time (none added or removed). */
export const TAB_GROUPS: { label: string; tabs: readonly Tab[] }[] = [
  { label: "Hardware", tabs: ["Overview", "Hardware", "Internal construction", "Specifications", "Interfaces", "Schematic"] },
  { label: "Science", tabs: ["Physics", "Mathematics", "Behaviour"] },
  { label: "Software & data", tabs: ["Firmware", "Telemetry", "Faults"] },
  { label: "Evidence", tabs: ["Source", "Verification", "References"] },
];

interface Props {
  id: string | null;
  tab: Tab;
  onTab: (t: Tab) => void;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  result: SimulationResult | null;
  params: MissionParameters | null;
  t: number;
  actions: { focus: () => void; isolate: () => void; isolated: boolean; reveal: () => void; revealed: boolean; cutaway: () => void; cut: boolean };
}

const fmtMm = (v: readonly number[] | null) => (v ? v.map((x) => (Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(1))).join(" × ") : "—");

function Link({ id, onSelect, onHover, children }: { id: string; onSelect: (id: string) => void; onHover: (id: string | null) => void; children?: ReactNode }) {
  const r = hardwareById(id);
  return (
    <button data-analytics-id="inspector-button-1" data-analytics-event="feature_use" type="button" className="ctk-hw-link" onClick={() => onSelect(id)} onPointerEnter={() => onHover(id)} onPointerLeave={() => onHover(null)}>
      {children ?? r?.name ?? id}
    </button>
  );
}

function Crumbs({ path, label, onSelect, onHover }: { path: HardwareRecord[]; label: string; onSelect: (id: string) => void; onHover: (id: string | null) => void }) {
  return (
    <nav className="ctk-hw-crumbs" aria-label={label}>
      <span className="ctk-hw-crumbs-k">{label}</span>
      {path.map((r, i) => (
        <span key={r.id}>{i > 0 && <span className="ctk-hw-sep" aria-hidden="true">›</span>}
          {i === path.length - 1 ? <span aria-current="page">{r.name}</span> : <Link id={r.id} onSelect={onSelect} onHover={onHover} />}
        </span>
      ))}
    </nav>
  );
}

function Fidelity({ r }: { r: HardwareRecord }) {
  const f = r.fidelity;
  const vNow = +f.visual.slice(1), vTo = +f.targetVisual.slice(1), bNow = +f.behavioral.slice(1), bTo = +f.targetBehavioral.slice(1);
  const bar = (now: number, to: number, max: number) => (
    <span className="ctk-hw-meter" aria-hidden="true">
      {Array.from({ length: max + 1 }, (_, i) => <span key={i} className={i <= now ? "on" : i <= to ? "to" : ""} />)}
    </span>
  );
  return (
    <div className="ctk-hw-fid">
      <div><span className="ctk-hw-k">Visual</span>{bar(vNow, vTo, 4)}<b>{f.visual}</b> {VISUAL_SCALE[f.visual]}{f.targetVisual !== f.visual && <span className="ctk-muted"> → {f.targetVisual}</span>}</div>
      <div><span className="ctk-hw-k">Behaviour</span>{bar(bNow, bTo, 5)}<b>{f.behavioral}</b> {BEHAVIOUR_SCALE[f.behavioral]}{f.targetBehavioral !== f.behavioral && <span className="ctk-muted"> → {f.targetBehavioral} in {f.phase}</span>}</div>
      {r.level >= 2 && <div title={GEOMETRY_BASIS[geometryBasis(r)].detail}><span className="ctk-hw-k">Geometry</span><b className="ctk-hw-basis">{GEOMETRY_BASIS[geometryBasis(r)].label}</b></div>}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="ctk-hw-empty">{children}</p>;
const Dl = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="ctk-hw-dl">{rows.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
);

function count(r: HardwareRecord, tab: Tab): number | null {
  switch (tab) {
    case "Interfaces": return interfacesOf(r).length;
    case "Telemetry": return r.telemetry.length;
    case "Faults": return r.failureModes.length + r.limitations.length;
    case "References": return r.referenceSources.length;
    case "Mathematics": return r.equations.length;
    default: return null;
  }
}

/** The Battery Pack and its parts open in the Battery Digital Twin with the same component selected (B1). */
function TwinLaunch({ id }: { id: string }) {
  let inPack = false;
  for (let x = hardwareById(id), k = 0; x && k < 8; x = hardwareById(x.parent ?? ""), k++) if (x.id === "battery") inPack = true;
  if (!inPack || (typeof window !== "undefined" && window.location.pathname.startsWith("/subsystems/battery"))) return null;
  return <p className="ctk-hw-twin"><a className="ct-btn small" href={`/subsystems/battery#${encodeURIComponent(id)}`}>Launch Battery Digital Twin</a></p>;
}

export default function Inspector({ id, tab, onTab, onSelect, onHover, result, params, t, actions }: Props) {
  useAnalyticsEvent("tab_select", { feature_name: tab }, !!id);
  useAnalyticsEvent("component_inspect", { component_name: id ?? undefined }, !!id);
  useAnalyticsFeature(id ?? "hardware", !!id);
  useAnalyticsEvent(tab === "Telemetry" ? "telemetry_view" : "technical_spec_view", { component_name: id ?? undefined }, !!id && (tab === "Telemetry" || tab === "Specifications"));
  const r = hardwareById(id ?? ROOT_ID) ?? hardwareById(ROOT_ID)!;
  const phys = useMemo(() => physicalPath(r.id), [r.id]);
  const func = useMemo(() => functionalPath(r.id), [r.id]);
  const ifs = useMemo(() => interfacesOf(r), [r]);
  const kids = physicalChildren(r.id);
  const pkg = r.geometry.package ? PACKAGES[r.geometry.package] : null;
  const L = (x: string, label?: ReactNode) => <Link id={x} onSelect={onSelect} onHover={onHover}>{label}</Link>;

  let body: ReactNode;
  switch (tab) {
    case "Overview": {
      const mp = r.id === ROOT_ID ? massProperties() : null;
      body = (
        <>
          <p className="ctk-hw-lede">{r.role}</p>
          <TwinLaunch id={r.id} />
          <Fidelity r={r} />
          <Dl rows={[
            ["Kind", kindLabel(r.kind)], ["Level", `L${r.level} · ${levelName(r.level)}`], ["Value", r.value],
            ["Package", pkg ? pkg.label : r.geometry.package], ["Mass", r.mass ? `${r.mass.valueG < 1 ? r.mass.valueG.toFixed(2) : r.mass.valueG.toFixed(1)} g (${r.mass.basis})` : null],
            ["Subsystem", r.subsystem ? L(r.subsystem) : null], ["Assembly", r.group && r.group !== r.id ? L(r.group) : null],
            ["Revision", r.hardwareRevision], ["Licence", r.license],
          ]} />
          {r.conceptual && <p className="ctk-hw-note">Conceptual: shown to explain the design; not a dimensioned part.</p>}
          {mp && (
            <div className="ctk-hw-card">
              <h4>Mass properties (bottom-up, positioned parts)</h4>
              <Dl rows={[
                ["Mass", <>{mp.massKg.toFixed(3)} kg <span className="ctk-muted">limit {mp.cds.massLimitKg3U} kg (CDS 3U)</span></>],
                ["Centre of mass", <>{mp.comMm.map((v) => v.toFixed(1)).join(", ")} mm <span className="ctk-muted">limit ±{mp.cds.comLimitXYMm}, ±{mp.cds.comLimitXYMm}, ±{mp.cds.comLimitZMm} mm</span></>],
                ["Parts with mass", String(mp.parts)],
              ]} />
              <p className="ctk-small ctk-muted">The L1 engine keeps its 4 kg mission mass (decision HD7); this bottom-up figure covers the parts modelled in HW-A and leaves the reserved payload volume empty.</p>
            </div>
          )}
          {kids.length > 0 && (
            <div className="ctk-hw-card">
              <h4>Contains {kids.length}</h4>
              <div className="ctk-hw-chips">{kids.slice(0, 60).map((k) => <span key={k.id}>{L(k.id, k.name)}</span>)}{kids.length > 60 && <span className="ctk-muted">+{kids.length - 60} more in the hierarchy</span>}</div>
            </div>
          )}
          <div className="ctk-hw-actions">
            <button data-analytics-id="inspector-button-2" data-analytics-event="feature_use" type="button" onClick={actions.focus}>Focus in 3D</button>
            <button data-analytics-id="inspector-button-3" data-analytics-event="feature_use" type="button" aria-pressed={actions.isolated} onClick={actions.isolate}>{actions.isolated ? "Show all" : "Isolate"}</button>
          </div>
        </>
      );
      break;
    }
    case "Hardware":
      body = (
        <>
          <Dl rows={[
            ["Geometry basis", <>{GEOMETRY_BASIS[geometryBasis(r)].label} <span className="ctk-muted">· {GEOMETRY_BASIS[geometryBasis(r)].detail} Generator: {r.geometry.source}.</span></>],
            ["Package", pkg ? `${pkg.label} (${pkg.id})` : r.geometry.package],
            ["Body", pkg ? `${fmtMm(pkg.body)} mm` : null],
            ["Leads", pkg && pkg.leads.kind !== "none" ? `${pkg.leads.kind}${pkg.leads.perSide ? `, ${pkg.leads.perSide} per side × ${pkg.leads.sides ?? 2}` : ""}${pkg.leads.pitch ? `, pitch ${pkg.leads.pitch} mm` : ""}` : null],
            ["Envelope (body X × Y × Z)", r.geometry.dimensionsMm ? `${fmtMm(r.geometry.dimensionsMm)} mm` : null],
            ["Position (body frame)", r.geometry.positionMm ? `${fmtMm(r.geometry.positionMm)} mm` : null],
            ["Rotation", r.geometry.rotationDeg ? `${r.geometry.rotationDeg}°` : null], ["Board side", r.geometry.side],
            ["Mass", r.mass ? `${r.mass.valueG} g · ${r.mass.basis}${r.mass.note ? ` · ${r.mass.note}` : ""}` : null],
            ["3D asset", r.geometry.asset ? <code>{r.geometry.asset}</code> : null],
          ]} />
          <p className="ctk-small ctk-muted">Body frame: +Z toward the antenna end, +X and +Y the long-face normals; origin at the geometric centre of the 340.5 mm envelope.</p>
        </>
      );
      break;
    case "Internal construction": {
      const features = kids.filter((k) => k.level === 4);
      body = (
        <>
          {r.construction ? <p>{r.construction}</p> : <Empty>No internal construction recorded for this part.</Empty>}
          {features.length > 0 && <ul className="ctk-hw-list">{features.map((f) => <li key={f.id}>{L(f.id, f.name)} <span className="ctk-muted">— {f.role}</span></li>)}</ul>}
          <div className="ctk-hw-actions">
            <button data-analytics-id="inspector-button-4" data-analytics-event="feature_use" type="button" aria-pressed={actions.revealed} onClick={actions.reveal}>{actions.revealed ? "Hide internals" : "Show internals"}</button>
            <button data-analytics-id="inspector-button-5" data-analytics-event="feature_use" type="button" aria-pressed={actions.cut} onClick={actions.cutaway}>{actions.cut ? "Close cutaway" : "Cut away the shell"}</button>
          </div>
        </>
      );
      break;
    }
    case "Specifications": {
      const ranges = Object.entries(r.operatingRanges);
      body = (
        <>
          {ranges.length ? (
            <table className="ctk-hw-table"><thead><tr><th>Quantity</th><th>Value</th><th>Basis</th></tr></thead>
              <tbody>{ranges.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.value}{v.note && <div className="ctk-small ctk-muted">{v.note}</div>}</td><td><Badge tone={v.provenance === "cited" ? "green" : v.provenance === "assumption" ? "muted" : "gold"}>{v.provenance}</Badge>{v.ref && <div className="ctk-small ctk-mono">[{v.ref}]</div>}</td></tr>)}</tbody>
            </table>
          ) : <Empty>No operating ranges recorded.</Empty>}
          {r.parameters.length > 0 && (
            <div className="ctk-hw-card"><h4>Mission parameters used</h4>
              <Dl rows={r.parameters.map((p) => { const v = parameterValue(params, p); return [p, v === undefined ? "—" : <span>{typeof v === "number" ? +v.toPrecision(6) : JSON.stringify(v)} <span className="ctk-src ctk-src-spec">SPEC</span></span>] as [string, ReactNode]; })} />
            </div>
          )}
        </>
      );
      break;
    }
    case "Interfaces":
      body = ifs.length ? (
        <div className="ctk-hw-ifs">
          {ifs.map((i) => (
            <div key={i.id} className="ctk-hw-if">
              <div className="ctk-hw-if-h"><span className={`ctk-hw-kind k-${i.kind.toLowerCase()}`}>{i.kind}</span><b>{i.id}</b> {i.name}</div>
              <div className="ctk-hw-if-path">{L(i.from.component)} <span className="ctk-mono ctk-muted">{i.from.connector}.{i.from.pin}</span> <span aria-hidden="true">→</span> {L(i.to.component)} <span className="ctk-mono ctk-muted">{i.to.connector}.{i.to.pin}</span></div>
              <Dl rows={[["Net", i.net ? <code>{i.net}</code> : null], ["Protocol", i.protocol], ["Nominal", i.nominal], ["Route", i.route], ["Inhibit", i.inhibit], ["State source", i.stateSource ? <code>{i.stateSource}</code> : null]]} />
            </div>
          ))}
        </div>
      ) : <Empty>No interfaces: this part connects only through its parent assembly.</Empty>;
      break;
    case "Schematic":
      body = <Schematic record={r} interfaces={ifs} onSelect={onSelect} />;
      break;
    case "Physics": {
      const phen = r.models.filter((m) => m.startsWith("phen:")).map((m) => hardwareById(m)).filter(Boolean) as HardwareRecord[];
      body = (
        <>
          {r.principles.length ? <ul className="ctk-hw-list">{r.principles.map((p) => <li key={p}>{p}</li>)}</ul> : <Empty>No physical principles recorded.</Empty>}
          {phen.map((p) => (
            <div key={p.id} className="ctk-hw-card"><h4>{p.name}</h4><p className="ctk-small">{p.role}</p>{p.equations.map((e) => <div key={e.label} className="ctk-hw-eq"><span>{e.label}</span><Tex block>{e.tex}</Tex></div>)}</div>
          ))}
        </>
      );
      break;
    }
    case "Mathematics": {
      const models = r.models.filter((m) => !m.startsWith("phen:")).map((m) => MODEL_REGISTRY.find((c) => c.id === m)).filter(Boolean);
      body = (
        <>
          {r.equations.length ? r.equations.map((e) => <div key={e.label} className="ctk-hw-eq"><span>{e.label}</span><Tex block>{e.tex}</Tex></div>) : <Empty>No equations recorded for this part.</Empty>}
          {models.map((m) => m && (
            <div key={m.id} className="ctk-hw-card"><h4>{m.name} <span className="ctk-mono ctk-muted">{m.id} v{m.version}</span></h4>
              <p className="ctk-small">{m.intendedUse}</p>
              {m.equations.map((e) => <Tex key={e} block>{e}</Tex>)}
              <ul className="ctk-hw-list ctk-small">{m.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
              <p className="ctk-small ctk-mono ctk-muted">{m.spec} · {m.sourceTs}{m.sourcePy ? ` · ${m.sourcePy}` : ""}</p>
            </div>
          ))}
        </>
      );
      break;
    }
    case "Behaviour": {
      const tpl = CLASS_TEMPLATES[r.kind];
      body = (
        <>
          <p>{r.behaviour || "No behaviour recorded."}</p>
          <Fidelity r={r} />
          {tpl && tpl.behaviour !== r.behaviour && <div className="ctk-hw-card"><h4>The {kindLabel(r.kind).toLowerCase()} class</h4><p className="ctk-small">{tpl.behaviour}</p></div>}
        </>
      );
      break;
    }
    case "Firmware":
      body = r.firmware ? <p>{r.firmware}</p> : <Empty>No firmware: this part has no processor or programmable logic.</Empty>;
      break;
    case "Telemetry": {
      const own = r.telemetry;
      const inherited = own.length ? [] : (r.group ? hardwareById(r.group)?.telemetry ?? [] : []);
      const rows = own.length ? own : inherited;
      body = rows.length ? (
        <>
          {!own.length && <p className="ctk-small ctk-muted">No channel on this part; showing its assembly’s channels.</p>}
          <table className="ctk-hw-table"><thead><tr><th>Channel</th><th>Origin</th><th>Value at t = {Math.round(t / 60)} min</th></tr></thead>
            <tbody>{rows.map((c) => {
              const v = c.origin === "ENGINE" ? engineTelemetry(c.id, result, t) : null;
              return (
                <tr key={c.id}><td className="ctk-mono">{c.id}</td><td><Badge tone={c.origin === "ENGINE" ? "cyan" : "muted"}>{c.origin}</Badge></td>
                  <td>{v ? (typeof v.value === "number" ? <V v={v.value} unit={v.unit} d={v.digits} src="ENGINE" m={c.id} /> : <span className="ctk-mono">{v.value} <span className="ctk-src ctk-src-engine">ENGINE</span></span>) : c.origin === "ENGINE" ? "Waiting for the engine…" : "Not yet modelled"}</td></tr>
              );
            })}</tbody>
          </table>
          <p className="ctk-small ctk-muted">ENGINE values come from the L1 engine run of the nominal scenario at the mission time shown; they are simulated, not measured.</p>
        </>
      ) : <Empty>No telemetry channel on this part or its assembly.</Empty>;
      break;
    }
    case "Faults":
      body = (
        <>
          {r.failureModes.length ? <><h4>Failure modes</h4><ul className="ctk-hw-list">{r.failureModes.map((f) => <li key={f}>{f}</li>)}</ul></> : <Empty>No failure modes recorded.</Empty>}
          {r.limitations.length > 0 && <><h4>Model limitations</h4><ul className="ctk-hw-list">{r.limitations.map((f) => <li key={f}>{f}</li>)}</ul></>}
          <p className="ctk-small ctk-muted">Fault injection for these modes is planned with the behavioural models (H2–H4); none is simulated yet unless the Behaviour tab says so.</p>
        </>
      );
      break;
    case "Source":
      body = (
        <>
          <ul className="ctk-hw-list ctk-mono ctk-small">{r.sourceFiles.map((f) => <li key={f}>{f}</li>)}</ul>
          <Dl rows={[["3D asset", r.geometry.asset ? <code>{r.geometry.asset}</code> : null], ["Licence", r.license]]} />
          <details className="ctk-hw-raw"><summary data-analytics-id="inspector-summary-1" data-analytics-event="feature_open">Registry record (JSON)</summary><pre>{JSON.stringify(r, null, 2)}</pre></details>
        </>
      );
      break;
    case "Verification":
      body = (
        <>
          <ul className="ctk-hw-list ctk-mono ctk-small">{r.verification.map((v) => <li key={v}>{v}</li>)}</ul>
          <Fidelity r={r} />
          <p className="ctk-small ctk-muted">CT-REF-3U is an educational reference design. It is not flight hardware, not flight qualified and not physically validated; B5 (experimentally validated) is not claimed anywhere.</p>
        </>
      );
      break;
    case "References":
      body = r.referenceSources.length ? (
        <ul className="ctk-hw-refs">{r.referenceSources.map((x) => <li key={x.key + x.use}><b className="ctk-mono">[{x.key}]</b> {REFERENCE_TITLES[x.key] ?? ""}<div className="ctk-small ctk-muted">Used for: {x.use}</div></li>)}</ul>
      ) : <Empty>No external reference: the values are this project's design choices or class assumptions, labelled as such.</Empty>;
      break;
  }

  return (
    <div className="ctk-hw-insp">
      <header className="ctk-hw-insp-h">
        <div className="ctk-eyebrow">{levelName(r.level) === kindLabel(r.kind) ? levelName(r.level) : `${levelName(r.level)} · ${kindLabel(r.kind)}`}</div>
        <h2>{r.name}</h2>
        <div className="ctk-hw-id"><code>{r.id}</code><Badge tone="muted">{r.fidelity.visual} / {r.fidelity.behavioral}</Badge>{r.fidelity.phase && <Badge tone="gold">{r.fidelity.phase}</Badge>}</div>
        <Crumbs path={phys} label="Physical" onSelect={onSelect} onHover={onHover} />
        {func.length > 1 && <Crumbs path={func} label="Functional" onSelect={onSelect} onHover={onHover} />}
      </header>
      <div className="ctk-hw-seg ctk-hw-groups" role="radiogroup" aria-label="Inspector section family">
        {TAB_GROUPS.map((g) => (
          <button data-analytics-id="inspector-button-6" data-analytics-event="feature_use" key={g.label} type="button" role="radio" aria-checked={g.tabs.includes(tab)} className={g.tabs.includes(tab) ? "on" : ""}
            onClick={() => { if (!g.tabs.includes(tab)) onTab(g.tabs[0]!); }}>{g.label}</button>
        ))}
      </div>
      <div className="ctk-hw-tabs" role="tablist" aria-label="Inspector sections">
        {(TAB_GROUPS.find((g) => g.tabs.includes(tab)) ?? TAB_GROUPS[0]!).tabs.map((x) => {
          const n = count(r, x);
          return (
            <button data-analytics-id="inspector-button-7" data-analytics-event="tab_select" key={x} type="button" role="tab" id={`ctk-hw-tab-${x}`} aria-selected={tab === x} aria-controls="ctk-hw-tabpanel" className={tab === x ? "on" : ""} onClick={() => onTab(x)}>
              {x}{n ? <span className="ctk-hw-count">{n}</span> : null}
            </button>
          );
        })}
      </div>
      <div className="ctk-hw-panel" role="tabpanel" id="ctk-hw-tabpanel" aria-labelledby={`ctk-hw-tab-${tab}`} tabIndex={0}>{body}</div>
    </div>
  );
}
