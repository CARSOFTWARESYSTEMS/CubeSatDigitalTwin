# Sign-in and demo access

Decisions D30 and D32 (9 Dec 2026). The interactive CubeTwin pages open for signed-in visitors who have demo access or have requested it, on both hosts the site is served from. The request asks the team for a demo, which they schedule over WhatsApp; it doesn't hold back the pages (D32).

## Who signs in where

| Host | Login host (Intern2026) | Demo access = an Active membership on |
|---|---|---|
| `cubetwin.ev.engineer` | `login.autonomous.ev.engineer` | `ev-engineer` |
| `cubetwin.gamyaa.in` | `login.gamyaa.in` | `gamyaa` |

One deployment serves both hosts, but each has its own sessions and approvals. Approving an email on `ev-engineer` does not open `cubetwin.gamyaa.in`. Platform Admin opens both.

Intern2026 is the authority: `AUTH_PROVIDERS` in its `src/auth/providers.ts` must list a host before that host can sign in (otherwise `/api/auth/*` answers `403 unauthorized_domain`). Its `docs/auth/multi-domain-sso.md` covers the sign-in flow, the security properties and the smoke tests (rows 11 and 12).

**Firebase needs no change.** The authorized domains in `ev2027` are only for pages that run Firebase sign-in, which are the login hosts. The CubeTwin hosts only redirect to a login host and receive a cookie.

## Which pages

| Public (unchanged) | Demo access |
|---|---|
| `/` · `/research` · `/docs` and `/docs/*` · `/about` · `/contact` · `/privacy` | `/platform` · `/hardware` · `/subsystems/battery` · `/keynote` · `/research/<study>` · `/experiment/eclipse-survival` · any other address that would open the platform |

`isPublicPath` in `apps/web/src/auth/access.ts` holds this table. Localhost, Vercel preview URLs, the lab packages and the Mac app have no sign-in and no gate.

## What a visitor sees (`apps/web/src/auth/AccessGate.tsx`)

| `/api/auth/session` | Page |
|---|---|
| (while checking) | The site's dark background, with no flash of the gate for members |
| `authenticated: false` | **Login**, which returns to the exact URL (query and `#hash` included) |
| `authenticated: true`, `roles: []`, `approved: true` (an Admin approved this email anywhere in Intern2026) | The page itself: no WhatsApp request, which is only for new people (D33) |
| `authenticated: true`, `roles: []`, requested and continued in this browser (30 days) | The page itself |
| `authenticated: true`, `roles: []` | The **Request Demo Access** dialog (below), over a card with **Request Demo Access**, **Check access again**, **Use another account** |
| `authenticated: true`, any role, `domain` = this host | The page itself. Its script loads only now. |
| anything else (error, 403, HTML, a session for another host) | "Sign-in isn't available right now", **Try again** (no access) |

Around the card, the visitor sees the page's public summary: the same text the page's HTML carries in `<noscript>`.

**The dialog** (`DemoAccessDialog.tsx`, the same one AutonomousEV shows) opens by itself once per page per browser tab, usually right after sign-in, and from the card after that. It shows *Authentication successful* when a Login click from this page has just come back (otherwise *Signed in*), *Request Demo Access*, *You are one step away from requesting access to our engineering platform.*, the email, the page ("CubeTwin Platform") and its URL, and **Request Demo Access via WhatsApp** with the WhatsApp icon. It says the email and URL will be shared with the team on WhatsApp and that nothing is sent until the visitor presses Send. **Return to website** closes it. It is a modal on wider screens and a bottom sheet on phones (safe-area aware); focus stays inside, Escape and the backdrop close it, and focus returns to where it was.

**The request** opens WhatsApp Click-to-Chat at +91 91082 06147 (`WHATSAPP` in `apps/web/src/contact/contact.ts`) with this message, word for word the same as AutonomousEV's:

```
Hello Team,

I would like to request demo access to the following platform.

URL: <the page asked for>

Registered Email: <the signed-in email>

Kindly provide me with demo access.

Thank you.
```

