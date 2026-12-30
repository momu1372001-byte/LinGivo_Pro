# Phase 12 — Full first-run onboarding parity

## Source of truth
- Visual and behavioral source: `public/Lingivo-v51.html`, the `hxin-css` and `hxin-js` layers.
- Supplied reference set: 17 screenshots showing the splash, welcome, onboarding questions, plan preparation, plan summary, and account entry.
- React implementation: `src/app/V51Intro.tsx` and `src/app/v51-intro.css`.

## Implemented first-run sequence
1. Lingivo splash with animated owl, wordmark, tagline, and the two entry actions.
2. Livo welcome message.
3. Native-language selection.
4. Learning-language selection (English is available; other course rows remain marked as under construction and can be added to the notification list).
5. Discovery source.
6. English proficiency (five choices).
7. Learning reasons (multi-select).
8. Daily goal (5 / 10 / 20 minutes, 30 / 50 / 100 XP).
9. Three-month learning outcomes.
10. Name entry and validation.
11. Animated plan preparation with progress and staged checklist.
12. Personalized plan summary, followed by account entry; the account screen also offers continue-as-guest.

## Behavioral requirements
- Back navigation is available on the same steps as the reference; skip is available only on the discovery-source and reasons steps.
- Required choices gate the Continue action. Name must contain at least two non-space characters.
- Choices and progress are persisted in `hx_intro_d`; sound preference is persisted in `hx_imute`.
- First user interaction starts generated background music through Web Audio (browser autoplay restrictions apply); the sound control mutes/unmutes it. Selection and confirmation tones are generated in code.
- The owl uses the existing SVG mascot and its animation states.
- Completion writes the language preference and intro metadata, and saves the existing `he1` profile format without discarding prior profile fields.

## Preview
Use `http://localhost:5173/?intro=1` to force the onboarding preview even if a local profile already exists. The preview query is removed after the plan is completed.

## Acceptance checklist (must be run in a browser)
- [ ] First launch shows the boot splash, then the onboarding splash and both entry actions.
- [ ] The welcome, native language, course, discovery, level, reasons, goal, outcomes, name, loading, and plan screens appear in order.
- [ ] Back and skip controls match the documented step availability.
- [ ] Selection states, disabled Continue states, and name validation behave correctly.
- [ ] Notification toggles work for unavailable courses.
- [ ] Music starts after a user gesture; mute persists after refresh; selection/confirmation tones are audible.
- [ ] Refreshing mid-onboarding restores the saved step and selections.
- [ ] Completing onboarding saves the name, goal, mapped level, language, and intro answers.
- [ ] Account entry offers sign-in, account creation, and guest continuation.
- [ ] Continue-as-guest reaches the main app without deleting the saved profile.
- [ ] Compare all 17 supplied screenshots at the same viewport size and inspect mobile overflow.
- [ ] Run TypeScript, ESLint, production build, and the existing regression checks.

A green CI run is necessary but does not replace the visual, audio, and interaction checks above.
