// The package's licence documents (LICENSE, DISCLAIMER.md, THIRD_PARTY_NOTICES.md, …) as readable text, in the
// standalone package's Licence page and in the site's download dialog. Only the markdown these files use: headings,
// paragraphs, "- " lists, "> " notes, tables, `code`, **bold**, <url> and [text](url). Links open in a new tab.
import { Fragment, type ReactNode } from "react";
import "./doc-text.css";

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|<https?:\/\/[^>\s]+>|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)<>|]+[^\s)<>|.,;:])/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("`")) return <code key={i} className="ct-mono">{part.slice(1, -1)}</code>;
    if (part.startsWith("**")) return <b key={i}>{part.slice(2, -2)}</b>;
    const md = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    const href = md ? md[2]! : part.replace(/^<|>$/g, "");
    return <a key={i} className="ct-link" href={href} target="_blank" rel="noopener noreferrer">{md ? md[1] : href.replace(/^https:\/\//, "")}</a>;
  });
}

type Block = { kind: "h"; level: number; text: string } | { kind: "p" | "note"; text: string } | { kind: "ul"; items: string[] } | { kind: "table"; rows: string[][] };

function parse(src: string): Block[] {
  const blocks: Block[] = [];
  const lines = src.replace(/<!--[\s\S]*?-->/g, "").replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [];
  const flush = () => { if (para.length) blocks.push({ kind: "p", text: para.join(" ") }); para = []; };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const last = blocks[blocks.length - 1];
    if (!line.trim()) { flush(); continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flush(); blocks.push({ kind: "h", level: h[1]!.length, text: h[2]! }); continue; }
    if (line.startsWith(">")) {
      flush();
      const text = line.replace(/^>\s?/, "");
      if (last?.kind === "note") last.text += ` ${text}`; else blocks.push({ kind: "note", text });
      continue;
    }
    if (line.startsWith("|")) {
      flush();
      const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-{3,}:?$/.test(c))) continue;
      if (last?.kind === "table") last.rows.push(cells); else blocks.push({ kind: "table", rows: [cells] });
      continue;
    }
    if (/^- /.test(line)) { flush(); if (last?.kind === "ul") last.items.push(line.slice(2)); else blocks.push({ kind: "ul", items: [line.slice(2)] }); continue; }
    if (/^\s{2,}\S/.test(line) && !para.length && last?.kind === "ul") { last.items[last.items.length - 1] += ` ${line.trim()}`; continue; }
    para.push(line.trim());
  }
  flush();
  return blocks;
}

/** A licence or notice document. `skipTitle` drops a leading "# Title" line when the page shows its own title. */
export default function DocText({ text, skipTitle = false, className = "" }: { text: string; skipTitle?: boolean; className?: string }) {
  let blocks = parse(text);
  if (skipTitle && blocks[0]?.kind === "h" && blocks[0].level === 1) blocks = blocks.slice(1);
  return (
    <div className={`ct-doc ${className}`}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "h": { const H = (b.level <= 2 ? "h3" : "h4") as "h3" | "h4"; return <H key={i} className="ct-doc-h">{inline(b.text)}</H>; }
          case "note": return <p key={i} className="ct-doc-note">{inline(b.text)}</p>;
          case "ul": return <ul key={i}>{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>;
          case "table": return (
            <div key={i} className="ct-doc-table" role="region" aria-label="Table" tabIndex={0}>
              <table><thead><tr>{b.rows[0]!.map((c, j) => <th key={j} scope="col">{inline(c)}</th>)}</tr></thead>
                <tbody>{b.rows.slice(1).map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table>
            </div>
          );
          default: return <Fragment key={i}><p>{inline(b.text)}</p></Fragment>;
        }
      })}
    </div>
  );
}
