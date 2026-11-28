# PLAN.md — Clean Take Consolidation Review, Interface Declutter & Singing Modality

## Summary

Commit `b1003e9` consolidated Clean Take into a single page at `/` (`src/piece/`) with Guitar Foundations built in, `/piece.html` redirecting to `./`, a `v1 -> v2` progress migration, and 807 passing tests. A forensic review of the consolidation diff (`7d9a90d..b1003e9`) found several real bugs and rough edges—most notably an orphaned-progress bug when restoring legacy `guitar.trainer.v1` backups into a `v2` browser, an ignored `?course=…#step` URL contract, an empty `<nav>` landmark, stale `index.html` metadata and `/favicon.svg` path, stale `/piece.html` URLs in five verification scripts, and six unreachable source modules kept only for legacy tests. This plan fixes those consolidation issues first, then declutters the stage and 11-section menu drawer for 360–430px mobile widths, and finally adds a **Singing** modality (CREPE pitch/onset/hold grading, voice range presets + quick range check + transposition, live pitch trace, optional user-added lyrics, warm-up, and Foundations-style vocal lessons) on the same tempo ladder and `localStorage` progress system.

---

## Review findings

### Bugs & Regressions from Steps 1–17

1. **Legacy backup restore orphans `guitar.trainer.v1` in a `v2` browser (`src/storage/backup.ts:407-445`, `src/piece/progress.ts:296-322`)**: When a user imports a legacy backup containing `guitar.trainer.v1` into a browser that already has `piece.trainer.v1` at `version: 2`, `restoreBackup()` writes `guitar.trainer.v1` and keeps `piece.trainer.v1` at `version: 2`. On reload, `readPieceProgress()` sees `version === 2` so neither the `1 -> 2` migration nor the `status === 'missing'` fallback runs—leaving the restored guitar lessons orphaned and invisible in Foundations.
2. **Deep-link `?course=…#step` promised by redirect but never read (`public/piece.html:49-50`, `src/piece/main.ts:3424`)**: `public/piece.html` preserves `location.search + location.hash` with the comment `Keep the old address working with its query and hash (?course=…#step)`, but `src/piece/main.ts:3424` only calls `loadPack(progress.selected.piece || FOUNDATIONS_ID)` and never inspects `location.search` or `location.hash`.
3. **Session summary shows raw `'foundations'` ID (`src/piece/main.ts:2607`)**: `piece-finish` resolves display names with `titleIn(packs(), id)`. Because `packs()` only returns `.piece.txt` packs and excludes `FOUNDATIONS_ID`, finishing a Foundations session renders lowercase `foundations` instead of `Guitar Foundations`.
4. **Foundations goal tempo input stays editable & unguarded (`src/piece/main.ts:675, 2918`, `src/piece/view.ts:105`)**: `#piece-goal` remains enabled in Foundations even though `#piece-goal-help` states `"Each lesson keeps its own goal tempo"`, and `#piece-foundations` (`src/piece/view.ts:99`) is missing from the `disable(id, running)` list at `src/piece/main.ts:2905-2934`.
5. **Wrong-pitch timing mark flattened in Foundations adapter (`src/piece/grade.ts:445-447`)**: `gradeFoundationsLesson()` hardcodes `mark = 'good'` whenever `note.mark === 'wrong'`, hiding early/late timing errors on wrong-pitch notes in the timing strip even when `note.offset` is outside the timing window.
6. **Subpath favicon and stale HTML metadata (`index.html:2`)**: `index.html` uses an absolute `href="/favicon.svg"` (breaks on GitHub Pages `/guitar/` subpath, unlike `public/piece.html:9` which uses relative `favicon.svg`) and still has the old guitar-only `<title>` and `<meta name="description">`.
7. **Corrupt `guitar.trainer.v1` skipped silently during `v1 -> v2` migration (`src/piece/progress.ts:302, 317`)**: `readPieceProgress()` passes `trainerRaw(s)` directly to `parseProgress()` instead of `readProgress(s)`, bypassing quarantine if `guitar.trainer.v1` is corrupt JSON.
8. **Stale `/piece.html` URLs in verification scripts**: `scripts/piano-realtime-check.mjs:76,192`, `scripts/piano-voice-check.mjs:253,262,329`, `scripts/piece-sound-check.mjs:83`, `scripts/reader-smoke.mjs:182`, and `scripts/accounts-smoke.mjs:51,106,139` still navigate to `${origin}/piece.html` (which now triggers an extra redirect hop).

### Accessibility & Semantic Issues

9. **Empty `<nav>` landmark (`src/ui/nav.ts:8`)**: `siteNav()` emits `<nav class="app-nav" aria-label="Site">` containing only a `<strong>` and `<span>` with zero links or controls—an invalid navigation landmark for screen readers.
10. **All three drawer triggers marked `aria-expanded="true"` together (`src/piece/main.ts:2267`)**: Opening the menu drawer sets `aria-expanded="true"` on `#piece-menu`, `#piece-today-chip`, and `#piece-status-chip` simultaneously rather than only on the trigger that opened it.

### Leftover Dead Code & Inconsistencies

11. **Six source modules unreachable from `src/entries/piece.ts`**:
    - `src/audio/synth.ts` (104 lines), `src/trainer/audio.ts` (505 lines), `src/trainer/evidence.ts` (54 lines), `src/trainer/result.ts` (82 lines), `src/trainer/session.ts` (70 lines): unused in production; kept solely so legacy `tests/trainer-{audio,result,session}.test.ts` keep passing.
    - `src/piece/midi.ts` (93 lines): unused in production; imported only by `tests/piece-notation.test.ts` as a cross-check fixture reader (already documented in its header comment).
12. **Duplicated constant in `src/storage/backup.ts:245`**: `const FOUNDATIONS_PREFIX = 'foundations|'` duplicates `FOUNDATIONS_ID` from `src/piece/foundations-migrate.ts:7`.

### Interface Clutter Audit (Desktop & 360–430px Mobile)

