"use client";
// Study 07 · Building a Physical CubeSat · "Structure, electrical hardware, components and bill of materials"
//
// What it takes to assemble CT-REF-3U, part by part. The 16-step guided assembly, the bill of
// materials (every L3 record of the hardware registry, exportable as CSV), and the mass properties
// computed bottom-up from the same records (mass, centre of mass, inertia) against the CubeSat
// Design Specification limits. HW-A is an educational reference design: generic parts named by
// function and package, no manufacturer part numbers, not flight hardware.
import { useEffect, useMemo, useRef, useState } from "react";
import { COMPONENTS, HARDWARE, hardwareById, massProperties } from "@cubetwin/core";
import { HardwareStage, assemblyOf } from "@cubetwin/three";
import { addPointMass } from "../../../core/src/budgets";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, Tex } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";

const MP = massProperties();
const CDS = MP.cds;
const MAX_STEP = Math.max(...COMPONENTS.map((c) => c.assemblyStep));
const STEPS = Array.from({ length: MAX_STEP }, (_, i) => COMPONENTS.filter((c) => c.assemblyStep === i + 1));
const PARTS = HARDWARE.records.filter((r) => r.level === 3 && r.mass);
const BASIS = PARTS.reduce<Record<string, number>>((a, r) => { a[r.mass!.basis] = (a[r.mass!.basis] ?? 0) + 1; return a; }, {});

/** Bill of materials rows (one per registry part) and their CSV. */
export function bomRows(filter: string | null) {
  return PARTS.filter((r) => !filter || assemblyOf(r.id) === filter).map((r) => ({
    id: r.id, name: r.name, kind: r.kind, assembly: assemblyOf(r.id) ?? r.group ?? "", pkg: r.geometry.package ?? "", massG: r.mass!.valueG, basis: r.mass!.basis,
    pos: r.geometry.positionMm ? r.geometry.positionMm.map((v) => v.toFixed(1)).join(" ") : "", source: r.geometry.source,
  }));
}
export function bomCsv(rows: ReturnType<typeof bomRows>) {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return ["id,name,kind,assembly,package,qty,mass_g,mass_basis,position_mm,geometry_source", ...rows.map((r) => [r.id, r.name, r.kind, r.assembly, r.pkg, "1", r.massG.toString(), r.basis, r.pos, r.source].map((x) => q(String(x))).join(","))].join("\n") + "\n";
}

