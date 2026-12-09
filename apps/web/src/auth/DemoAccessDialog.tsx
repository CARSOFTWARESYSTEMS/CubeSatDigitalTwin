// The Request Demo Access dialog, for a signed-in visitor without demo access: a modal on wider
// screens, a bottom sheet on phones. Focus starts on the panel (so a key already on its way can't open
// WhatsApp by accident), Tab stays inside, Escape and the backdrop close it, and focus returns to
// where it was. The same dialog AutonomousEV shows (src/components/auth/DemoAccessDialog.tsx), in
// CubeTwin's design.
//
// Clicks inside are kept out of the automatic click tracking (data-analytics-private): the demo
// events are sent by AccessGate with non-personal values only, and nothing here records the WhatsApp
// link, which carries the visitor's email.
import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { WHATSAPP } from "../contact/contact";
import type { WhatsAppVisit } from "./demoState";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DemoDialogProps {
  open: boolean;
  /** The sign-in brand ("EV.ENGINEER™"). */
  brand: string;
  /** A Login click from this page has just come back signed in. */
  justSignedIn: boolean;
  email: string;
  /** The page as people know it ("CubeTwin Platform"). */
  pageName: string;
  /** The page's address as the request names it, or null when it can't be named. */
  requestUrl: string | null;
  /** Whether WhatsApp can be opened: an email and a nameable URL. */
  ready: boolean;
  /** WhatsApp was opened from this tab for this page. */
  visit: WhatsAppVisit | null;
  checking: boolean;
  notYet: boolean;
  onRequest: () => void;
  onCheckAgain: () => void;
  onClose: () => void;
}

export function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.885 9.888-9.885 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" />
      <path d="m8 12.5 2.6 2.5L16 9.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function DemoAccessDialog(props: DemoDialogProps) {
  const { open, brand, justSignedIn, email, pageName, requestUrl, ready, visit, checking, notYet, onRequest, onCheckAgain, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    // Browsers without showModal (Safari before 15.4) still show it, without the inert backdrop.
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousOverflow;
      if (typeof dialog.close === "function") { if (dialog.open) dialog.close(); } else dialog.removeAttribute("open");
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [open]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "Escape" && typeof dialogRef.current?.showModal !== "function") { onClose(); return; }
    if (event.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const current = document.activeElement;
    if (event.shiftKey && (current === first || current === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (current === last || !panelRef.current.contains(current))) {
      event.preventDefault();
      first.focus();
    }
  };

  const body = visit ? (
    <>
      <p className="ct-demo-kicker">{pageName}</p>
      <h2 id={titleId}>Request Demo Access</h2>
      <div id={descriptionId}>
        <p className="ct-demo-status" role="status">
          {checking
            ? "Checking your access…"
            : notYet
              ? "Demo access hasn’t been approved yet. If you have sent your WhatsApp request, our team will review it."
              : "If you have sent your WhatsApp request, our team will review it."}
        </p>
        <p>Once access is approved, {pageName} opens here — no need to sign in again. Your login session remains active.</p>
      </div>
      <div className="ct-demo-actions">
        <button type="button" className="ct-btn primary" disabled={checking} onClick={onCheckAgain} data-analytics-id="demo-dialog-check-again" data-analytics-event="feature_use">
          {checking ? "Checking…" : "Check access again"}
        </button>
        <button type="button" className="ct-btn" onClick={onClose} data-analytics-id="demo-dialog-continue" data-analytics-event="feature_use">Continue to Website</button>
      </div>
      <p className="ct-demo-fine">
        WhatsApp didn’t open, or the message wasn’t sent?{" "}
        <button type="button" className="ct-demo-link" disabled={!ready} onClick={onRequest} data-analytics-id="demo-dialog-whatsapp-again" data-analytics-event="demo_whatsapp_clicked">Open WhatsApp again</button>
      </p>
    </>
  ) : (
    <>
      <p className="ct-demo-signed-in">
        <CheckIcon />
        <span>{justSignedIn ? "Authentication successful" : "Signed in"}</span>
      </p>
      <h2 id={titleId}>Request Demo Access</h2>
      <p id={descriptionId}>You are one step away from requesting access to our engineering platform.</p>
      <dl className="ct-demo-details">
        <div><dt>Email</dt><dd>{email || "—"}</dd></div>
        <div><dt>Platform</dt><dd>{pageName}</dd></div>
        <div><dt>URL</dt><dd>{requestUrl ?? "—"}</dd></div>
      </dl>
      <div className="ct-demo-actions">
        <button type="button" className="ct-btn primary" disabled={!ready} onClick={onRequest} data-analytics-id="demo-dialog-whatsapp" data-analytics-event="demo_whatsapp_clicked">
          <WhatsAppIcon />
          Request Demo Access via WhatsApp
        </button>
      </div>
      <p className="ct-demo-fine">Send the predefined message in WhatsApp and return to this page. Your login session will remain active.</p>
      <p className="ct-demo-fine">
        {ready
          ? `Your registered email and this URL will be shared with our team on WhatsApp (${WHATSAPP.display}). Nothing is sent until you press Send in WhatsApp.`
          : "This request can’t be prepared for your account. Please use another account."}
      </p>
      <div className="ct-demo-actions ct-demo-actions-tight">
        <button type="button" className="ct-btn" onClick={onClose} data-analytics-id="demo-dialog-return" data-analytics-event="feature_use">Return to website</button>
      </div>
    </>
  );

  return createPortal(
    <dialog
      ref={dialogRef}
      className="ct-demo-dialog"
      data-analytics-private=""
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        // Escape: close through state, so focus and scroll are restored in one place.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog box is the whole viewport around the panel: a click on it is on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {open && (
        <div ref={panelRef} className="ct-demo-panel" tabIndex={-1}>
          <button type="button" className="ct-demo-close" aria-label="Close" onClick={onClose} data-analytics-id="demo-dialog-close" data-analytics-event="feature_use">
            <CloseIcon />
          </button>
          <p className="ct-demo-brand" aria-hidden="true">{brand}</p>
          {body}
        </div>
      )}
    </dialog>,
    document.body,
  );
}
