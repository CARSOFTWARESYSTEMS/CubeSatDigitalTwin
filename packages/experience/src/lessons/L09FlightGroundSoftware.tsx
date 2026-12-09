"use client";
// Study 09 · Building a Physical CubeSat · "Flight software, ground software and integrated verification"
//
// One telecommand from the operator's console to a load switch and back as telemetry: the packet
// (CCSDS primary header, opcode, arguments, CRC), the eight checks of the onboard command handler,
// the time every hop takes, the ground's check of the command against the twin (a 24 h engine run
// with flight rules) and a test campaign run live against the handler, including a deliberately
// broken handler that the tests must catch. Model: packages/core/src/flightsw.ts (illustrative
// dictionary; CubeTwin contains no flight software). Engine: the L1 mission runtime.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, scenarioParameters, type AttitudeMode, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { buildCommand, commandByName, commandLatency, COMMANDS, decodeHeader, handleTelecommand, INITIAL_ONBOARD, runCommandTests, SPEED_OF_LIGHT, type OnboardState, type Verdict } from "../../../core/src/flightsw";
import { LOAD_SWITCHES } from "../../../core/src/eps/load-switch";
import { coverage } from "../../../core/src/coverage";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import { ATTITUDE_LABEL } from "./shared";
import type { LessonModuleProps } from "../learn/loaders";
import DataPath from "./l09/DataPath";

const ALT_M = scenarioParameters("nominal").orbit.altitude;
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
const fmtS = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : s >= 1e-3 ? `${(s * 1e3).toFixed(2)} ms` : `${(s * 1e6).toFixed(1)} µs`);

/** Byte map of a packet: every octet with the field it belongs to. */
function PacketBytes({ bytes }: { bytes: Uint8Array }) {
  const h = decodeHeader(bytes);
  const field = (i: number) => (i < 6 ? "hdr" : i === 6 ? "op" : i >= bytes.length - 2 ? "crc" : "arg");
  return (
    <figure className="l09-bytes">
      <div className="l09-bytes-row" aria-label={`Packet octets: ${Array.from(bytes, hex).join(" ")}`}>
        {Array.from(bytes, (b, i) => <span key={i} className={field(i)} title={`octet ${i}`}>{hex(b)}</span>)}
      </div>
      <figcaption className="l09-bytes-key">
        <span className="hdr">header · APID 0x{h.apid.toString(16).toUpperCase().padStart(3, "0")} · seq {h.sequenceCount} · length {h.dataLength + 1}</span>
        <span className="op">opcode</span><span className="arg">arguments</span><span className="crc">CRC 0x{(((bytes[bytes.length - 2] ?? 0) << 8) | (bytes[bytes.length - 1] ?? 0)).toString(16).toUpperCase().padStart(4, "0")}</span>
      </figcaption>
    </figure>
  );
}

