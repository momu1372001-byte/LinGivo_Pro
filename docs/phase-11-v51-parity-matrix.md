# Phase 11 — v51-to-React Parity Matrix

## Authority and non-negotiable acceptance rule

- Sole approved behavioral and visual reference: `public/Lingivo-v51.html`.
- Reference Git blob at the inspected Phase 11 head: `ba988599b094d9c22c65daeed22fd15316a1e312` (993,674 characters; 5,024 lines).
- Inspected Phase 11 head for this release acceleration checkpoint: `eb63eb977e5498011c5db76693023fc0086f3ba4`. Some detailed row notes below describe earlier inspection snapshots and must not be treated as fresh verification of this head.
- This document records a source/code inspection baseline. It is not a claim of pixel parity, browser acceptance, or completed implementation.
- Do not modify the approved HTML reference to make the React implementation appear to pass.
- Do not invent source content. In particular, extracted story records do not contain source-backed quiz arrays; story quizzes stay blocked until approved content is supplied.
- Do not merge this PR or modify `main` as part of this work.

## Status vocabulary

| Status | Meaning |
|---|---|
| MISSING | No corresponding implementation was found in the inspected React source. |
| PARTIAL | A related route/component/data subset exists, but its source behavior, layout, states, or coverage is incomplete or materially different. |
| BLOCKED | The source behavior/data or required external configuration is unavailable; do not fabricate it. |
| UNVERIFIED | Code exists, but behavior has not been exercised and evidenced in the target browser/device. |
| EXACT | Only permitted after source-by-source comparison and evidence-backed acceptance. No item is marked EXACT in this baseline. |

## Reference architecture inventory

The v51 source is a mobile-first Arabic RTL application shell with a centered app surface (maximum width 480px), bottom navigation, scrollable screen region, full-screen overlays, bottom sheets, toast feedback, and a persistent local state model. Its primary tab contract is:

| v51 tab key | Arabic label | Primary source renderer | React counterpart | Baseline |
|---|---|---|---|---|
| `learn` | تعلَّم | `learn()` | `ContentBrowser` / `LessonBrowser` | PARTIAL |
| `immerse` | انغمس | `immerse()` | `dialogues`, `speaking` routes | PARTIAL / MISSING |
| `stories` | القصص | `stories()` + `storyHTML()` | `StoryView` | PARTIAL |
| `train` | تدرّب | `train()` + training engines | `PracticeView`, `SpeechPracticePanel` | PARTIAL |
| `me` | أنا | `me()` + profile/settings sheets | `ProgressView`, profile/settings | PARTIAL |

The original tab set is not equivalent to the React navigation list. Do not preserve the generic React navigation as a substitute for the v51 navigation.

## Current implementation progress (latest inspected branch commit `5b9f30838e3ef8b8084b51e647b57a0c36552c80`)

