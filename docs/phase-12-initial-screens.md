# Phase 12 — Initial screens and onboarding parity

## Reference and scope

The sole approved visual and behavioral reference is `public/Lingivo-v51.html`. This change does not modify that file.

This increment is limited to the first-run experience and the first transition into the app:
- branded boot screen and owl/wordmark presentation;
- three onboarding steps: name, daily XP goal, and starting level;
- back navigation and progress indicators;
- persistence of the selected profile, starting progress, and source-backed learned vocabulary;
- transition into the existing Learn landing screen.

## Source-backed onboarding details

- Name: required, trimmed, and limited to 14 characters.
- Daily goals: 30 XP / 5 minutes, 50 XP / 10 minutes, and 100 XP / 20 minutes.
- Starting levels: Beginner (0), Basic (4; starts at unit 5), Intermediate (13; starts at unit 14), and Advanced (19; starts at unit 20).
- Profile progress is stored using the original `he1` state key and the source progress scale (`level * 3`).
- Initial learned words are derived from the ordered source lesson records (`L` then `NU`), not generated or invented.

## Implemented in this increment

- Replaced the first onboarding step's custom owl illustration with the source's 🦉 welcome mascot and matching floating treatment.
- Repositioned the onboarding progress row to the source's absolute top placement and matched the back control geometry.
- Updated starting-level choices to the four options in the final v51 source.
- Added explicit selected-state semantics (`aria-pressed`) for goal and level choices.
- Matched choice-card and primary-button geometry to the v51 shell.
- Seeded the user's initial learned vocabulary from the source lessons selected by the starting level, while preserving existing `he1` fields.
- Expanded persisted profile-level recognition to all four source level values.

## Acceptance protocol

The following must be checked against the same viewport and state in the reference and React app:
1. Clean install: boot screen appears, resolves, and does not leave a blank screen.
2. First-run welcome: mascot, title, tagline, name field, spacing, and primary action.
3. Empty name: user receives the source-equivalent validation message and remains on step 1.
4. Daily goal: each of the three options can be selected; selected state is visible and retained after back navigation.
5. Starting level: all four source choices appear; selected state is visible and retained after back navigation.
6. Completion: profile name, goal, progress, and initial learned-word IDs persist in `he1`.
7. Reload: returning users bypass onboarding and enter the app.
8. Responsive behavior: short phone viewport, standard phone viewport, and desktop preview; no clipped controls or unsafe-area overlap.
9. Reduced motion: boot and mascot animations respect `prefers-reduced-motion`.

## Evidence status

This document records implementation scope and the required acceptance cases. It does not claim pixel-perfect parity or completed manual screenshot acceptance. Automated CI results will be recorded only after they complete for the PR head.