13. **Redundant header bar (`src/ui/nav.ts:8`, `src/piece/view.ts:62`)**: `.app-nav` sits above `.topbar` with no interactive links, consuming ~28–36px of vertical space on 360–430px screens.
14. **Crowded stage dock (`src/piece/view.ts:72-88`)**: Up to four stacked status/banner strips (`#piece-last-take`, `#piece-notice`, `#piece-spot-banner`, `#piece-next-take`) plus `#piece-loop-bars` and up to six action buttons (`#piece-start`, `#piece-demo`, `#piece-create`, `#piece-wait`, `#piece-next-stage`, `#piece-place`) plus desktop `.act-keys` hint compete for attention.
15. **11 flat `<details>` panels in the menu drawer (`src/piece/view.ts:91-126`)**:
    - `#piece-today` ("Today's practice") and `#piece-journal` ("Your practice today") split daily progress across two near-identical titles.
    - `#piece-setup` (`src/piece/view.ts:99`) shows both `<select id="piece-select">` (which already lists `Guitar Foundations (13 lessons)`) and a redundant `#piece-foundations` button.
    - `#piece-settings` (`src/piece/view.ts:101-116`) displays all 11 settings regardless of active instrument (showing Piano sound, MIDI sound, and Piano note checks even in Guitar/Singing) and exposes advanced calibration/honesty prose at top level.

---

## Guardrails

- The microphone listening thresholds are frozen by AGENTS.md. Don't change them. Singing needs its own settings without touching the existing thresholds or the code that tunes them.
- CREPE stays required for recorded pitch grading. YIN stays a labeled, load-failure-only fallback, as AGENTS.md says.
- No mic take starts without a clear user action.
- Existing localStorage progress (the v2 Pieces save, the guitar.trainer.v1 backup, and piece.trainer.v1.backup.v1) must survive. Any schema change goes through the versioned loader, backup, and quarantine path with old-format fixture tests.
- Accounts and sync stay off. No backend, paid API, or new hosted service. No dependency changes at all (package.json and package-lock.json stay untouched); never run `npm ci` or `npm install <pkg>`.
- "Linus and Lucy" is private and must never appear in a public build, route, manifest, or shipped fixture.
- All existing tests (807 passing) keep passing after every step. npm run verify passes after every step.
- Guitar and keyboard (piano) grading must not be loosened: do not edit `src/trainer/grader.ts`, `src/piece/listen.ts` thresholds, `LENIENCY`, timing windows, or any guitar/piano tolerance. Singing tolerance lives only in new voice-specific code.
- The singing live pitch trace (Step 12) is a labeled visual guide only. It never produces a grade, score, star, or tempo-ladder credit; CREPE alone grades recorded takes.
- No shipped lyrics: lyrics come only from material the user adds. Never commit lyrics into bundled packs or shipped fixtures.
- Each step touches only the files it lists (plus tests). Do not start the next step. Do not commit; the reviewer commits.

---

## Reviewer decisions (recorded before implementation)

These DECISION NEEDED items were resolved by the reviewer using the plan's own recommendation, because each is reversible and within the Guardrails:

- **Step 4 — Option A.** Keep the legacy test-only modules and all existing tests; add the import-graph guard so they never enter `dist/`. No test retirement in this plan.
- **Step 8 — Option A.** Bump `piece.trainer.v1` from v2 to v3 only through `loadVersioned`, which writes `piece.trainer.v1.backup.v2` before upgrading. Old-format v1 and v2 fixture tests are required. `guitar.trainer.v1` and `piece.trainer.v1.backup.v1` stay untouched.
- **Step 12 — Option A.** A lightweight time-domain pitch tap drives the live visual trace only, labeled "pitch guide (not graded)". CREPE grades every recorded take; YIN remains only the labeled load-failure fallback.
- **Open Question 4.** Voice tolerance presets are Relaxed ±50¢, Standard ±35¢ (default), and Strict ±20¢, stored as singing-only settings.
- **Open Question 5.** No change: first-time visitors still land on Guitar Foundations. An instrument chooser on the welcome card is deferred.

---

## Steps

### Phase 1 — Consolidation Review Fixes

#### Step 1: Fix legacy `guitar.trainer.v1` backup restore into a `v2` browser & quarantine corrupt trainer saves
- **Goal**: Guarantee that restoring an old backup containing `guitar.trainer.v1` into a browser already on `piece.trainer.v1` v2 merges those guitar lessons into Foundations instead of orphaning them, and quarantine corrupt `guitar.trainer.v1` during migration.
- **Files**:
  - `src/storage/backup.ts`
  - `src/piece/progress.ts`
  - `tests/storage-backup.test.ts`
  - `tests/storage-migrate.test.ts`
- **Exact changes**:
  - In `src/storage/backup.ts`: import `FOUNDATIONS_ID` and `importTrainerProgress` from `../piece/foundations-migrate` (replacing the duplicated `FOUNDATIONS_PREFIX` string at line 245). In `restoreBackup()` (`src/storage/backup.ts:398-438`), whenever the incoming backup includes `guitar.trainer.v1`, fold its skills/history/calibration into the target `piece.trainer.v1` payload via `importTrainerProgress(...)` before validating and writing (both `merge` and `replace` when `piece.trainer.v1` is absent or already v2).
  - In `src/piece/progress.ts:296-322`: use `readProgress(s)` (which invokes `loadVersioned` and quarantines corrupt JSON to `guitar.trainer.v1.quarantine`) instead of raw `parseProgress(trainerRaw(s))` during the `1 -> 2` migration and `missing` fallback.
- **Tests to add or update**:
  - Add a test in `tests/storage-backup.test.ts` importing a legacy v1 backup with `guitar.trainer.v1` into a store that already has a `v2` `piece.trainer.v1`, verifying Foundations units appear immediately after restore and `piece.trainer.v1.backup.v1` / `guitar.trainer.v1` remain safe.
  - Add a test in `tests/storage-migrate.test.ts` verifying corrupt `guitar.trainer.v1` is quarantined to `guitar.trainer.v1.quarantine` during `v1 -> v2` migration without blocking `piece.trainer.v1`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, Prettier and `vite build` pass.
