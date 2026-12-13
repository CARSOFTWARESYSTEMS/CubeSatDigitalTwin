# Release notes — CubeTwin — Battery Digital Twin

## 1.1.0 (prepared 13 December 2026; not released — public distribution blocked, see LICENSE-NOTICE.md)

Licence and branding

- Licence: CubeTwin Educational Use Licence (Non-Commercial) 1.0, as a draft for the owner's approval (`LICENSE`),
  with `LICENSE-NOTICE.md`, `DISCLAIMER.md`, `COPYRIGHT.md`, `TRADEMARKS.md`, `CITATION.cff` and package-specific
  `THIRD_PARTY_NOTICES.md` (every npm package in `package-lock.json` with its licence, the Python service's pinned
  packages and the data provenance). The repository's MIT licence is preserved unchanged in `licenses/`.
- `package.json`: version 1.1.0, `SEE LICENSE IN LICENSE`, author, homepage, and the licence status
  (`cubetwin.licence`).
- About / Contact Us: Gamyaa Aero Systems Private Limited, Bangalore, India; Sudarshana Karkala, Co-Founder, CTO; new
  introduction; a Licence section with View Licence. The licence, disclaimer and third-party notices open in the
  app at `/licence`, offline. A footer on every page: © 2026 Gamyaa Aero Systems Private Limited, Bangalore, India ·
  For Educational Use Only · Commercial Use Prohibited.
- Copyright holder: Gamyaa Aero Systems Private Limited, Bangalore, India, confirmed by the owner on 13 December 2026
  (`COPYRIGHT.md`); `LICENSE` names it as licensor. The licence itself remains a draft.

Guide and layout

- Lessons 10 and 32: the bench experiments' defaults now show what the lessons describe (unequal sharing without a
  trip; one weak cell isolating its pack mid-discharge). The engine is unchanged; tests check both.
- Layout: no horizontal overflow from 320 to 1920 px on any page; 44 px touch targets on the twin's controls.

Unchanged: the engine, its physics and parameters, the 3D hardware, the Hardware and Operate workspaces, charts,
exports and the optional PyBaMM service.

## 1.0.0 (9 December 2026; local build, not released)

First standalone package: the Battery Digital Twin (Hardware and Operate workspaces, one to four packs), the
39-lesson guide, sample datasets, tests and documentation.