- Added the v51 mobile-first app frame with a 480px maximum width, fixed five-item bottom navigation, RTL direction, safe-area-aware bottom spacing, and responsive small-screen navigation.
- Added a React SVG rendering of the source owl artwork, with CSS motion states, and a branded boot screen with decorative ambient shapes, wordmark animation, and progress indicator.
- Added the original three-step onboarding contract (name, daily XP goal, starting level), the matching Arabic option labels, progress dots, back navigation, and persistence through the source `he1` state key while preserving existing state fields.
- Added the Tajawal font stylesheet and updated CSP allow-list entries for the Google Fonts stylesheet.
- These are **partial** parity implementations until paired screenshots and end-to-end interaction evidence confirm visual/behavioral equivalence. The five tab destinations still lead into the existing partial feature screens; this work does not claim that those sections are complete.
- The Stories workspace now implements the source-backed home/My Space split, A1–B2 level filtering, first-three featured ordering, per-level completion progress, favorites and recently-read collections, story detail metadata, a reading view with translation toggle and font-size controls, paragraph audio actions, and one-time completion rewards (+15 XP and +5 coins). Story state is merged into the existing `he1` object so unrelated profile/progression fields are preserved. Premium story taps route to the existing premium screen.
- Stories remain **PARTIAL**: source scene artwork (`SCN`) is not yet ported; reader playback/scroll behavior and exact styling are not screenshot-verified; the source quiz is generated dynamically from story paragraphs by `squiz()` rather than stored as static `quiz` arrays, and that source algorithm is not yet connected to the React lesson/session engine.
- The content extractor now includes the complete `CHATS` source inventory: the three base worlds, the three explicit world assignments, and all six source data-builder blocks. It emits **56 independent interactive-world JSON files**, raising the dialogue collection to **156 JSON files** (100 standard dialogues + 56 interactive worlds) and generated content entities to **227 JSON files**. The source catalog and dialogue JSON now retain **11 topics** (including the later-added “My Day” topic), and all 100 standard dialogues carry their source topic index, label, emoji and colors. The extraction report records 56 worlds, 11 topics, 229 total generated JSON artifacts including its two metadata artifacts, and 6,874 source strings. The verifier and Phase 11 regression gate enforce these counts.
- The Immerse workspace now has a source-backed lessons home with a continue-learning card, the first three lessons in each topic, all-topic navigation, an 11-topic catalog (including the later-added “My Day”), and a separate 56-world immersion catalog. Topic cards use source labels, emoji and color metadata. `ImmersionLessonView` implements the source lesson detail, favorites and rating, five ordered steps (scene/video, key phrases, audio, interactive conversation and quiz), step locks/progress, generated quiz distractors from the standard dialogue collection, and source XP/coin rewards. The lesson conversation is generated by `sourceLessonWorld()` using the source partner identities, five-color palette, alternating dialogue turns, keyword-overlap scoring and lesson-specific completion rewards.
- `ImmersionRoleplayView` consumes each world's original `metadata.sourceData` (questions, translations, suggestions, response patterns, character identity, pitch, mission, colors and completion text) and implements typed replies, source-pattern feedback, generic source replies, hint suggestions, speech input where supported, speech output, translation reveal, trust progress, pause/resume through `he1.chp`, and source-derived stars/XP/coin/word/conversation counters. World cards are ordered by source proficiency level and show paused state and best stars.
- Reward parity correction through `a9f0a35` preserves the v51 distinction between lifetime completion XP (+20) and daily XP (answer XP plus the one-time lesson-progress bonus); `109fa62` adds a regression assertion for that distinction.
- Roleplay follow-ups through `a079c14` restore source-timed 900 ms initial/reply delays, the typing indicator and input lock while responding, automatic initial/resumed bot speech, source chat speech rates (`.92` normal / `.65` with `he1.sl`), short-reply coaching, microphone speech cancellation, call-mode fallback when speech synthesis is unavailable, and lesson-chat palette selection by original dialogue order. Resume speech does not auto-start microphone capture.
- Lesson scene/audio follow-ups through `9d4aca5` restore automatic line-by-line playback, source 500 ms inter-line gaps, pause/resume/previous/next/replay controls, source pitch and pace selection (`he1.ps`, overridden by `he1.sl`), C3 character animation keyframes and the 14-bar audio waveform.
- Chat UI follow-ups through `5adf0f6` port the full-screen source overlay, floating scene icons, character/status header, mission/trust bar, source-style message bubbles, audio/translation controls, hint panel, call and slow-speech controls, automatic scroll-to-latest and safe-area-aware input footer. Pausing preserves the original `he1.chp` session shape.
- Lesson overlay follow-ups through `3485c9b` port the full-screen video/audio overlay, safe-area-aware top/bottom padding, source-style circular previous/pause/next controls, scene caption and waveform placement.
- Lifecycle correction through `5b9f308` prevents delayed call-mode speech callbacks from reopening microphone recognition after the chat closes or pauses. These code changes have not yet received browser/audio acceptance.
- Immersion remains **PARTIAL**: the lessons home, four source tabs (lessons/paused/favorites/review), 56 interactive chat worlds, daily challenge card, 11 topic groups, lesson detail/five-step sequence, lesson-generated chats, paused-chat management and delete actions are implemented. Fine-grained visual matching, remaining saved-state edge cases, the separate dormant `rpHTML()` roleplay exercise helper, and paired screenshot/manual browser acceptance remain incomplete. The interactive chat engine is a source-backed functional port, not a claim of pixel-perfect parity.

