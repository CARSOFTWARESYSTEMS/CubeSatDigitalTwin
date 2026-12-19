"use client";
// The Download button of the Battery Digital Twin and its dialog: the standalone package "CubeTwin — Battery Digital
// Twin" as a versioned ZIP, offered only after the reader accepts its licence. Every fact the dialog shows (version,
// file, size, SHA-256, licence and its status) is read from the release manifest that
// scripts/build-battery-release.mjs writes next to the ZIP (/downloads/battery-twin-release.json), and the licence,
// third-party notices and engineering disclaimer it shows are the files of that same package, copied next to it;
// nothing is typed in here. Without a manifest (the package was not built on this server, or the site does not offer
// it) the dialog says so and offers no download.
// The acceptance is a click-through in the browser: the ZIP is a static file, so its address alone also fetches it.
// No account, no record of the acceptance and no personal data.
// Same modal pattern as the site's other dialog (apps/web/src/auth/DemoAccessDialog.tsx): native <dialog>, focus
// kept inside, Escape and the backdrop close it, a bottom sheet on phones.
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import DocText from "./DocText";

export const RELEASE_MANIFEST_URL = "/downloads/battery-twin-release.json";

/** The release manifest (written by scripts/build-battery-release.mjs). */
export interface BatteryRelease {
  schema: "cubetwin.battery-release/1";
  name: string;
  version: string;
  file: string;
  bytes: number;
  sha256: string;
  files: number;
  commit: string;
  sourceDate: string;
  node: string;
  /** The requirement in words, e.g. "Node.js 22 LTS (22.12 or later) with npm". */
  requires?: string;
  platforms: readonly string[];
  /** "dirty": built from the base commit plus uncommitted changes. */
  workingTree?: "clean" | "dirty";
  /** Where the ZIP was unpacked into an empty folder and installed, type-checked, tested, built and served. */
  verified?: { platform: string; node: string; npm: string; date: string; steps: { step: string; ok: boolean; testsPassed?: number }[] };
  /** The package's licence and its status ("draft" until the owner approves it). */
  licence?: { name: string; version: string; status: string; copyrightVerified: boolean; publicDistribution: boolean; commercialEnquiries?: string };
  /** Paths under /downloads/ of the documents shown before the download. */
  documents?: { licence: string; thirdParty: string; disclaimer: string };
}

const IN_STANDALONE = import.meta.env.VITE_CUBETWIN_STANDALONE === "1";
const STANDALONE_VERSION = (import.meta.env.VITE_CUBETWIN_RELEASE as string | undefined) ?? "";
const LICENCE_NAME = "CubeTwin Educational Use Licence (Non-Commercial)";

function isRelease(x: unknown): x is BatteryRelease {
  const r = x as Partial<BatteryRelease> | null;
  return !!r && r.schema === "cubetwin.battery-release/1" && typeof r.version === "string" && typeof r.file === "string" && /^[^/\\]+\.zip$/.test(r.file)
    && typeof r.bytes === "number" && r.bytes > 0 && typeof r.sha256 === "string" && /^[0-9a-f]{64}$/.test(r.sha256) && Array.isArray(r.platforms);
}

type Load = { state: "idle" | "loading" } | { state: "ready"; release: BatteryRelease } | { state: "missing" };

let cached: Promise<BatteryRelease | null> | null = null;
function loadRelease(): Promise<BatteryRelease | null> {
  cached ??= fetch(RELEASE_MANIFEST_URL, { cache: "no-cache" })
    .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? r.json() : null))
    .then((j: unknown) => (isRelease(j) ? j : null))
    .catch(() => null);
  return cached;
}

const OS: Record<string, string> = { darwin: "macOS", win32: "Windows", linux: "Linux" };
/** One line from the verification record, e.g. "Clean install, type check, 117 tests, build and preview passed on macOS arm64, Node v22.22.2 (2026-12-13)". */
function verifiedText(v: NonNullable<BatteryRelease["verified"]>): string {
  const ok = v.steps.every((s) => s.ok);
  const tests = v.steps.find((s) => s.testsPassed !== undefined)?.testsPassed;
  const [os, arch] = v.platform.split(" ");
  return `${ok ? "Clean install, type check, " : "Verification failed: install, type check, "}${tests !== undefined ? `${tests} tests` : "tests"}, build and preview ${ok ? "passed" : ""} on ${OS[os ?? ""] ?? os} ${arch ?? ""}, Node ${v.node} (${v.date})`.replace(/\s+/g, " ");
}

