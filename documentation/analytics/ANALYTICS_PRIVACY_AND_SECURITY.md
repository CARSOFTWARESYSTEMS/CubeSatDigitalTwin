# Analytics privacy and security

The existing integration had regional consent defaults and no consent UI. It is replaced with **basic consent mode** everywhere: no GTM script, cookies or analytics events before opt-in. A versioned local preference lasts at most 180 days; corrupted, expired, future-dated or unavailable storage defaults to unknown. Decline and allow are equally available, the native dialog supports keyboard dismissal, and Cookie settings allows withdrawal. The public notice is `/privacy`.

## Data minimization

Only approved route metadata and source-owned identifiers can be emitted. URL queries/fragments/credentials are discarded; unknown internal paths become /404; external/referral URLs reduce to approved origins or empty. Email/phone-bearing contact URLs never become event data. Field contents, search strings, filenames, uploads, result arrays, engineering parameters, camera coordinates, stack traces and error messages are not serialized. Parameter keys and string values are allowlisted; numbers are limited to duration and scroll buckets. No session recording, fingerprinting, keystroke capture or inferred professional categories exists.

GA4 supplies pseudonymous browser/session identity only after consent. There is no authentication in this application. The optional future setUserId/clearUserId adapter accepts stable opaque UUID/random-hex identifiers, keeps them in memory only, sets identity on events and clears it immediately when called with null. It does not emit successful login/signup/logout without an actual auth flow. User-ID must never be a custom dimension.

Production eligibility requires a hosted production build, explicit container-review flag, the exact approved HTTPS origin and no webdriver. Local/desktop/lab environments and Vercel previews are excluded. Automated browser verification maps the production origin to a local server and stubs all external requests; the webdriver override exists only in the test harness.

## Withdrawal and limitations

Withdrawal immediately stops application events, disables the GA destination, clears in-memory identity and feature state, removes accessible _ga cookies for the current origin/parent domain, updates consent and reloads to unload vendor code. A change in another tab reloads this tab. It cannot erase events already received by Google or third-party cookies outside the page's access. The reload is intentional: simply removing a script element cannot undo vendor listeners. Storage failure does not grant consent on the next page.

Consent and sanitization in application code cannot override an independently configured GTM tag that reads arbitrary DOM or raw URLs. The published container review is therefore an explicit activation condition. Its current automatic user-provided-data settings must be disabled for this integration before enabling the flag. Advertising consent remains denied even after analytics consent; Google Signals and ad personalization are disabled in the draft. Server access logs, external websites and Google's own processing require their separate policies.

## Operational controls before activation

Confirm the owner, retention period, access permissions, internal/test traffic exclusions and the applicable privacy notice with the organization. The code introduces no authentication credentials or secret environment variables. IDs in the public build are public by design. The existing deployment has no CSP header; keep any future policy restrictive, use a nonce when required, and review Google's allowlist. The import draft uses native variables and adds no Custom HTML or Custom JavaScript tags.

Engagement/exit measurements are approximate. Hidden tabs, long idle periods, browser termination, blockers, rate limits and consent changes can reduce coverage. This implementation is a technical privacy measure, not a determination of every jurisdiction's compliance obligations.
