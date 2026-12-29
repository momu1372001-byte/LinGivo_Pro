# Phase 11 — Manual acceptance protocol

This protocol is an execution record template, not a claim that manual tests have already passed. Run it against the same deployed/test build that contains the Phase 11 head commit. Keep the approved `public/Lingivo-v51.html` unchanged and compare equivalent screen states and viewport sizes.

## Test setup

Record before testing:

- Build URL and commit SHA:
- Browser/device and OS version:
- Viewport or physical screen dimensions:
- Test account type: guest / Supabase account
- Supabase and AI services: configured / not configured
- Date and tester:

## Required evidence format

For each case record **PASS / FAIL / BLOCKED / NOT RUN**, the actual result, reproduction steps for failures, and a screenshot or screen recording. A CI build result is not a substitute for this evidence.

| ID | Area | Test procedure | Expected result | Status / evidence |
|---|---|---|---|---|
| ST-01 | Startup | Open the app in a clean browser session. | Initial loading resolves to a usable screen; no blank page or uncaught error. | Not run |
| ST-02 | Startup | Reload while on a nested route. | App restores or safely resolves the route without a broken screen. | Not run |
| NV-01 | Navigation | Open every visible primary navigation destination. | Correct destination and active navigation state are shown. | Not run |
| NV-02 | Navigation | Use back navigation from a unit, lesson and feature screen. | Returns to the expected parent screen and preserves valid context. | Not run |
| LR-01 | Learning | Open each available unit and inspect lesson ordering. | Unit metadata and lesson order match the v51 reference and extracted JSON. | Not run |
| LR-02 | Learning | Start a lesson, answer correctly and incorrectly, then complete it. | Each step uses the correct interaction, feedback and completion behavior. | Not run |
| LR-03 | Learning | Leave and reopen a partially completed lesson. | Resume/progress behavior is consistent and no other user's progress is exposed. | Not run |
| STY-01 | Stories | Open the story list and each story page. | Story titles, page order, text and translations match source data. | Not run |
| STY-02 | Stories | Use available story audio controls. | Audio state, loading and failure feedback are understandable and functional. | Not run |
| DLG-01 | Dialogues | Open each dialogue category and a dialogue. | Dialogue lines, ordering, translations and navigation are correct. | Not run |
| IM-01 | Immerse home | Open the Immerse tab and inspect its four tabs: lessons, paused, favorites and review. | Tab selection, counts and empty states match the v51 reference. | Not run |
| IM-02 | Immersion worlds | Inspect all 56 world cards and their order, names, descriptions, colors, paused markers and best stars. | Every world is present once, ordered A1/A2/B1/B2 then advanced levels, with source metadata intact. | Not run |
| IM-03 | Daily challenge | Inspect daily challenge progress, complete a lesson chat, reload and inspect the daily reward marker. | Dialogue/star totals update; +10 daily coins are granted once per day only. | Not run |
| IM-04 | Topic catalog | Inspect all 11 topics, including the late-added “My Day” topic, then open each topic. | Topic names, emoji, colors, dialogue counts and dialogue membership match source mappings. | Not run |
| IM-05 | Lessons home | Inspect the continue-learning card and the first three lesson previews under every topic. | Continue card selects the correct unfinished lesson; preview ordering matches level and dialogue length. | Not run |
| IM-06 | Lesson detail | Open representative lessons from every level; toggle favorites and set a rating. | Partner identity, title, topic palette, star state, rating and favorite persistence are correct. | Not run |
| IM-07 | Lesson steps | Attempt to open locked steps, then complete video, key phrases and audio steps in order. | Lock states and progress advance 0→1→2→3; playback timing and source scene behavior match v51. | Not run |
| IM-08 | Lesson conversation | Start the generated lesson chat directly and from step 4; answer above and below the 50% keyword threshold. | Source partner/turn order, keyword scoring, hint feedback, XP, trust, stars, lesson progress and once-daily coin bonus match v51. | Not run |
| IM-09 | Lesson quiz | Complete each lesson quiz with correct-first-try, wrong-then-correct and repeated wrong answers. | Distractors come from other standard dialogue responses; first-try score, next-question order, +5 coins and final progress are correct. | Not run |
| IM-10 | Interactive worlds | Exercise every world with typed answers, hints, repeat/help phrases and response patterns. | Source turns, response matching, trust score, stars, XP, coins and completion summary are correct. | Not run |
| IM-11 | Speech | Test speech output, speech recognition permissions, denied permissions and unsupported browsers in representative worlds. | Playback and microphone states recover safely; typed input remains available when recognition is unavailable. | Not run |
| IM-12 | Pause/resume | Pause a world and a lesson chat, navigate away, reload and resume each. | Exact message history, turn, trust, XP, word count and call mode are restored. | Not run |
| IM-13 | Paused management | Delete one paused world and one paused lesson chat. | Only the selected paused record is removed; unrelated progress and profile fields remain intact. | Not run |
| IM-14 | Favorites/review | Add/remove dialogue favorites and review learned vocabulary. | Favorite state persists; review shows only learned source vocabulary with correct audio and translations. | Not run |
| PR-01 | Practice | Open every practice/review tool available in the app. | Each visible control performs its advertised action; no dead-end placeholder. | Not run |
| PR-02 | Practice | Add/remove favorites and review difficult/error words where available. | State updates correctly and persists according to the feature design. | Not run |
| PF-01 | Progress | Complete a lesson and inspect progress/rewards screens. | Progress values and completion state remain consistent across screens and reload. | Not run |
| AC-01 | Account | With Supabase configured, register, verify, sign in and sign out. | Auth states and errors are handled correctly; user data remains isolated. | Blocked until Supabase is configured |
| AC-02 | Account | Request password reset and follow the recovery flow. | Recovery returns to the app and allows password update. | Blocked until Supabase is configured |
| AI-01 | AI tutor | With Edge Function and secrets configured, send a request and exceed the configured quota. | Auth, response, quota and service-error states are handled safely. | Blocked until AI service is configured |
| AU-01 | Audio | Test speech playback and controls in supported desktop browsers. | Playback, pause/stop and unsupported-browser messaging behave correctly. | Not run |
| AU-02 | Audio | Test permissions, speech recognition and interruptions on physical Android and iPhone devices. | Native permission and audio flows work on-device. | Blocked until physical devices are available |
| RS-01 | Responsive | Compare phone, tablet and desktop layouts in RTL. | No clipping, overlap, inaccessible controls or broken reading order. | Not run |
| RS-02 | Accessibility | Navigate with keyboard and inspect focus/labels. | Interactive controls are reachable, focus is visible and controls have meaningful names. | Not run |
| JS-01 | JSON content | Add a valid lesson JSON to an existing unit and rebuild. | Lesson is discovered and rendered without changing feature UI code. | Not run |
| JS-02 | JSON content | Add a valid lesson referencing a new unit ID and include unit metadata. | New unit and lesson are discovered and ordered from JSON metadata. | Not run |
| JS-03 | JSON content | Add optional image, video and audio references. | Supported media render/play; missing optional media does not crash the lesson. | Not run |
| JS-04 | JSON content | Add malformed JSON or an invalid schema file. | Validation reports the offending file and isolates the invalid content safely. | Not run |

## Visual comparison rules

1. Capture the v51 reference and the rebuilt app at the same viewport dimensions, zoom and UI state.
2. Compare layout, spacing, typography, colors, icons, imagery, animation, text, navigation state and interaction feedback.
3. Log each mismatch with case ID, expected appearance/behavior, actual appearance/behavior and evidence.
4. Do not mark a case passed based on code inspection alone.
5. Do not edit the v51 reference to make the rebuilt app appear to match.

## Known source/content limitation

The extracted v51 story JSON contains no source-backed quiz records. Do not mark story quiz interaction as passed and do not fabricate quiz questions as if they came from v51. If story quizzes are desired, approve a separate content specification and add clearly identified new content.

## Exit criteria

Phase 11 is ready for acceptance only when:
- all automated CI checks pass on the latest PR head;
- all applicable manual cases have evidence and no unresolved critical/high-severity regression;
- blocked external-service/device cases are explicitly accepted as deferred, not reported as passed;
- the v51 source hash remains unchanged; and
- the remaining gaps are listed in the PR description and handoff report.