## Detailed parity matrix

### A. Boot, identity, onboarding, and global shell

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| SHELL-01 | Arabic document, RTL, mobile-first app frame, 480px maximum surface, fixed bottom navigation; `#app`, `.scr`, `nav` | `src/app/AppShell.tsx`, `src/index.css` | PARTIAL | Rebuild shell geometry, viewport behavior, safe areas, overflow, bottom nav and screen transitions from reference. Compare matching screenshots at phone/tablet/desktop widths. |
| SHELL-02 | Boot screen with animated owl, Lingivo wordmark, decorative background and animated progress indicator; `#hx-bt`, `HXOWL` | `src/app/V51Chrome.tsx`, `src/index.css` | PARTIAL | Recreate exact artwork, layout, timing, transitions and reduced-motion behavior. |
| SHELL-03 | Unified owl SVG character with states: normal, happy, wave, talk, sad, headphones and laugh; `HXOWL`, `.hxo.*` | `src/app/V51Chrome.tsx`, `src/index.css` | PARTIAL | Port the original owl asset and all state classes/animation timing. Verify each state in its actual screen context. |
| SHELL-04 | First-run onboarding and returning-user flow; `obHTML()`, `flowHTML()`, `obbar()`, `fbar()` | `src/app/V51Chrome.tsx`, `src/app/AppShell.tsx` | PARTIAL | Recreate onboarding steps, choices, back/skip behavior, progress dots, persistence and return path. |
| SHELL-05 | Five-tab navigation, selected states, tab-specific colors/icons and tab badges; `TABS`, `render()` | `src/app/AppShell.tsx`, `src/index.css` | PARTIAL | Replace the generic navigation contract with the five original tabs and their actual nested navigation/state. |
| SHELL-06 | Full-screen overlays, sheets, modal stack, toast, back/close behavior; `sheetHTML()`, `sbar()`, `NB()` | Route-level pages and component-local controls | PARTIAL | Implement overlay stack and exact transitions, dismissal rules, focus/scroll restoration and browser back integration. |
| SHELL-07 | Theme persistence, light/dark/system behavior and theme-specific tokens; `applyTh()`, CSS custom properties | Settings contain local fields; no demonstrated parity with v51 theme application | PARTIAL | Match original token values, system theme detection, explicit theme choice and persisted state. |
| SHELL-08 | Responsive sizing, dynamic type scaling, safe-area and reduced-motion rules | Tailwind responsive layout exists, but differs from source layout | PARTIAL | Match all source breakpoints/scaling and safe-area behavior; verify screenshots and interaction at equivalent viewports. |

### B. Learn tab and lesson engine

**Implementation update:** the Learn landing screen now reads source-section `L` lesson metadata in original `sourceIndex` order, the source course dictionary in `sourceOrder` order, the source daily-word day-index rule, and the original `he1` progression fields. It renders the top stats/greeting/daily-word/path structure and routes each of the three path-node modes to the current available React destination. The 13 original layered unit mascots and their motion variants have also been ported from the source C3 data. Direct extraction verification found 13 source-section L lessons with contiguous sourceIndex values 0–12 and complete sourceData, plus 65 course-dictionary words with contiguous sourceOrder values 0–64. This is still PARTIAL: the practice/review nodes do not yet share the original v51 session engine, course/shop/chest sheet actions still route to partial destinations, and screenshot/interaction parity has not been accepted.

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| LEARN-01 | Home greeting, daily word, coin/streak/course summary and learning path; `learn()`, `greet()`, `wod()` | `src/features/learning/V51LearnHome.tsx` | PARTIAL | Finish original sheet destinations and state actions; compare exact spacing, greeting states, scroll positions and daily rollover. |
| LEARN-02 | Units with lock/current/completed states, stars, skip-to-node prompt and decorative lesson characters | `src/features/learning/V51LearnHome.tsx`, `src/index.css` | PARTIAL | Ported source-indexed 13-unit path, lock/current/done states, star display, node offsets, layered C3 mascots and their 13 motion variants. Still require paired screenshot acceptance and exact skip/transition behavior. |
| LEARN-03 | Lesson/practice/review node modes and lesson session lifecycle | `LessonExperience.tsx`, `lessonEngine.ts` | PARTIAL | Compare generated exercise sequence, scoring, hints, retries, skip, exit confirmation, completion and persistence against v51. |
| LEARN-04 | Exercise types and source-specific renderers in `sessionHTML()`, generators `mkPic`, `mkTr`, `mkLis`, `mkTrw`, `mkType`, `mkFill`, `mkGap`, `mkBank`, `mkPairs`, `sentEx` | `LessonExperience.tsx`, `lessonEngine.ts` | PARTIAL | Inventory every original type and prove 1:1 implementation, answer validation, distractors, ordering, feedback, audio and keyboard/touch behavior. |
| LEARN-05 | Feedback states, combo, hints, slow speech, auto-play, celebration, XP and coin updates | Lesson engine and audio components | PARTIAL | Port exact rules, timing, sounds, haptics where supported, visual effects and state updates. |
| LEARN-06 | Resume, quit, progress persistence and daily rollover | AppShell local progress + Supabase service | PARTIAL | Match v51 persistence semantics and verify reload/resume, date rollover and account isolation. |

