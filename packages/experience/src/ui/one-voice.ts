// One voice at a time: Keynote, Presentation and Concept Design can be open in several windows or tabs, and narrations
// that run together cannot be understood. The window where the viewer starts a narration takes the voice; the others
// give theirs up. The message stays inside the browser.
import { useCallback, useEffect, useRef } from "react";

const CHANNEL = "cubetwin-voice";

/** Returns `take`, to be called when the viewer starts a narration here. `lost` runs when another window has taken it. */
export function useOneVoice(lost: () => void): () => void {
  const channel = useRef<BroadcastChannel | null>(null), onLost = useRef(lost);
  useEffect(() => { onLost.current = lost; }, [lost]);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CHANNEL); c.onmessage = () => onLost.current(); channel.current = c;
    return () => { channel.current = null; c.close(); };
  }, []);
  return useCallback(() => channel.current?.postMessage("taken"), []);
}
