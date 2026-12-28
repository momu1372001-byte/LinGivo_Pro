# Phase 6 — Feature reconstruction

## Implemented in this slice

- Connected the existing route registry to a shared application navigation surface.
- Added source-backed vocabulary browsing with English/Arabic search and locally persisted favorites.
- Added story reading views using the extracted story pages and translations.
- Added dialogue views using the extracted speaker turns and translations.
- Added a vocabulary flashcard practice flow using the real v51 word records.
- Added local progress summaries from the existing lesson-completion records.
- Added a local profile editor for display name and daily learning goal.
- Added local preferences for text scale, translation visibility, and reduced motion.
- Added source-data views for achievements and motivation/reward records when present.
- Kept audio-dependent speaking, listening, and pronunciation features explicitly unavailable until the cross-platform audio phase. Premium/payment is also explicitly unconfigured.

## Fidelity and safety boundaries

- `public/Lingivo-v51.html` remains the approved comparison source and is not imported at runtime.
- Feature content is read from the existing validated content registry; no sample vocabulary, stories, or dialogues are generated.
- Favorites, profile, and preferences are device-local only. They are not represented as cloud-synced account data.
- The current lesson player remains unchanged.
- This is an incremental feature migration, not a claim that all 24 source feature groups have been fully reconstructed. Onboarding, owl states/animations, the full home dashboard, spaced-repetition scheduling, detailed rewards/XP rules, authentication, audio, AI, and subscription workflows require their dedicated implementation and source-to-screen fidelity checks in the remaining phases.

## Required verification

Run the repository CI checks for content integrity, lesson engine, TypeScript, lint, and production build. Manual browser/device comparison against v51 is still required before declaring visual and interaction parity.