### C. Immerse tab, dialogues, roleplay and AI

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| IMM-01 | Immersion home, four tabs for lessons/paused/favorites/review, 56 immersion worlds and daily challenge; `immerse()`, `chatCards()`, `imHero()`, `pzHTML()` | `DialogueView` lessons home plus paused/favorites/review views | PARTIAL | Four tabs, all 56 world cards, source ordering, paused/resume/delete cards, favorites, learned-word review, daily challenge card and progress counters are implemented. Verify exact tab composition, source visual layout, daily boundary behavior and all saved-state flows. |
| IMM-02 | Situation-based interactive lesson catalog, 11 topics, lesson home/continue card, topic lists, detail sheet, favorites/rating and five-step sequence; `lessonsHome()`, `topicsHTML()`, `topicHTML()`, `lessonSheet()`, `stepGo()`, `lvR()` | `DialogueView` + `ImmersionLessonView` + `sourceLessonWorld()` | PARTIAL | The continue card, first-three-per-topic previews, 11 source topic groups, lesson detail, favorite/rating state, video/scene step, key phrases, audio step, generated lesson chat, quiz distractors, locks/progress and source XP/coin rewards are implemented. Still verify exact autoplay/500ms sequencing, C3 character animation, source layout, all 100 lessons, quiz retries and reload/resume with browser evidence. |
| IMM-03 | Conversation worlds with character identity, dialogue turns, voice, hints, typed replies, speech input, response handling and trust/score | `ImmersionRoleplayView` + `roleplaySource()` + lesson-generated `L_` worlds in `FeatureWorkspace.tsx` | PARTIAL | The 56 source worlds and per-lesson generated chats are implemented with source response patterns (and the lesson-specific 50% keyword overlap rule), hints, typed/speech input, speech output, translation, trust, source rewards and pause/resume. Still verify all worlds/lessons end-to-end, speech permissions/fallbacks, exact 900ms bot timing, C3 animation and visual parity. |
| IMM-04 | Pause/resume/delete conversation state; `pzHTML()`, `chatOpen()` | `ImmersionRoleplayView` + `DialogueView` paused collection | PARTIAL | Pause/resume persists `he1.chp`; the paused tab restores lesson/world sessions and exposes per-record delete. Verify reload/resume fidelity, delete isolation, reward idempotency and storage-failure handling. |
| IMM-05 | Dormant separate roleplay helper set with role selection, alternating turns, spoken prompts, choice selection, score, stars, XP and coins; `rpHTML()`, `rpStep()`, `rpPick()`, `rpEnd()`, action `rpstart` | The source functions and `rpstart` action handler exist, but repository inspection found no visible UI caller/trigger for `rpstart`; no separate React exercise screen | UNVERIFIED | Confirm whether the source's dormant RP flow is intended to be reachable. Do not invent a new entry point or conflate it with the 56 `CHATS` worlds. If an approved trigger is identified, port and test the exact flow. |
| IMM-06 | Daily immersion challenge and once-per-day reward; `imHero()`, `chFinish()` | Daily challenge card in `DialogueView`; lesson-chat completion updates `dm`/`imd` | PARTIAL | Daily completion state, dialogue/star counters and once-per-day +10 coin reward are implemented. Verify midnight/date rollover, repeated completions and exact progress semantics against the source. |
| IMM-07 | AI conversation tutor / AI speaking, live and correction screens | `AiTutorPage.tsx`, `SpeechPracticePanel.tsx` | PARTIAL / UNVERIFIED | Compare AI flows to source, then test configured Edge Function, quota, error states, microphone and authenticated use. |