/** Side view of the 3U envelope with the CDS centre-of-mass box and the computed centre of mass. */
function ComBox({ com, base }: { com: readonly [number, number, number]; base: readonly [number, number, number] }) {
  const W = 300, H = 640, s = 1.6, cx = W / 2, cy = H / 2;
  const L = CDS.envelopeMm[2] * s, Wd = CDS.envelopeMm[0] * s;
  const inside = Math.abs(com[0]) <= CDS.comLimitXYMm && Math.abs(com[1]) <= CDS.comLimitXYMm && Math.abs(com[2]) <= CDS.comLimitZMm;
  return (
    <svg className="l07-com" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Centre of mass at x ${com[0].toFixed(1)}, y ${com[1].toFixed(1)}, z ${com[2].toFixed(1)} millimetres; ${inside ? "inside" : "outside"} the CubeSat Design Specification box.`}>
      <rect x={cx - Wd / 2} y={cy - L / 2} width={Wd} height={L} rx={6} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.3)" />
      {[-1, 1].map((k) => <line key={k} x1={cx - Wd / 2} x2={cx + Wd / 2} y1={cy + (k * L) / 6} y2={cy + (k * L) / 6} stroke="rgba(255,255,255,0.08)" />)}
      <rect x={cx - CDS.comLimitXYMm * s} y={cy - CDS.comLimitZMm * s} width={2 * CDS.comLimitXYMm * s} height={2 * CDS.comLimitZMm * s} fill="rgba(69,224,168,0.08)" stroke="var(--ct-nominal)" strokeDasharray="5 4" />
      <text x={cx} y={cy - CDS.comLimitZMm * s - 8} textAnchor="middle" className="l01-s">CDS box ±{CDS.comLimitXYMm} × ±{CDS.comLimitZMm} mm</text>
      <circle cx={cx + base[0] * s} cy={cy - base[2] * s} r={5} fill="none" stroke="#8a919c" strokeWidth={1.5} />
      <circle cx={cx + com[0] * s} cy={cy - com[2] * s} r={7} fill={inside ? "var(--ct-nominal)" : "var(--ct-fault)"} stroke="#0b0d10" strokeWidth={2} />
      <text x={cx + com[0] * s + 12} y={cy - com[2] * s + 4} className="l02-col" fill="#f5f6f8">CoM {inside ? "✓" : "✕"}</text>
      <text x={cx} y={cy - L / 2 - 10} textAnchor="middle" className="l01-s">+Z (antenna end)</text>
      <text x={cx} y={cy + L / 2 + 22} textAnchor="middle" className="l01-s">side view, to scale · ○ HW-A alone</text>
    </svg>
  );
}

export default function L07StructureBom({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [step, setStep] = useState<number | null>(4);
  const [picked, setPicked] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>("eps");
  const [pm, setPm] = useState(1.0);
  const [pz, setPz] = useState(-110);
  const [px, setPx] = useState(0);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [heroStep, setHeroStep] = useState(1);
  useEffect(() => {
    if (reduced || !heroVisible) return;
    const id = window.setInterval(() => setHeroStep((s) => (s >= MAX_STEP + 2 ? 1 : s + 1)), 1600);
    return () => window.clearInterval(id);
  }, [reduced, heroVisible]);
  const rows = useMemo(() => bomRows(filter), [filter]);
  const added = addPointMass(MP, pm, [px, 0, pz]);
  const inBox = Math.abs(added.comMm[0]) <= CDS.comLimitXYMm && Math.abs(added.comMm[1]) <= CDS.comLimitXYMm && Math.abs(added.comMm[2]) <= CDS.comLimitZMm;
  const pickedRec = picked ? hardwareById(picked) : null;
  const download = () => {
    const blob = new Blob([bomCsv(bomRows(null))], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "ct-ref-3u-hw-a-bom.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const asms = [...new Set(PARTS.map((r) => assemblyOf(r.id) ?? ""))].filter(Boolean).sort();

  const questions: Question[] = useMemo(() => [
    { id: "order", prompt: "Why are the reaction wheels and magnetorquers installed right after the structure, before the boards?", options: ["Alphabetical order", "They sit at the bottom of the stack: once the boards are on the rods, there is no access below them", "They are the heaviest parts", "The CDS requires it"], answer: 1,
      explain: <>Assembly order follows access: parts that end up enclosed go in first. The guided assembly in this study is CT-REF-3U's own sequence (steps 1–{MAX_STEP}).</> },
    { id: "com", prompt: "You add a 1.5 kg payload at the bottom of the reserved volume. What do you check first, besides total mass?", options: ["The colour of the payload", "That the centre of mass stays within ±20 mm (X, Y) and ±70 mm (Z) of the geometric centre (CDS)", "The orbit", "The battery voltage"], answer: 1,
      explain: <>The deployer and the launch vehicle need the centre of mass near the middle. A heavy payload at one end pulls it along Z; the experiment shows by how much.</> },
    { id: "basis", prompt: `${BASIS.estimate ?? 0} of ${PARTS.length} parts have an "estimate" mass basis. What should the BOM do about that?`, options: ["Nothing", "Carry a growth allowance on them and replace them with measured masses as parts arrive", "Delete them", "Double them"], answer: 1,
      explain: <>A BOM is a living document: each mass carries its basis (published, computed, estimate) so the budget knows how much it can still grow (Study 06).</> },
    { id: "inertia", prompt: "Why is Izz (about the long axis) about four times smaller than Ixx and Iyy?", options: ["The spacecraft spins about Z", "Mass is distributed close to the long axis but far from the centre along it", "Because the battery is heavy", "It is a rounding error"], answer: 1,
      explain: <>I = Σ m r² measures how far mass sits from an axis. Along a 340 mm long, 100 mm wide body, the mass is far from the centre in Z (large Ixx, Iyy) but close to the long axis (small Izz).</> },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="A CubeSat is assembled in a sequence that access dictates, from a bill of materials that every budget depends on. The same list gives you the mass, the centre of mass and the inertia."
      objectives={[
        "Assemble CT-REF-3U in its 16 steps and explain the order.",
        "Read and export a bill of materials, and say what each mass basis means.",
        "Compute mass, centre of mass and inertia bottom-up and check them against the CubeSat Design Specification.",
        "Predict how adding a payload mass moves the centre of mass, and where it must go.",
        "Separate what the reference design shows from what a flight design would need.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="assembly" className="l01-hero-fs">
            {webgl && heroVisible ? (
              <HardwareStage label={`CT-REF-3U guided assembly, step ${Math.min(heroStep, MAX_STEP)} of ${MAX_STEP}.`} className="ct-stage-fill" look="cinematic" assemblyStep={heroStep > MAX_STEP ? null : heroStep}
                homeDistance={1.05} homeDirection={[0.62, 0.42, 0.66]} reducedMotion={reduced} insets={{ top: 0, bottom: 0 }} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Layers /> Assembly, step {Math.min(heroStep, MAX_STEP)} of {MAX_STEP}</p>
          <ol className="l07-steps">
            {(STEPS[Math.min(heroStep, MAX_STEP) - 1] ?? []).map((c) => <li key={c.id}><b>{c.name}</b><span>{c.purpose}</span></li>)}
          </ol>
          <div className="l14-hero-readouts">
            <Readout label="Bottom-up mass" value={MP.massKg} unit="kg" d={3} src="SPEC" tone="data" note="registry" />
            <Readout label="Parts with mass" value={MP.parts} d={0} src="SPEC" tone="data" />
          </div>
        </div>
      }
      visual={() => (
        <div className="l01-visual">
          <FullscreenFrame label="assembly stage" className="l01-fs">
            {webgl ? (
              <HardwareStage label={`CT-REF-3U assembly, ${step === null ? "complete" : `step ${step} of ${MAX_STEP}`}${pickedRec ? `, ${pickedRec.name} selected` : ""}.`} className="ct-stage-fill"
                assemblyStep={step} selectedPart={picked} focus={picked} onSelectPart={setPicked} reducedMotion={reduced} insets={{ top: 0, bottom: 90 }} />
            ) : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the steps and the BOM table carry the same information.</p></div>}
            <div className="l05-hud">{pickedRec ? <><b>{pickedRec.name}</b><span>{pickedRec.id} · {pickedRec.mass ? `${pickedRec.mass.valueG} g (${pickedRec.mass.basis})` : "no mass"}</span></> : <><b>{step === null ? "Assembled" : `Step ${step}: ${STEPS[step - 1]!.map((c) => c.name).join(", ")}`}</b><span>Click a part for its BOM line</span></>}</div>
            <div className="l01-scrub ct-glass strong l07-stepbar">
              <button data-analytics-id="l07structure-bom-button-1" data-analytics-event="feature_use" type="button" className="ct-icon-btn" aria-label="Previous step" onClick={() => setStep((s) => Math.max(1, (s ?? MAX_STEP + 1) - 1))}><Icon.Arrow /></button>
              <input data-analytics-id="l07structure-bom-input-1" data-analytics-event="parameter_change" className="ct-range" type="range" min={1} max={MAX_STEP + 1} value={step ?? MAX_STEP + 1} aria-label="Assembly step" onChange={(e) => { const v = +e.target.value; setStep(v > MAX_STEP ? null : v); }} style={{ ["--ct-fill" as string]: `${(((step ?? MAX_STEP + 1) - 1) / MAX_STEP) * 100}%` }} />
              <button data-analytics-id="l07structure-bom-button-2" data-analytics-event="feature_use" type="button" className="ct-icon-btn" aria-label="Next step" onClick={() => setStep((s) => (s === null ? null : s >= MAX_STEP ? null : s + 1))}><Icon.Arrow /></button>
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={[]}
      references={["CDS 14.1", "NASA SE Handbook"]}
      questions={questions}
    >
      <Stage id="wonder" title="In which order would you build it?" lead="Sixteen assemblies, four rails, a stack of boards and four solar panels. Some parts can only go in first.">
        <p className="ct-body">Watch the opening assembly once. Then ask: why do the reaction wheels go in before the computer, and the solar panels near the end? Assembly order is engineering: it follows access, test points and the harness.</p>
      </Stage>

      <Stage id="observe" title="Build CT-REF-3U, step by step." lead="Step through the guided assembly. Each step adds one assembly; click any part in 3D for its bill-of-materials line.">
        <ol className="l07-seq">
          {STEPS.map((cs, i) => (
            <li key={i} className={step === i + 1 ? "on" : step !== null && i + 1 > step ? "later" : ""}>
              <button data-analytics-id="l07structure-bom-button-3" data-analytics-event="feature_use" type="button" onClick={() => { setStep(i + 1); setPicked(null); }}><span>{String(i + 1).padStart(2, "0")}</span>{cs.map((c) => c.name).join(" · ")}</button>
              {step === i + 1 && cs.map((c) => (
                <div key={c.id} className="l07-seq-detail ct-fade-in">
                  <p>{c.purpose}</p>
                  <p className="ct-small">Mounted by: {c.interfaces.filter((x) => x.kind === "mechanical").map((x) => x.label).join("; ") || "stack connectors and harness"} · envelope {c.envelopeMm.join(" × ")} mm</p>
                </div>
              ))}
            </li>
          ))}
        </ol>
      </Stage>

      <Stage id="understand" title="Structure, stack, harness, panels." lead="Four kinds of hardware make a CubeSat.">
        <Ideas items={[
          { key: "str", title: "Primary structure", body: <p>Machined aluminium rails and frames carry the launch loads and slide in the deployer's rails. The CDS fixes the envelope ({CDS.envelopeMm.join(" × ")} mm), the rail width ({CDS.railWidthMm} mm) and the maximum protrusion ({CDS.maxProtrusionMm} mm).</p> },
          { key: "stack", title: "Board stack", body: <p>PC/104-format boards (EPS, battery, OBC, ADCS, radio, payload) on four rods with spacers, connected through stack-through headers: power and data run up and down the stack bus instead of cables.</p> },
          { key: "harness", title: "Harness", body: <p>Cables where the stack cannot reach: panels to the EPS, the payload, the antenna feed. Every cable is an interface record (Study 05) with its own failure modes.</p> },
          { key: "panels", title: "Body-mounted panels", body: <p>Four panels carry the solar cells, sun sensors and thermistors, and close the structure. They go on late, after the boards are integrated and tested.</p> },
          { key: "bom", title: "Bill of materials", body: <p>The list of every part, with quantity, mass and its basis, package, position and source. Budgets, procurement, assembly and the digital twin all read from it; CT-REF-3U's has {PARTS.length} parts with mass ({BASIS.published ?? 0} published, {BASIS.computed ?? 0} computed, {BASIS.estimate ?? 0} estimated).</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Mass properties from the BOM." lead="Three sums over the parts give everything the launch provider and the attitude engineer need.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "M = \\sum_i m_i", say: <>Total mass: {MP.massKg.toFixed(4)} kg from {MP.parts} positioned parts and the board laminates (the harness roll-up, which has no single position, is listed separately in Study 06).</> },
            { tex: "\\mathbf r_{cm} = \\frac{1}{M}\\sum_i m_i\\,\\mathbf r_i", say: <>Centre of mass: ({MP.comMm.join(", ")}) mm from the geometric centre, inside the CDS box of ±{CDS.comLimitXYMm} × ±{CDS.comLimitXYMm} × ±{CDS.comLimitZMm} mm.</> },
            { tex: "\\mathbf I = \\sum_i \\Big[\\mathbf I_i^{(box)} + m_i\\big(|\\boldsymbol\\rho_i|^2\\mathbf 1 - \\boldsymbol\\rho_i\\boldsymbol\\rho_i^{\\mathsf T}\\big)\\Big],\\quad \\boldsymbol\\rho_i = \\mathbf r_i - \\mathbf r_{cm}", say: <>Inertia about the centre of mass: each part as a solid box plus the parallel-axis term. Used for attitude dynamics in Study 25.</> },
          ]} />
          <VarTable caption="Mass properties of CT-REF-3U HW-A (registry)" rows={[
            { sym: "M", meaning: "bottom-up mass", unit: "kg", value: MP.massKg.toFixed(4), source: "massProperties(), hardware registry" },
            { sym: "\\mathbf r_{cm}", meaning: "centre of mass (x, y, z)", unit: "mm", value: MP.comMm.join(", "), source: "massProperties()" },
            { sym: "I_{xx}, I_{yy}, I_{zz}", meaning: "principal-axis moments (diagonal)", unit: "kg·m²", value: `${MP.inertiaKgM2[0]![0]}, ${MP.inertiaKgM2[1]![1]}, ${MP.inertiaKgM2[2]![2]}`, source: "massProperties()" },
            { sym: "M_{max}", meaning: "3U mass limit", unit: "kg", value: CDS.massLimitKg3U.toFixed(2), source: "CDS Rev. 14.1, Table 1 (verified)" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">Add up every part's mass to get the total; weigh each part by its position to find the <b>balance point</b>; weigh by distance squared to find how hard it is to <b>turn</b>. The BOM has everything needed.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="The bill of materials, generated from the registry." lead="Filter by assembly, inspect the lines, export the whole list.">
        <div className="ct-row">
          <label className="ct-field l07-filter"><span className="ct-field-head">Assembly</span>
            <select data-analytics-id="l07structure-bom-select-1" data-analytics-event="parameter_change" className="ct-select" value={filter ?? ""} onChange={(e) => setFilter(e.target.value || null)}><option value="">All ({PARTS.length})</option>{asms.map((a) => <option key={a} value={a}>{a}</option>)}</select>
          </label>
          <button data-analytics-id="l07structure-bom-button-4" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={download}><Icon.ArrowUpRight /> Export BOM (CSV)</button>
        </div>
        <div className="ct-table-wrap l07-bom">
          <table className="ct-table" aria-label="Bill of materials">
            <thead><tr><th scope="col">ID</th><th scope="col">Part</th><th scope="col">Package</th><th scope="col">Mass</th><th scope="col">Basis</th></tr></thead>
            <tbody>{rows.slice(0, 40).map((r) => <tr key={r.id} className={picked === r.id ? "on" : undefined} onClick={() => setPicked(r.id)}><td className="ct-mono">{r.id}</td><td>{r.name}</td><td className="ct-small">{r.pkg}</td><td className="num">{r.massG} g</td><td className="ct-small">{r.basis}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="ct-small">{rows.length > 40 ? `Showing 40 of ${rows.length} lines; the CSV holds all ${PARTS.length}.` : `${rows.length} lines.`} Parts are generic, named by function and package; HW-A has no manufacturer part numbers (H0 audit).</p>
      </Stage>

      <Stage id="experiment" title="Add a payload. Where can it go?" lead="CT-REF-3U leaves its payload volume empty. Add a mass, move it along the long axis, and watch the centre of mass against the CDS box.">
        <div className="l07-exp">
          <ComBox com={added.comMm} base={MP.comMm} />
          <div className="l01-controls l07-exp-controls">
            <Slider label="Payload mass" value={pm} min={0} max={4.6} step={0.1} onChange={setPm} format={(v) => `${v.toFixed(1)} kg`} />
            <Slider label="Payload position along Z" value={pz} min={-160} max={160} step={5} onChange={setPz} format={(v) => `${v} mm`} />
            <Slider label="Payload offset along X" value={px} min={-40} max={40} step={5} onChange={setPx} format={(v) => `${v} mm`} />
            <Readout label="Total mass" value={added.massKg} unit="kg" d={3} src="SPEC" tone={added.massKg <= CDS.massLimitKg3U ? "nominal" : "fault"} note={`limit ${CDS.massLimitKg3U} kg`} m="l07-mass" />
            <Readout label="Centre of mass, Z" value={added.comMm[2]} unit="mm" d={1} src="SPEC" tone={Math.abs(added.comMm[2]) <= CDS.comLimitZMm ? "nominal" : "fault"} note={`limit ±${CDS.comLimitZMm} mm`} m="l07-comz" />
            <Readout label="Centre of mass, X" value={added.comMm[0]} unit="mm" d={1} src="SPEC" tone={Math.abs(added.comMm[0]) <= CDS.comLimitXYMm ? "nominal" : "fault"} note={`limit ±${CDS.comLimitXYMm} mm`} />
          </div>
        </div>
        <p className="ct-small">{inBox && added.massKg <= CDS.massLimitKg3U ? "Within the CDS mass and centre-of-mass limits." : "Outside a CDS limit: move the payload toward the centre, lighten it, or add ballast at the other end."} The payload is a point mass; its own inertia is not added.</p>
        <div className="ct-grid-2">
          <Launch href={links.hardware} title="Hardware Explorer, Cinematic view" kind="hardware">The full exploded stack, every part selectable.</Launch>
          <Launch href="/research/cubesat-anatomy-interfaces" title="Study 05: interfaces" kind="lesson">How these parts connect, and what a broken link takes with it.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the BOM and the mass properties." lead="Independent consistency checks on the registry.">
        {(() => {
          const I = MP.inertiaKgM2;
          const d = [I[0]![0]!, I[1]![1]!, I[2]![2]!];
          const rows2 = [
            { name: "Within the CDS 3U mass limit", pass: MP.massKg <= CDS.massLimitKg3U, detail: `${MP.massKg.toFixed(3)} of ${CDS.massLimitKg3U} kg` },
            { name: "Centre of mass inside the CDS box", pass: Math.abs(MP.comMm[0]) <= CDS.comLimitXYMm && Math.abs(MP.comMm[1]) <= CDS.comLimitXYMm && Math.abs(MP.comMm[2]) <= CDS.comLimitZMm, detail: MP.comMm.join(", ") + " mm" },
            { name: "Inertia tensor symmetric and physically valid (triangle inequalities)", pass: Math.abs(I[0]![1]! - I[1]![0]!) < 1e-12 && d[0]! + d[1]! >= d[2]! && d[0]! + d[2]! >= d[1]! && d[1]! + d[2]! >= d[0]!, detail: "Iₐ + I_b ≥ I_c for every pair" },
            { name: "BOM export holds every part", pass: bomCsv(bomRows(null)).trim().split("\n").length - 1 === PARTS.length, detail: `${PARTS.length} lines` },
          ];
          return <div className="l14-checks">{rows2.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>;
        })()}
        <Note kind="honest">CT-REF-3U HW-A is an educational reference design: engineering-informed dimensions, generic parts and {BASIS.estimate ?? 0} estimated masses. It is not manufacturer-certified, not dimensionally validated and not flight hardware; a flight BOM carries part numbers, lot traceability and measured masses.</Note>
      </Stage>

      <Stage id="research" title="From reference design to flight unit." lead="Questions that real integration teams answer.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Mass growth to CDR</h3><p>Apply 20 % growth to estimated parts and 5 % to computed ones. Does CT-REF-3U still leave room for a 2 kg payload?</p><span className="ct-chip data">Studies 06 and 07</span></li>
          <li><h3 className="ct-h3">Inertia and pointing</h3><p>How do the inertia ratios set the torque the reaction wheels must provide for a 90° slew in 60 s?</p><span className="ct-chip data">Study 25</span></li>
          <li><h3 className="ct-h3">Assembly verification</h3><p>Which electrical and functional tests belong between steps, so a fault is found before the next layer hides it?</p><span className="ct-chip data">Study 09</span></li>
        </ol>
        <p className="ct-small">Mass-property sums: <Tex>{"M=\\sum m_i"}</Tex>, centre of mass and the parallel-axis theorem; limits from the CubeSat Design Specification Rev. 14.1.</p>
      </Stage>
    </LessonShell>
  );
}
