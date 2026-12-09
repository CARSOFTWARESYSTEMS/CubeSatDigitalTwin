"use client";
// Study 05 · Spacecraft Systems Engineering · "Interactive CubeSat anatomy and subsystem interfaces"
//
// What is inside a 3U CubeSat and how each part depends on the others. Everything comes from the
// hardware registry (packages/core/src/hardware): the 3D parts, the 36 interfaces (kind, endpoints,
// nominal values, protocol, route) and the N² chart built from them. The dependency analysis
// (lessons/interfaces.ts) applies stated rules to that table; it is a functional analysis, not a
// physical fault simulation (that comes in Study 31).
import { useMemo, useRef, useState } from "react";
import { COMPONENTS, HARDWARE, hardwareById } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, Tex } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { Derivation, Ideas, Launch, Note, Readout } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import { CINEMATIC_LAYOUT, CINEMATIC_VIEW } from "../hardware/cinematic";
import { FUNCTIONS, LINKS, n2, NODES, NOT_PROPAGATED, nodeOfPart, propagate, type Link, type NodeId } from "./interfaces";

const KIND: Record<Link["kind"], { label: string; color: string }> = {
  PWR: { label: "Power", color: "#ffd166" }, GND: { label: "Ground", color: "#8a919c" }, SIG: { label: "Signal", color: "#7cc8ff" },
  DATA: { label: "Data", color: "#45e0a8" }, RF: { label: "RF", color: "#c4a1ff" }, MECH: { label: "Mechanical", color: "#b9bfc9" }, THM: { label: "Thermal", color: "#ff8a5c" },
};
const node = (id: NodeId) => NODES.find((n) => n.id === id)!;
const PARTS = HARDWARE.records.filter((r) => r.level >= 3 && !r.id.startsWith("phen:")).length;