### D. Stories

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| STORY-01 | Story home and “My space” tabs, level filters A1–B2, featured carousel and read progress | `StoryView` | PARTIAL | Home/My Space, A1–B2 filters, first-three featured cards, progress bars, favorites and recent-read groups are implemented. Verify exact card geometry, counts, order and responsive behavior against paired screenshots. |
| STORY-02 | Story artwork/scenes, level/category/premium tags, detail hero and metadata | `StoryView` | PARTIAL | Source level/category/premium metadata and emoji fallback are rendered; source scene artwork helper `SCN` and exact hero artwork/layout still need porting and screenshot comparison. Premium taps route to the existing premium screen. |
| STORY-03 | Reading mode, pages, translation visibility, playback controls and reading settings | `StoryView` + `AudioActionButton` | PARTIAL | Paragraph reading, translation toggle, font-size controls and per-paragraph audio actions are implemented. Exact playback lifecycle, reading progress/scroll behavior, speed/settings sheet and visual layout remain unverified. |
| STORY-04 | Story favorites and recently read state | `StoryView` | PARTIAL | Favorites (`fav` with `st` prefix) and recently-read IDs (`read`) are merged into and persisted through `he1`; add/remove/reopen and storage-failure behavior still require acceptance tests. |
| STORY-05 | Short story quiz action | Source `squiz()` dynamically derives build/listen exercise items from each story's paragraph tokens; no static `quiz` arrays are present | BLOCKED | Do not invent quiz content. Port the exact source tokenization, distractor selection, question ordering and answer rules, then connect to the React session engine. This is an implementation/engine gap, not evidence that the source has no quiz behavior. |
| STORY-06 | Completion, read progress, XP/rewards and story state | `StoryView` | PARTIAL | One-time completion state and +15 XP/+5 coins are implemented and persisted with `he1`; verify reward idempotency, daily XP rollover and preservation of other source state. |

### E. Train tab and training tools

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| TRAIN-01 | Training home with specialized courses, alphabet course, listening companion, native-speaker videos, review cards and custom drills; `train()` | `PracticeView` | PARTIAL | Recreate complete training home and each item/action. External video behavior must use actual source configuration, not placeholders. |
| TRAIN-02 | Training mode catalog, including speed challenge, dictation, memory cards, sentence building, shadowing, mistake practice and five-minute marathon; `PL`, `TM` | Flashcards only | MISSING | Implement each source mode as its own independently testable module, with source rules and states. |
| TRAIN-03 | Listening companion and audio exercises | ListeningView displays story/dialogue text with audio button | PARTIAL | Implement source exercise flow, playback timing, answer checks and progress. |
| TRAIN-04 | Flashcards and memory-card session lifecycle | Simple reveal/next flashcard | PARTIAL | Match card design, shuffle/order, response grading, session completion and rewards. |
| TRAIN-05 | Favorites and learned-word custom drills | Favorites-only vocabulary view; simple word practice | PARTIAL | Implement exact source-specific drill types, counts and progression. |
| TRAIN-06 | Review center, spaced repetition scheduling, due queue, review settings, stats and error handling; `rvHTML()`, `rvSched()`, `rvBuild()`, `rvRun()` | No equivalent spaced-repetition engine found | MISSING | Port scheduling algorithm and all review screens/settings; add deterministic tests for intervals and grading. |
| TRAIN-07 | Mastery map and per-word mastery progression; `mstHTML()`, `mast()` | No equivalent mastery map | MISSING | Implement source-backed mastery state, visual growth states and progression rules. |
| TRAIN-08 | Unit-specific training; `unitsHTML()` | No equivalent route | MISSING | Implement training by unit with original locks and exercise generation. |
| TRAIN-09 | Audio/speech shadowing and speaking feedback | `SpeechPracticePanel` | PARTIAL / UNVERIFIED | Match original prompt, recording, playback, transcript/feedback, retry and permission/error states on browser and native devices. |