// How to run the downloaded package: the steps of the package's README ("Run it, step by step"), for one system at a
// time, each command with Copy. Keep the two in step.
type RunOs = "mac" | "windows" | "linux";
const RUN_OS: readonly { key: RunOs; label: string }[] = [{ key: "mac", label: "macOS" }, { key: "windows", label: "Windows" }, { key: "linux", label: "Linux" }];
const NODE_DOWNLOAD = "https://nodejs.org/en/download";
/** The reader's system, to open on its steps; macOS when it cannot be told (a phone, for one). */
function guessOs(): RunOs {
  if (typeof navigator === "undefined") return "mac";
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = `${n.userAgentData?.platform ?? ""} ${n.platform ?? ""} ${n.userAgent ?? ""}`;
  if (/Win(dows|32|64)/.test(p)) return "windows";
  if (/Linux|X11|CrOS/.test(p) && !/Android/.test(p)) return "linux";
  return "mac";
}
interface RunStep { title: string; text?: ReactNode; lines?: readonly string[] }
function runSteps(os: RunOs, file: string): RunStep[] {
  const folder = file.replace(/\.zip$/, "");
  const nodejs = <a className="ct-link" href={NODE_DOWNLOAD} target="_blank" rel="noopener noreferrer">nodejs.org</a>;
  const open = <>Then open <span className="ct-mono">http://localhost:5173</span> in your browser.</>;
  const check = <>Then check Node.js; it should print v22.12 or later:</>;
  if (os === "windows") return [
    { title: "Install Node.js 22 LTS (once)", text: <>On {nodejs}, choose version 22 (LTS), download the Windows Installer (.msi) and run it.</> },
    { title: "Open PowerShell", text: <>Open the Start menu, type <b>PowerShell</b> and press Enter. If it was open before you installed Node.js, close it and open it again. {check}</>, lines: ["node -v"] },
    { title: "Unzip the package", text: <>The ZIP is in your Downloads folder.</>, lines: ["cd $HOME\\Downloads", `Expand-Archive ".\\${file}" -DestinationPath . -Force`, `cd .\\${folder}`] },
    { title: "Install the dependencies (once)", text: <>About 250 MB, a minute or two. Type <span className="ct-mono">npm.cmd</span>, not npm: PowerShell may refuse plain npm.</>, lines: ["npm.cmd ci"] },
    { title: "Start the app", text: <>{open} Keep PowerShell open while you use it; Ctrl+C stops it.</>, lines: ["npm.cmd run dev"] },
  ];
  const mac = os === "mac";
  return [
    { title: "Install Node.js 22 LTS (once)", text: mac ? <>On {nodejs}, choose version 22 (LTS), download the macOS Installer (.pkg) and run it.</> : <>From {nodejs}. A distribution's own nodejs package is often older than 22.12.</> },
    { title: mac ? "Open Terminal" : "Open a terminal", text: <>{mac ? <>Press ⌘ Space, type <b>Terminal</b> and press Return. </> : null}{check}</>, lines: ["node -v"] },
    { title: "Unzip the package", text: <>The ZIP is in your Downloads folder.</>, lines: ["cd ~/Downloads", `unzip -o "${file}"`, `cd ${folder}`] },
    { title: "Install the dependencies (once)", text: <>About 250 MB, a minute or two.</>, lines: ["npm ci"] },
    { title: "Start the app", text: <>{open} Keep {mac ? "Terminal" : "the terminal"} open while you use it; Ctrl+C stops it.</>, lines: ["npm run dev"] },
  ];
}

export const formatBytes = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

type DocKey = "licence" | "thirdParty" | "disclaimer";
const DOCS: Record<DocKey, { title: string; link: string }> = {
  licence: { title: "Educational Use Licence", link: "View Educational Use Licence" },
  thirdParty: { title: "Third-Party Notices", link: "View Third-Party Notices" },
  disclaimer: { title: "Engineering Disclaimer", link: "View Engineering Disclaimer" },
};
const docCache = new Map<string, Promise<string | null>>();
function loadDoc(path: string): Promise<string | null> {
  let p = docCache.get(path);
  if (!p) { p = fetch(`/downloads/${path}`, { cache: "no-cache" }).then((r) => (r.ok ? r.text() : null)).catch(() => null); docCache.set(path, p); }
  return p;
}

function DownloadIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5 12 15.5 17 10.5M5 19.5h14" /></svg>;
}
function CloseIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
}

