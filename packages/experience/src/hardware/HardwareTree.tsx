// Hierarchy of the CT-REF-3U hardware registry: physical (what is bolted to what) or
// functional (subsystem → assemblies). Large boards group their parts by kind.
import { useEffect, useMemo, useRef, useState } from "react";
import { hardwareById, physicalPath, type HardwareRecord } from "@cubetwin/core";
import { ROOT_ID, SUBSYSTEMS, kindLabel, physicalChildren, searchRecords, subsystemRoots } from "./model";

interface Props {
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

type View = "physical" | "functional";

interface Node { key: string; label: string; record: HardwareRecord | null; children: () => Node[]; count?: number }

const GROUP_AT = 24;

function recordNode(r: HardwareRecord): Node {
  return {
    key: r.id, label: r.name, record: r,
    children: () => {
      const kids = physicalChildren(r.id);
      if (kids.length < GROUP_AT || r.level < 2) return kids.map(recordNode);
      const byKind = new Map<string, HardwareRecord[]>();
      for (const k of kids) { const l = kindLabel(k.kind); byKind.set(l, [...(byKind.get(l) ?? []), k]); }
      return [...byKind].map(([label, list]) => (list.length === 1 ? recordNode(list[0]!) : { key: `${r.id}::${label}`, label, record: null, count: list.length, children: () => list.map(recordNode) }));
    },
  };
}

function functionalRoot(): Node[] {
  return SUBSYSTEMS.map((s) => ({ key: `fn::${s.id}`, label: s.name, record: s, children: () => subsystemRoots(s.id).map(recordNode) }));
}

function Row({ node, depth, open, toggle, selected, hovered, onSelect, onHover, rowRef }: {
  node: Node; depth: number; open: boolean; toggle: () => void; selected: string | null; hovered: string | null;
  onSelect: (id: string) => void; onHover: (id: string | null) => void; rowRef?: (el: HTMLButtonElement | null) => void;
}) {
  const r = node.record;
  const hasKids = useMemo(() => node.children().length > 0, [node]);
  const isSel = !!r && r.id === selected;
  return (
    <div className="ctk-hw-row-wrap" role="none">
      <button data-analytics-id="hardware-tree-button-1" data-analytics-event="feature_use"
        ref={rowRef}
        type="button"
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={hasKids ? open : undefined}
        aria-selected={isSel}
        className={`ctk-hw-row${isSel ? " sel" : ""}${r && r.id === hovered ? " hov" : ""}${r ? "" : " group"}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => { if (r) onSelect(r.id); if (hasKids && (!r || !open || isSel)) toggle(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight" && hasKids && !open) { e.preventDefault(); toggle(); } if (e.key === "ArrowLeft" && open) { e.preventDefault(); toggle(); } }}
        onPointerEnter={() => onHover(r?.id ?? null)}
        onPointerLeave={() => onHover(null)}
      >
        <span className={`ctk-hw-chev${hasKids ? "" : " none"}${open ? " open" : ""}`} aria-hidden="true" onClick={(e) => { if (hasKids && r) { e.stopPropagation(); toggle(); } }}>▸</span>
        <span className="ctk-hw-row-name">{node.label}{node.count ? <span className="ctk-hw-count"> {node.count}</span> : null}</span>
        {r && r.level >= 2 && <span className="ctk-hw-row-fid" title="Visual / behavioural fidelity now">{r.fidelity.visual}·{r.fidelity.behavioral}</span>}
      </button>
    </div>
  );
}

function Branch({ nodes, depth, expanded, setExpanded, ...p }: Props & { nodes: Node[]; depth: number; expanded: Set<string>; setExpanded: (f: (s: Set<string>) => Set<string>) => void; selRef: (el: HTMLButtonElement | null) => void }) {
  return (
    <div role="group">
      {nodes.map((n) => {
        const open = expanded.has(n.key);
        return (
          <div key={n.key}>
            <Row node={n} depth={depth} open={open} selected={p.selected} hovered={p.hovered} onSelect={p.onSelect} onHover={p.onHover}
              rowRef={n.record?.id === p.selected ? p.selRef : undefined}
              toggle={() => setExpanded((s) => { const x = new Set(s); if (x.has(n.key)) x.delete(n.key); else x.add(n.key); return x; })} />
            {open && <Branch nodes={n.children()} depth={depth + 1} expanded={expanded} setExpanded={setExpanded} {...p} />}
          </div>
        );
      })}
    </div>
  );
}

export default function HardwareTree(p: Props) {
  const [view, setView] = useState<View>("physical");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([ROOT_ID]));
  const roots = useMemo<Node[]>(() => (view === "physical" ? [recordNode(hardwareById(ROOT_ID)!)] : functionalRoot()), [view]);
  const selEl = useRef<HTMLButtonElement | null>(null);

  // Open the path to the selection (both views) and bring it into view.
  useEffect(() => {
    if (!p.selected) return;
    const path = physicalPath(p.selected).map((r) => r.id);
    const sel = hardwareById(p.selected);
    setExpanded((s) => {
      const x = new Set(s);
      for (const id of path.slice(0, -1)) {
        x.add(id);
        const kids = physicalChildren(id);
        if (kids.length >= GROUP_AT && (hardwareById(id)?.level ?? 0) >= 2) { const next = path[path.indexOf(id) + 1]; const k = next ? hardwareById(next) : null; if (k) x.add(`${id}::${kindLabel(k.kind)}`); }
      }
      if (sel?.subsystem) x.add(`fn::${sel.subsystem}`);
      return x;
    });
    const t = setTimeout(() => selEl.current?.scrollIntoView({ block: "nearest" }), 60);
    return () => clearTimeout(t);
  }, [p.selected]);

  const results = useMemo(() => searchRecords(query), [query]);
  return (
    <div className="ctk-hw-tree-inner">
      <div className="ctk-hw-seg" role="radiogroup" aria-label="Hierarchy">
        {(["physical", "functional"] as const).map((v) => (
          <button data-analytics-id="hardware-tree-button-2" data-analytics-event="view_mode_change" key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v === "physical" ? "Physical" : "Functional"}</button>
        ))}
      </div>
      <label className="ctk-hw-search">
        <span className="ctk-visually-hidden">Search parts</span>
        <input data-analytics-id="hardware-tree-input-1" data-analytics-event="search" type="search" placeholder="Search 500+ parts, e.g. MPPT, U801, thermistor" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {query.trim() ? (
        <div className="ctk-hw-results" role="listbox" aria-label="Search results">
          {results.length === 0 && <p className="ctk-muted ctk-small">No part matches “{query}”.</p>}
          {results.map((r) => (
            <button data-analytics-id="hardware-tree-button-3" data-analytics-event="feature_use" key={r.id} type="button" role="option" aria-selected={r.id === p.selected} className={`ctk-hw-row${r.id === p.selected ? " sel" : ""}`}
              onClick={() => p.onSelect(r.id)} onPointerEnter={() => p.onHover(r.id)} onPointerLeave={() => p.onHover(null)}>
              <span className="ctk-hw-row-name">{r.name}<span className="ctk-hw-row-id">{r.id}</span></span>
            </button>
          ))}
        </div>
      ) : (
        <div className="ctk-hw-treebox" role="tree" aria-label={`${view === "physical" ? "Physical" : "Functional"} hardware hierarchy`}>
          <Branch nodes={roots} depth={0} expanded={expanded} setExpanded={setExpanded} selRef={(el) => { selEl.current = el; }} {...p} />
        </div>
      )}
    </div>
  );
}
