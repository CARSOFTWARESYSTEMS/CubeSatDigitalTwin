// Full screen for a page that is one stage from edge to edge: Keynote, Presentation and Concept Design use the same code,
// so that the button, the F key and Escape do the same on all three.
//
//  · The browser decides. `on` follows its fullscreenchange event, so Escape, F11 and the browser's own button count too.
//  · A Mac needs up to a few seconds to move a window to its own space. The request stays open for that long; a second
//    press in this time is not a second request, and an answer that comes late still wins over the notice below.
//  · When the browser refuses: a phone (an iPhone has no full screen for pages) hides the controls instead, because the
//    page already fills its view; another program's preview pane offers the page in a window of its own.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type El = HTMLElement & { webkitRequestFullscreen?: () => void };
type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
const current = () => document.fullscreenElement ?? (document as Doc).webkitFullscreenElement ?? null;

/** How long a request may stay without an answer before the page says that this window does not allow full screen. */
export const ANSWER_MS = 2600;
const NOTICE_MS = { window: 9000, hidden: 3200 } as const;

export interface PageFullscreen {
  /** The page is full screen (or, on a phone without full screen, shows itself without its controls). */
  on: boolean;
  /** The browser's own full screen, not the replacement on a phone. */
  native: boolean;
  toggle: () => void;
  leave: () => void;
  notice: "window" | "hidden" | null;
}

export function usePageFullscreen(root: RefObject<HTMLElement | null>): PageFullscreen {
  const [native, setNative] = useState(false), [filled, setFilled] = useState(false);
  const [notice, setNotice] = useState<"window" | "hidden" | null>(null);
  const waiting = useRef(0);
  const answered = useCallback(() => { window.clearTimeout(waiting.current); waiting.current = 0; }, []);

  useEffect(() => {
    const change = () => { answered(); setNative(current() !== null); setFilled(false); setNotice(null); };
    const events = ["fullscreenchange", "webkitfullscreenchange"];
    for (const e of events) document.addEventListener(e, change);
    return () => { for (const e of events) document.removeEventListener(e, change); window.clearTimeout(waiting.current); };
  }, [answered]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), NOTICE_MS[notice]);
    return () => window.clearTimeout(id);
  }, [notice]);

  const leave = useCallback(() => {
    answered(); setFilled(false); setNotice(null);
    const doc = document as Doc;
    if (current()) try { void (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc)?.catch(() => undefined); } catch { /* already leaving */ }
  }, [answered]);
  const toggle = useCallback(() => {
    const el = root.current as El | null, doc = document as Doc;
    if (!el || waiting.current) return;
    if (current() || filled) { leave(); return; }
    setNotice(null);
    const refused = () => {
      answered();
      if (current()) return;
      if (window.matchMedia("(pointer: coarse)").matches) { setFilled(true); setNotice("hidden"); } else setNotice("window");
    };
    const ask = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (!ask || (doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled) === false) { refused(); return; }
    waiting.current = window.setTimeout(refused, ANSWER_MS); // some panes neither accept nor refuse
    try { (ask.call(el) as Promise<void> | undefined)?.then(answered, refused); } catch { refused(); }
  }, [answered, filled, leave, root]);

  return { on: native || filled, native, toggle, leave, notice };
}

/** The two icons of the button: corners outward (enter), corners inward (leave). 24 × 24. */
export const FULLSCREEN_ICON = { enter: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", leave: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" } as const;