/** The N² chart: subsystems on the diagonal, outputs along rows, inputs down columns. */
function N2Chart({ sel, onCell, onNode, effects }: { sel: { row: NodeId; col: NodeId } | null; onCell: (r: NodeId, c: NodeId) => void; onNode: (n: NodeId) => void; effects?: Map<NodeId, { effect: "lost" | "degraded" }> }) {
  return (
    <div className="l05-n2-wrap">
      <table className="l05-n2" aria-label="N-squared interface chart of CT-REF-3U: outputs along rows, inputs down columns">
        <tbody>
          {NODES.map((r) => (
            <tr key={r.id}>
              {NODES.map((c) => {
                if (r.id === c.id) {
                  const e = effects?.get(r.id)?.effect;
                  return <th key={c.id} scope="row"><button data-analytics-id="l05anatomy-interfaces-button-1" data-analytics-event="feature_use" type="button" className={`l05-diag${e ? ` ${e}` : ""}${sel && (sel.row === r.id || sel.col === r.id) ? " on" : ""}`} onClick={() => onNode(r.id)} title={r.name} aria-label={`${r.name}${e ? `, ${e}` : ""}`}>{r.short}</button></th>;
                }
                const links = n2(r.id, c.id);
                if (!links.length) return <td key={c.id} />;
                const kinds = [...new Set(links.map((l) => l.kind))];
                const on = sel?.row === r.id && sel?.col === c.id;
                return (
                  <td key={c.id}>
                    <button data-analytics-id="l05anatomy-interfaces-button-2" data-analytics-event="feature_use" type="button" className={`l05-cell${on ? " on" : ""}`} onClick={() => onCell(r.id, c.id)} aria-pressed={on}
                      aria-label={`${r.name} to ${c.name}: ${links.length} interface${links.length > 1 ? "s" : ""} (${kinds.map((k) => KIND[k].label).join(", ")})`}>
                      {kinds.map((k) => <i key={k} style={{ background: KIND[k].color }} />)}<span>{links.length}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="l05-legend">{Object.entries(KIND).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{v.label}</span>)}</p>
    </div>
  );
}

export default function L05AnatomyInterfaces({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [sel, setSel] = useState<{ row: NodeId; col: NodeId } | null>({ row: "eps", col: "obc" });
  const [focusNode, setFocusNode] = useState<NodeId>("eps");
  const [picked, setPicked] = useState<string | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<NodeId>>(new Set());
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");

  const cellLinks = sel ? n2(sel.row, sel.col) : [];
  const effects = useMemo(() => propagate(broken, failed), [broken, failed]);
  const pickedRec = picked ? hardwareById(picked) : null;
  const pickedNode = picked ? nodeOfPart(picked) : null;
  const focusAsm = node(focusNode).asm[0]!;
  const toggleSet = <T,>(set: Set<T>, v: T) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n; };

  const questions: Question[] = useMemo(() => [
    { id: "n2", prompt: "In an N² chart, what does a filled cell in row EPS and column OBC mean?", options: ["The OBC supplies the EPS", "The EPS provides something to the OBC (here 3.3 V power through load switch LSW1, and the ground reference)", "They are the same subsystem", "The cell is empty by convention"], answer: 1,
      explain: <>Outputs go along rows and inputs down columns. Row EPS, column OBC lists what the EPS gives the OBC; the reverse direction (housekeeping commands over I²C) is in row OBC, column EPS.</> },
    { id: "redund", prompt: "The battery's link to the EPS breaks in sunlight. Does the spacecraft lose its power bus?", options: ["Yes, the battery is the only source", "No: in this dependency model the bus is fed by the battery or any solar panel; it survives on the panels (until eclipse)", "Only the OBC is affected", "The antenna stops"], answer: 1,
      explain: <>Redundant sources are an OR: the analysis keeps the bus alive while any source remains. Physics adds the caveat the graph cannot: in eclipse there is no solar power (Studies 21 and 31).</> },
    { id: "obc", prompt: "Which mission functions are lost if the OBC's 3.3 V supply (IF-PWR-006) fails?", options: ["Only flight software", "Flight software, telemetry downlink and the payload; pointing is degraded (no commands)", "Nothing: the OBC has a battery", "Only the payload"], answer: 1,
      explain: <>Without power the OBC is lost; the radio and payload need its data to do their jobs, and the ADCS keeps running but loses commanding. Try it in the experiment.</> },
    { id: "icd", prompt: "What belongs in an interface control document for IF-PWR-001 (panel +X string power)?", options: ["Only the cable colour", "Both endpoints and connectors, the quantity and its nominal range (≈14.5 V, ≈0.5 A), the route, and who owns each side", "The battery chemistry", "The orbit"], answer: 1,
      explain: <>An ICD fixes what crosses the boundary and how, so two teams can build each side independently. The registry stores exactly those fields for every interface.</> },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="A CubeSat is thirteen subsystems and a few dozen interfaces. Most failures, and most engineering effort, live at those interfaces, not inside the boxes."
      objectives={[
        "Locate every CT-REF-3U subsystem in 3D and say what it does.",
        "Read an N² chart: outputs on rows, inputs on columns, one cell per interface set.",
        "Describe an interface by its kind, endpoints, nominal values, protocol and route, as an ICD does.",
        "Trace how a broken interface propagates to lost and degraded mission functions.",
        "Recognise redundancy, single points of failure and what a dependency graph cannot tell you.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="exploded spacecraft" className="l01-hero-fs">
            {webgl && heroVisible ? (
              <HardwareStage label="CT-REF-3U exploded along its long axis, every board visible." className="ct-stage-fill" look="cinematic" explode={1} explodeLayout={CINEMATIC_LAYOUT}
                homeDistance={1.55} homeDirection={CINEMATIC_VIEW} autoRotate={!reduced} reducedMotion={reduced} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Cube /> Inside CT-REF-3U</p>
          <div className="l14-hero-readouts">
            <Readout label="Components" value={COMPONENTS.length} d={0} src="SPEC" tone="data" />
            <Readout label="Subsystems in this study" value={NODES.length} d={0} src="SPEC" tone="data" />
            <Readout label="Modelled parts" value={PARTS} d={0} src="SPEC" tone="data" />
            <Readout label="Interfaces" value={HARDWARE.interfaces.length} d={0} src="SPEC" tone="data" />
          </div>
          <p className="l01-def">The board stack spread along the long axis: radio, battery, EPS, OBC, ADCS and payload. Drag to turn it; the full-screen button shows it in detail.</p>
        </div>
      }
      visual={() => (
        <div className="l01-visual">
          <FullscreenFrame label="spacecraft anatomy" className="l01-fs">
            {webgl ? (
              <HardwareStage label={`CT-REF-3U, ${pickedRec?.name ?? node(focusNode).name} selected.`} className="ct-stage-fill" focus={picked ?? focusAsm} selectedPart={picked}
                onSelectPart={(id) => { setPicked(id); const n = id ? nodeOfPart(id) : null; if (n) setFocusNode(n); }} showHarness xray={focusNode !== "structure" && focusNode !== "solar"} explode={0.35} reducedMotion={reduced} insets={{ top: 0, bottom: 90 }} />
            ) : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the N² chart and the lists carry the same information.</p></div>}
            <div className="l05-hud">
              {pickedRec ? <><b>{pickedRec.name}</b><span>{pickedRec.id}{pickedNode ? ` · ${node(pickedNode).name}` : ""}</span></> : <><b>{node(focusNode).name}</b><span>Click any part to inspect it</span></>}
            </div>
            <div className="l01-scrub ct-glass strong l02-tools l05-nodes" role="radiogroup" aria-label="Subsystem">
              {NODES.filter((n) => n.id !== "tsensors" && n.id !== "sun-sensors" && n.id !== "mtq" && n.id !== "heater").map((n) => <button data-analytics-id="l05anatomy-interfaces-button-3" data-analytics-event="feature_use" key={n.id} type="button" role="radio" aria-checked={focusNode === n.id} onClick={() => { setFocusNode(n.id); setPicked(null); }}>{n.short}</button>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={[]}
      references={["CDS 14.1", "NASA SE Handbook"]}
      questions={questions}
    >
      <Stage id="wonder" title="Where does a CubeSat usually fail?" lead="Not inside a box, most often. At the boundary between two boxes: a connector, a voltage, a protocol, a timing assumption.">
        <p className="ct-body">The spacecraft in the opening view has {COMPONENTS.length} components, {PARTS} modelled parts and {HARDWARE.interfaces.length} interfaces between them. Before reading on: which single interface would you protect most carefully, and why?</p>
        <Note kind="insight" title="Why interfaces">Each subsystem can be tested on its own bench. Interfaces can only be tested when both sides exist, which is late, expensive and where integration problems surface (Study 09).</Note>
      </Stage>

      <Stage id="observe" title="Every interface, in one chart." lead="Subsystems on the diagonal. Read across a row for what it provides, down a column for what it receives. Select a cell.">
        <N2Chart sel={sel} onCell={(r, c) => { setSel({ row: r, col: c }); setFocusNode(r); setPicked(null); }} onNode={(n) => { setFocusNode(n); setPicked(null); }} />
        {sel && cellLinks.length > 0 && (
          <div className="l05-links">
            <p className="ct-eyebrow">{node(sel.row).name} → {node(sel.col).name}</p>
            {cellLinks.map((l) => (
              <div key={l.id} className="l05-link"><span className="l05-kind" style={{ color: KIND[l.kind].color, borderColor: KIND[l.kind].color }}>{KIND[l.kind].label}</span>
                <span><b>{l.name}</b><small>{l.id} · route: {l.route}{l.protocol ? ` · ${l.protocol}` : ""}{l.nominal ? ` · ${l.nominal}` : ""}</small></span></div>
            ))}
          </div>
        )}
        <p className="ct-small">Source: the hardware registry's interface table (HW-A), {LINKS.length} interfaces between the {NODES.length} subsystems shown.</p>
      </Stage>

      <Stage id="understand" title="Six kinds of interface." lead="Every link carries one thing: power, signal, data, RF, heat or load.">
        <Ideas items={[
          { key: "pwr", title: "Power", body: <p>A voltage and current crossing a boundary, through a connector, a harness or the stack bus. CT-REF-3U's EPS switches each consumer through its own load switch (LSW1–LSW6), so a fault downstream can be isolated (Study 32).</p> },
          { key: "data", title: "Data", body: <p>Commands and telemetry over a protocol: I²C for housekeeping, SPI for the ADCS and payload, UART for the radio. A data interface is defined by its protocol, rate, addressing and timing, not just its pins (Study 08).</p> },
          { key: "sig", title: "Signal", body: <p>Analogue or discrete lines: thermistors, sun-sensor photodiodes, deployment and remove-before-flight inhibit switches. Inhibits are required by the CubeSat Design Specification to keep the spacecraft off until deployment.</p> },
          { key: "rf", title: "RF", body: <p>A 50 Ω coaxial feed from the transceiver to the antenna: about 1 W of RF in transmit (an assumption from 4 W DC and the RF fraction). Losing it silences the spacecraft even if everything else works.</p> },
          { key: "thm", title: "Thermal", body: <p>Heat crossing a bond: the battery heater film bonded to the cells. Thermal interfaces are specified by conductance and contact area (Study 23).</p> },
          { key: "mech", title: "Mechanical", body: <p>Loads and alignment: the board stack on four rods inside the CDS rail structure. They decide whether the spacecraft survives launch.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="From a chart to a graph you can compute on." lead="The N² chart is an adjacency matrix. Dependency is reachability through it.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "A_{ij} = \\begin{cases}1 & \\text{subsystem } i \\text{ provides something to } j\\\\ 0 & \\text{otherwise}\\end{cases}", say: <>The N² chart without the details: a directed adjacency matrix over the {NODES.length} subsystems.</> },
            { tex: "R = A \\lor A^2 \\lor A^3 \\lor \\dots \\lor A^{n-1}", say: <>Reachability (Boolean matrix powers, or Warshall's algorithm): R_ij = 1 if a failure of i can reach j along some chain of interfaces.</> },
            { tex: "\\mathrm{EPS}_{\\mathrm{up}} = \\mathrm{BAT} \\lor \\mathrm{SOL}_{+X} \\lor \\mathrm{SOL}_{-X} \\lor \\mathrm{SOL}_{+Y} \\lor \\mathrm{SOL}_{-Y}", say: <>Redundancy breaks the simple chain: the bus needs any one source. A fault tree writes this as an OR gate; dependencies through single links are AND gates.</> },
            { tex: "\\mathrm{lost}(j) \\iff \\exists\\, i \\to j \\in \\{\\mathrm{PWR}, \\mathrm{RF}\\}:\\ \\lnot\\mathrm{up}(i)", say: <>The study's stated rule: a subsystem is lost if a supply (power or RF) is lost; data and signal losses degrade it. Iterate until nothing changes (a fixed point).</> },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">Draw an arrow from every subsystem to each one it supplies. To find what a failure takes with it, <b>follow the arrows</b>; where a subsystem has two independent suppliers, it survives losing one.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="The analysis, in code." lead="Twenty lines turn the registry's interface table into lost and degraded functions.">
        <AtLevel min="engineering">
          <pre className="l03-snippet"><code>{`// lessons/interfaces.ts (tested in learn.test.ts)
const sources = LINKS.filter(l => l.to === "eps" && l.kind === "PWR" && l.from !== "eps");
if (alive("eps") && !sources.some(linkUp)) mark("eps", "lost");      // OR over sources
for (const l of LINKS) {
  if (linkUp(l) || l.id in NOT_PROPAGATED) continue;
  if (l.kind === "PWR" || l.kind === "RF") mark(l.to, "lost");       // supplies
  else if (l.kind === "DATA") mark(l.to, commandedOnly(l.to) ? "lost" : "degraded");
  else mark(l.to, "degraded");                                        // signal, thermal
}                                                                     // … repeated to a fixed point`}</code></pre>
          <p className="ct-small">Not propagated, and why: {Object.entries(NOT_PROPAGATED).map(([id, why]) => `${id} (${why})`).join("; ")}.</p>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">The computer follows the arrows of the interface table from a broken link, marking each subsystem as working, degraded or lost, until nothing changes.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="Break something." lead="Cut interfaces or fail whole subsystems. The chart and the function table show what goes with them.">
        <div className="l05-fail">
          <p className="ct-eyebrow">Fail a subsystem</p>
          <div className="ct-seg wrap" role="group" aria-label="Fail subsystems">
            {NODES.filter((n) => n.id !== "structure").map((n) => <button data-analytics-id="l05anatomy-interfaces-button-4" data-analytics-event="feature_use" key={n.id} type="button" aria-pressed={failed.has(n.id)} onClick={() => setFailed((f) => toggleSet(f, n.id))}>{n.short}</button>)}
          </div>
          <p className="ct-eyebrow">Or cut an interface</p>
          <div className="ct-seg wrap" role="group" aria-label="Cut interfaces">
            {LINKS.filter((l) => !(l.id in NOT_PROPAGATED) && l.from !== l.to).map((l) => <button data-analytics-id="l05anatomy-interfaces-button-5" data-analytics-event="feature_use" key={l.id} type="button" aria-pressed={broken.has(l.id)} title={l.name} onClick={() => setBroken((b) => toggleSet(b, l.id))}>{l.id.replace("IF-", "")}</button>)}
          </div>
          {(broken.size > 0 || failed.size > 0) && <button data-analytics-id="l05anatomy-interfaces-button-6" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => { setBroken(new Set()); setFailed(new Set()); }}>Restore everything</button>}
        </div>
        <N2Chart sel={sel} onCell={(r, c) => setSel({ row: r, col: c })} onNode={(n) => setFailed((f) => toggleSet(f, n))} effects={effects} />
        <div className="ct-table-wrap">
          <table className="ct-table" aria-label="Mission functions after the failures">
            <thead><tr><th scope="col">Mission function</th><th scope="col">State</th><th scope="col">Because</th></tr></thead>
            <tbody>
              {FUNCTIONS.map((f) => {
                const lost = f.needs.filter((n) => effects.get(n)?.effect === "lost");
                const deg = f.needs.filter((n) => effects.get(n)?.effect === "degraded");
                const state = lost.length ? "Lost" : deg.length ? "Degraded" : "Available";
                return <tr key={f.name}><td>{f.name}</td><td><span className={`ct-chip ${state === "Lost" ? "fault" : state === "Degraded" ? "warning" : "nominal"}`}><i />{state}</span></td><td className="ct-small">{[...lost, ...deg].map((n) => node(n).name).join(", ") || "—"}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
        <p className="ct-small">Try: cut VBAT (PWR-005) alone, then also fail the solar array. Then fail only the OBC. Which single failures take out the most functions?</p>
        <div className="ct-grid-2">
          <Launch href={links.hardware} title="Open the Hardware Explorer" kind="hardware">All {PARTS} parts with their interfaces, nets and inspector.</Launch>
          <Launch href={links.platform} title="Power flow on the platform" kind="platform">The same EPS links carrying the engine's power.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the chart and the analysis." lead="Consistency checks a reviewer can repeat from the registry.">
        {(() => {
          const allMapped = LINKS.length === HARDWARE.interfaces.length;
          const soloBat = propagate(new Set(["IF-PWR-005"]));
          const allSrc = propagate(new Set(LINKS.filter((l) => l.to === "eps" && l.kind === "PWR" && l.from !== "eps").map((l) => l.id)));
          const rows = [
            { name: "Every registry interface appears in the N² chart", pass: allMapped, detail: `${LINKS.length} of ${HARDWARE.interfaces.length}` },
            { name: "Redundancy: losing only the battery link keeps the bus", pass: soloBat.get("eps")?.effect !== "lost", detail: "four solar strings remain" },
            { name: "Losing every source loses the bus and everything powered from it", pass: allSrc.get("eps")?.effect === "lost" && allSrc.get("obc")?.effect === "lost" && allSrc.get("radio")?.effect === "lost", detail: `${[...allSrc.values()].filter((x) => x.effect === "lost").length} subsystems lost` },
          ];
          return <div className="l14-checks">{rows.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>;
        })()}
        <Note kind="limitation">A dependency graph knows topology, not physics. It cannot tell that the panels give no power in eclipse, that a shorted load can pull the bus down (overcurrent), how long the battery lasts, or what an inhibit line's polarity is. Studies 21 and 31 add time and physics to the same question.</Note>
        <Note kind="honest">CT-REF-3U HW-A is an educational reference design; its interfaces are engineering-informed, not taken from a flown spacecraft's ICD.</Note>
      </Stage>

      <Stage id="research" title="Interfaces as a research topic." lead="Where this study leads.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Single points of failure</h3><p>Which single interfaces, if lost, end the mission? Rank them and propose one design change that removes the worst.</p><span className="ct-chip data">Dependency analysis</span></li>
          <li><h3 className="ct-h3">From graph to fault tree</h3><p>Turn the analysis into a fault tree with AND/OR gates and failure rates. What is the probability of losing the downlink in one year?</p><span className="ct-chip warning">Needs failure-rate data · Study 31</span></li>
          <li><h3 className="ct-h3">Interface verification</h3><p>For IF-DATA-001 (I²C housekeeping), write the interface tests you would run on the bench before integration.</p><span className="ct-chip data">Studies 08 and 09</span></li>
        </ol>
        <p className="ct-small"><Tex>{"N^2"}</Tex> charts are a standard systems-engineering tool for interface analysis (NASA Systems Engineering Handbook).</p>
      </Stage>
    </LessonShell>
  );
}
