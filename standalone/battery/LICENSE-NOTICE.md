# Licence notice — CubeTwin — Battery Digital Twin

**Licence:** CubeTwin Educational Use Licence (Non-Commercial), version 1.0 (`LICENSE`). Source-available for
educational use only; not an open-source licence.

**Copyright holder:** Gamyaa Aero Systems Private Limited, Bangalore, India (confirmed by the owner on 13 December
2026; `COPYRIGHT.md`).

**Status: draft, not in force. Public distribution is blocked** until the owner has resolved the points below and
approved the licence text. The status is recorded in `package.json`
(`cubetwin.licence`), and the app, the release script and the download dialog read it from there.

## Why release is blocked

1. The repository's own licence still names **CAR SOFTWARE SYSTEMS**; the record of how the rights passed to Gamyaa
   Aero Systems Private Limited is kept outside the repository (`COPYRIGHT.md`).
2. The first-party code is **MIT-licensed** in the repository, and the CT-REF-3U hardware design is declared
   **CERN-OHL-P-2.0** (decision HD5, approved 5 December 2026: "code stays MIT"). Those grants cannot be withdrawn
   from anyone who already holds them; the decision must be superseded for future distributions.
3. Governing law, the effect of AI-assisted contributions and the published source maps need legal review.

## What applies to this package today

| Material | Terms |
| --- | --- |
| First-party source files (`packages/`, `spec/`, `docs/`, `documentation/`, `python/`, `scripts/`, `src/`) | Until the educational licence takes effect: the repository's MIT licence, preserved unchanged in `licenses/REPOSITORY-LICENSE-MIT.txt`. Once approved: `LICENSE`, without withdrawing rights already granted |
| CT-REF-3U hardware design data (`packages/core/src/hardware/registry.ts`) | CERN-OHL-P-2.0, as declared in the registry |
| Third-party components installed by `npm ci` or by the optional Python service | Their own licences (`THIRD_PARTY_NOTICES.md`); none is included in the ZIP |
| `spec/parameters/ocv-lgm50-chen2020.json` | Derived from PyBaMM's Chen2020 parameter functions (BSD-3-Clause); the Chen et al. (2020) article is cited only |
| Names and logos | Not licensed (`TRADEMARKS.md`) |

## The educational licence in short

**Permitted** (non-commercial educational use): download, install and run; study the source; learn satellite battery
engineering and digital twin development; classroom experiments and academic research; local modification for your
own learning; simulation results in academic assignments, theses and publications, with attribution
(`CITATION.cff`).

**Prohibited** without written permission: any commercial use, including commercial research and development,
corporate product development, prototyping, testing or validation, consulting and paid engineering services,
integration into commercial products, selling, sublicensing or monetising, paid services and SaaS, competing
commercial products, commercial spacecraft development, mission operations and production battery management;
republishing or redistributing the software or modified versions; removing notices.

Commercial enquiries: <https://cubetwin.gamyaa.in/contact>

## Files

`LICENSE` (the licence), `DISCLAIMER.md` (engineering disclaimer), `COPYRIGHT.md` (ownership record and open points),
`TRADEMARKS.md`, `THIRD_PARTY_NOTICES.md`, `CITATION.cff`, `RELEASE-NOTES.md`, `licenses/REPOSITORY-LICENSE-MIT.txt`
(the repository licence, unchanged). In the running app: About / Contact Us → View Licence (`/licence`), available
offline.