### F. Me tab, profile, progression, rewards and settings

| ID | v51 requirement / source evidence | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| ME-01 | Profile card/avatar/name/rank/XP/coins and next-rank progress | Simple local profile fields | PARTIAL | Implement original profile display and rank thresholds, avatar flow and state persistence. |
| ME-02 | Daily and weekly goal, streak, activity, study time and learning stats; `me()`, `meData()`, `weekRow()` | `ProgressView` shows three lesson-only metrics | PARTIAL | Match all original metrics, charts/rows, calculations, rollover and empty states. |
| ME-03 | Skill breakdown and CEFR journey A1–B2 | No equivalent complete skills dashboard | MISSING | Implement source formulas and visual bars for conversation, reading, vocabulary and speaking. |
| ME-04 | Badges and achievement conditions | `DataView` renders raw JSON fields | PARTIAL | Implement achievement definitions, unlock conditions, earned/locked visuals and celebration. |
| ME-05 | XP, coins, streak, daily challenge, rewards, shop and daily chest; `chestHTML()`, reward functions | `DataView` only | MISSING | Implement actual source rules, inventory, chest cadence, reward tables and transactional state updates. |
| ME-06 | Premium feature list, monthly/yearly/lifetime options and 7-day trial presentation; `premSheet()`, `PF()` | Premium route is an unconfigured empty state | PARTIAL | Reproduce v51 UI and clearly separate its demo-only purchase behavior from any real billing integration. No real payment may be claimed without a configured provider. |
| ME-07 | Profile/settings sheets: name, goal, notifications, reading, speech rate, sound, theme, reset and other original controls | Basic local profile/settings forms | PARTIAL | Inventory each setting action from source and port exact defaults, effects, persistence and confirmation dialogs. |
| ME-08 | Account actions and destructive confirmations where present in v51 | AuthPage provides account flows, not demonstrated parity with source profile/account sheets | PARTIAL / UNVERIFIED | Compare sign-in/up/recovery/logout/delete/backup flows; test Supabase configuration and user-data isolation. |

### G. Content, audio, animation, and platform behavior

| ID | Requirement | React location inspected | Status | Required work / acceptance evidence |
|---|---|---|---|---|
| DATA-01 | All v51 source datasets and their ordering/relationships | JSON content registry and extracted JSON | PARTIAL | Verify every original dataset and record count against extraction catalog; compare ordering and references, not just file totals. |
| DATA-02 | Original stories/dialogues/lessons/vocabulary and source metadata | JSON files under `src/content/**/v51` | PARTIAL | Build automated source-to-JSON field/value equivalence checks and verify missing/optional media handling. |
| AUDIO-01 | Original speech synthesis, playback speed, voice pitch, pause/stop, sequential playback and mute | AudioActionButton and audio service | PARTIAL / UNVERIFIED | Match per-screen behavior, source rate/pitch, interruption and completion callbacks. Test supported browsers and native adapters. |
| AUDIO-02 | Microphone permission, speech recognition, recording states and failure paths | Speech service/adapters | PARTIAL / UNVERIFIED | Test permission denied/granted, unavailable API, interruption, no-speech, timeout, retry and native permissions. |
| ANIM-01 | Original CSS animations, SVG owl animation, exercise effects, confetti, celebrations and transition timing | Tailwind transitions and selected component effects | MISSING / PARTIAL | Audit source keyframes/selectors and port each animation/state. Respect `prefers-reduced-motion`. |
| PLATFORM-01 | RTL, keyboard/focus, touch targets, viewport/safe areas and mobile native behavior | React shell and Capacitor setup | PARTIAL / UNVERIFIED | Run browser E2E and physical Android/iPhone acceptance with evidence. Simulator compilation alone is insufficient. |

