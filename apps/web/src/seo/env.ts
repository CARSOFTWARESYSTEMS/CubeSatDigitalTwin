// Build-time configuration from the environment. Nothing secret lives here: verification tokens
// and the analytics ID end up in public HTML by design, and none is stored in the repository.
import { GA_ID_PATTERN } from "./analytics.ts";
import type { HeadContext } from "./head.ts";
import type { TrainingPolicy } from "./files.ts";

type Env = Record<string, string | undefined>;

/**
 * The public origin for absolute URLs (canonical, og:url, images, sitemap, JSON-LD): SITE_URL if set,
 * otherwise Vercel's production domain (VERCEL_PROJECT_PRODUCTION_URL, set during Vercel builds, also for
 * previews, so previews canonicalise to production). Local builds have neither and emit relative URLs.
 */
export function siteUrlFromEnv(env: Env): string | undefined {
  if (env.VITE_CUBETWIN_PACKAGE === "1") return undefined;
  const raw = env.SITE_URL?.trim() || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return raw ? raw.replace(/\/+$/, "") : undefined;
}

const token = (v: string | undefined) => (v && /^[A-Za-z0-9_-]{8,128}$/.test(v.trim()) ? v.trim() : undefined);

/** Head-tag context for a production build; invalid values are rejected rather than published. */
export function headContextFromEnv(env: Env): HeadContext {
  const ga = env.GA_MEASUREMENT_ID?.trim();
  if (ga && !GA_ID_PATTERN.test(ga)) throw new Error(`GA_MEASUREMENT_ID "${ga}" is not a GA4 measurement ID (G-…).`);
  return {
    siteUrl: siteUrlFromEnv(env),
    inPackage: env.VITE_CUBETWIN_PACKAGE === "1",
    googleVerification: token(env.GOOGLE_SITE_VERIFICATION),
    bingVerification: token(env.BING_SITE_VERIFICATION),
    analyticsId: ga || undefined,
  };
}

export const trainingPolicyFromEnv = (env: Env): TrainingPolicy => (env.SEO_AI_TRAINING === "disallow" ? "disallow" : "allow");

/** IndexNow key (8–128 characters: letters, digits, dashes), published at /<key>.txt. */
export const indexNowKeyFromEnv = (env: Env) => { const k = env.INDEXNOW_KEY?.trim(); return k && /^[A-Za-z0-9-]{8,128}$/.test(k) ? k : undefined; };
