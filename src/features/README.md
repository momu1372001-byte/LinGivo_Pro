# Feature modules

This directory is the home for user-facing product capabilities as they are implemented.

Planned domains include onboarding, authentication, home, learning, lessons, exercises, vocabulary, stories, dialogues, speaking, listening, pronunciation, review, practice, progress, achievements, rewards, profile, settings, and premium.

## Rules

- Create a feature folder when implementation begins; do not add empty placeholder folders for every planned domain.
- A feature owns its screens, feature-specific components, hooks, types, and workflow logic.
- Shared UI belongs in `src/components`; cross-cutting external capabilities belong in `src/services`.
- Do not import another feature's private files. Expose a small public API where cross-feature use is genuinely required.
- Keep content data in `src/content`, not embedded in feature components.
- The approved `public/Lingivo-v51.html` is a comparison reference, not a runtime dependency.