## Known source-to-React discrepancies confirmed in code inspection

1. The React shell now renders the same five primary tab labels/order and tab colors (`learn`, `immerse`, `stories`, `train`, `me`). Their destination screens still map to existing partial routes and are not yet equivalent to the full v51 section experiences.
2. A three-step first-run onboarding flow now exists and persists the v51 `he1` profile fields; its visual and edge-case behavior still needs paired acceptance against the source.
3. A React boot screen and shared SVG owl with motion-state classes now exist; animation timing and per-screen composition still need source-by-source visual acceptance.
4. The Learn tab now reconstructs the v51 top stats, greeting/goal ring, day-indexed word-of-day from the original 65-word dictionary, and 13 source-section L units in original sourceIndex order, with three path nodes per unit and layered animated C3 mascots. The learn/practice/review node flows are still only partially wired to the original session lifecycle and sheets.
5. v51's immersion tab contains interactive situation lessons, character/world conversations, pause/resume, roleplay and a daily challenge. React's DialogueView is a static dialogue reader; it is not equivalent.
6. v51's story flow includes featured/level-filtered lists, “My space”, favorites, recently read, detail, reading mode and quiz entry. React's StoryView currently covers a subset of list/detail/page display; source story quiz data is absent.
7. v51's training area exposes multiple distinct tools and a spaced-repetition center. React PracticeView is a basic vocabulary reveal/next loop.
8. v51's “Me” dashboard calculates rank, XP, coins, streak, goals, weekly activity, skills, CEFR journey and badges. React's current progress view only summarizes lesson completion and average score; achievements/rewards render generic data rows.
9. v51's premium screen is a demo presentation (explicitly says no real payment). React currently displays an unconfigured-service empty state. Neither should be represented as real billing.
10. Existing CI validates selected contracts/builds and source integrity; it does not validate visual parity or these end-to-end user journeys.

## Execution order and evidence gates

Work through the matrix in this order; do not mark a row complete merely because a component or route exists.

1. **Freeze the reference baseline** — preserve the source blob hash above and confirm it remains unchanged before and after every implementation batch.
2. **Rebuild global shell and onboarding** — SHELL-01 through SHELL-08. Capture source/reference and React screenshots at identical viewport sizes.
3. **Rebuild the five-tab information architecture** — match tab order, labels, icons, selection, navigation state, overlays and back behavior.
4. **Port Learn and exercise runtime** — LEARN-01 through LEARN-06, with fixture-based tests for every exercise type and scoring path.
5. **Port Immerse** — IMM-01 through IMM-07, with deterministic conversation and roleplay fixtures.
6. **Port Stories** — STORY-01 through STORY-06; keep STORY-05 blocked until approved quiz data exists.
7. **Port Train** — TRAIN-01 through TRAIN-09, including spaced repetition and mastery.
8. **Port Me, rewards and settings** — ME-01 through ME-08.
9. **Port data, audio, animation and platform behavior** — DATA/AUDIO/ANIM/PLATFORM rows.
10. **Run acceptance** — screenshot-diff per screen/state, browser E2E, responsive/RTL/keyboard checks, and physical Android/iPhone tests. Record reproduction steps, expected/actual result, viewport/device, evidence link and status for every case.
11. **Re-run all CI after each repair batch** and verify the v51 source hash remains unchanged.

## Acceptance record

No parity row is marked EXACT in this initial inspection. All rows must be updated only with direct code comparison and reproducible evidence. For visual acceptance, capture both reference and React at the same viewport, device scale, theme, scroll position and app state; compare layout, typography, colors, spacing, iconography, artwork, animation frame/state and overlays. For functional acceptance, execute the same user action sequence in both versions and compare visible output and persisted state.

### Evidence still required

- Browser session and paired screenshots for every screen/state.
- Pixel/region comparison results and mismatch log.
- Automated end-to-end results for all navigation and exercise flows.
- Real audio and microphone tests on supported browsers.
- Physical Android and iPhone acceptance.
- Configured Supabase and AI service acceptance where applicable.
- Approved source-backed story quiz specification, if story quizzes are required.