export default function L09FlightGroundSoftware({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  /* ---------------- console: ground and onboard state */
  const [cmdName, setCmdName] = useState("EPS_SET_SWITCH");
  const def = commandByName(cmdName)!;
  const [args, setArgs] = useState<number[]>([3, 1]);
  const [corrupt, setCorrupt] = useState(false);
  const [groundSeq, setGroundSeq] = useState(0);
  const [onboard, setOnboard] = useState<OnboardState>(INITIAL_ONBOARD);
  const [last, setLast] = useState<{ v: Verdict; label: string } | null>(null);
  const [nonce, setNonce] = useState(0);
  const chooseCommand = (name: string) => { const d = commandByName(name)!; setCmdName(name); setArgs(d.args.map((a) => (name === "EPS_SET_PAYLOAD_DUTY" ? 30 : a.max >= 3 && a.name === "channel" ? 3 : a.min))); };
  const packet = useMemo(() => buildCommand(def, args, groundSeq), [def, args, groundSeq]);
  const sent = useMemo(() => { if (!corrupt) return packet; const c = packet.slice(); c[c.length - 3] = c[c.length - 3]! ^ 0x01; return c; }, [packet, corrupt]);
  const label = `${def.name}${args.length ? " " + args.map((a, i) => def.args[i]!.labels?.[a - def.args[i]!.min] ?? `${a}`).join(", ") : ""}`;
  const send = () => {
    const v = handleTelecommand(sent, onboard);
    setLast({ v, label });
    setOnboard(v.next);
    setGroundSeq((s) => (s + 1) % 16384); // the ground counts every frame it sends
    setNonce((n) => n + 1);
  };
  const resync = () => setGroundSeq(onboard.expectedSequence);
  const reset = () => { setOnboard(INITIAL_ONBOARD); setGroundSeq(0); setLast(null); setCorrupt(false); };

  /* ---------------- timing */
  const [uplink, setUplink] = useState(9600);
  const [elev, setElev] = useState(10);
  const [tick, setTick] = useState(1);
  const [hkS, setHkS] = useState(10);
  const slant = coverage(ALT_M, elev).slantRangeM;
  const lat = useMemo(() => commandLatency({ packetOctets: packet.length, frameOverheadOctets: 20, uplinkBps: uplink, slantRangeM: slant, dispatchTickS: tick, fSclHz: 100000, i2cOctets: 5, softStartS: LOAD_SWITCHES.LSW3.softStartS, housekeepingPeriodS: hkS, telemetryOctets: 64, downlinkBps: uplink }), [packet.length, uplink, slant, tick, hkS]);

  /* ---------------- twin check: the command's effect over 24 h, before uplink */
  const [duty, setDuty] = useState(30);
  const [att, setAtt] = useState<AttitudeMode>("nadir");
  const [twinRun, setTwinRun] = useState<SimulationResult | null>(null);
  useEffect(() => {
    let alive = true;
    setTwinRun(null);
    runSimulation(applyOverrides(scenarioParameters("nominal"), { operations: { payloadDuty: duty / 100, attitude: att } }), 2).then((r) => { if (alive) setTwinRun(r); });
    return () => { alive = false; };
  }, [duty, att]);
  const reserve = scenarioParameters("nominal").operations.reserveSoc;
  const twinGo = twinRun ? twinRun.metrics.minSoc >= reserve && twinRun.metrics.safeEntries === 0 : null;

  /* ---------------- verification: the campaign, and a mutant the campaign must catch */
  const [ran, setRan] = useState<{ mutant: boolean; results: ReturnType<typeof runCommandTests> } | null>(null);
  const runTests = (mutant: boolean) => {
    // The mutant forgets the sequence check: it accepts whatever count arrives.
    const mutantHandler = (b: ArrayLike<number>, s: OnboardState) => handleTelecommand(b, { ...s, expectedSequence: decodeHeader(b).sequenceCount });
    setRan({ mutant, results: runCommandTests(mutant ? mutantHandler : handleTelecommand) });
  };

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const predictions = ["The radio link (light travel time)", "Serialising the bits at 9.6 kbit/s", "Waiting on board for the dispatcher and housekeeping", "The I²C bus"];
  const [guess, setGuess] = useState<number | null>(null);
  const share = (id: string) => lat.hops.filter((h) => h.id === id).reduce((s, h) => s + h.expectedS, 0) / lat.expectedS;

  const questions: Question[] = useMemo(() => [
    { id: "crc", prompt: "A command arrives with one bit flipped by noise. What stops it from being executed?", options: ["The sequence count", "The CRC over header and data no longer matches", "The flight rules", "Nothing; one bit is harmless"], answer: 1,
      explain: <>CRC-16/CCITT detects every single-bit error (and every burst up to 16 bits); the study's test flips each of the {packet.length * 8} bits of a real command and all are rejected.</> },
    { id: "seq", prompt: "Why does the onboard handler check the 14-bit sequence count?", options: ["To compress the packet", "To reject replays and detect lost commands, so each command runs exactly once and in order", "To measure the link rate", "To encrypt the command"], answer: 1,
      explain: <>A count equal to one already executed is a replay; a count ahead of the expected one means a command was lost. In the console, a corrupted packet makes the next command fail with a gap until the ground resynchronises.</> },
    { id: "lat", prompt: `At ${(uplink / 1000).toFixed(1)} kbit/s and ${elev}° elevation, which part of the round trip is largest on average?`, options: ["Light travel time", "Serialising the frames", "Onboard waiting (dispatcher period and housekeeping period)", "The I²C transfer"], answer: 2,
      explain: <>With a {tick} s dispatcher and {hkS} s housekeeping, waiting is {(100 * (share("dispatch") + share("hk"))).toFixed(0)} % of the expected {fmtS(lat.expectedS)}; light travel over {(slant / 1000).toFixed(0)} km is {fmtS(slant / SPEED_OF_LIGHT)} each way.</> },
    { id: "twin", prompt: "Why does mission control simulate a command before sending it?", options: ["To make the packet smaller", "To catch commands that are valid but unsafe, e.g. a payload duty that drains the battery below the reserve", "Because the spacecraft cannot check commands", "To test the radio"], answer: 1,
      explain: <>The onboard checks confirm the command is well-formed and allowed; only a model of the spacecraft predicts its consequences. In the experiment, a {duty} % payload duty in {ATTITUDE_LABEL[att].toLowerCase()} attitude is {twinGo === null ? "being evaluated" : twinGo ? "GO" : "NO-GO"}.</> },
  ], [packet.length, uplink, elev, tick, hkS, lat, slant, duty, att, twinGo]); // eslint-disable-line react-hooks/exhaustive-deps

  const consoleUi = (compact: boolean) => (
    <div className={`l09-console${compact ? " compact" : ""}`}>
      <label className="ct-field"><span className="ct-field-head">Command</span>
        <select data-analytics-id="l09flight-ground-software-select-1" data-analytics-event="parameter_change" className="ct-select" value={cmdName} onChange={(e) => chooseCommand(e.target.value)}>{COMMANDS.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
      </label>
      {def.args.map((a, i) => a.labels ? (
        <label key={a.name} className="ct-field"><span className="ct-field-head">{a.name}</span>
          <select data-analytics-id="l09flight-ground-software-select-2" data-analytics-event="parameter_change" className="ct-select" value={args[i]} onChange={(e) => setArgs(args.map((x, k) => (k === i ? +e.target.value : x)))}>{a.labels.map((l, k) => <option key={l} value={a.min + k}>{l}</option>)}</select>
        </label>
      ) : <Slider key={a.name} label={`${a.name}${a.unit ? ` (${a.unit})` : ""}`} value={args[i]!} min={a.min} max={a.max} step={1} onChange={(v) => setArgs(args.map((x, k) => (k === i ? v : x)))} />)}
      {!compact && <PacketBytes bytes={sent} />}
      <div className="ct-row">
        <button data-analytics-id="l09flight-ground-software-button-1" data-analytics-event="feature_use" type="button" className="ct-btn primary small" onClick={send}>Send <Icon.Arrow /></button>
        <label className="l09-toggle"><input data-analytics-id="l09flight-ground-software-input-1" data-analytics-event="parameter_change" type="checkbox" checked={corrupt} onChange={(e) => setCorrupt(e.target.checked)} /> flip one bit in transit</label>
      </div>
      {last && <p className={`l09-verdict ${last.v.accepted ? "pass" : "fail"}`} role="status"><b>{last.v.accepted ? "Executed" : `Rejected · ${last.v.stage}`}</b> {last.v.reason}</p>}
      <p className="ct-small">Ground sends sequence {groundSeq}; spacecraft expects {onboard.expectedSequence}.{groundSeq !== onboard.expectedSequence && <> <button data-analytics-id="l09flight-ground-software-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={resync}>Resynchronise</button></>}</p>
    </div>
  );

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="Pressing Send starts a chain: mission control builds a packet, checks it against a model of the spacecraft, a ground station radios it up, the flight computer checks it eight ways, and an EPS switch closes. Then telemetry has to come back to prove it."
      objectives={[
        "Describe the ground segment and the flight-software layers a command passes through, with the CT-REF-3U parts involved.",
        "Build and read a CCSDS space packet: primary-header fields, opcode, arguments and CRC.",
        "Explain each onboard check (length, header, CRC, APID, sequence, opcode, range, flight rules) and what it protects against.",
        "Estimate the command round-trip time hop by hop and say which hops dominate.",
        "Verify a command handler with a test campaign, and show that the tests catch an injected bug.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="flight computer" className="l01-hero-fs">
            {webgl && heroVisible ? (
              <HardwareStage label="CT-REF-3U with the flight computer (obc:U1) highlighted." className="ct-stage-fill" look="cinematic" focus="obc:U1" selectedPart="obc:U1" explode={0.55} xray reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={<div className="l01-hero-panel ct-glass"><p className="ct-panel-title"><Icon.Spacecraft /> Command console</p>{consoleUi(true)}</div>}
      visual={(active) => active === "wonder" ? (
        <div className="l01-visual">
          <FullscreenFrame label="flight computer and radio" className="l01-fs">
            {webgl ? <HardwareStage label="The UHF transceiver board (radio-uhf) receives the uplink; the OBC (obc:U1) executes it." className="ct-stage-fill" look="cinematic" focus="radio-uhf" selectedPart="radio-uhf" explode={0.5} reducedMotion={reduced} insets={{ top: 60, bottom: 40 }} />
              : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the data path in the next stages carries the same information.</p></div>}
            <div className="l05-hud"><b>UHF transceiver → flight computer</b><span>radio-uhf · UART (IF-DATA-003) · obc:U1</span></div>
          </FullscreenFrame>
        </div>
      ) : (
        <div className="l01-visual">
          <FullscreenFrame label="command data path" className="l01-fs">
            <div className="l09-dp-wrap"><DataPath verdict={last?.v ?? null} hops={lat.hops} nonce={nonce} reduced={reduced} commandLabel={last?.label ?? label} bytes={sent} twin={active === "experiment" ? (twinGo === null ? null : twinGo ? "go" : "no-go") : null} /></div>
          </FullscreenFrame>
        </div>
      )}
      models={["eps.balance-modes.l1", "battery.energy.l1", "runtime.hybrid.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[
        { key: "ccsds-133", citation: "CCSDS 133.0-B-2, Space Packet Protocol (Blue Book), 2020.", supports: "Primary-header layout used for the packets (version, type, APID, sequence flags and count, data length).", status: "Not yet verified", url: "https://public.ccsds.org/Pubs/133x0b2e1.pdf" },
        { key: "ccsds-232-1", citation: "CCSDS 232.1-B-2, Communications Operation Procedure-1 (Blue Book), 2010.", supports: "Sequence-controlled delivery and resynchronisation of telecommands (the console's sequence behaviour is a simplified analogue).", status: "Not yet verified", url: "https://public.ccsds.org/Pubs/232x1b2e2c1.pdf" },
        { key: "l09-dictionary", citation: "CT-REF-3U command dictionary (APIDs, opcodes, flight rules), this study.", supports: "Illustrative; CubeTwin contains no flight software and the registry assigns no APIDs.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Send. Then what?" lead="The operator presses Send and, a little later, telemetry shows the payload switch closed. Where does the time go?">
        <p className="ct-body">Make a guess before you look at the numbers.</p>
        <div className="l14-predict" role="radiogroup" aria-label="Your prediction">
          {predictions.map((p, i) => <button data-analytics-id="l09flight-ground-software-button-3" data-analytics-event="feature_use" key={p} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{p}</button>)}
        </div>
        {guess !== null && <p className="ct-body l09-reveal" role="status">{guess === 2 ? "Right." : "Not quite."} With the defaults, waiting on board is {(100 * (share("dispatch") + share("hk"))).toFixed(0)} % of the expected {fmtS(lat.expectedS)} round trip; light travel is {(100 * (share("prop-up") + share("prop-down"))).toFixed(3)} %. Software timing, not physics, sets how fast a spacecraft answers.</p>}
      </Stage>

      <Stage id="observe" title="Build a command and send it." lead="Every octet is computed by the packet model. Flip a bit, replay, break a flight rule: watch which check stops it.">
        {consoleUi(false)}
        <div className="l09-state" aria-label="Onboard state">
          <div><span>Mode</span><b>{onboard.mode}</b></div>
          <div><span>Payload duty</span><b>{onboard.payloadDutyPct} %</b></div>
          {onboard.switches.map((on, i) => { const id = (["LSW1", "LSW2", "LSW3", "LSW4", "LSW5", "LSW6"] as const)[i]!; return <div key={id} className={on ? "on" : "off"}><span>{id} · {LOAD_SWITCHES[id].load}</span><b>{on ? "on" : "off"}</b></div>; })}
        </div>
        <div className="ct-row"><button data-analytics-id="l09flight-ground-software-button-4" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={reset}>Reset the spacecraft and ground</button></div>
      </Stage>

      <Stage id="understand" title="Two segments, one software system." lead="The ground and the spacecraft are designed and verified together.">
        <Ideas items={[
          { key: "ground", title: "Ground segment", body: <p>Mission control holds the <b>command and telemetry database</b> (every command's fields, ranges and meaning), builds and logs packets, plans passes, and checks commands against a model of the spacecraft before uplink. The ground station modulates frames onto the UHF carrier during a pass (Studies 06 and 27).</p> },
          { key: "layers", title: "Flight-software layers", body: <p>From the bottom: a real-time kernel and drivers (radio UART, I²C to the EPS, Study 08); services (command handler, housekeeping, storage, time); applications (mode manager, payload control, fault management, Studies 26 and 32). The command handler is the gate between the radio and everything that acts.</p> },
          { key: "packets", title: "Packets", body: <p>A CCSDS space packet starts with six octets: version, type (telecommand or telemetry), APID (which onboard application), sequence count and data length. The data field carries the opcode and arguments; a CRC protects the whole packet against corruption.</p> },
          { key: "rules", title: "Flight rules", body: <p>A command can be perfectly formed and still dangerous. Flight rules encode what must never happen (switching off the computer that executes commands; powering the payload in safe mode). Some are enforced on board, others on the ground with a twin of the spacecraft.</p> },
          { key: "verify", title: "Integrated verification", body: <p>Unit tests check each function; integration tests check the handler with the EPS driver; software-in-the-loop runs the flight code against a simulated spacecraft; hardware-in-the-loop runs it on the real computer (Study 35). "Test as you fly": the ground software and the flight software are verified together, with the same command database.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Octets, checks and seconds." lead="Three small formulas decide what a command costs.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "N = 6 + n_{\\mathrm{data}} + 2,\\qquad L_{\\mathrm{field}} = n_{\\mathrm{data}} + 2 - 1", say: <>Packet length: six header octets, the data field (opcode and arguments) and two CRC octets. The header's length field stores the data-field length minus one. This command: N = {packet.length} octets.</> },
            { tex: "\\mathrm{CRC}(x) = x^{16} M(x) \\bmod (x^{16}+x^{12}+x^{5}+1)", say: <>The CRC is the remainder of the message polynomial divided by the CCITT generator (0x1021), with the register preset to 0xFFFF. It detects all single- and double-bit errors and all bursts up to 16 bits; a random corruption slips through with probability 2⁻¹⁶.</> },
            { tex: "t = \\frac{8(N+O)}{R_{\\uparrow}} + \\frac{d}{c} + \\frac{T_d}{2} + \\frac{9n+3}{f_{SCL}} + t_{ss} + \\frac{T_{hk}}{2} + \\frac{8(N_{tm}+O)}{R_{\\downarrow}} + \\frac{d}{c}", say: <>Expected round trip: serialisation, propagation, waiting for the dispatcher (uniform within its period), the I²C transfer to the EPS (Study 08), soft start, waiting for housekeeping, telemetry serialisation and propagation back. Worst case: replace each T/2 by T.</> },
          ]} />
          <VarTable caption="Timing inputs" rows={[
            { sym: "O", meaning: "frame overhead per packet", unit: "octet", value: 20, source: "assumption (link and frame layers)" },
            { sym: "R", meaning: "link rate (up and down)", unit: "bit/s", value: uplink, source: "slider; 9600 as in Study 06" },
            { sym: "d", meaning: "slant range at the elevation", unit: "km", value: (slant / 1000).toFixed(0), source: `coverage(): ${(ALT_M / 1000).toFixed(0)} km altitude, ${elev}°` },
            { sym: "T_d", meaning: "dispatcher period", unit: "s", value: tick, source: "slider" },
            { sym: "t_{ss}", meaning: "load-switch soft start", unit: "ms", value: (LOAD_SWITCHES.LSW3.softStartS * 1000).toFixed(2), source: "EPS L2 parameters (eps-l2.json)" },
            { sym: "T_{hk}", meaning: "housekeeping period", unit: "s", value: hkS, source: "slider" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">A command is a few octets with an address, a number that says which one it is, and a checksum. The spacecraft checks all three, then the rules, then acts. Most of the waiting is software waiting for its next turn, not the radio.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="The command handler." lead="The model's handler: each check returns early with its reason; only a command that passes all of them changes the state.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.handler.ts} extra={[{ label: "CRC-16", lang: "TypeScript", excerpt: excerpts.crc.ts }]} />
          <Note kind="honest" title="This is not flight software">CubeTwin contains no flight software (the registry marks it as planned). This handler is a teaching model with an illustrative command dictionary, tested in <span className="ct-mono">flightsw.test.ts</span>: the CRC against its published check value 0x29B1, every single-bit error in a real command, the header round trip and the test campaign below.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The handler is a list of questions asked in order: is it complete, uncorrupted, for us, the next one, a known command, with sensible values, allowed right now? Any "no" stops it.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Time the round trip, then check the command with the twin." lead="First see where the seconds go. Then ask the engine whether a payload-duty command is safe before it is ever sent.">
        <div className="l01-controls">
          <label className="ct-field"><span className="ct-field-head">Link rate<output>{(uplink / 1000).toFixed(1)} kbit/s</output></span>
            <select data-analytics-id="l09flight-ground-software-select-3" data-analytics-event="parameter_change" className="ct-select" value={uplink} onChange={(e) => setUplink(+e.target.value)}>{[1200, 9600, 19200].map((r) => <option key={r} value={r}>{(r / 1000).toFixed(1)} kbit/s</option>)}</select>
          </label>
          <Slider label="Elevation of the spacecraft" value={elev} min={5} max={89} step={1} onChange={setElev} format={(v) => `${v}° · ${(coverage(ALT_M, v).slantRangeM / 1000).toFixed(0)} km`} />
          <Slider label="Dispatcher period" value={tick} min={0.1} max={2} step={0.1} onChange={setTick} format={(v) => `${v.toFixed(1)} s`} />
          <Slider label="Housekeeping period" value={hkS} min={1} max={60} step={1} onChange={setHkS} format={(v) => `${v} s`} />
        </div>
        <div className="l09-bars" role="table" aria-label="Round-trip time by hop">
          {lat.hops.map((h) => (
            <div key={h.id} role="row" className={`l09-bar ${h.where}`}>
              <span role="cell">{h.label}</span>
              <span role="cell" className="l09-bar-track"><i style={{ width: `${Math.max(0.4, (100 * h.worstS) / lat.worstS)}%` }} className="worst" /><i style={{ width: `${Math.max(0.4, (100 * h.expectedS) / lat.worstS)}%` }} /></span>
              <span role="cell" className="ct-mono">{fmtS(h.expectedS)}{h.worstS > h.expectedS ? ` · ≤ ${fmtS(h.worstS)}` : ""}</span>
            </div>
          ))}
        </div>
        <div className="l14-readouts">
          <Readout label="Expected round trip" value={lat.expectedS} unit="s" d={2} tone="data" m="l09-expected" />
          <Readout label="Worst case" value={lat.worstS} unit="s" d={2} tone="data" />
        </div>
        <h3 className="ct-h3">The twin check: is this command safe?</h3>
        <p className="ct-body">The command <span className="ct-mono">EPS_SET_PAYLOAD_DUTY {duty}</span> is well-formed and allowed. Mission control runs the engine for 24 hours with it before uplink. Flight rule: the battery never goes below the reserve ({(reserve * 100).toFixed(0)} % SOC) and the spacecraft never falls into safe mode.</p>
        <div className="l01-controls">
          <Slider label="Commanded payload duty" value={duty} min={0} max={80} step={5} onChange={setDuty} format={(v) => `${v} % of each orbit`} />
          <label className="ct-field"><span className="ct-field-head">Attitude during the plan</span>
            <select data-analytics-id="l09flight-ground-software-select-4" data-analytics-event="parameter_change" className="ct-select" value={att} onChange={(e) => setAtt(e.target.value as AttitudeMode)}>{(["sun-face", "nadir", "inertial"] as AttitudeMode[]).map((a) => <option key={a} value={a}>{ATTITUDE_LABEL[a]}</option>)}</select>
          </label>
        </div>
        {twinRun ? (
          <>
            <LineChart title="Predicted battery state of charge over 24 hours with the command" xLabel="hours" yLabel="SOC" yUnit="%" xUnit="h" fluid table yMin={0} yMax={100}
              thresholds={[{ y: reserve * 100, label: "reserve", color: "#ffc53d" }]}
              series={[{ id: "soc", label: `SOC, payload ${duty} %, ${ATTITUDE_LABEL[att].toLowerCase()}`, color: "#45e0a8", points: twinRun.samples.filter((_, i) => i % 2 === 0).map((s) => ({ x: s.t / 3600, y: s.soc * 100 })) }]} />
            <div className="l14-readouts">
              <Readout label="Minimum SOC" value={twinRun.metrics.minSoc * 100} unit="%" d={1} tone={twinGo ? "nominal" : "fault"} m="l09-minsoc" />
              <Readout label="Safe-mode entries" value={twinRun.metrics.safeEntries} d={0} tone={twinRun.metrics.safeEntries ? "fault" : "nominal"} />
            </div>
            <p className={`l09-verdict ${twinGo ? "pass" : "fail"}`} role="status"><b>{twinGo ? "GO" : "NO-GO"}</b> {twinGo ? "The predicted day stays within the flight rules; the command may be uplinked." : "The engine predicts a flight-rule violation; mission control refuses to uplink this command."}</p>
          </>
        ) : <p className="ct-small" role="status">The engine is flying the 24-hour plan…</p>}
        <div className="ct-grid-2">
          <Launch href="/research/requirements-budgets-lifecycle" title="Study 06: energy and data budgets" kind="lesson">Where the 9.6 kbit/s and the passes come from.</Launch>
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">The same engine, with load scheduling and safe mode.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Test the handler, then test the tests." lead="Eleven cases, run now in your browser against the handler. Then a broken handler: do the tests notice?">
        <div className="ct-row">
          <button data-analytics-id="l09flight-ground-software-button-5" data-analytics-event="feature_use" type="button" className="ct-btn primary small" onClick={() => runTests(false)}>Run the campaign</button>
          <button data-analytics-id="l09flight-ground-software-button-6" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => runTests(true)}>Run it against a broken handler</button>
        </div>
        {ran && (
          <>
            <p className={`l09-verdict ${ran.results.every((r) => r.pass) ? "pass" : "fail"}`} role="status"><b>{ran.results.filter((r) => r.pass).length} / {ran.results.length} pass</b> {ran.mutant ? "Broken handler (it skips the sequence check): the replay and gap tests fail, so the campaign catches the bug." : "Every check rejects what it should and only what it should."}</p>
            <div className="ct-table-wrap">
              <table className="ct-table l09-tests">
                <caption className="ct-sr">Test campaign results</caption>
                <thead><tr><th scope="col">Test</th><th scope="col">Case</th><th scope="col">Expected</th><th scope="col">Actual</th><th scope="col">Result</th></tr></thead>
                <tbody>{ran.results.map((r) => <tr key={r.id}><td className="ct-mono">{r.id}</td><td>{r.title}<br /><span className="ct-small">{r.reason}</span></td><td>{r.expected}</td><td>{r.actual}</td><td><span className={`ct-chip ${r.pass ? "nominal" : "fault"}`}><i />{r.pass ? "Pass" : "Fail"}</span></td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
        <AtLevel min="research">
          <Note kind="limitation">Verification here means the handler does what its specification says; it does not show the specification is right, nor that real flight code behaves like this model. Not modelled: frame layer and COP-1 retransmission, authentication and encryption (CCSDS SDLS), time-tagged commands, onboard queues and priorities, radio bit-error statistics. The twin check uses the L1 engine (Study 14's models) with the payload as a duty fraction of each orbit.</Note>
        </AtLevel>
        <OnlyAt level="engineering"><Note kind="limitation">This verifies the model's handler against its specification. Retransmission, authentication and time-tagged commands are not modelled.</Note></OnlyAt>
      </Stage>

      <Stage id="research" title="Harder questions." lead="Where command and verification engineering goes next.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Retransmission</h3><p>With a 10⁻⁵ bit-error rate, how often is a {packet.length}-octet command corrupted? Design a COP-1-like retransmission that keeps the sequence counts in step without executing anything twice.</p><span className="ct-chip data">Packet model</span></li>
          <li><h3 className="ct-h3">Authentication</h3><p>A CRC stops noise, not an attacker. Where would a message authentication code go in this packet, and what does it cost in octets and uplink time?</p><span className="ct-chip warning">Needs a security model</span></li>
          <li><h3 className="ct-h3">Coverage of the campaign</h3><p>Write a mutant the eleven tests do not catch (for example, a wrong flight rule for a different channel). Then add the test that catches it.</p><span className="ct-chip data">Mutation testing</span></li>
        </ol>
        <div className="ct-grid-2">
          <Launch href="/research/firmware-sensors-interfaces" title="Study 08: I²C and drivers" kind="lesson">The bus the command crosses to reach the EPS.</Launch>
          <Launch href={links.hardware} title="Find obc:U1 and radio-uhf:U1" kind="hardware">The flight computer and the radio in 3D.</Launch>
        </div>
      </Stage>
    </LessonShell>
  );
}

