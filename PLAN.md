# PLAN.md — Clean Take Polish, Design Tokens, Singing Syllables, PWA & Real-Audio Fixtures

## Reviewer notes (Grok Bot, 2026-11-28) — decisions and guardrail additions

These notes override anything below that conflicts with them.

Decisions taken (all reversible; the plan's recommendation unless stated):
- Step 1: Option A. Test-only scrypt cost override gated on `process.env.VITEST`; production `N=32768` unchanged and still asserted once at full cost.
- Step 2: Option A. Retire the 5 unshipped legacy modules and 3 legacy suites; move the calibration tests to `tests/trainer-calibration.test.ts` first. Keep `src/piece/midi.ts`.
- Step 6: Option A. One-tap smart jump between Guitar Foundations, Vocal Foundations and Piano; disabled during a take; switching never starts the mic.
- Step 10: Option A. The 4th "Lyrics" pill appears only when the active user-imported piece has `W:` lines. Default syllable mode is "la" for pieces and movable-do Solfege for interval and ear lessons. No lyrics ship.
- Step 13: Option A. Hand-written `public/sw.js` and `public/manifest.webmanifest`, no plugin or package. Network-first for navigations and `index.html`, so deploys are never stuck behind a stale shell. Cache-first only for hashed `assets/`, `piano/` and `models/crepe-tiny/`. Same-origin GET only. Registration is production-only, non-blocking, and never touches the mic.
- Step 15: The harness accepts mono PCM16 WAV at any sample rate; the README recommends 16 kHz mono (smaller, CREPE resamples to 16 kHz anyway) and allows 44.1/48 kHz. Recording is a HUMAN STEP for Robert. Build only the README, manifest and harness; every clip test skips when its WAV is missing, so `npm run verify` stays green.
- Step 16 (optional light theme): deferred. Not implemented in this run.

Text lost in the share-page conversion: the share page stripped HTML tags, leaving empty backtick spans (` `). Read them as:
- Finding 5: the instrument buttons live inside the drawer's settings section (`<details>`/drawer markup in `src/piece/view.ts`).
- Step 3: `index.html` `<meta name="theme-color" content="#121216">` and the `<title>`/meta description.
- Step 6: a `<div class="stage-inst" role="group" aria-label="Instrument">` with `<button id="stage-inst-guitar|piano|voice">` (Guitar / Piano / Singing), placed in the stage section right above `.hud`, outside the drawer.
- Step 7: `<details id="piece-details-disclosure" class="result-details"><summary>See timing & note details</summary> … </details>`, closed by default.
- Step 13: `<link rel="manifest" href="manifest.webmanifest">` and `<meta name="theme-color" content="#121216">` (relative paths).
- Step 14: `<div id="piece-backup-nudge" hidden>` with the text, `<button id="piece-nudge-export">Export backup</button>` and `<button id="piece-nudge-later">Not now</button>`.

Added guardrails:
- `package.json` and `package-lock.json` are not touched. No `npm install` or `npm ci`.
- Do not edit `server/` beyond the Step 1 test hook, the frozen mic thresholds, `src/trainer/grader.ts`, `LENIENCY`, or guitar/piano timing windows.
- No new `piece.trainer.v1` or `guitar.trainer.v1` schema version in this plan; new prefs go in `piece.input.v1` as optional fields with safe defaults.
- Backup nudge copy stays calm and factual: no loss framing, no streaks, no browser notifications, at most once a week, in-app only.
- "Linus and Lucy" never ships, including as a fixture or example.

## Summary

Commit `581664a` shipped Singing, Vocal Foundations, and the stage/drawer declutter pass on top of the unified `/` app (`src/piece/`). This plan prepares the next iteration for step-by-step execution (`"Read PLAN.md, implement step N only, run the tests, stop"` with a reviewer inspecting each diff):

1. Housekeeping: fix `tests/server/auth.test.ts` and `tests/server/http.test.ts` timeouts under full parallel load so plain `npm run verify` passes reliably, and retire the 5 dead legacy trainer modules (and their test-only suites) already proven unreachable by the import-graph guard.
2. Design tokens & colour theme: replace the green-on-black palette with semantic CSS custom properties (`#121216` / `#1C1C22` / `#E8E6F0` / `#9A98A8`), per-instrument pastel accents (guitar peach `#F4B393`, piano periwinkle `#A5B4FC`, singing lavender `#C4A7E7`), unified pastel feedback (`#9EE6B8` / `#F6E3A1` / `#F2A7A7`), and an automated WCAG AA contrast test (with a light theme deferred as an optional final step).
3. Result card, one-tap switcher & responsive polish: promote a one-tap Guitar / Piano / Singing switcher onto the stage, calm `#piece-result` by showing the score summary and comfort answer first with details collapsed below, and tighten spacing/type hierarchy at `360–430px` and laptop widths.
4. Singing syllables & feel: add Neutral `"la"`, Movable-Do Solfege, and Note names under every vocal note (preserving optional user-supplied `W:` lyrics, shipping zero lyrics), add one-line cues on every vocal lesson and warm-up, show a `"Breathe"` cue on beat 4 of singing count-ins, and add a subtle `"Hearing a steady voice"` indicator during range check and warm-up (never live grading).
5. PWA, backup nudge & real-audio fixtures: add a dependency-free PWA manifest and offline service worker caching the local CREPE model, add a non-nagging weekly in-app backup nudge, and define a `tests/fixtures/real-takes/` regression harness ready for Robert's recorded vocal and guitar clips.

## Findings

### Housekeeping & Test Suite

1. Server test timeouts under parallel load (`server/core.ts:56-64`, `tests/server/auth.test.ts:133-162`, `tests/server/http.test.ts:42-150`): `server/core.ts` derives passwords with `scrypt` at `N=32768` (32 MB per call). `tests/server/auth.test.ts` runs ~80+ `scrypt` derivations (42 inside the rate-limit test alone, 21 inside the 20-session test) and `tests/server/http.test.ts` runs ~10 more. Under full parallel Vitest load, Node's default 4-thread libuv pool saturates and trips `vite.config.ts:36`'s `30000 ms` `testTimeout`.
2. Dead legacy trainer modules proven unshipped (`tests/piece-single-page.test.ts:129-144`): The import-graph guard already confirms 6 modules never enter `dist/`: `src/audio/synth.ts`, `src/trainer/audio.ts`, `src/trainer/evidence.ts`, `src/trainer/session.ts`, `src/trainer/result.ts`, and `src/piece/midi.ts`.

- `src/piece/midi.ts` must stay: `tests/piece-notation.test.ts` uses it to verify `gymnopedie-1.piece.txt` against `tests/fixtures/gymnopedie-1.mid`.
- `src/trainer/{curriculum,analyze,calibration,grader,progress}.ts` are shipped (used by Guitar Foundations and backup migration) and their tests (`tests/trainer-analyze.test.ts`, `tests/trainer-grade.test.ts`, `tests/trainer-progress.test.ts`) must stay.
- `tests/trainer-session.test.ts` mixes dead `planSession`/`TakeEvidence` assertions with live `calibrate`/`pipOnsets` tests (`src/trainer/calibration.ts`); those calibration assertions must be preserved in a dedicated `tests/trainer-calibration.test.ts` before retiring `tests/trainer-{audio,result,session}.test.ts` and the 5 dead modules.

### Colour Theme & Contrast

3. Hardcoded green-on-black hexes spread across 8 CSS files and 3 canvas/SVG modules:

- CSS hex counts: `src/piece/styles.css` (112), `src/piece/hud.css` (25), `src/styles.css` (22), `src/piece/add-panel.css` (8), `src/piece/journey.css` (6), `src/piece/stage.css` (2), `src/piece/reader.css` (2), plus `index.html` (`theme-color: #131715`). (`src/account/styles.css` is inactive while `accountsEnabled = false`.)
- Canvas/SVG hardcoded greens: `src/piece/view.ts` (`ICON_RING`, `fretGuide`, `HAND`, `VERDICT`, `OFF_TIME`, lane gradients, keys, chord boxes), `src/piece/voice-lane.ts` (`TARGET`, `TRACE`, `WRONG`, grid/bar lines), and `src/piece/light.ts` (`WARM`, `BEAT`, `SWEEP`).
4. WCAG AA verification of proposed palette: `src/piece/view.ts:201` already exports `contrastRatio(a, b)`. Pre-checking every proposed dark pair confirms all pass WCAG AA (`>= 4.5:1`):

- `#E8E6F0` on `#121216` (`15.13:1`), `#1C1C22` (`13.73:1`), `#24242C` (`12.47:1`).
- `#9A98A8` on `#121216` (`6.61:1`), `#1C1C22` (`6.00:1`), `#24242C` (`5.45:1`).
- Accents (`#F4B393`, `#A5B4FC`, `#C4A7E7`) and feedback (`#9EE6B8`, `#F6E3A1`, `#F2A7A7`) on `#121216` / `#1C1C22`: all `8.10:1` to `14.61:1`, and dark `#121216` text on each pastel fill is `8.92:1` to `14.61:1`.

### Stage Switcher, Result Card & Layout

5. Instrument switcher is buried in the menu drawer (`src/piece/view.ts:122`, `src/piece/main.ts:2224-2257`): `#inst-piano`, `#inst-guitar`, `#inst-voice`, and `#inst-accompany` live inside ` ` inside ` `, and `chooseCourse()` returns early when `isBuiltIn()` is true (Guitar Foundations or Vocal Foundations).
6. Result card density (`src/piece/view.ts:100-103`, `src/piece/main.ts:2682-2685`): `#piece-result` renders `#piece-take-details` (metrics, callouts, timing strip, note verdicts, muted details) expanded inline on desktop while relocating it into the drawer's `#piece-last-slot` on mobile (`phone.matches`). Wrapping details in a collapsed ` ` directly on the card calms both desktop and mobile without moving DOM nodes across landmarks.
7. Responsive chrome budget (`src/piece/stage.ts:40-56`, `src/piece/stage.css`, `src/piece/hud.css`): `laneHeight()` reserves fixed vertical pixels (`vh - 500` on phones, `vh - 360` on desktop) and `.hud` / `.topbar` / `.result-card` use ad-hoc font sizes (`11px`–`36px`) without a shared type/spacing scale.

### Singing Syllables, Cues & Feel

8. Vocal lane currently shows note names above bars and only optional `W:` lyrics below (`src/piece/voice-lane.ts:200-212`): There is no syllable mode toggle (`la` / Solfege / Note names), and `src/piece/vocal-foundations.ts:47-206` has `goal`, `why`, and `technique` but no short one-line vocal syllable cue shown on the stage.
9. Count-in phase text is shared across all instruments (`src/piece/main.ts:3526-3538`): Count-in displays `Count in · N` identically for piano, guitar, and singing with no `"Breathe"` cue on the final count-in beat.
10. Live pitch tap already exists for range check and singing takes (`src/piece/audio.ts:710-741`, `src/piece/main.ts:1044-1099`): `audio.liveMidi` and `audio.liveConfidence` are sampled in `rangeCheckFrame()` and during vocal takes, but neither range check nor warm-up (`unit.unscored`) shows a calm `"Hearing a steady voice"` indicator while listening.

### PWA, Backup Nudge & Real-Audio Fixtures

11. No PWA manifest or service worker (`index.html`, `public/`, `src/entries/piece.ts`): `vite.config.ts:8` already uses `base: './'`, and `public/models/crepe-tiny/` contains `model.json` plus 13 weight shards (`group1-shard1of1` through `group13-shard1of1`) verified by `SHA256SUMS.json`.
12. Backup export has no timestamp or weekly nudge (`src/storage/backup.ts`, `src/piece/main.ts:3004-3023`): `piece-export` downloads `clean-take-backup-YYYY-MM-DD.json` cleanly, and `piece.input.v1` (`src/piece/main.ts:340-378`) already stores device-local preferences without requiring a `piece.trainer.v1` schema bump.
13. Existing audio fixtures are assembled from isolated Iowa samples (`tests/fixtures/NOTICE.md`, `tests/piece-listen-recorded.test.ts`): There is no directory or manifest harness yet for real, continuous recorded vocal and guitar phrases (clean vs. deliberately sloppy) to catch CREPE/grading regressions.

## Guardrails

- Mic listening thresholds are frozen per `AGENTS.md`. CREPE grades recorded takes, and YIN is the labeled load-failure fallback only.
- `AGENTS.md` forbids day streaks, notifications, and loss framing. Respect that.
- No mic take starts without a user action.
- Saved progress (`piece.trainer.v1` v3 and its backups, `guitar.trainer.v1`) survives. Any schema change goes through `loadVersioned` with a backup and old-format fixture tests.
- No dependency changes, backend, paid API, or sync. (`package.json` and `package-lock.json` stay untouched.)
- `"Linus and Lucy"` never ships.
- Guitar and piano grading are not loosened. Do not edit `src/trainer/grader.ts`, `src/piece/listen.ts` thresholds, `LENIENCY`, or piano/guitar timing windows.
- `npm run verify` passes after every step.
- Each step touches only the files it lists (plus tests). Implement one step at a time, run `npm run verify`, and stop for review.

## Steps

### Phase 1 — Housekeeping

#### Step 1: Fix server test timeouts under full parallel load

- DECISION NEEDED — How to eliminate timeouts in `tests/server/auth.test.ts` and `tests/server/http.test.ts` under parallel `npm test`:

- Option A (Allow test-only scrypt cost override via an optional `scryptN` parameter / setter in `server/core.ts`, keeping `N=32768` as the production default and keeping one explicit test at `N=32768` — recommended): Drops server test runtime from ~30+ s under CPU contention to <1 s while keeping production hashing 100% unchanged and verifying the real `scrypt$32768$8$1$` format.
- Option B (Increase `testTimeout` in `vite.config.ts` or serialize `tests/server/*`): Slower `npm run verify` on laptops/CI and still sensitive to machine load.
- Recommendation: Option A.
- Goal: Make `tests/server/auth.test.ts` and `tests/server/http.test.ts` pass reliably under full parallel `npm run verify` without weakening production password hashing.
- Files:

- `server/core.ts`
- `tests/server/auth.test.ts`
- `tests/server/http.test.ts`
- Exact changes:

- In `server/core.ts`: keep `DEFAULT_SCRYPT_N = 32768` as the default for `hashPassword()` and `verifyPassword()`. Export a clearly marked test helper `setScryptCostForTests(n: number | null)` (only accepted when `process.env.VITEST` is truthy; otherwise throws or ignores) that adjusts the `N` value used by `derive()` and `FORMAT`/`PREFIX` matching in tests, while `hashPassword()`/`verifyPassword()` always default to `32768`.
- In `tests/server/auth.test.ts`: keep the `'password hashing'` test running at the real production cost (`N=32768`, asserting `/^scrypt\$32768\$8\$1\$/`), and wrap the `'accounts'` and `'progress and pieces'` suites with `beforeAll(() => setScryptCostForTests(1024))` and `afterAll(() => setScryptCostForTests(null))`.
- In `tests/server/http.test.ts`: set `setScryptCostForTests(1024)` in `beforeAll` and reset to `null` in `afterAll`.
- Tests:

- Run `npx vitest run tests/server/auth.test.ts tests/server/http.test.ts` and then full `npm run verify` twice back-to-back.
- Done when:

- Plain `npm run verify` passes cleanly with zero timeouts; the `N=32768` production hash assertion still passes.
- Risk/rollback: Low. `server/` is historical (`accountsEnabled = false`), and the override is gated on `process.env.VITEST`. Revert the 3 files to roll back.

#### Step 2: Retire unshipped legacy trainer modules and test-only suites

- DECISION NEEDED — Retire the 5 unreachable legacy modules (`src/audio/synth.ts`, `src/trainer/{audio,evidence,result,session}.ts`) and their 3 legacy test files (`tests/trainer-{audio,result,session}.test.ts`):

- Option A (Retire them now, preserving `src/trainer/calibration.ts` test coverage in `tests/trainer-calibration.test.ts` — recommended): Removes ~815 lines of dead code and 3 legacy test suites that test nothing shipped, while keeping `src/piece/midi.ts` (used by `tests/piece-notation.test.ts`) and all shipped `src/trainer/{curriculum,analyze,calibration,grader,progress}.ts` modules and tests.
- Option B (Keep them as-is): Retains maintenance drag for dead code.
- Recommendation: Option A.
- Goal: Delete the 5 legacy modules proven unshipped by `tests/piece-single-page.test.ts` and retire their test-only suites without losing any coverage of shipped `src/trainer/calibration.ts`.
- Files:

- `tests/trainer-calibration.test.ts` (new)
- `tests/piece-single-page.test.ts`
- Delete: `src/audio/synth.ts`, `src/trainer/audio.ts`, `src/trainer/evidence.ts`, `src/trainer/result.ts`, `src/trainer/session.ts`
- Delete: `tests/trainer-audio.test.ts`, `tests/trainer-result.test.ts`, `tests/trainer-session.test.ts`
- Exact changes:

- Extract the `calibrate` / `pipOnsets` tests from `tests/trainer-session.test.ts` into `tests/trainer-calibration.test.ts` (importing only from `../src/trainer/calibration`).
- Verify via grep that nothing in `src/` or remaining `tests/` imports the 5 deleted modules (`src/audio/synth.ts`, `src/trainer/{audio,evidence,result,session}.ts`).
- Delete those 5 source files and `tests/trainer-{audio,result,session}.test.ts`.
- Update `tests/piece-single-page.test.ts:129-144` to assert `exists(file) === false` for the 5 retired files while keeping the `shipped.has(resolve(root, 'src/piece/midi.ts')) === false` guard intact.
- Tests:

- `npx vitest run tests/trainer-calibration.test.ts tests/piece-single-page.test.ts` and `npm run verify`.
- Done when:

- `npm run verify` passes with zero broken imports and `src/trainer/calibration.ts` remains tested.
- Risk/rollback: Low. None of the deleted files are reachable from `src/entries/piece.ts`. Revert via git if needed.

### Phase 2 — Design Tokens & Colour Theme

#### Step 3: Define CSS design tokens and replace green-on-black in core stylesheets

- Goal: Establish semantic CSS custom properties for the dark neutral-charcoal + pastel-accent theme and replace hardcoded green-on-black colors in the core stylesheets and `index.html`.
- Files:

- `src/styles.css`
- `src/piece/hud.css`
- `src/piece/stage.css`
- `src/piece/styles.css`
- `index.html`
- Exact changes:

- In `src/styles.css` (`:root`): define the canonical design tokens:

- Surfaces & text: `--bg: #121216`, `--surface: #1C1C22`, `--raised: #24242C`, `--line: #343442`, `--outline: #6B6A7E`, `--text: #E8E6F0`, `--muted: #9A98A8`, `--on-fill: #121216`.
- Instrument accents: `--accent-guitar: #F4B393`, `--accent-piano: #A5B4FC`, `--accent-singing: #C4A7E7`, `--accent: var(--accent-guitar)`.
- Unified feedback (identical across every instrument): `--feedback-clean: #9EE6B8`, `--feedback-close: #F6E3A1`, `--feedback-missed: #F2A7A7`.
- Replace all 22 hardcoded green hexes in `src/styles.css` with `var(--bg)`, `var(--surface)`, `var(--raised)`, `var(--line)`, `var(--text)`, `var(--muted)`, `var(--accent)`, `var(--on-fill)`.
- In `src/piece/hud.css`: map `main.piece` instrument overrides:

- `main.piece[data-instrument='guitar'] { --accent: var(--accent-guitar); }`
- `main.piece[data-instrument='piano'] { --accent: var(--accent-piano); }`
- `main.piece[data-instrument='voice'] { --accent: var(--accent-singing); }`
- Alias legacy variables (`--card: var(--surface)`, `--ink: var(--text)`, `--lime: var(--accent)`, `--gold: var(--feedback-close)`, `--amber: var(--feedback-missed)`, `--hand-l: var(--accent-piano)`, `--dim: var(--muted)`, `--dim-fill: #3A3948`) and replace hardcoded green hexes/rgbas (including `.star`, `.seal`, `.rung`, `.score-fill` using `--feedback-clean` for clean scores / `--accent` for active highlights).
- In `src/piece/stage.css` and `src/piece/styles.css`: replace all hardcoded green hexes (`#131715`, `#19211c`, `#212823`, `#c8d8a7`, `#3a493c`, `#86d29a`, etc.) with semantic token `var(...)` references so body text stays off-white (`var(--text)`) and pastels are used for fills, borders, and accents.
- In `index.html`: update ` ` and update ` ` / meta descriptions to include singing (`guitar, piano, and singing`).
- Tests:

- Update `tests/piece-single-page.test.ts` if it checks the exact ` ` string in `index.html`.
- Run `npm run verify`.
- Done when:

- `npm run verify` passes and zero legacy green hexes (`#131715`, `#19211c`, `#c8d8a7`, `#212823`) remain in `src/styles.css`, `src/piece/hud.css`, `src/piece/stage.css`, or `src/piece/styles.css`.
- Risk/rollback: Low (CSS-only + meta tag). Revert the 5 files cleanly.

#### Step 4: Centralize canvas/SVG theme tokens and add automated WCAG AA contrast test

- Goal: Replace hardcoded green hexes in canvas and SVG renderers with a single typed token module (`src/piece/theme.ts`) and enforce WCAG AA (`>= 4.5:1`) for every text/background pair via an automated Vitest suite.
- Files:

- `src/piece/theme.ts` (new)
- `src/piece/view.ts`
- `src/piece/voice-lane.ts`
- `src/piece/light.ts`
- `tests/theme-contrast.test.ts` (new)
- Exact changes:

- Create `src/piece/theme.ts` exporting `DARK_THEME` (matching the exact hex tokens in `src/styles.css`), `accentFor(instrument: 'guitar' | 'piano' | 'voice')`, and `canvasPalette(instrument)` returning canvas/SVG colors (`bg`, `surface`, `text`, `muted`, `accent`, `clean`, `close`, `missed`, `handL`, `handR`, `grid`, `playhead`, `onFill`).
- In `src/piece/view.ts`: update `VERDICT` (`heard: '#9EE6B8'`, `'not-heard': '#F2A7A7'`, `wrong: '#F2A7A7'`, `unclear: '#9A98A8'`, `'cannot-check': '#9A98A8'`, `unchecked: '#9A98A8'`), `OFF_TIME = '#F6E3A1'`, `HAND` (`L: '#A5B4FC'`, `R: '#9EE6B8'`), `ICON_RING` (use `var(--line)` / `var(--accent)`), `fretGuide()`, chord box SVG, and piano/guitar lane canvas fills/strokes to read from `src/piece/theme.ts` (using `#F4B393` guitar peach on guitar lane, `#A5B4FC` piano periwinkle on piano lane).
- In `src/piece/voice-lane.ts`: replace `TARGET`, `TRACE`, `WRONG`, and green grid/bar/playhead colors with `DARK_THEME` tokens (`TARGET = '#C4A7E7'` singing lavender, `TRACE = '#F6E3A1'` butter, `WRONG = '#F2A7A7'` coral, neutral `#121216`/`#1C1C22` background gradient, `#9A98A8` grid labels).
- In `src/piece/light.ts`: update `WARM`, `BEAT`, `SWEEP` RGB constants to match the new neutral/butter/lavender palette.
- Create `tests/theme-contrast.test.ts` importing `DARK_THEME` and `contrastRatio` (from `src/piece/view.ts`), verifying:

- `text` and `muted` achieve `>= 4.5:1` on `bg`, `surface`, and `raised`.
- All 3 instrument accents and all 3 feedback colors achieve `>= 4.5:1` on `bg` and `surface`, and `onFill` (`#121216`) achieves `>= 4.5:1` on every pastel fill.
- Every `VERDICT` color achieves `>= 4.5:1` on `bg` and `surface`.
- Tests:

- `npx vitest run tests/theme-contrast.test.ts tests/piece-view-helpers.test.ts tests/piece-light.test.ts` and `npm run verify`.
- Done when:

- `tests/theme-contrast.test.ts` passes and `npm run verify` is green.
- Risk/rollback: Low. Pure visual constants; zero grading or audio logic touched.

#### Step 5: Finish token migration in secondary stylesheets and wire `data-instrument` on `main.piece`

- Goal: Migrate the remaining secondary CSS sheets (`journey.css`, `add-panel.css`, `reader.css`) to design tokens and set `main.dataset.instrument` whenever the active instrument changes so instrument-specific pastel accents update live.
- Files:

- `src/piece/journey.css`
- `src/piece/add-panel.css`
- `src/piece/reader.css`
- `src/piece/main.ts`
- Exact changes:

- Replace all hardcoded green hexes in `src/piece/journey.css`, `src/piece/add-panel.css`, and `src/piece/reader.css` with `var(--bg)`, `var(--surface)`, `var(--raised)`, `var(--line)`, `var(--text)`, `var(--muted)`, `var(--accent)`, and `var(--feedback-*)`.
- In `src/piece/main.ts`: inside `pressCourse()` (and on initial boot), set `document.querySelector ('main.piece')!.dataset.instrument = instrument` (`'guitar' | 'piano' | 'voice'`).
- Tests:

- Add an assertion in `tests/theme-contrast.test.ts` (or `tests/piece-stage.test.ts`) verifying no shipped `src/piece/*.css` file contains legacy `#131715` or `#c8d8a7` hex literals.
- Run `npm run verify`.
- Done when:

- Switching between Guitar, Piano, and Singing flips `data-instrument` on `main.piece` and updates `--accent` to peach, periwinkle, or lavender; `npm run verify` passes.
- Risk/rollback: Low. Small CSS + 2-line DOM attribute change.

### Phase 3 — One-Tap Stage Switcher, Calmer Result Card & Layout Audit

#### Step 6: Add one-tap Guitar / Piano / Singing switcher visible on the stage

- DECISION NEEDED — Behavior when tapping another instrument on the stage switcher while on a built-in course (Guitar Foundations or Vocal Foundations):

- Option A (Smart one-tap jump — recommended): Tapping Guitar from Vocal Foundations loads Guitar Foundations (or guitar course on the active piece); tapping Singing from Guitar Foundations loads Vocal Foundations (or singing course on the active piece); tapping Piano from either built-in course loads the last-used `.piece.txt` piece (defaulting to Gymnopédie No. 1) in Piano mode. Always disabled while a take is running; never auto-starts the mic.
- Option B (Disable switcher on built-in courses): Forces users back into the menu drawer to leave Guitar Foundations or Vocal Foundations.
- Recommendation: Option A — makes the stage switcher genuinely one-tap from any screen.
- Goal: Make switching between Guitar, Piano, and Singing a single tap on the main stage without opening the menu drawer.
- Files:

- `src/piece/view.ts`
- `src/piece/main.ts`
- `src/piece/stage.css`
- `tests/piece-controls.test.ts`
- Exact changes:

- In `src/piece/view.ts`: add a compact segmented control ` Guitar Piano Singing ` directly inside ` ` right above `.hud` (visible at all widths, `min-height: 44px` tap targets, active pill styled with `var(--accent)` border/fill and `var(--on-fill)` text).
- In `src/piece/main.ts`:

- Add a pure helper `switchInstrumentTarget(target: 'guitar' | 'piano' | 'voice', currentPiece: string, lastPiece: string)` exported (or tested via a small helper) that resolves Option A's smart jump.
- Wire `#stage-inst-guitar`, `#stage-inst-piano`, `#stage-inst-voice` click handlers to call `cancelVoiceCheck()` and switch course/instrument, sync their `aria-pressed` state inside `pressCourse()`, and include all three IDs in the `disable(id, running)` list during active takes.
- Keep the existing drawer controls (`#inst-piano`, `#inst-guitar`, `#inst-voice`, `#inst-accompany`) in sync so Guitar Accompany remains reachable in Piece & instrument.
- In `src/piece/stage.css`: style `.stage-inst` as a clean 3-column pill bar with `gap: 6px`, full-width on `<= 700px` phones and inline-fit on desktop, zero horizontal overflow at `360px`.
- Tests:

- In `tests/piece-controls.test.ts`: test `switchInstrumentTarget()` across Guitar Foundations, Vocal Foundations, and Gymnopédie No. 1, verify `pieceMarkup()` includes all three `#stage-inst-*` buttons outside ` `, and verify switching never starts the mic.
- Done when:

- `npm run verify` passes and Guitar / Piano / Singing are one tap away on the stage.
- Risk/rollback: Low. Preserves all drawer IDs; revert the 4 files if needed.

#### Step 7: Calmer result card with collapsed details

- Goal: Make `#piece-result` calm and scannable after every take: show score summary + one-line fix and the comfort answer ("How did that feel?") first, with timing strip, note verdicts, callouts, and metrics collapsed in a disclosure below.
- Files:

- `src/piece/view.ts`
- `src/piece/main.ts`
- `src/piece/hud.css`
- `tests/piece-hud.test.ts`
- Exact changes:

- In `src/piece/view.ts:100-103`: wrap `#piece-take-details` inside ` See timing & note details … ` directly below `.card-secondary`, keeping the order: (1) `#piece-score` + `#piece-fix`, (2) `.answer` (comfort question + buttons), (3) `.card-secondary` (Hear this take / Hear it / Wait for me / Review take), (4) collapsed ` `.
- In `src/piece/main.ts`:

- Reset `el ('piece-details-disclosure').open = false` whenever a new result card opens so details always start collapsed.
- Simplify `placeDetails()` (`src/piece/main.ts:2682-2685`): keep `#piece-details-disclosure` inside `#piece-result` on both desktop and mobile (removing the phone-only DOM move into `#piece-last-slot`, while keeping `#piece-card-review` opening `#piece-last` for audio playback/WAV download).
- In `src/piece/hud.css`: give `.result-details` calm spacing, subtle `var(--line)` top border, `min-height: 44px` summary hit area, and clear visual hierarchy so the score + comfort buttons are the unmistakable focus.
- Tests:

- Update `tests/piece-hud.test.ts` and `tests/piece-stage.test.ts` to verify `#piece-details-disclosure` wraps `#piece-take-details`, starts closed (`open` absent in markup), and sits after `.answer` in DOM order.
- Done when:

- `npm run verify` passes and every result card opens with score + comfort answer first and details collapsed below.
- Risk/rollback: Low. All existing element IDs (`#piece-metrics`, `#piece-strip`, `#piece-verdicts`, `#piece-details`) stay intact.

#### Step 8: Audit spacing, type scale, and hierarchy at 360–430px and laptop widths

- Goal: Eliminate visual crowding, inconsistent font sizes, and tight tap targets across every view (stage, HUD, result card, drawer, import panel) at `360–430px` phone widths and `1280px+` laptop widths.
- Files:

- `src/piece/stage.css`
- `src/piece/hud.css`
- `src/piece/stage.ts`
- `tests/piece-stage.test.ts`
- Exact changes:

- Define a consistent type scale (`--fs-xs: 12px`, `--fs-sm: 13px`, `--fs-base: 15px`, `--fs-lg: 18px`, `--fs-xl: 24px`) and spacing scale (`--sp-1: 4px`, `--sp-2: 8px`, `--sp-3: 12px`, `--sp-4: 16px`, `--sp-5: 24px`) in `src/piece/hud.css` and apply them across `.topbar`, `.stage-inst`, `.hud`, `.next-take`, `.result-card`, and `.drawer`.
- Audit `360–430px` rules in `src/piece/stage.css` and `src/piece/hud.css`: ensure zero horizontal overflow (`min-width: 0` on flex/grid children, `overflow-wrap: anywhere` on titles/captions), consistent `>= 44px` interactive control heights, and comfortable breathing room around the primary CTA and comfort buttons.
- Update `laneHeight()` in `src/piece/stage.ts` if needed to account for the compact `.stage-inst` bar (~48px) so the lane still fits above the fold at `360x640`, `390x844`, `430x932`, and `1280x800`.
- Tests:

- Expand `tests/piece-stage.test.ts` to assert valid `laneHeight()` bounds at `360x640`, `390x844`, `430x932`, and `1280x800` (idle, running, result card open).
- Done when:

- `npm run verify` passes and layout math holds cleanly across `360–430px` and laptop viewports.
- Risk/rollback: Low. Isolated CSS + pure height function.

### Phase 4 — Singing Syllables & Cues

#### Step 9: Build singing syllable resolver (`la`, movable-do Solfege, Note names) and one-line vocal cues

- Goal: Provide deterministic syllable labels for every vocal note and add a one-line singing cue to every Vocal Foundations lesson and warm-up, while keeping zero lyrics shipped.
- Files:

- `src/piece/syllables.ts` (new)
- `src/piece/vocal-foundations.ts`
- `src/piece/curriculum.ts`
- `tests/piece-syllables.test.ts` (new)
- Exact changes:

- Create `src/piece/syllables.ts` exporting:

- `export type SyllableMode = 'la' | 'solfege' | 'notes' | 'lyrics';`
- `defaultSyllableMode(courseId: string, unit: Pick<Unit, 'stage' | 'byEar' | 'unscored'>, hasLyrics: boolean): SyllableMode`: returns `'lyrics'` if `hasLyrics` (user-supplied `W:` piece), `'solfege'` for Vocal Foundations intervals (`stage === 2`), scales/arpeggios (`stage === 3`), and ear lessons (`byEar` or `stage === 4`), and `'la'` for all other pieces and warm-up/hold lessons.
- `solfegeFor(midi: number, tonicMidi: number): string`: movable-do chromatic syllables (`do, di, re, me, mi, fa, fi, sol, le, la, te, ti`) computed from `mod12(midi - tonicMidi)`.
- `tonicForExercise(ex: Exercise): number`: for pieces, `mod12(ex.keySig * 7) + (ex.transposedSemitones ?? 0)`; for Vocal Foundations, the exercise's first/centre root MIDI (`ex.events[0]?.notes[0]?.midi ?? 60`).
- `syllableForNote(note: { midi: number; lyric?: string }, mode: SyllableMode, tonicMidi: number, keySig: number): string`: returns `'la'` for `'la'`, `solfegeFor(note.midi, tonicMidi)` for `'solfege'`, `noteName(note.midi, keySig)` for `'notes'`, and `note.lyric ?? 'la'` for `'lyrics'`.
- In `src/piece/curriculum.ts`: add optional `cue?: string` on `Unit`.
- In `src/piece/vocal-foundations.ts`: add a concise one-line `cue` on every one of the 13 `LESSONS` (including both warm-ups), e.g., `"Hum softly on 'mm' — stay loose and quiet"` for `vocal-warmup:hum`, `"Sing on 'la' — the L marks each note"` for `vocal-warmup:hold` and steady-hold lessons, and `"Sing in movable do (do–re–mi) — or switch to 'la' above"` for intervals, scales, and ear lessons; propagate `cue` onto `vocalUnit()`.
- Tests:

- Create `tests/piece-syllables.test.ts` verifying:

- Default mode is `'la'` for pieces, `'solfege'` for Vocal Foundations intervals/scales/ear lessons, `'la'` for warm-ups/holds, and `'lyrics'` when user `W:` lyrics exist.
- Movable-do transposes cleanly with `keySig` + `transposedSemitones` (e.g., D major transposed `-2` semitones puts `do` on C).
- Every Vocal Foundations lesson and warm-up has a non-empty one-line `cue` (`<= 90` chars) and zero bundled pieces contain `W:` lyrics.
- Done when:

- `npm run verify` passes with all new syllable and vocal-cue tests green.
- Risk/rollback: Low. Pure additive module and metadata field.

#### Step 10: Render syllables under every vocal note and add the syllable toggle on the vocal lane

- DECISION NEEDED — How to expose user-supplied `W:` lyrics alongside the 3 syllable modes (`la`, `Solfege`, `Notes`):

- Option A (Show a 4th `"Lyrics"` button only when the active exercise has user-supplied `W:` lyrics, selected by default on such pieces unless the user toggles — recommended): Keeps the toggle compact (3 pills) on all built-in courses and lyric-less pieces, while keeping `W:` lyrics working seamlessly for user-imported songs.
- Option B (Always show 4 buttons with `"Lyrics"` disabled when absent): Adds dead UI on every built-in piece.
- Recommendation: Option A.
- Goal: Display the active syllable directly beneath each note bar on the vocal lane, show the one-line vocal cue on stage, and add a compact syllable toggle (`la` / `Solfege` / `Notes`, plus `Lyrics` when present) on the vocal lane.
- Files:

- `src/piece/voice-lane.ts`
- `src/piece/view.ts`
- `src/piece/main.ts`
- `src/piece/stage.css`
- `tests/piece-singing.test.ts`
- Exact changes:

- In `src/piece/voice-lane.ts`: accept optional `syllableMode: SyllableMode = 'la'` in `drawVoiceLane(...)`. Under every visible target bar (`!hide`), draw `syllableForNote({ midi: note.midi, lyric: event.lyric ?? note.lyric }, syllableMode, tonicForExercise(ex), ex.keySig)` centered beneath the bar (with readable contrast `DARK_THEME.text` / `11px`, avoiding clutter when `syllableMode === 'notes'` by omitting duplicate note name above the bar).
- In `src/piece/view.ts`: add a vocal-only bar right above `.lane-wrap` (hidden when `instrument !== 'voice'`):

- ` la Solfege Notes Lyrics `
- In `src/piece/main.ts`:

- Track active `syllableMode` (initialized from `defaultSyllableMode(...)` on each unit change unless the user explicitly picked a mode for the current course, or persisted optional user preference in `piece.input.v1`).
- Populate `#voice-cue` from `unit.cue` (or a default piece singing cue `"Sing on 'la' — the L marks each note"` when `syllableMode === 'la'` on a piece).
- Pass `syllableMode` into `drawVoiceLane(...)`, toggle `#syl-lyrics` visibility based on `exercise.events.some(e => e.lyric)`, and disable syllable buttons while a take is running.
- In `src/piece/stage.css`: style `.voice-lane-bar` and `.syllable-toggle` cleanly at `360–430px` (wraps cleanly to 2 compact lines if needed, `min-height: 36px` / `44px` touch target).
- Tests:

- Extend `tests/piece-singing.test.ts` and `tests/piece-view-helpers.test.ts` to verify syllable labels render for `'la'`, `'solfege'`, `'notes'`, and user-supplied `W:` `'lyrics'`.
- Done when:

- `npm run verify` passes; switching syllable pills updates labels under every vocal note immediately.
- Risk/rollback: Low. Isolated to `instrument === 'voice'`; piano and guitar lanes untouched.

### Phase 5 — Singing Feel: Breathe Cue & Steady-Voice Indicator

#### Step 11: Add "Breathe" cue on beat 4 of the count-in (singing only)

- Goal: Give singers a natural breath cue on the last beat of the count-in without altering piano or guitar count-ins or audio scheduling.
- Files:

- `src/piece/voice-lane.ts`
- `src/piece/main.ts`
- `src/piece/stage.css`
- `tests/piece-view-helpers.test.ts`
- Exact changes:

- Add a pure helper `countInPhaseText(beatsPerBar: number, beatLeft: number, instrument: 'piano' | 'guitar' | 'voice'): { text: string; breathe: boolean }` (in `src/piece/voice-lane.ts` or `src/piece/stage.ts`):

- Computes count-in beat number `beatNum = Math.min(beatsPerBar, Math.max(1, beatsPerBar - Math.ceil(beatLeft) + 1))` (or keeps existing countdown consistency while identifying the final beat `beatLeft <= 1`).
- When `instrument === 'voice'` and on the final count-in beat (`beatLeft > 0 && beatLeft <= 1`, i.e., beat 4 in 4/4 or beat 3 in 3/4), returns `{ text: 'Breathe', breathe: true }`; for piano and guitar, returns `{ text: 'Count in · N', breathe: false }` unchanged.
- In `src/piece/main.ts:3533-3535`: use `countInPhaseText(...)` for `#piece-phase`, toggle a subtle `.breathe` class on `#piece-phase` during that beat, and pass `breathe` state into `drawVoiceLane(...)`.
- In `src/piece/voice-lane.ts`: when `breathe` is true during count-in, draw a calm `"Breathe"` pill above the playhead in `DARK_THEME.accent` (`#C4A7E7`) — no flashing animation when `prefers-reduced-motion: reduce`.
- In `src/piece/stage.css`: style `#piece-phase.breathe` in `var(--accent-singing)`.
- Tests:

- Add unit tests in `tests/piece-view-helpers.test.ts` asserting `breathe: true` ONLY on the final count-in beat for `'voice'`, and `breathe: false` for `'piano'` and `'guitar'` on every beat.
- Done when:

- `npm run verify` passes; singing count-in shows `"Breathe"` on beat 4 (or final beat of bar) and piano/guitar are untouched.
- Risk/rollback: Low. Pure display cue; zero changes to `plan.ts` audio timing.

#### Step 12: Add subtle "Hearing a steady voice" indicator during range check and warm-up

- Goal: Reassure the singer that the microphone hears a steady tone during Quick range check and Vocal Foundations warm-ups — strictly as a non-judgmental presence indicator, never live grading.
- Files:

- `src/piece/voice-range.ts`
- `src/piece/view.ts`
- `src/piece/main.ts`
- `tests/piece-voice-range.test.ts`
- Exact changes:

- In `src/piece/voice-range.ts`: add a pure helper `isSteadyVoice(recentMidis: readonly number[], confidence: number): boolean` that returns `true` when `confidence >= 0.55`, `recentMidis.length >= 4`, and `Math.max(...recentMidis) - Math.min(...recentMidis) <= 0.6` (within 60¢ — steady tone, not a pitch-accuracy grade against any target note).
- In `src/piece/view.ts`: add ` Hearing a steady voice ` inside `#voice-check-flow` (for range check) and ` Hearing a steady voice ` inside `.practice-state` (for unscored warm-up takes only).
- In `src/piece/main.ts`:

- Maintain a short rolling window (~6 recent voiced `audio.liveMidi` samples, cleared in `stop()` / `cancelVoiceCheck()`).
- During `rangeCheckFrame()` (when `voiceCheck?.listening`), toggle `#voice-steady` visibility using `isSteadyVoice(...)`.
- During a running vocal take where `unit.unscored === true` (Stage 0 warm-up only), toggle `#stage-voice-steady` using `isSteadyVoice(...)`. Never show it on scored takes, never compare against target pitch, and never emit stars, scores, or pass/fail colors.
- Tests:

- Add unit tests in `tests/piece-voice-range.test.ts` for `isSteadyVoice()`: steady tone -> `true`, wide wobble (> 60¢) -> `false`, low confidence (< 0.55) -> `false`, too few frames -> `false`.
- Done when:

- `npm run verify` passes; indicator appears only during user-started range check and warm-up when steady voice is heard.
- Risk/rollback: Low. Purely additive visual indicator using existing `audio.sampleLivePitch()`.

### Phase 6 — PWA Offline Support & Weekly In-App Backup Nudge

#### Step 13: Add PWA web manifest and offline service worker (with CREPE model cached)

- DECISION NEEDED — Service worker caching strategy without adding dependencies:

- Option A (Hand-written `public/sw.js` with relative URLs, precaching the app shell and all 14 `models/crepe-tiny/*` files on install/activate, plus runtime cache-first for `/assets/*` and `piano/*`, network-first for HTML — recommended): Zero new packages, works at both `/` (Vercel) and `/guitar/` (GitHub Pages), and ensures offline CREPE grading works even if the user installs before running their first guitar/singing take.
- Option B (Runtime cache-on-demand only): Smaller initial install, but CREPE fails offline if the user never ran a guitar/singing take while online.
- Recommendation: Option A.
- Goal: Allow Clean Take to be installed on a phone home screen and opened offline with the local CREPE model cached.
- Files:

- `public/manifest.webmanifest` (new)
- `public/sw.js` (new)
- `index.html`
- `src/entries/piece.ts`
- `tests/piece-single-page.test.ts`
- Exact changes:

- Create `public/manifest.webmanifest` with relative paths (`"start_url": "./"`, `"scope": "./"`, `"display": "standalone"`, `"background_color": "#121216"`, `"theme_color": "#121216"`, `"name": "Clean Take"`, `"short_name": "Clean Take"`, `"icons": [{ "src": "favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any" }]`).
- Create `public/sw.js`:

- `CACHE_NAME = 'clean-take-v1'`
- `CREPE_ASSETS`: `./models/crepe-tiny/model.json` and `./models/crepe-tiny/group1-shard1of1` through `group13-shard1of1` (14 files).
- `SHELL_ASSETS`: `./`, `./index.html`, `./favicon.svg`, `./manifest.webmanifest`.
- `install`: open cache, add `SHELL_ASSETS` and `CREPE_ASSETS`, call `self.skipWaiting()`.
- `activate`: delete stale `clean-take-*` caches, call `self.clients.claim()`.
- `fetch`: only intercept same-origin `GET` requests (never touch cross-origin AI reader requests!). Use network-first (falling back to cache) for navigations (`request.mode === 'navigate'`), and cache-first (populating cache on miss) for `models/crepe-tiny/`, `piano/`, and `assets/`.
- In `index.html`: add ` ` and ` `.
- In `src/entries/piece.ts`: register `navigator.serviceWorker.register('./sw.js', { scope: './' })` on `load` only when `import.meta.env.PROD && 'serviceWorker' in navigator` (silent catch on failure; never blocks boot).
- Tests:

- In `tests/piece-single-page.test.ts`: validate `public/manifest.webmanifest` is valid JSON with relative `start_url`/`scope`/`icons`, `index.html` links `manifest.webmanifest`, and `public/sw.js` lists every path in `public/models/crepe-tiny/SHA256SUMS.json`.
- Done when:

- `npm run verify` passes; `dist/manifest.webmanifest` and `dist/sw.js` are emitted by `vite build`.
- Risk/rollback: Low. SW registration is production-only and non-blocking; deleting `sw.js` + manifest link reverts cleanly.

#### Step 14: Add non-nagging weekly in-app backup nudge

- Goal: Gently remind the learner inside the app at most once a week to export a JSON backup copy — with zero notifications, zero streaks, zero loss framing, and no `piece.trainer.v1` schema bump.
- Files:

- `src/storage/backup.ts`
- `src/piece/view.ts`
- `src/piece/main.ts`
- `tests/storage-backup.test.ts`
- Exact changes:

- In `src/storage/backup.ts`: export `BACKUP_NUDGE_MS = 7 * 24 * 60 * 60 * 1000` and pure helper:

- `shouldNudgeBackup(input: { now: number; hasProgress: boolean; lastExportAt?: number; lastDismissAt?: number }): boolean`: returns `true` only when `hasProgress` is true, `(!lastExportAt || now - lastExportAt >= BACKUP_NUDGE_MS)`, and `(!lastDismissAt || now - lastDismissAt >= BACKUP_NUDGE_MS)`.
- In `src/piece/view.ts`: add a quiet, single-line inline strip ` Progress stays in this browser. Save a backup file? Export backup Not now ` inside the stage footer or top of the drawer (visible in-app only, never a modal or browser notification).
- In `src/piece/main.ts`:

- Add optional `lastBackupExportAt?: number` and `lastBackupNudgeAt?: number` fields to `inputPrefs` (`piece.input.v1`).
- When `el('piece-export')` (or `#piece-nudge-export`) succeeds, set `inputPrefs.lastBackupExportAt = Date.now()`, save `piece.input.v1`, and hide `#piece-backup-nudge`.
- When `#piece-nudge-later` is clicked, set `inputPrefs.lastBackupNudgeAt = Date.now()`, save `piece.input.v1`, and hide `#piece-backup-nudge`.
- Evaluate `shouldNudgeBackup(...)` once on boot (idle only, hidden while a take is running). Copy stays calm and factual — no "you'll lose your data" or streak language.
- Tests:

- Add unit tests in `tests/storage-backup.test.ts` covering `shouldNudgeBackup()`: fresh user with no progress (`false`), user with progress and no prior export (`true`), exported 3 days ago (`false`), exported 8 days ago (`true`), dismissed 6 days ago (`false`), dismissed 8 days ago (`true`).
- Done when:

- `npm run verify` passes; nudge obeys the strict 7-day cadence and `AGENTS.md` honesty rules.
- Risk/rollback: Low. Stored in device-local `piece.input.v1` with safe defaults.

### Phase 7 — Real-Audio Test Fixtures & Regression Harness

#### Step 15: Define real-audio test fixtures folder and regression harness (includes Human Recording Step)

- Goal: Establish a committed fixtures directory and Vitest regression harness for 2–3 short recorded vocal and guitar clips (clean and deliberately sloppy) so future grading or audio changes are verified against real recordings once Robert records them.
- Files:

- `tests/fixtures/real-takes/README.md` (new)
- `tests/fixtures/real-takes/manifest.json` (new)
- `tests/real-takes-regression.test.ts` (new)
- `tests/fixtures/NOTICE.md`
- Exact changes:

- Create `tests/fixtures/real-takes/README.md` documenting:

- Recording spec: mono PCM16 WAV, 44.1 kHz or 48 kHz, recorded with headphones (no speaker bleed), 4–8 seconds each, public-domain or original course material only (never copyrighted music or `"Linus and Lucy"`).
- Recommended 6 clips (3 vocal, 3 guitar — or 2–3 each):

1. `vocal-scale-clean.wav` — Vocal Foundations 5-note major scale (`vocal-scale:five`), sung cleanly on `"la"` at 72 BPM.
2. `vocal-scale-flat.wav` — Same exercise sung deliberately ~60–80¢ flat or late.
3. `vocal-hold-short.wav` — `vocal-hold:long` with early cutoffs (tests hold grading).
4. `guitar-lesson-clean.wav` — Guitar Foundations `two-notes` or `three-notes` plucked cleanly at 60 BPM.
5. `guitar-lesson-sloppy.wav` — Same lesson with deliberate wrong fret and late/missed plucks.
- Exact instructions for HUMAN STEP (Robert): record clips, place WAVs in `tests/fixtures/real-takes/`, update `playAt`/`offset`/expected bounds in `manifest.json`, and run `npx vitest run tests/real-takes-regression.test.ts`.
- Create `tests/fixtures/real-takes/manifest.json` with a versioned schema (`{ "version": 1, "clips": [ ... ] }`) pre-populated with planned clip entries marked `"status": "pending-recording"` (or empty `clips` array with documented entries) so the harness validates schema immediately.
- Create `tests/real-takes-regression.test.ts`:

- Parses PCM16 WAV headers/samples in pure Node (no new dependencies), validates `manifest.json` structure on every run.
- For each clip whose WAV file exists on disk (`status === 'recorded'`): runs real CREPE (`public/models/crepe-tiny/` via `@tensorflow/tfjs` CPU backend) through `extractVocalContour` + `gradeVoice` (for voice clips) or `analyzeTake` + `gradeFoundationsLesson` (for guitar clips), asserting `trusted`, score bounds (`minScore` / `maxScore`), pitch bounds, timing bounds, and hold bounds.
- Clips still marked `"pending-recording"` are skipped cleanly (`it.skipIf(!exists)`) so `npm run verify` stays green until Robert records them.
- Add a short section to `tests/fixtures/NOTICE.md` pointing to `tests/fixtures/real-takes/README.md` and noting provenance rules.
- HUMAN STEP (Robert — after Step 15 merges):

- Record the 2–3 vocal clips and 2–3 guitar clips per `tests/fixtures/real-takes/README.md`, drop the WAV files into `tests/fixtures/real-takes/`, flip their status in `manifest.json` to `"recorded"`, and run `npx vitest run tests/real-takes-regression.test.ts` to lock in baseline bounds.
- Tests:

- `npx vitest run tests/real-takes-regression.test.ts` (including a self-test of the WAV parser and manifest validator using an in-memory synthetic WAV buffer) and `npm run verify`.
- Done when:

- `npm run verify` passes; the harness validates the manifest and WAV loader now, and automatically executes real CREPE regression checks the moment WAV files are added.
- Risk/rollback: Zero app risk (test-only directory and harness).

### Phase 8 (Optional / Later) — Light Theme

#### Step 16 (Optional): Add light theme token set and theme selector

- Goal: Provide an optional light theme built on the exact same CSS custom property architecture, meeting WCAG AA (`>= 4.5:1`) on every pair.
- Files:

- `src/styles.css`
- `src/piece/hud.css`
- `src/piece/theme.ts`
- `src/piece/main.ts`
- `tests/theme-contrast.test.ts`
- Exact changes:

- Define `[data-theme='light']` overrides in `src/styles.css` and `LIGHT_THEME` in `src/piece/theme.ts` with warm off-white surfaces (`#F7F6FA`, `#FFFFFF`, `#ECEAF2`), dark ink (`#1A1922`, muted `#565466`), and deepened WCAG-AA-compliant accent/feedback text tokens alongside pastel surface tints.
- Add a Theme selector (`Dark` / `Light` / `System`) in `#piece-settings` (persisted in `piece.input.v1`, defaulting to `Dark`).
- Extend `tests/theme-contrast.test.ts` to assert `>= 4.5:1` for every pair in both `DARK_THEME` and `LIGHT_THEME`.
- Tests:

- `npx vitest run tests/theme-contrast.test.ts` and `npm run verify`.
- Done when:

- Both dark and light themes pass `tests/theme-contrast.test.ts` and `npm run verify`.
- Risk/rollback: Low; dark remains the default.

## Open Questions

1. Step 1 (Server test timeout fix): Confirm Option A (test-only `scrypt` cost override gated on `process.env.VITEST`, keeping production `N=32768` untouched and tested once at full cost).
2. Step 2 (Legacy trainer retirement): Confirm Option A (delete the 5 unshipped legacy modules and 3 legacy test suites while moving `src/trainer/calibration.ts` tests into `tests/trainer-calibration.test.ts`).
3. Step 6 (Stage instrument switcher on built-in courses): Confirm Option A (one-tap smart jump between Guitar Foundations, Vocal Foundations, and Piano on the active/default piece, disabled during active takes).
4. Step 10 (`W:` lyrics pill in syllable toggle): Confirm Option A (show the 4th `"Lyrics"` pill only when the active user-imported piece actually contains `W:` lines).
5. Step 13 (PWA CREPE precaching): Confirm Option A (hand-written `public/sw.js` precaching `models/crepe-tiny/*` so offline singing/guitar grading works immediately after installing, with zero new dependencies).
6. Step 15 (Real-audio fixture scope): Confirm whether 4–6 clips (~4–8 s each, mono 44.1/48 kHz PCM16 WAV) committed directly under `tests/fixtures/real-takes/` (~1.5–3 MB total) fits the repo size budget, or whether you prefer 16 kHz mono WAVs (~500 KB total) since CREPE resamples to 16 kHz anyway.