WhatsApp opens in a new tab (the app where installed, otherwise WhatsApp Web or its download page), so this page and its session stay. Where the browser refuses a new tab (some in-app browsers), it opens in this tab and Back returns here. The visitor presses Send. WhatsApp reports nothing back, so the page only says *If you have sent your WhatsApp request, our team will review it.* and *Our team will reply on WhatsApp to schedule your demo.*, with **Continue to Website** and *Open WhatsApp again*.

**Continue to Website opens the pages.** After the request, Continue to Website opens the page, and every other interactive page on this host, for that signed-in account in this browser for 30 days. It is not tied to the message being sent, which nobody can see; it does need WhatsApp to have been opened (before that the dialog offers only *Return to website*, which closes it). Another account, another browser or day 31 gets the request again. Coming back (the tab visible or focused again, the back/forward cache, or a reload) also reads the roles again, so an Admin's approval shows a one-time *Demo access approved* note. The browser keeps only which pages it showed the dialog for, opened WhatsApp for or requested, and a one-way tag of the account that continued (`demoState.ts`): never the email, the account id, the message or the link.

The request button is a button, not a link, and the dialog is excluded from automatic click tracking: the message carries the visitor's email. Analytics gets six events with the page's section, the provider and the access status only: `demo_login_started`, `demo_login_success`, `demo_access_modal_viewed`, `demo_whatsapp_clicked`, `demo_website_returned`, `demo_access_granted` (documentation/analytics/ANALYTICS_EVENT_CATALOG.md). There is no "sent" event. A signed-in visitor's GA4 User-ID is an opaque hash of the account id (`identity.ts`), sent only with analytics consent.

**Approving** a request is optional now: the pages open after the request. An Active membership on the Partner in the table (Intern2026 dashboard on the host's login host, Admin → Users or Invitations) opens them in every browser without asking, but every role also opens that Partner's Engineering Command Center (Viewer: read-only). Intern2026 has no demo-only role.

## What this is not

**Not access control.** The gate decides what the browser shows. The pages' HTML, their JavaScript under `/assets/` and the documentation stay public files, and a determined visitor can skip the gate. Nothing confidential may depend on it. Real enforcement would mean checking the session on the server for the gated pages *and* their scripts, for example with Vercel Routing Middleware. That is not built.

**Search and AI crawlers.** Public pages are unchanged. Gated pages serve the same HTML as before (titles, descriptions, JSON-LD and the `<noscript>` summary), so crawlers that don't run JavaScript see what they did. Crawlers that do (Googlebot) see the gate with the same summary. Bots and people get the same page. The JSON-LD keeps `isAccessibleForFree: true`, because demo access costs nothing.

## Deploy order

1. Intern2026 with `cubetwin.ev.engineer` and `cubetwin.gamyaa.in` in `AUTH_PROVIDERS`, live in production. Check:
   `curl https://login.autonomous.ev.engineer/api/auth/app/cubetwin.ev.engineer/session` and
   `curl https://login.gamyaa.in/api/auth/app/cubetwin.gamyaa.in/session`, both `{"authenticated":false}` (not 403).
2. This site. Check `curl https://cubetwin.ev.engineer/api/auth/session` and `curl https://cubetwin.gamyaa.in/api/auth/session`, both `{"authenticated":false}`.
3. In a private window on each host: `/platform?smoke=1#top` → Login → Google → back at exactly that URL. Then test an account with no membership (it gets the request) and one with a role (it opens the platform).

If this site goes live before step 1, the gated pages show "Sign-in isn't available right now" until Intern2026 is deployed.

Tests: `apps/web/src/auth/access.test.ts` (hosts, pages, return paths, session parsing, the message, the `vercel.json` rewrites), `apps/web/src/auth/AccessGate.test.tsx` (each state, the dialog, WhatsApp and the return, the User-ID, analytics without personal data) and `apps/web/src/auth/demoState.test.ts` (browser state).
