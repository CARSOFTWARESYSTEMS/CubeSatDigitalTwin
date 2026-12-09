// Demo-access events. Their parameters are the page (as the analytics client adds it), the page's
// section, the sign-in provider and the access status: never the email, the requested URL, the
// WhatsApp message or its link (which carries the email). Device category is GA's own dimension.
// Consent and the allowlists in packages/analytics still apply: nothing is sent without consent.
import { trackEvent } from "../../../../packages/analytics/src";
import { routeMeta } from "../seo/routes";

export type DemoEventName =
  | "demo_login_started"
  | "demo_login_success"
  | "demo_access_modal_viewed"
  | "demo_whatsapp_clicked"
  | "demo_website_returned"
  | "demo_access_granted";

/** signed_out: no session · demo_required: signed in, no role for this host's Partner · granted: has one. */
export type DemoAccessStatus = "signed_out" | "demo_required" | "granted";

/** The login hosts sign in with Google through Firebase Authentication, and nothing else. */
export const AUTHENTICATION_PROVIDER = "google";

/** The page's analytics section ("platform", "hardware", "research", …): an allowlisted value, never a label. */
export function platformNameFor(path: string): string {
  const p = path.replace(/\/+$/, "") || "/";
  if (p.startsWith("/experiment")) return "eclipse-survival";
  if (p.startsWith("/subsystems")) return "battery";
  return routeMeta(p) ? p.split("/")[1] || "home" : "cubetwin";
}

export function trackDemo(name: DemoEventName, path: string, accessStatus: DemoAccessStatus): void {
  trackEvent(name, { platform_name: platformNameFor(path), authentication_provider: AUTHENTICATION_PROVIDER, access_status: accessStatus });
}