/** The Download button; `label` keeps it short in a crowded header. */
export function ReleaseButton({ className = "", label = "Download", small = true }: { className?: string; label?: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`ct-btn${small ? " small" : ""} bt-dl-btn ${className}`} aria-haspopup="dialog" onClick={() => setOpen(true)}
        data-analytics-id="battery-release-open" data-analytics-event="feature_use">
        <DownloadIcon />{IN_STANDALONE ? "About this package" : label}
      </button>
      {open && <ReleaseDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** How to run the package once it is downloaded, with a way back to the download. */
function RunView({ file, started, onBack }: { file: string; started: boolean; onBack: () => void }) {
  const [os, setOs] = useState<RunOs>(guessOs);
  const [copied, setCopied] = useState<number | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  const folder = file.replace(/\.zip$/, "");
  const copy = (i: number, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => { setCopied(i); setTimeout(() => setCopied((c) => (c === i ? null : c)), 1600); }, () => {});
  };
  const npm = os === "windows" ? "npm.cmd" : "npm";
  const cd = os === "windows" ? `cd $HOME\\Downloads\\${folder}` : `cd ~/Downloads/${folder}`;
  return (
    <>
      <button ref={back} data-analytics-id="battery-release-run-back" data-analytics-event="feature_use" type="button" className="bt-dl-back" onClick={onBack}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>Back to the download
      </button>
      <h3 className="bt-dl-title">How to run it</h3>
      {started
        ? <p className="bt-dl-p" role="status"><b>Download started:</b> <span className="ct-mono">{file}</span>. When it has finished, follow these steps on the same computer.</p>
        : <p className="bt-dl-p">On a desktop or laptop computer. The first time takes about 15 minutes and needs the internet once; after that the app runs offline.</p>}
      <div className="ct-seg bt-dl-os" role="radiogroup" aria-label="Your computer">
        {RUN_OS.map((o) => <button data-analytics-id="battery-release-run-os" data-analytics-event="feature_use" key={o.key} type="button" role="radio" aria-checked={os === o.key} onClick={() => setOs(o.key)}>{o.label}</button>)}
      </div>
      <ol className="bt-dl-steps">
        {runSteps(os, file).map((s, i) => (
          <li key={`${os}-${i}`}>
            <p className="bt-dl-step">{s.title}</p>
            {s.text && <p className="bt-dl-p">{s.text}</p>}
            {s.lines && (
              <div className="bt-dl-cmd">
                <pre className="ct-mono">{s.lines.map((l, j) => <span key={j}>{l}</span>)}</pre>
                <button data-analytics-id="battery-release-run-copy" data-analytics-event="feature_use" type="button" className="ct-btn small" aria-label={`Copy the command${s.lines.length > 1 ? "s" : ""} of step ${i + 1}`} onClick={() => copy(i, s.lines!.join("\n"))}>{copied === i ? "Copied" : "Copy"}</button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="bt-dl-p bt-dl-quiet">Next time, only: <span className="ct-mono">{cd}</span>, then <span className="ct-mono">{npm} run dev</span>.</p>
      <p className="bt-dl-p bt-dl-quiet">Downloaded it more than once? Your browser may have named the file <span className="ct-mono">{folder} (1).zip</span>: use that name in the unzip line. The README inside the ZIP has these steps, the optional PyBaMM experiment and troubleshooting.</p>
    </>
  );
}

/** A document of the package inside the dialog, with a way back. */
function DocView({ path, title, onBack }: { path: string; title: string; onBack: () => void }) {
  const [text, setText] = useState<string | null | undefined>(undefined);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); let live = true; void loadDoc(path).then((t) => { if (live) setText(t); }); return () => { live = false; }; }, [path]);
  return (
    <>
      <button ref={back} data-analytics-id="battery-release-doc-back" data-analytics-event="feature_use" type="button" className="bt-dl-back" onClick={onBack}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>Back to the download
      </button>
      <h3 className="bt-dl-title">{title}</h3>
      {text === undefined && <p className="bt-dl-p bt-dl-quiet" role="status">Loading…</p>}
      {text === null && <p className="bt-dl-p" role="status">This document could not be loaded. It is also inside the ZIP.</p>}
      {text && <div className="bt-dl-doc" tabIndex={0} aria-label={title}><DocText text={text} skipTitle /></div>}
    </>
  );
}

export function ReleaseDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const acceptId = useId();
  const [load, setLoad] = useState<Load>({ state: IN_STANDALONE ? "idle" : "loading" });
  const [copied, setCopied] = useState(false);
  const [doc, setDoc] = useState<DocKey | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [started, setStarted] = useState(false);
  const [view, setView] = useState<"form" | "run">("form");
  const runButton = useRef<HTMLButtonElement>(null);
  const wasRun = useRef(false);
  const docButtons = useRef<Partial<Record<DocKey, HTMLButtonElement | null>>>({});
  const lastDoc = useRef<DocKey | null>(null);

  useEffect(() => {
    if (IN_STANDALONE) return;
    let live = true;
    void loadRelease().then((r) => { if (live) setLoad(r ? { state: "ready", release: r } : { state: "missing" }); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    if (!dialog.open) { if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", ""); }
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousOverflow;
      if (typeof dialog.close === "function") { if (dialog.open) dialog.close(); } else dialog.removeAttribute("open");
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, []);

  // Into or out of the run steps: the panel starts at the top; back from them, focus returns to their link.
  useEffect(() => {
    panelRef.current?.scrollTo?.({ top: 0 });
    if (view === "form" && wasRun.current) runButton.current?.focus({ preventScroll: true });
    wasRun.current = view === "run";
  }, [view]);

  // Back from a document: focus returns to the link that opened it.
  useEffect(() => { if (doc === null && lastDoc.current) docButtons.current[lastDoc.current]?.focus({ preventScroll: true }); }, [doc]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (e.key === "Escape" && typeof dialogRef.current?.showModal !== "function") { onClose(); return; }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0]!, last = items[items.length - 1]!, cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === panelRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (cur === last || !panelRef.current.contains(cur))) { e.preventDefault(); first.focus(); }
  };

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => {});
  };

  const r = load.state === "ready" ? load.release : null;
  const licenceName = r?.licence?.name ?? LICENCE_NAME;
  const pending = !!r && (!r.licence || r.licence.status !== "approved" || !r.licence.publicDistribution);
  const download = () => {
    if (!r || !accepted) return;
    const a = document.createElement("a");
    a.href = `/downloads/${encodeURIComponent(r.file)}`;
    a.download = r.file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStarted(true);
    setView("run");
  };
  const openDoc = (k: DocKey) => { lastDoc.current = k; setDoc(k); };

  return createPortal(
    <dialog ref={dialogRef} className="bt-dl-dialog" aria-labelledby={titleId} onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); if (doc) setDoc(null); else if (view === "run") setView("form"); else onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} className="bt-dl-panel" tabIndex={-1}>
        <button data-analytics-id="battery-release-close" data-analytics-event="feature_use" type="button" className="bt-dl-close" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        {IN_STANDALONE ? (
          <>
            <p className="ct-eyebrow">Standalone package · runs on your computer</p>
            <h2 id={titleId} className="bt-dl-title">CubeTwin — Battery Digital Twin</h2>
            <p className="bt-dl-p">You are running the downloaded package{STANDALONE_VERSION ? <> , version <b className="ct-mono">{STANDALONE_VERSION}</b></> : null}. Everything here runs on this computer: no account, no network and no Python are needed.</p>
            <p className="bt-dl-p">Its README lists the commands to test, build and re-package it, and the release manifest inside the ZIP holds the SHA-256 of every file.</p>
            <p className="bt-dl-p"><b>{LICENCE_NAME}</b>: for educational use only; commercial use prohibited.</p>
            <div className="bt-dl-actions">
              <a className="ct-btn small" href="/about">About / Contact Us</a>
              <a className="ct-btn small primary" href="/licence">View Licence</a>
            </div>
          </>
        ) : doc && r?.documents ? (
          <>
            <p className="ct-eyebrow" id={titleId}>Download CubeTwin — Battery Digital Twin</p>
            <DocView path={r.documents[doc]} title={DOCS[doc].title} onBack={() => setDoc(null)} />
          </>
        ) : view === "run" && r ? (
          <>
            <p className="ct-eyebrow" id={titleId}>Download CubeTwin — Battery Digital Twin</p>
            <RunView file={r.file} started={started} onBack={() => setView("form")} />
            <div className="bt-dl-actions">
              <button data-analytics-id="battery-release-run-close" data-analytics-event="feature_close" type="button" className="ct-btn small primary" onClick={onClose}>Done</button>
            </div>
          </>
        ) : (
          <>
            <h2 id={titleId} className="bt-dl-title">Download CubeTwin — Battery Digital Twin</h2>
            <p className="bt-dl-sub">For Educational Use Only</p>
            <p className="bt-dl-p">Download the standalone Battery Digital Twin source code to learn, explore and build satellite battery digital twins. Commercial use, commercial product development and unauthorised redistribution of the covered software are prohibited.</p>
            {load.state === "loading" && <p className="bt-dl-p bt-dl-quiet" role="status">Reading the release manifest…</p>}
            {load.state === "missing" && (
              <div className="bt-dl-missing" role="status">
                <p className="bt-dl-p"><b>The package is not available on this server yet.</b> No release manifest was found at <span className="ct-mono">{RELEASE_MANIFEST_URL}</span>, so no download is offered.</p>
                {import.meta.env.DEV && <p className="bt-dl-p bt-dl-quiet">Developers: build it with <code className="ct-mono">npm run release:battery</code>, then open this dialog again.</p>}
              </div>
            )}
            {r && (
              <>
                {r.documents && (
                  <ul className="bt-dl-docs">
                    {(Object.keys(DOCS) as DocKey[]).map((k) => (
                      <li key={k}><button ref={(el) => { docButtons.current[k] = el; }} data-analytics-id={`battery-release-doc-${k}`} data-analytics-event="feature_open" type="button" onClick={() => openDoc(k)}>{DOCS[k].link}</button></li>
                    ))}
                    <li><button ref={runButton} data-analytics-id="battery-release-run" data-analytics-event="feature_open" type="button" onClick={() => setView("run")}>How to run it</button></li>
                  </ul>
                )}
                {pending && <p className="bt-dl-pending" role="note"><b>Licence pending approval.</b> The licence is a draft until the copyright holder approves it; this build is for review, not a public release.</p>}
                <details className="bt-dl-details">
                  <summary data-analytics-id="battery-release-details" data-analytics-event="feature_open">Package details · version {r.version} · {formatBytes(r.bytes)}</summary>
                  <dl className="bt-dl-facts">
                    <div><dt>File</dt><dd className="ct-mono">{r.file}</dd></div>
                    <div><dt>Size</dt><dd>{formatBytes(r.bytes)} <span className="bt-dl-quiet">· {r.files} files · source only, no node_modules</span></dd></div>
                    <div><dt>Requires</dt><dd>{r.requires ?? `Node.js ${r.node}`}, on {r.platforms.join(", ")}; a desktop or laptop computer</dd></div>
                    <div><dt>Licence</dt><dd>{licenceName}{r.licence ? ` ${r.licence.version}` : ""}</dd></div>
                    <div><dt>Built from</dt><dd><span className="ct-mono">{r.commit.slice(0, 12)} · {r.sourceDate.slice(0, 10)}</span>{r.workingTree === "dirty" && <span className="bt-dl-quiet"> · with uncommitted changes (not a tagged release)</span>}</dd></div>
                    {r.verified && <div><dt>Checked</dt><dd>{verifiedText(r.verified)}</dd></div>}
                    <div className="bt-dl-sha"><dt>SHA-256</dt><dd><code className="ct-mono">{r.sha256}</code>
                      <button data-analytics-id="battery-release-copy-sha" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => copy(r.sha256)}>{copied ? "Copied" : "Copy"}</button></dd></div>
                  </dl>
                </details>
                <label className="bt-dl-accept" htmlFor={acceptId}>
                  <input id={acceptId} type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)}
                    data-analytics-id="battery-release-accept" data-analytics-event="feature_use" />
                  <span>I have read and agree to the {licenceName}. I understand that the covered software is provided exclusively for educational and non-commercial academic learning purposes.</span>
                </label>
                {started && <p className="bt-dl-p bt-dl-quiet" role="status">Download started: {r.file}. <button data-analytics-id="battery-release-run-again" data-analytics-event="feature_open" type="button" className="bt-dl-inline" onClick={() => setView("run")}>How to run it</button></p>}
              </>
            )}
            <div className="bt-dl-actions">
              <button data-analytics-id="battery-release-cancel" data-analytics-event="feature_close" type="button" className="ct-btn small" onClick={onClose}>{r ? "Cancel" : "Close"}</button>
              {r && (
                <button data-analytics-id="battery-release-download" data-analytics-event="file_download" type="button" className="ct-btn small primary" disabled={!accepted} aria-disabled={!accepted} onClick={download}>
                  <DownloadIcon />Accept &amp; Download
                </button>
              )}
            </div>
            <p className="bt-dl-p bt-dl-quiet bt-dl-phone">A phone or tablet browser can download the file but cannot build or run the package: that needs Node.js on a computer.</p>
            <p className="bt-dl-p bt-dl-quiet">Simulation only: no physical battery, sensor or telemetry link is connected.</p>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
