"use client";
// The Share panel of the Keynote, the Presentation and Concept Design: a preview of the link, the choice between the
// beginning and the place on screen, copy, and the ways to send it. Nothing is sent to anyone by this page: each way
// opens the viewer's own app with the link typed in.
import { useEffect, useId, useRef, useState } from "react";
import { SHARE_TARGETS, shareUrl, type ShareHere, type ShareInfo } from "./share";
import "./share.css";

export const SHARE_ICON = "M12 15V4M8 7.5L12 3.5l4 4M6 11H5v9h14v-9h-1";
const ICONS: Record<string, string> = {
  whatsapp: "M4 20l1.2-4A8 8 0 1 1 8.2 18.9zM9.2 8.6c-.4 2.8 3 6.2 5.8 6.1.7-.4 1-.9 1-1.5l-1.9-1-.9.9c-1.2-.5-2-1.4-2.4-2.4l.9-.9-.9-1.9c-.7 0-1.2.2-1.6.7z",
  linkedin: "M4.5 4.5h15v15h-15zM8 10.5V16M8 7.9v.1M11.3 16v-5.5M11.3 13c0-3.2 4.7-3.4 4.7 0v3",
  email: "M4 6h16v12H4zM4.4 6.5L12 12.6l7.6-6.1",
  more: "M6 12h.1M12 12h.1M18 12h.1",
};
const Glyph = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={d} /></svg>;

/** `name` is the page's prefix in the analytics names, e.g. "presentation". */
export default function ShareSheet({ info, here, name }: { info: ShareInfo; here?: ShareHere | null; name: string }) {
  const [atHere, setAtHere] = useState(false), [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const field = useRef<HTMLInputElement>(null), id = useId();
  const url = shareUrl(info, atHere ? here : null);
  useEffect(() => { setCopied(null); }, [url]);
  useEffect(() => { if (copied !== "yes") return; const t = window.setTimeout(() => setCopied(null), 2400); return () => window.clearTimeout(t); }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied("yes"); return; } catch { /* no permission, or an insecure address */ }
    // Older way, for windows without clipboard access; if it fails too, the address stays selected for the viewer.
    const f = field.current; if (!f) return;
    f.focus(); f.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* stays selected */ }
    setCopied(ok ? "yes" : "no");
  };
  const device = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const choice = (on: boolean, label: string) => (
    <label><input type="radio" name={`${id}-from`} checked={atHere === on} onChange={() => setAtHere(on)} data-analytics-id="share-from" data-analytics-event="parameter_change" /><span>{label}</span></label>
  );
  return (
    <div className="sh" onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}>
      <h2>Share</h2>
      <div className="sh-card">
        {info.picture && <img src={info.picture} alt="" width={1200} height={630} decoding="async" />}
        <p><b>{info.title}</b><span>{info.text}</span></p>
      </div>
      {here && <fieldset className="sh-from"><legend>Open at</legend>{choice(false, "The beginning")}{choice(true, here.label)}</fieldset>}
      <div className="sh-link">
        <input ref={field} type="text" readOnly value={url} aria-label="Link to this page" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" data-analytics-id={`${name}-share-copy`} data-analytics-event="feature_use" data-done={copied === "yes" ? "" : undefined} onClick={() => void copy()}>{copied === "yes" ? "Copied" : "Copy link"}</button>
      </div>
      <p className="sh-said" role="status">{copied === "yes" ? "The link is copied." : copied === "no" ? "Press Ctrl C or ⌘ C to copy the selected link." : ""}</p>
      <div className="sh-ways">
        {SHARE_TARGETS.map((t) => (
          <a key={t.id} href={t.href(info, url)} target={t.id === "email" ? undefined : "_blank"} rel="noopener noreferrer" data-analytics-id={`${name}-share-${t.id}`} data-analytics-event="feature_use"><i><Glyph d={ICONS[t.id]!} /></i>{t.label}</a>
        ))}
        {device && <button type="button" data-analytics-id={`${name}-share-more`} data-analytics-event="feature_use" onClick={() => { navigator.share({ title: info.title, text: info.text, url }).catch(() => undefined); }}><i><Glyph d={ICONS.more!} /></i>More</button>}
      </div>
      {info.note && <p className="sh-note">{info.note}</p>}
    </div>
  );
}
