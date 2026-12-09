// The GA4 User-ID of a signed-in visitor: an opaque hash of the sign-in account's id (the Firebase uid
// that /api/auth/session reports), the same on both CubeTwin hosts, so one person is one user across
// the platform. Never the email, the name or the raw id. The analytics client keeps it in memory and
// sends it only with analytics consent (packages/analytics/src/runtime.ts); signing out clears it.
import { clearUserId, setUserId } from "../../../../packages/analytics/src";
import type { SessionCheck } from "./access";

/** Separates this use of the id from any other hash of it. */
const PURPOSE = "cubetwin-ga4-user-id:";

/** 32 hex characters of SHA-256(PURPOSE + uid), or null without Web Crypto (non-secure contexts). */
export async function analyticsUserId(uid: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!uid || !subtle) return null;
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(PURPOSE + uid));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

let latest = 0;

/** Follows the session: signed in sets the User-ID, signed out clears it, no answer leaves it as it was. */
export async function syncAnalyticsIdentity(session: SessionCheck): Promise<void> {
  const mine = ++latest;
  if (session.kind === "anonymous") {
    clearUserId();
    return;
  }
  if (session.kind !== "authenticated") return;
  const id = await analyticsUserId(session.user.id);
  if (mine !== latest) return; // A later answer has already decided.
  if (id) setUserId(id);
  else clearUserId();
}