- **Risk or rollback**: Low. Purely additive safety in restore/migration; revert the two files if needed.

#### Step 2: Fix Foundations runtime bugs (deep links, summary title, goal input, wrong-pitch timing mark)
- **Goal**: Fix the four functional regressions found in the Foundations consolidation.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/grade.ts`
  - `tests/piece-foundations.test.ts`
  - `tests/piece-summary.test.ts`
- **Exact changes**:
  - **Deep links (`src/piece/main.ts:3424`)**: Parse `new URLSearchParams(location.search).get('course')` (and optional `#step` hash) at boot so `?course=foundations` opens `FOUNDATIONS_ID` (and selects the hashed unit if valid), fulfilling `public/piece.html:49-50`.
  - **Summary title (`src/piece/main.ts:2607`)**: Resolve `id === FOUNDATIONS_ID ? FOUNDATIONS_TITLE : titleIn(packs(), id)` in `piece-finish`.
  - **Foundations controls (`src/piece/main.ts:675, 2905-2935`)**: Hide `#piece-goal`'s label container (or disable `#piece-goal`) while `isFoundations()` is true, and add `'piece-foundations'` to the `disable(id, running)` list at lines 2905–2934.
  - **Wrong-pitch timing mark (`src/piece/grade.ts:445-447`)**: In `gradeFoundationsLesson()` (without touching `src/trainer/grader.ts` or any threshold!), when `note.mark === 'wrong'` and `note.offset !== undefined`, derive `'early' | 'late' | 'good'` using `Math.abs(note.offset) <= Math.min(0.13, (60 / bpm) * 0.16)` (matching `grader.ts`'s read-only window) so the timing strip accurately shows early/late wrong notes.
- **Tests to add or update**:
  - Add unit tests in `tests/piece-foundations.test.ts` for early/late wrong-pitch events in `gradeFoundationsLesson()` and for `resolveBootCourse(search, hash, saved)` deep-link resolution.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Low. All changes are small, isolated UI/adapter fixes; zero threshold changes.

#### Step 3: Fix `index.html` subpath favicon & metadata, `<nav>` landmark, drawer `aria-expanded`, and stale script URLs
- **Goal**: Fix the GitHub Pages subpath favicon bug, update page metadata for the unified app, fix the two accessibility regressions, and point verification scripts at `/`.
- **Files**:
  - `index.html`
  - `src/ui/nav.ts`
  - `src/piece/main.ts`
  - `scripts/piano-realtime-check.mjs`, `scripts/piano-voice-check.mjs`, `scripts/piece-sound-check.mjs`, `scripts/reader-smoke.mjs`
  - `tests/piece-single-page.test.ts`
- **Exact changes**:
  - In `index.html:2`: change `href="/favicon.svg"` to relative `href="favicon.svg"` and update `<title>`, `meta[name=description]`, and OG/Twitter tags to describe Clean Take's unified guitar & piano trainer.
  - In `src/ui/nav.ts:8`: replace `<nav class="app-nav" aria-label="Site">` with `<div class="app-nav" role="banner">` (or a plain `<div class="app-nav">`) since it contains no links.
  - In `src/piece/main.ts:2267`: track `activeDrawerOpener` and set `aria-expanded="true"` only on the opener button that triggered `openDrawer()`, resetting all openers to `"false"` on close.
  - Update `${origin}/piece.html` to `${origin}/` in `scripts/piano-realtime-check.mjs`, `scripts/piano-voice-check.mjs`, `scripts/piece-sound-check.mjs`, and `scripts/reader-smoke.mjs`.
- **Tests to add or update**:
  - Add assertions in `tests/piece-single-page.test.ts` that `index.html` uses relative `favicon.svg` (never `/favicon.svg`) and `siteNav()` does not emit an empty `<nav>` without links.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Low. Reverts cleanly in one diff.

#### Step 4: Audit & document or retire unreachable legacy `src/trainer/` files and `src/piece/midi.ts`
- **DECISION NEEDED** — *How to handle unreachable legacy modules (`src/trainer/{audio,evidence,result,session}.ts`, `src/audio/synth.ts`, `src/piece/midi.ts`)*:
  - **Option A (Keep all 807 tests intact — recommended under current guardrail)**: Keep `src/piece/midi.ts` (it is actively used by `tests/piece-notation.test.ts` to verify `gymnopedie-1.piece.txt` against `tests/fixtures/gymnopedie-1.mid`), and keep the 5 unreachable trainer modules (`src/trainer/{audio,evidence,result,session}.ts`, `src/audio/synth.ts`) clearly marked as test-only/historical with a build-check test confirming **zero bytes** from them ever enter `dist/`, preserving all 807 tests.
  - **Option B (Delete dead runtime code & retire legacy trainer tests — requires relaxing the 807-test guardrail)**: Delete `src/trainer/{audio,evidence,session}.ts` and `src/audio/synth.ts` along with `tests/trainer-audio.test.ts` and `tests/trainer-session.test.ts` (keeping `curriculum.ts`, `analyze.ts`, `calibration.ts`, `grader.ts`, `progress.ts`, and `src/piece/midi.ts`).
  - **Recommendation**: **Option A** now (honors the 807-test guardrail with zero bundle cost), with Option B deferred to a dedicated test-retirement PR if desired.
- **Goal**: Make the production bundle boundary explicit and tested so dead legacy modules can never accidentally re-enter `dist/`.
- **Files**:
  - `tests/piece-single-page.test.ts`
  - `src/audio/synth.ts` (header comment only if Option A)
  - `src/trainer/audio.ts` (header comment only if Option A)
- **Exact changes**:
  - Under Option A: add a bundle/import-graph unit test in `tests/piece-single-page.test.ts` verifying `src/entries/piece.ts` does not transitively import `src/audio/synth.ts`, `src/trainer/audio.ts`, `src/trainer/session.ts`, `src/trainer/evidence.ts`, or `src/piece/midi.ts`.
- **Tests to add or update**:
  - Import-graph guard test in `tests/piece-single-page.test.ts`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Zero runtime risk under Option A.

---

### Phase 2 — Interface Clutter Cleanup (One Primary Action, Progressive Disclosure, 360–430px Mobile)

#### Step 5: Streamline the top bar and stage dock to one primary action per view
- **Goal**: Reclaim vertical space on 360–430px phones and reduce visual competition on the main practice stage.
- **Files**:
  - `src/ui/nav.ts`
  - `src/piece/view.ts`
  - `src/piece/stage.css`
  - `src/piece/main.ts`
  - `tests/piece-stage.test.ts`
- **Exact changes**:
  - Remove the separate `.app-nav` strip above `.topbar` on mobile (`<= 700px`, where it currently moves into the drawer anyway) and fold the brand mark cleanly into `.topbar` / drawer header so the stage starts immediately at the top of the viewport.
  - Consolidate the stage dock (`src/piece/view.ts:72-88`):
    - Keep **Start practice** (swapping to **Stop · Esc** when running) as the single visually prominent `.primary` button.
    - Move `#piece-loop-bars` ("Loop bars") out of the main stage dock into a compact **"Practice tools"** disclosure (or show only `#piece-spot-banner` on stage when a bar loop is active).
    - Merge `#piece-last-take` into `#piece-next-take` when idle so there is at most **one** concise coaching strip above the primary button (instead of stacked Last take + Next take + Notice boxes).
    - Hide `.act-keys` (`Space start practice · Esc stop everything`) on touch/mobile widths (`@media (max-width: 700px)` and `@media (hover: none)`).
- **Tests to add or update**:
  - Update `tests/piece-stage.test.ts` to verify stage markup and `laneHeight()` calculations with the slimmer header/dock at `360x640`, `390x844`, and `430x932`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build, and `SMOKE_SIZE=390x844` has one clear primary CTA with no vertical crowding.
- **Risk or rollback**: Low. All existing element IDs remain intact so smoke scripts and event handlers keep working.

#### Step 6: Consolidate the 11-panel menu drawer into 5 focused groups
- **Goal**: Eliminate duplicate drawer sections and redundant controls inside `<dialog id="piece-drawer">`.
- **Files**:
  - `src/piece/view.ts`
  - `src/piece/main.ts`
  - `src/piece/styles.css`
  - `tests/piece-stage.test.ts`
- **Exact changes**:
  - **Merge Today & Practice Log**: Fold `#piece-journal-list`, `#piece-finish`, and `#piece-session` into `#piece-today` (under a sub-disclosure `"Session history & finish"`) and move `#piece-reset` into Backup & Data, removing the confusingly named duplicate `#piece-journal` ("Your practice today" vs "Today's practice").
  - **Remove redundant Foundations button**: In `#piece-setup` (`src/piece/view.ts:99`), remove `#piece-foundations` since `Guitar Foundations (13 lessons)` is already the first option in `#piece-select` (keep the option clearly labeled and add a 1-click quick-switch pill only if helpful inside `#piece-course`).
  - **Group secondary panels**: Combine `#piece-about` + `#piece-map` into the piece overview area (or keep 5 clear top-level sections: **1. Today**, **2. Course & Map**, **3. Piece & Instrument**, **4. Sound & Timing**, **5. Add Piece & Backup**), with Keyboard shortcuts tucked inside Sound & Timing or drawer footer.
- **Tests to add or update**:
  - Verify `pieceMarkup()` tests in `tests/piece-stage.test.ts` and ensure `scripts/import-smoke.mjs` still finds `#piece-add` cleanly.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Low. Preserve existing element IDs (`#piece-add`, `#piece-backup`, `#piece-reset`, `#piece-finish`) so no listener or smoke test breaks.

#### Step 7: Apply progressive disclosure to Sound & Timing settings by active instrument
- **Goal**: Show only settings relevant to the active instrument and tuck advanced audio/calibration prose behind a disclosure so `#piece-settings` is scannable on 360px phones.
- **Files**:
  - `src/piece/view.ts`
  - `src/piece/main.ts`
  - `src/piece/styles.css`
- **Exact changes**:
  - Add `data-inst="piano"` to Piano-only controls (`#piece-piano`, `#piece-midi-sound`, `#piece-check-pitch`, `#piece-effects`), `data-inst="guitar"` to `#piece-tuner`, and toggle their `.hidden` state inside `applyInput()` / `pressCourse()` whenever `instrument` changes. (This also prepares the exact slot for `data-inst="voice"` settings in Phase 3!)
  - Group **Manual input offset**, **Input processing**, **Timing leniency**, and the **What the microphone can and cannot tell** prose inside a collapsed `<details id="piece-settings-advanced"><summary>Advanced audio &amp; calibration</summary>…</details>` while keeping **Calibrate with 8 clicks**, **Volume**, **Metronome**, and the active instrument's primary setting immediately visible.
  - Ensure all form rows in `#piece-settings` stack cleanly at `360px–430px` with `min-height: 44px` controls and zero horizontal overflow.
- **Tests to add or update**:
  - Add a unit test checking instrument-scoped setting visibility helper (piano hides guitar tuner; guitar hides piano-only controls).
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Low. All controls stay in the DOM and keep their exact IDs and persistence behavior.

---

### Phase 3 — Singing Data Model, Voice Range & Versioned Migration

#### Step 8: Add Singing types, voice range presets, transposition, and `v2 -> v3` storage migration
- **DECISION NEEDED** — *Where to persist voice range (`preset`, `lowMidi`, `highMidi`) and vocal tolerance (`voiceToleranceCents`)*:
  - **Option A (Store in `piece.trainer.v1` with a `v2 -> v3` versioned migration — recommended)**: Adds `voice?: VoiceSettings` (`preset`, `lowMidi`, `highMidi`, `toleranceCents`) and extends `selected.instrument` to `'piano' | 'guitar' | 'voice'` inside `piece.trainer.v1`. Automatically carries the user's vocal range across browsers in `clean-take-backup-*.json` and goes cleanly through `loadVersioned` (`piece.trainer.v1.backup.v2` created before upgrade).
  - **Option B (Store voice settings in `piece.input.v1`, keep `piece.trainer.v1` at v2)**: Avoids a v2->v3 schema bump for voice settings, though `selected.instrument: 'voice'` still requires `parsePieceProgress` to accept `'voice'`. Device-scoped merge rules in `backup.ts:419` would then skip merging voice range on a second browser.
  - **Recommendation**: **Option A** — voice range is a property of the singer, not the laptop, so it belongs in versioned progress (`v3`) and should merge across backups.
- **Goal**: Create the pure voice range & transposition module (`src/piece/voice-range.ts`) and migrate `piece.trainer.v1` safely from `v2` to `v3` without losing any existing `v1`/`v2` or `guitar.trainer.v1` data.
- **Files**:
  - `src/piece/voice-range.ts` (new)
  - `src/piece/progress.ts`
  - `src/storage/backup.ts`
  - `tests/piece-voice-range.test.ts` (new)
  - `tests/storage-migrate.test.ts`
- **Exact changes**:
  - Create `src/piece/voice-range.ts` exporting:
    - `VOICE_PRESETS`: `bass` (40–64 / E2–E4), `baritone` (45–65 / A2–F4), `tenor` (48–69 / C3–A4), `alto` (53–74 / F3–D5), `mezzo` (57–77 / A3–F5), `soprano` (60–81 / C4–A5), and `custom`.
    - `VOICE_TOLERANCES`: `'relaxed'` (50¢), `'standard'` (35¢), `'strict'` (20¢) — completely separate from frozen piano/guitar thresholds.
    - `transposeSemitones(midis: number[], range: { lowMidi: number; highMidi: number }): number` computing the minimal semitone shift (preferring octave shifts when they fit, otherwise centering within `[lowMidi, highMidi]`) and `transposeExercise(ex: Exercise, semitones: number): Exercise`.
  - In `src/piece/progress.ts`:
    - Bump `PieceProgress['version']` to `3`, extend `selected.instrument` to `'piano' | 'guitar' | 'voice'`, add `courseKeys` entry `${piece}#voice`, and add optional `voice: VoiceSettings` (defaulting to `baritone` / `standard` 35¢).
    - Register migration `2: (v) => ({ ...v, version: 3 })` in `readPieceProgress()` via `loadVersioned` so `piece.trainer.v1.backup.v2` is saved before upgrading, while preserving `1 -> 2 -> 3` chaining and `piece.trainer.v1.backup.v1` / `guitar.trainer.v1`.
  - In `src/storage/backup.ts`: accept `version: 1 | 2 | 3` in `readPiece()` and merge `voice` settings cleanly in `mergePiece()`.
- **Tests to add or update**:
  - `tests/piece-voice-range.test.ts`: test all 6 presets, custom range clamping, transposition accuracy, and boundary handling when a melody's span exceeds the voice range.
  - `tests/storage-migrate.test.ts` & `tests/storage-backup.test.ts`: add old-format `v1` and `v2` fixture tests verifying `1 -> 2 -> 3` and `2 -> 3` upgrades create `.backup.v1` / `.backup.v2`, preserve all existing units/bests/weakSpots/calibration, quarantine corrupt JSON, and refuse `version: 99`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass plus new migration and voice-range tests.
- **Risk or rollback**: Medium (schema version bump). Safe rollback because `loadVersioned` writes `piece.trainer.v1.backup.v2` before mutating and `version: 3` is treated as read-only by older builds.

#### Step 9: Add optional user-supplied lyrics support to `notation.ts`, `score.ts`, and `exercise.ts`
- **Goal**: Allow users who add their own pieces to attach optional lyrics to melody notes, without affecting any existing bundled piece or `import-guide.ts` contract.
- **Files**:
  - `src/piece/score.ts`
  - `src/piece/notation.ts`
  - `src/piece/exercise.ts`
  - `src/piece/import-guide.ts`
  - `tests/piece-notation.test.ts`
- **Exact changes**:
  - Add optional `lyric?: string` on `ScoreNote` (`src/piece/score.ts`) and `XNote` / `XEvent` (`src/piece/exercise.ts`).
  - In `src/piece/notation.ts`: parse an optional `W:` (words/lyrics) line inside a bar block, aligning whitespace-separated syllables (with `_` for melisma/hold and `-` for syllable breaks) onto the right-hand / melody note onsets in that bar. Pieces without `W:` lines compile identically to before.
  - Document the optional `W:` line briefly in `src/piece/import-guide.ts` (note: only for user-added pieces; never ship copyrighted lyrics in committed packs).
- **Tests to add or update**:
  - Add tests in `tests/piece-notation.test.ts` verifying `W:` lyric parsing, melisma `_`, excess/missing syllable warnings, and zero change to `gymnopedie-1.piece.txt` compilation.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass (`tests/piece-import-guide.test.ts` and `tests/piece-notation.test.ts` green).
- **Risk or rollback**: Low. Purely additive optional syntax; existing pieces are unaffected.

#### Step 10: Build vocal melody extraction & singing course builder (`src/piece/singing.ts`)
- **Goal**: Build a deterministic singing course for any piece (extracting the melody line, transposing it into the singer's voice range, and building phrase/section/full-piece units on the standard Pieces tempo ladder).
- **Files**:
  - `src/piece/singing.ts` (new)
  - `src/piece/exercise.ts` (allow `instrument: 'piano' | 'guitar' | 'voice'` and optional `transposedSemitones?: number`)
  - `tests/piece-singing.test.ts` (new)
- **Exact changes**:
  - Create `src/piece/singing.ts` exporting:
    - `SINGING_STAGES = ['Hear the melody', 'Phrases', 'Joins', 'Sections and the whole piece']`.
    - `melodyFromScore(score: Score, bars: number[])`: extracts the top monophonic line from right-hand (`R`) notes (preserving optional `lyric` and `dur`).
    - `singingUnits(score: Score, goalBpm?: number): Unit[]`: builds listen, phrase, join, section, and full-piece units on `LADDER` (`certify: [0.8, 1]`).
    - `singingExercise(score: Score, unit: Unit, range: VoiceRange): Exercise`: extracts the melody for `unit.bars`, transposes it into `range` via `transposeExercise`, and sets `instrument: 'voice'`, `grade: 'pitch'` on every note.
    - `singingBacking(score: Score, bars: number[], semitones: number): XEvent[]`: optional transposed accompaniment backing (left hand) for the singer to hear while singing.
- **Tests to add or update**:
  - `tests/piece-singing.test.ts`: test melody extraction on `gymnopedie-1.piece.txt`, transposition into Bass vs Soprano ranges, monophonic guarantee (1 note per vocal event), and unit ladder structure.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass.
- **Risk or rollback**: Low. Additive pure module.

---

### Phase 4 — Singing Grading (CREPE), Live Pitch Trace & UI

#### Step 11: Implement CREPE-based vocal pitch, onset, and hold grader (`src/piece/voice-grade.ts`)
- **Goal**: Score singing takes in cents (pitch accuracy), note onset timing, and note hold (sustain) using CREPE frame contours and vocal-only tolerance settings—leaving all guitar and piano thresholds completely untouched.
- **Files**:
  - `src/piece/voice-grade.ts` (new)
  - `src/piece/grade.ts` (add optional `centsError?: number`, `hold?: number | null`, `contour?: { beat: number; midi: number; confidence: number }[]` fields on `PieceGrade` without touching any existing function or threshold)
  - `tests/piece-voice-grade.test.ts` (new)
- **Exact changes**:
  - Create `src/piece/voice-grade.ts` with pure, vocal-only constants (clearly separated from `AGENTS.md`'s frozen piano/guitar thresholds):
    - `extractVocalContour(samples, rate, playAt, duration, analyzeFrame, analyzeMany?)`: resamples overlapping 1024-sample 16 kHz frames every 30 ms across `[playAt, playAt + duration]` and runs CREPE (`analyzeMany` when batch-ready, otherwise `analyzeFrame`) to produce `{ t, midi, confidence }[]`.
    - `gradeVoice(ex: Exercise, bpm: number, contour: VocalFrame[], take: Pick<TakeAudio, 'coverage' | 'clipped' | 'interrupted'>, offset: number, toleranceCents: number): PieceGrade`:
      - For each expected vocal note (`[start, end]`):
        - **Onset**: finds the first voiced frame (`confidence >= 0.55`) near `start` and checks timing against `timingWindow(period)` (in vocal grading only).
        - **Pitch (cents)**: trims brief onset glide (first 80 ms, capped at 25% of note duration), computes median cents deviation `(frame.midi - expectedMidi) * 100`, and marks heard/sharp/flat against `±toleranceCents`.
        - **Hold**: measures the fraction of the steady-state window where voiced pitch stays within `±toleranceCents` (catching early drops or pitch drift).
      - Returns `trusted: false` ("Not scored") with clear reason on interrupted audio, coverage < 0.9, clipping, or excessive unvoiced/unclear frames—no stars or percentages on unscored takes.
      - Computes overall `score`, `timing`, `pitch`, `hold`, median `centsError`, and per-note feedback (e.g., `"Bar 2, beat 1 was 28¢ flat"` or `"Hold the note in bar 3 through beat 3"`).
- **Tests to add or update**:
  - `tests/piece-voice-grade.test.ts`: test synthetic contours for in-tune singing, sharp/flat beyond `toleranceCents` (20¢ vs 35¢ vs 50¢), late onset, short hold (early cutoff), silent/unclear take (`trusted: false`), and verify zero edits to `listen.ts`/`gradeAttacks`/`src/trainer/grader.ts`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass plus comprehensive vocal grading tests.
- **Risk or rollback**: Low. Completely separate grading path; zero impact on piano or guitar.

#### Step 12: Wire Singing audio recording, CREPE analysis, reference tone, and live pitch tap in `src/piece/audio.ts`
- **DECISION NEEDED** — *Live pitch trace source during a Singing take*:
  - **Option A (Lightweight `AnalyserNode` autocorrelation/YIN tap for live visual trace only, CREPE for recorded grading — recommended)**: During the take, a lightweight time-domain pitch tap on the existing mic `MediaStream` draws the smooth live pitch trace at ~30 fps with zero WebGL main-thread stutter; once the take finishes, **CREPE** grades the full recorded buffer in `complete()` (100% honoring `"CREPE stays required for recorded pitch grading. YIN stays a labeled, load-failure-only fallback"`).
  - **Option B (Stream live 16 kHz frames through CREPE during the take)**: Uses CREPE for the live trace too, but requires running WebGL inference on the main thread during live audio scheduling (higher risk of audio glitches on slower laptops/phones).
  - **Recommendation**: **Option A** — keeps audio timing rock-solid on mobile while guaranteeing CREPE does all scored pitch grading (and explicitly label the live trace as a visual pitch guide, never a grade).
- **Goal**: Support `instrument === 'voice'` in `PieceAudio` (loading CREPE, optional reference tone before count-in, live pitch readout for the visual trace, and CREPE contour grading in `complete()`), plus a one-button quick range-check helper.
- **Files**:
  - `src/piece/audio.ts`
  - `src/piece/plan.ts`
  - `tests/piece-audio.test.ts`
- **Exact changes**:
  - In `src/piece/audio.ts`:
    - Update `prepareFor()` (`src/piece/audio.ts:226`) and `needsPitch` (`src/piece/audio.ts:314`) to include `exercise.instrument === 'voice'`, keeping CREPE required for recorded vocal grading (refusing or clearly labeling fallback only on load failure, matching guitar).
    - In `complete()` (`src/piece/audio.ts:690`), branch `else if (current.exercise.instrument === 'voice')` to run `extractVocalContour` with CREPE + `gradeVoice(..., this.voiceToleranceCents)`.
    - Add a live pitch sampler (`liveMidi`, `liveConfidence`) active ONLY while a vocal take or user-initiated range check is running (cleaned up unconditionally in `stop()`).
    - Add `playReference(midi)` (using piano or warm sine voice) and optional pre-count-in starting-pitch cue in `planExercise()` (`src/piece/plan.ts`) when `referenceTone` is enabled.
- **Tests to add or update**:
  - Add tests in `tests/piece-audio.test.ts` verifying `prepareFor()` triggers CREPE load for `voice` exercises, does NOT trigger for `piano`, and `stop()` clears live pitch state and releases the mic.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass.
- **Risk or rollback**: Medium (touches `src/piece/audio.ts`). Guardrail check: confirm `looper.worklet.ts` recording boundaries and piano/guitar paths are untouched.

#### Step 13: Build the vocal pitch-contour lane & live pitch trace renderer (`src/piece/voice-lane.ts` + `src/piece/view.ts`)
- **Goal**: Draw a clear horizontal pitch lane for Singing showing target note bars (height = MIDI pitch, note name, optional lyric syllable), scrolling playhead, and a live pitch trace line against the target line—respecting `support >= 1` cue fading and reduced motion.
- **Files**:
  - `src/piece/voice-lane.ts` (new)
  - `src/piece/view.ts`
  - `src/piece/hud.ts`
  - `tests/piece-view-helpers.test.ts`
  - `tests/piece-hud.test.ts`
- **Exact changes**:
  - Create `src/piece/voice-lane.ts` exporting `drawVoiceLane(canvas, ex, plan, now, support, liveTrace, result, reduced)`:
    - Y-axis spans `[minMidi - 3, maxMidi + 3]` of the transposed exercise with subtle semitone/note-name grid lines.
    - Draws target note bars with optional `lyric` text centered below each bar (hiding target bars during playback when `support >= 1 || ex.byEar`, matching guitar/piano fade behavior).
    - During a live take, plots the singer's real-time pitch trace (`liveTrace`) as a smooth continuous line against the target pitch height (no live pass/fail judgment badges).
    - After a scored take (`result?.trusted`), overlays the recorded CREPE contour and cents deviation markers.
  - In `src/piece/hud.ts`: render **cents accuracy** (e.g., `±14¢`) and **hold %** chips in `metricsHtml()` when `result.hold !== undefined`.
- **Tests to add or update**:
  - Unit tests in `tests/piece-view-helpers.test.ts` for vocal lane Y-axis mapping and `tests/piece-hud.test.ts` for cents/hold metric chips.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass.
- **Risk or rollback**: Low. Isolated renderer module; piano and guitar canvases untouched.

#### Step 14: Wire Singing instrument, voice range picker, quick range check, and tolerance settings into Pieces UI
- **Goal**: Let users switch to **Singing** on any piece, pick a voice range preset or run a quick interactive range check, toggle the starting reference tone, and adjust vocal pitch tolerance—without ever auto-starting the mic.
- **Files**:
  - `src/piece/view.ts`
  - `src/piece/main.ts`
  - `src/piece/styles.css`
  - `tests/piece-controls.test.ts`
- **Exact changes**:
  - Add `<button id="inst-voice" type="button" aria-pressed="false">Singing</button>` to the Instrument toggle in `src/piece/view.ts:99` (`#piece-setup`).
  - Add a `data-inst="voice"` settings group inside `#piece-settings`:
    - Voice range `<select id="voice-range">` (`bass`, `baritone`, `tenor`, `alto`, `mezzo`, `soprano`, `custom`) + readout showing current note range (e.g., `A2–F4`) and active piece transposition (e.g., `Transposed −3 semitones`).
    - **"Quick range check"** button (`#voice-range-check`): opens a 2-step explicit flow ("Press Start to sing your lowest comfortable note" -> "Press Start to sing your highest comfortable note" -> saves custom `[lowMidi, highMidi]`). Mic NEVER starts until the user presses the explicit Start button on each step.
    - **Voice pitch tolerance** `<select id="voice-tolerance">` (`Relaxed · ±50¢`, `Standard · ±35¢`, `Strict · ±20¢`), clearly labeled as singing-only.
    - **Starting reference tone** `<input type="checkbox" id="voice-ref-tone" checked>` ("Play starting pitch before count-in").
  - Wire `instrument === 'voice'` in `src/piece/main.ts`: `chooseCourse('voice')`, `stepExercise()`, `drawVoiceLane()`, `paint()`, and `clearPieceProgress()`.
- **Tests to add or update**:
  - Add tests in `tests/piece-controls.test.ts` verifying switching to Singing or opening Quick range check never starts the mic automatically, and that changing vocal tolerance does not alter guitar/piano `LENIENCY`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Medium (`src/piece/main.ts`). Keep all Singing UI gated behind `instrument === 'voice'`.

---

### Phase 5 — Vocal Warm-Up, Foundations-Style Vocal Lessons & Final Verification

#### Step 15: Author Vocal Foundations course & short warm-up (`src/piece/vocal-foundations.ts`)
- **Goal**: Create a built-in **Vocal Foundations** course (warm-up + sustained notes, intervals, scales, and matching by ear) that automatically transposes to the singer's chosen range and runs on the exact same tempo ladder and `piece.trainer.v1` progress system.
- **Files**:
  - `src/piece/vocal-foundations.ts` (new)
  - `src/piece/curriculum.ts` (add `'vocal-foundations'` or `'warmup'` unit kind if needed)
  - `tests/piece-vocal-foundations.test.ts` (new)
- **Exact changes**:
  - Create `src/piece/vocal-foundations.ts` exporting `VOCAL_FOUNDATIONS_ID = 'vocal-foundations'`, `VOCAL_FOUNDATIONS_TITLE = 'Vocal Foundations'`, `VOCAL_STAGES = ['Warm-up', 'Steady pitch & hold', 'Intervals', 'Scales & arpeggios', 'Match by ear']`, `buildVocalFoundationsCurriculum()`, and `vocalFoundationsExercise(unit, range)`:
    - **Stage 0 — Short Warm-up (2 unscored/gentle steps)**: 5-note gentle hum/glide and sustained center-note breath hold (using `kind: 'creative'` or unscored warm-up mode so warming up never penalizes the ladder).
    - **Stage 1 — Steady pitch & hold (3 lessons)**: Center note long holds (4 beats), two-note breath & release, steady pulse on root & 5th.
    - **Stage 2 — Intervals (3 lessons)**: Major/minor 2nds & 3rds, 4ths & 5ths, octave leap & return.
    - **Stage 3 — Scales & arpeggios (3 lessons)**: 5-note major scale, full major/minor scale step-by-step, major & minor triad arpeggios.
    - **Stage 4 — Match by ear (2 lessons, `byEar: true`)**: Short 4-note melodic call-and-response and interval ear-matching with hidden target bars during the take.
  - Express every lesson relative to the singer's comfortable center pitch (`Math.round((lowMidi + highMidi) / 2)`), clamped safely inside `[lowMidi, highMidi]`.
- **Tests to add or update**:
  - `tests/piece-vocal-foundations.test.ts`: verify every lesson across all 6 voice presets stays strictly within `[lowMidi, highMidi]`, `byEar` flags are set on Stage 4, and all lessons produce valid `Exercise` objects with `instrument: 'voice'`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass plus new vocal curriculum tests.
- **Risk or rollback**: Low. Pure additive curriculum module.

#### Step 16: Mount Vocal Foundations in the course picker, Today's Plan, Journey map, and Backup summary
- **Goal**: Make **Vocal Foundations** selectable alongside **Guitar Foundations** and Pieces, with full Today's Plan, Journey map, session summary, and JSON backup support.
- **Files**:
  - `src/piece/main.ts`
  - `src/storage/backup.ts`
  - `tests/storage-backup.test.ts`
  - `tests/piece-vocal-foundations.test.ts`
- **Exact changes**:
  - Add `Vocal Foundations` to `#piece-select` (`paintPicker()` in `src/piece/main.ts:683`), locking `instrument = 'voice'` while open (mirroring `loadFoundations()`), and resolving `?course=vocal-foundations` at boot.
  - Resolve `VOCAL_FOUNDATIONS_ID` to `VOCAL_FOUNDATIONS_TITLE` in `piece-finish` (`src/piece/main.ts:2607`) and `clearPieceProgress(progress, VOCAL_FOUNDATIONS_ID)`.
  - Update `summaryOf()` in `src/storage/backup.ts` so Vocal Foundations steps are counted cleanly in backup previews.
- **Tests to add or update**:
  - Add backup round-trip test for Vocal Foundations progress in `tests/storage-backup.test.ts` and `clearPieceProgress` test for `vocal-foundations`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 807+ tests pass, clean build.
- **Risk or rollback**: Low. Mirrors the proven `FOUNDATIONS_ID` pattern in `src/piece/main.ts`.

#### Step 17: Real Chrome smoke verification, mobile 360–430px check, and bundle/privacy audit
- **Goal**: Verify Singing, Vocal Foundations, decluttered mobile UI, and all guardrails end-to-end in real Chrome before shipping.
- **Files**:
  - `scripts/piece-smoke.mjs`
  - `tests/piece-single-page.test.ts`
- **Exact changes**:
  - Extend `scripts/piece-smoke.mjs` to exercise: switching to Singing on *Gymnopédie No. 1* (verifying transposition and CREPE load), opening Vocal Foundations, verifying quick range check does not auto-start the mic, verifying a recorded vocal pitch fixture grades cents + onset + hold via real CREPE, and checking layout at `SMOKE_SIZE=390x844` and `360x740` for zero horizontal overflow.
  - Confirm `dist/` contains zero references to private packs (`keep-private-packs-out` plugin), zero TFJS bytes loaded during Piano boot, and all 807+ unit tests pass.
- **Tests to add or update**:
  - Run `npm run verify`, then against `npm run preview` run `node scripts/piece-smoke.mjs` and `node scripts/import-smoke.mjs` (both desktop and `SMOKE_SIZE=390x844`).
- **Done when**:
  - `npm run verify` passes with zero warnings/errors and real Chrome smoke scripts pass.
- **Risk or rollback**: Zero app risk (verification only).

---

## Open Questions

1. **Legacy dead-code & test retirement (Step 4)**: Do you prefer **Option A** (keep all 807 tests passing by retaining test-only `src/trainer/{audio,evidence,result,session}.ts` and `src/audio/synth.ts` with a build-graph guard confirming zero shipped bytes), or **Option B** (delete those dead modules and retire `tests/trainer-audio.test.ts` / `tests/trainer-session.test.ts`)?
2. **Voice settings storage location (Step 8)**: Confirm **Option A** — bump `piece.trainer.v1` from `v2` to `v3` via `loadVersioned` so voice range and vocal tolerance travel with JSON backups across browsers (creating `piece.trainer.v1.backup.v2` safely).
3. **Live pitch trace engine (Step 12)**: Confirm **Option A** — use a lightweight time-domain pitch tap for the smooth 30 fps live visual trace during a vocal take, while **CREPE** performs all recorded vocal pitch grading after the take (keeping audio scheduling glitch-free on phones and preserving CREPE as the sole recorded grader).
4. **Vocal pitch tolerance defaults (Steps 8 & 11)**: Are **Relaxed (±50¢)**, **Standard (±35¢)**, and **Strict (±20¢)** the right three presets for singing, or do you want a different default tolerance?
5. **Default landing course for first-time visitors**: Currently `src/piece/main.ts:3424` opens `FOUNDATIONS_ID` (Guitar Foundations) when `progress.selected.piece` is empty. Once Singing and Vocal Foundations exist alongside Guitar and Piano, should first-time visitors still land on Guitar Foundations, or see a lightweight instrument choice on the welcome card?