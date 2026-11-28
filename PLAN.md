# PLAN.md — Clean Take Consolidation, UI Cleanup & Optimization Plan

## Summary

Clean Take currently ships two separate Vite pages (`/` via `src/trainer/` for the 13-lesson acoustic guitar course, and `/piece.html` via `src/piece/` for piece-based piano and guitar practice) with two separate `localStorage` progress schemas (`guitar.trainer.v1` and `piece.trainer.v1`). This plan consolidates the standalone guitar course into Pieces as a built-in **Foundations** course under one page and one progress system, fixes microphone auto-start violations in weak-spot and repeat controls, cleans up UI/accessibility/mobile rough edges, and trims bundle size, dead code, duplicate logic, and hot-path overhead. Every step is scoped to 1–5 files so DeepSeek V4.1 Flash can execute one step at a time (`"Read PLAN.md, implement step N only, run the tests, stop"`) while keeping the app working and all 743+ tests passing after every diff.

---

## Findings

### 1. Folding the Standalone Guitar Course into Pieces ("Foundations")

- **Two entry points and duplicated shell/runtime**: `index.html` (`src/entries/trainer.ts` -> `src/trainer/main.ts`, 706 lines) and `piece.html` (`src/entries/piece.ts` -> `src/piece/main.ts`, 3,050 lines) both mount `siteNav()` (`src/ui/nav.ts`), duplicate backup/import UI wiring (`src/trainer/main.ts:461-529` vs `src/piece/main.ts`), and duplicate `pagehide`/`pageshow` tick-timer recovery (`src/trainer/main.ts:566-586` vs `src/piece/main.ts`).
- **Shared CSS coupling**: `src/piece/main.ts:2` directly imports `../trainer/styles.css` (448 lines). Removing `src/trainer/styles.css` prematurely would break Pieces layout, buttons, metrics, and calibration styles.
- **Shared audio/analysis modules**: `src/piece/audio.ts` already imports `calibrate`/`pipOnsets` from `src/trainer/calibration.ts` (`src/piece/audio.ts:6`) and `analyzeTake` from `src/trainer/analyze.ts` (`src/piece/audio.ts:8`), and already supports `playTake(take, loop)` (`src/piece/audio.ts:749`).
- **Features unique to `src/trainer/` that must reach parity in Pieces before removing the old page**:
  1. **13 lessons across 6 stages** (`src/trainer/curriculum.ts:24-242`): `pulse`, `quarters`, `two-notes`, `crossing`, `rests`, `phrase`, `minor`, `major`, `offbeats`, `strum`, `fingerpick`, `ear`, `transfer`, each with `theory`, `technique`, `create` prompt, `startBpm`, `maxBpm`, `beats`, and `Cue[]`.
  2. **Articulation/release grading for `rests`** (`cue.damp` in `src/trainer/curriculum.ts:111-116`, graded in `src/trainer/grader.ts:106-117` and displayed as a `releases` chip in `src/trainer/result.ts:60`). `src/piece/grade.ts` (`gradeAttacks`) does not yet grade `damp` releases.
  3. **`byEar` lesson behavior** (`src/trainer/curriculum.ts:223`, `src/trainer/main.ts:133-135, 662-663`): auto-demonstrates before count-in and hides moving note cues while playing even at `support === 0`.
  4. **"Make it yours" creative take** (`kind: 'creative'` in `src/trainer/session.ts:2`, `src/trainer/main.ts:136-142, 191-195`): records an unscored creative answer with count-in and click, then exposes playback, looping (`playTake(take, true)`), previous/latest comparison, WAV download, and JSON trace download. `src/piece/plan.ts:4` currently only defines `PieceKind = 'practice' | 'demo' | 'calibration'`.
  5. **Fretboard position guide & open-string tuning tones**: `fretGuide(lesson)` SVG (`src/trainer/view.ts:45-48`), phrase note preview (`src/trainer/main.ts:108-112`), and six open-string reference buttons (`src/trainer/main.ts:422-434`).
  6. **Tap tempo with `Space` while stopped** (`src/audio/tap-tempo.ts`, `src/trainer/main.ts:540-556`), **"Bring back the cues"** (`src/trainer/main.ts:323-332`), and **Starting-point check** (`src/trainer/main.ts:239-255, 340-350`).
  7. **CREPE fallback parity**: `src/piece/audio.ts:318-319` throws `'CREPE is not ready'` whenever `!this.model.startsWith('CREPE ready')`, blocking the explicitly labeled `FALLBACK: YIN` path documented in `AGENTS.md` when CREPE fails to load.
- **Progress schema alignment**: `src/piece/progress.ts` (`UnitProgress`) already has `rung`, `clean`, `hard`, `support: 0 | 1 | 2`, `best`, `certified`, `attempts`, `last`, `due`, `interval`, `days`, `learned`, and `PieceProgress` already has `offset`, `calibrated`, `calibrationKey`, `latency`, and `parsePieceProgress(..., fallbackCalibration)`. Existing `src/storage/migrate.ts` (`loadVersioned`, `quarantineRaw`, `.backup.v<N>`) and `src/storage/backup.ts` (`BACKUP_KEYS`, `restoreBackup`) are ready to host a versioned `v1 -> v2` migration.
- **Existing unit test coupling**: All 6 `tests/trainer-*.test.ts` files import pure modules in `src/trainer/` (`analyze.ts`, `audio.ts`, `calibration.ts`, `curriculum.ts`, `evidence.ts`, `grader.ts`, `progress.ts`, `result.ts`, `session.ts`); none import `src/trainer/main.ts` or `src/entries/trainer.ts`. Keeping the tested modules intact (or re-exporting them) while removing the standalone page entry keeps all 743 existing tests green.

### 2. Guardrail Violations & UI / Accessibility / Mobile Issues

- **Microphone auto-start violations in weak-spot and repeat controls (`src/piece/main.ts`)**:
  - `src/piece/main.ts:1903-1914`: Clicking a `data-weak` row in `#today-list` calls `enterSpot(...)` and immediately calls `void start('practice')`, starting a microphone take without a Start press (ordinary `#today-list` rows only select the step).
  - `src/piece/main.ts:1205, 1554-1562`: `autoRepeat` (`#piece-loop-repeat`) calls `scheduleRepeat()`, which fires `window.setTimeout(..., 1000)` to auto-start `void start('practice')` — starting a microphone take with no user action.
  - `src/piece/main.ts:1629-1634`: Clicking `#piece-spot-back` ("Back to the step") leaves the spot and immediately calls `void start('practice')` instead of returning to idle on the parent step.
  - `src/piece/main.ts:1696-1706`: Clicking `#piece-loop-start` ("Loop") enters the bar range and immediately calls `void start('practice')`; relabeling or separating "Set bar loop" from "Start practice" makes microphone start explicit.
- **Navigation & header (`src/ui/nav.ts`, `src/piece/stage.css:6-38, 41-85`)**:
  - `src/piece/stage.css:6-25` sets `.app-nav` to `height: 28px` while `.app-nav a` has `min-height: 44px; margin: -8px 0;`, causing link hit targets to overlap `.topbar` below.
  - `src/piece/stage.css:41-76` clamps `.welcome-card` to `max-height: 80px; overflow: hidden;` and `-webkit-line-clamp: 1` on `<ol>`, truncating onboarding text on narrow screens.
- **Inconsistent responsive breakpoints & mobile widths**:
  - Breakpoints vary across files: `760px` (`src/styles.css:124`), `700px` (`src/styles.css:163`, `src/piece/styles.css:173`, `src/piece/add-panel.css:270`, `src/piece/reader.css:162`), `701px` (`src/piece/hud.css:516`, `src/piece/stage.css:995, 1085`), `420px` (`src/piece/hud.css:590, 664`), `399px` (`src/piece/hud.css:524`), and `383px` (`src/piece/hud.css:529`).
  - `src/piece/stage.css:1039-1040` uses a nested `@media not all and (min-width: 701px) { @media (max-height: 700px) { ... } }` block that can be flattened into a single `@media (max-width: 700px) and (max-height: 700px)` rule.
- **Empty and error states (`src/piece/view.ts`, `src/piece/main.ts`)**:
  - `#piece-last` has `#piece-last-empty` (`src/piece/view.ts:98`), but `#piece-journal-list`, `#today-list`, and `#map-body` lack consistent empty-state messages when no takes have been recorded yet, and `#piece-notice` (`src/piece/view.ts:58`) lacks `role="alert"` for blocking errors (e.g., mic permission denied, corrupt storage read-only warning, failed piece compile).
- **Accessibility — focus, labels, semantics, contrast**:
  - **Missing focus rings**: `src/styles.css:33-38` styles `:focus-visible` on `button`, `input`, `select`, `summary`, but omits `a:focus-visible` and `textarea:focus-visible`. `src/piece/add-panel.css:174` (`.add-report:focus`) and `src/piece/reader.css:156` (`.add-reader-card:focus`) remove `outline: none` without a `:focus-visible` ring.
  - **Contrast below WCAG AA (4.5:1)**:
    - `#6f7d72` (`src/piece/view.ts:119-120`, `cannot-check`/`unchecked` verdicts): **3.43:1** on `#202a22`, **3.89:1** on `#171f1b`.
    - `#7f8f78` (`src/piece/styles.css:359, 420`): **4.31:1** on `#202a22`.
    - `#80927f` (`src/styles.css:160`, `.app-nav span`): **4.48:1** on `#202a22`.
  - **Button types & ARIA**: `src/piece/view.ts:42` (`#piece-menu`, `#piece-today-chip`, `#piece-status-chip`) lack `aria-expanded` and `aria-controls="piece-drawer"`; buttons at `src/piece/view.ts:59, 62, 64, 74, 79, 93, 96, 99, 100` omit `type="button"`.

### 3. Other Optimizations (Dead Code, Duplication, Bundle Size, Slow Paths, Test Gaps)

- **Eagerly bundled secondary features in `src/piece/main.ts`**:
  - `src/piece/add-panel.ts` (543 lines) + `import.ts` (630 lines) + `compare.ts` (256 lines) + `import-guide.ts` (274 lines) (~1,700 lines) are statically imported in `src/piece/main.ts:125` even when the user never opens "Add your own piece". Expected benefit: smaller initial JS parse/eval on first load.
  - `src/piece/journey.ts` (558 lines) + `journey-view.ts` (374 lines) (~930 lines) are statically imported even though the Course drawer is closed at boot. Expected benefit: ~930 fewer lines parsed before first paint.
  - `src/piece/add-panel.ts:28` statically imports `mountPieceAccount` from `src/account/pieces.ts` (pulling in `src/account/api.ts`) even though `accountsEnabled` is `false`. Expected benefit: eliminates dead account/API code from the production bundle.
- **CREPE / TensorFlow.js bundle & chunking (`src/audio/crepe.ts:1`, `vite.config.ts`)**:
  - `src/piece/audio.ts:202` already lazy-loads `import('../audio/ear')` only for pitch-checked guitar steps, so piano users do not execute it — but `vite.config.ts` has no explicit `manualChunks` isolation to guarantee `@tensorflow/tfjs` never leaks into shared vendor chunks, and `src/audio/crepe.ts:1` imports the full `@tensorflow/tfjs` umbrella package (including unused `tfjs-converter` and `tfjs-data`). Expected benefit: guaranteed zero TFJS bytes on piano boot; further ~30–40% TFJS chunk reduction if switched to modular subpackages (decision needed).
- **Dead code & redundant runtime writes**:
  - `src/piece/main.ts:113` calls `saveTracked()` (`src/account/changes.ts`), which reads/writes `guitar.sync.v1` and dispatches `guitar:progress-changed` on every save even though sync is permanently off. Expected benefit: removes unnecessary `localStorage` churn per take.
  - `src/piece/midi.ts` (91 lines) has zero imports in `src/` (only imported by `tests/piece-notation.test.ts`).
  - `src/audio/synth.ts` (104 lines) and `src/audio/grabber.worklet.ts` (22 lines) are only used by `src/trainer/audio.ts`; once the standalone trainer page is removed, they are not shipped in `dist/`.
- **Duplicate logic**:
  - `bounded()` and `REVIEW_DAYS` are duplicated in `src/piece/progress.ts` and `src/trainer/progress.ts`.
  - Open-string MIDI constants are duplicated in `src/piece/guitar.ts:7` (`OPEN`) and `src/trainer/curriculum.ts:32` (`openStrings`, reversed order).
  - JSON backup export/import DOM wiring is duplicated across `src/trainer/main.ts:461-529` and `src/piece/main.ts` (eliminated automatically when `src/trainer/main.ts` is removed).
- **Slow paths**:
  - `src/piece/main.ts:2519-2590`: `paint()` runs on every `requestAnimationFrame` (60 fps) even when completely idle, calling `disable(id, running)` across 26 element IDs (`document.getElementById` lookup each frame) and recomputing `statusChip(...)` every frame. Caching DOM refs and gating idle frames on dirty flags cuts idle CPU/battery usage to near zero.
- **Test gaps**:
  - Zero direct unit tests for `src/piece/add-panel.ts`, `src/piece/voice.ts`, `src/piece/view.ts` (pure helpers), `src/piece/pct.ts`, and `src/piece/main.ts` boot/repeat/weak-spot state guards.

---

## Guardrails

- The microphone listening thresholds are frozen by AGENTS.md. Do not change them or any code that tunes them.
- Existing localStorage progress must survive. Keep the current keys, or add a versioned migration that uses the existing loader, backup, and quarantine path, with tests that cover an old-format fixture.
- Accounts and sync stay off. Don't add a backend, a paid API, or a new hosted service.
- "Linus and Lucy" is private. It must never appear in a public build, route, manifest, or test fixture that ships.
- Weak-spot and repeat controls must not start a microphone take without a clear user action.
- All 743 existing tests must keep passing at every step.
- Reviewer additions (Dev, before execution):
  - Follow every product contract in AGENTS.md. CREPE stays the default pitch ear; YIN may only appear as the explicitly labeled `FALLBACK: YIN` path, never as a default.
  - Never run `npm ci`. Do not add, remove or upgrade dependencies (`package.json` / `package-lock.json`) unless the step says so and the owner approved it (see Step 15).
  - Bumping a stored schema version (Step 2) is one-way for older builds: an older deploy reads a newer `version` as read-only. Every version bump must write `.backup.v<N>` first and must not delete or rewrite `guitar.trainer.v1`.
  - When a step changes a behavior that AGENTS.md or README.md describes (for example Step 1 changes when spot practice and the loop start a take), update that sentence in the same step.
  - Touch only the files the step lists, plus tests and the docs rule above. Do not commit; the reviewer commits each step.

---

## Owner Decisions (Robert, 2026-11-28)

These replace every DECISION NEEDED block below. Do not ask again; follow them.

1. **Step 4: Option A.** Foundations uses the Pieces tempo ladder (`LADDER` rungs scaled to each lesson's `maxBpm` as the unit's goal tempo, 80% clean bar, the normal support fade and mastery rules). No separate Trainer progression mode.
2. **Step 2 / Step 9: converter now, copy later.** Step 2 builds only the pure converter from `guitar.trainer.v1` to Foundations unit progress, with fixture tests. Nothing reads or writes storage with it, and `PieceProgress.version` stays `1` in Steps 2 and 3. The one-time copy runs in **Step 9a**, just before the old page retires, through `loadVersioned` (v1 -> v2, `.backup.v1` written first, `guitar.trainer.v1` never modified or deleted).
3. **Step 6: Option A.** Foundations is the top built-in item in the course selector (`#piece-select`), locked to Guitar while active.
4. **Step 9: Option A.** `/` (`index.html`) becomes the single unified app; `/piece.html` becomes a static redirect to `./` that keeps the query and hash.
5. **Step 15: Option A.** No dependency changes: keep `@tensorflow/tfjs`, use `manualChunks` only.

Shared ids for Steps 2, 4, 6 and 9a: `FOUNDATIONS_ID = 'foundations'`, unit progress ids are `progressId('foundations', lesson.id)` (for example `foundations|pulse`), each Foundations unit's goal tempo is `lesson.maxBpm`, and its rungs are the standard `LADDER`.

---

## Steps

### Phase 1 — Data Safety, Guardrails & Storage Migration

#### Step 1: Stop weak-spot and repeat controls from auto-starting microphone takes
- **Goal**: Enforce the guardrail that weak-spot and repeat controls never start a microphone take without an explicit user Start action.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/view.ts`
  - `tests/piece-spot.test.ts` (or new `tests/piece-controls.test.ts`)
- **Exact changes**:
  - In `src/piece/main.ts:1903-1914` (`el('today-list').onclick`), when a `data-weak` row is clicked, call `enterSpot(...)` to load the bar range and show a clear status notice (e.g., `"Weak spot loaded (bars X–Y). Press Start practice when ready."`), and **remove** the automatic `void start('practice')` call.
  - In `src/piece/main.ts:1205, 1554-1562`, restrict `scheduleRepeat()` so it NEVER calls `start('practice')` when microphone input is active (`!usingKeys()`). When on microphone input, hide or disable `#piece-loop-repeat` with an explanatory label (or make it keyboard/MIDI-only), so a timer can never open the microphone.
  - In `src/piece/main.ts:1629-1634` (`choose('back')`), leave the spot (`leaveSpot()`) without calling `void start('practice')`.
  - In `src/piece/main.ts:1696-1706` (`el('piece-loop-start').onclick`) and `src/piece/view.ts:60`, have the button set/arm the bar loop (`"Set loop"` / `"Loop these bars"`) without opening the microphone; the user presses **Start practice** (`#piece-start`) to begin the take.
  - Export a small pure helper (e.g., `canAutoRepeat(usingKeys: boolean)`) so unit tests can assert the invariant directly.
- **Tests to add or update**:
  - Add unit tests verifying `canAutoRepeat(false) === false` (microphone) and `canAutoRepeat(true) === true` (Keyboard/MIDI), and verifying that selecting a weak spot / setting a bar loop / clicking "Back to the step" does not trigger `start('practice')`.
- **Done when**:
  - Run `npm test && npm run typecheck`.
  - Expected: All 743+ tests pass, zero TypeScript errors.
- **Risk or rollback**: Low. Purely removes unintended auto-starts; revert the 4 handler changes in `src/piece/main.ts` if any smoke script expects auto-start (and update `scripts/piece-smoke.mjs` in Step 8 if it clicks `#piece-loop-start` expecting playback).

#### Step 2: Pure converter from `guitar.trainer.v1` to Foundations unit progress (no storage changes)
- **Goal**: Build and test the one-time conversion of saved guitar-course progress into Foundations unit progress under the Pieces ladder (Owner Decision 1). It is NOT wired into loading or saving yet; Step 9a does that.
- **Files**:
  - `src/piece/foundations-migrate.ts` (new, pure module, no `localStorage` access)
  - `tests/piece-foundations-migrate.test.ts` (new)
- **Exact changes**:
  - Export `FOUNDATIONS_ID = 'foundations'` from `src/piece/foundations-migrate.ts` (Step 4 will re-export or import it from here; do not define it twice).
  - Export `importTrainerProgress(piece: PieceProgress, trainer: Progress): PieceProgress` (types from `src/piece/progress.ts` and `src/trainer/progress.ts`; parse inputs with the existing `parsePieceProgress` / `parseProgress`). It returns a NEW object and never mutates its inputs. For each lesson in `lessons` (`src/trainer/curriculum.ts`) with a saved `Skill`:
    - Unit id `progressId(FOUNDATIONS_ID, lesson.id)`. If that unit already exists in `piece.units`, keep the existing one (it is newer); otherwise create it from `initialUnit()` and fill:
    - `rung`: the highest index `i` of `LADDER` (from `src/piece/curriculum.ts` or wherever it is exported) with `Math.round(LADDER[i] * lesson.maxBpm) <= skill.bpm`, or `0` if none. If `skill.mastered`, use the top rung.
    - `learned: skill.mastered`; `certified: []` (no certificate is invented); `clean: 0` (a fresh count at the mapped rung); `support: skill.support`; `hard: skill.hard`; `attempts`, `last`, `due`, `interval` copied; `days: []`.
    - `best`: copy only if `UnitProgress.best` has the same meaning as `Skill.best` (a BPM); read the code to check, and otherwise leave `0`. State which you chose in a code comment.
  - History: append each `trainer.history` entry as a `PieceTake` `{ date, piece: FOUNDATIONS_ID, unit: lesson, bpm, score, trusted }` (no `clean` field), skip exact duplicates (same date, unit and bpm), keep date order, and cap to the same history length `parsePieceProgress` keeps.
  - Calibration: if `piece.calibrated` is false and `trainer.calibrated` is true, copy `offset`, `calibrated`, `calibrationKey`; otherwise keep the Pieces values.
  - Lessons without a saved `Skill`, and an empty or unreadable trainer record, add nothing.
- **Tests to add or update** (`tests/piece-foundations-migrate.test.ts`), using an old-format `guitar.trainer.v1` JSON fixture with one partial lesson, one mastered lesson, calibration and history:
  - every saved lesson maps to the expected `rung`, `learned`, `support`, `attempts`, `due`, `interval`;
  - existing Foundations units in the Pieces record are not overwritten; other pieces' units, bests, log and weak spots are unchanged;
  - calibration is copied only when Pieces is uncalibrated;
  - inputs are not mutated; running it twice gives the same result as once (idempotent history);
  - an empty / corrupt trainer string adds nothing.
- **Done when**: `npm run verify` passes (format, all tests, build).
- **Risk or rollback**: Low. Additive pure module; nothing calls it yet.

#### Step 3: Backup export/import stays safe for the coming v2 record and legacy backups
- **Goal**: `src/storage/backup.ts` keeps exporting and restoring `guitar.trainer.v1` and `piece.trainer.v1` exactly as today, also accepts a `piece.trainer.v1` with `version: 2` (written after Step 9a), and keeps excluding `piece.reader.v1` and `guitar.sync.v1`. No folding at restore time: after Step 9a the normal load migration folds a restored v1 record automatically.
- **Files**:
  - `src/storage/backup.ts`
  - `tests/storage-backup.test.ts`
- **Exact changes**:
  - Update the piece validator (`readPiece()` around `src/storage/backup.ts:89-98`) to accept `version` 1 or 2 and reject anything else, as today.
  - Keep `BACKUP_KEYS` and `NEVER_BACKUP_KEYS` unchanged; `guitar.trainer.v1` stays in backups.
  - Update `summaryOf()` to also count Foundations units (`foundations|*` ids) inside `piece.trainer.v1` (none exist yet; the count is zero until Step 9a).
- **Tests to add or update** in `tests/storage-backup.test.ts`: (a) a legacy backup fixture with v1 `piece.trainer.v1` + `guitar.trainer.v1` restores both keys unchanged (Merge and Replace); (b) a backup carrying a v2 `piece.trainer.v1` validates and restores; (c) a v3 one is refused; (d) `piece.reader.v1` and `guitar.sync.v1` are never exported.
- **Done when**: `npm run verify` passes.
- **Risk or rollback**: Low.

---

### Phase 2 — Fold Standalone Guitar Course into Pieces as "Foundations"

#### Step 4: Build the Foundations course module (`src/piece/foundations.ts`)
- **DECIDED (see Owner Decisions; Option A)** — *Progression rules for Foundations inside Pieces*:
  - **Option A (Unified ladder — recommended)**: Use Pieces' standard `LADDER` (`[0.5, 0.6, 0.7, 0.8, 0.88, 0.94, 1]` scaled to each lesson's `maxBpm`, 80% clean bar, 2 clean takes per rung, 3-step support fade at `certify: [0.8, 1]`, 2-day mastery). Simplest, 100% single progress engine.
  - **Option B (Preserve original Trainer thresholds)**: Add an optional `foundations?: { startBpm: number; maxBpm: number }` mode to `Unit` / `advanceUnit` that keeps the original 90% clean bar, 3 clean takes per support fade (`0 -> 1 -> 2`), and `+2 / -4 BPM` step size while storing state in `piece.trainer.v1`.
- **Goal**: Represent all 13 guitar lessons and 6 stages from `src/trainer/curriculum.ts` as a first-class Pieces `Curriculum`, `Unit[]`, and `Exercise` builder without duplicating lesson content.
- **Files**:
  - `src/piece/foundations.ts` (new)
  - `src/piece/exercise.ts` (optional `damp?: boolean`, `accent?: boolean`, `byEar?: boolean`, `lessonId?: string` metadata fields on `XNote`/`Exercise`)
  - `src/piece/curriculum.ts` (add `'foundations'` or reuse `Unit` metadata for `theory`, `technique`, `create`, `lessonId`)
  - `tests/piece-foundations.test.ts` (new)
- **Exact changes**:
  - Create `src/piece/foundations.ts` importing `lessons`, `stages`, `cueMidi`, `openStrings` from `../trainer/curriculum`.
  - Export `FOUNDATIONS_ID = 'foundations'`, `FOUNDATIONS_STAGES = stages`, `buildFoundationsCurriculum(): Curriculum`, and `foundationsExercise(unit: Unit): Exercise`.
  - Map every `Lesson` (`pulse` through `transfer`) to a `Unit` carrying `id: lesson.id`, `stage: lesson.stage`, `title: lesson.title`, `goal: lesson.goal`, `why: lesson.theory`, plus Foundations metadata (`technique: lesson.technique`, `create: lesson.create`, `byEar: lesson.byEar`, `rhythmOnly: lesson.rhythmOnly`).
  - Map `lesson.notes` (`Cue[]`) to `XEvent[]` with `instrument: 'guitar'`, `beatsPerBar: 4`, `beats: lesson.beats`, `grade: lesson.rhythmOnly ? 'onset' : 'pitch'`, preserving `string`, `fret`, `dur`, `damp`, and `accent`.
- **Tests to add or update**:
  - Add `tests/piece-foundations.test.ts` asserting all 13 lessons and 6 stages build valid `Unit` and `Exercise` objects, `strum` has `grade: 'onset'` on all events, `rests` preserves `damp: true`, `ear` preserves `byEar: true`, and every note's MIDI matches `cueMidi(cue)`.
- **Done when**:
  - Run `npm test && npm run typecheck`.
  - Expected: All 743+ tests pass plus new Foundations curriculum tests.
- **Risk or rollback**: Low. Pure additive module; nothing in the UI or audio path changes yet.

#### Step 5: Add Foundations grading parity (releases, `FALLBACK: YIN`) and creative take planning
- **Goal**: Support Foundations' `damp` release grading (reusing frozen `src/trainer/grader.ts` without modifying any thresholds), `'creative'` unscored takes in `src/piece/plan.ts` and `src/piece/audio.ts`, and `FALLBACK: YIN` parity when CREPE fails to load.
- **Files**:
  - `src/piece/plan.ts`
  - `src/piece/grade.ts` (thin adapter only — **do not alter any threshold**)
  - `src/piece/audio.ts`
  - `tests/piece-foundations.test.ts`
- **Exact changes**:
  - In `src/piece/plan.ts`: extend `PieceKind` to `'practice' | 'demo' | 'calibration' | 'creative'`. For `'creative'`, plan count-in + full metronome (`support = 0`, no backing notes, no demo) matching `src/trainer/session.ts`.
  - In `src/piece/grade.ts`: add optional `articulation?: number | null` on `PieceGrade` and a thin pure adapter `gradeFoundationsLesson(lesson, bpm, attacks, take, offset): PieceGrade` that delegates directly to `grade()` in `src/trainer/grader.ts` (keeping all frozen microphone thresholds untouched!) and maps its `Grade` onto `PieceGrade`.
  - In `src/piece/audio.ts`:
    - When `kind === 'creative'`, record the take through `looper.worklet.ts` and deliver `take` with `result: undefined` (no correctness score, playable and loopable via `playTake(take, true)`).
    - When `exercise.lessonId` is set on a `'practice'` take, pass `attacks` through `gradeFoundationsLesson(...)` so `rests` (`damp: true`) and all 13 lessons match `src/trainer/grader.ts` exactly.
    - At `src/piece/audio.ts:318-319`, allow `this.model.startsWith('FALLBACK: YIN')` (showing the explicit fallback badge) instead of throwing `'CREPE is not ready'`, matching `AGENTS.md` and `src/trainer/audio.ts`.
- **Tests to add or update**:
  - Add tests in `tests/piece-foundations.test.ts` for: `planExercise(..., 'creative')`, `gradeFoundationsLesson()` on `rests` (checking `articulation` score for good/short/long mute), `strum` (rhythm-only, `pitch === null`), and `not-scored` / untrusted handling.
- **Done when**:
  - Run `npm test && npm run typecheck`.
  - Expected: All 743+ tests pass.
- **Risk or rollback**: Medium (touches `src/piece/audio.ts`). Guardrail check: confirm `git diff` shows zero edits to any threshold constant in `listen.ts`, `grade.ts`, `grader.ts`, `analyze.ts`, `attack.ts`, `onset.ts`, or `calibration.ts`.

#### Step 6: Mount Foundations course, 6-stage view, fret guide, fading cues, and `byEar` in Pieces
- **DECIDED (see Owner Decisions; Option A)** — *How the user selects Foundations in Pieces*:
  - **Option A (Course picker entry — recommended)**: Add **"Guitar Foundations (13 lessons)"** as a built-in top entry in `#piece-select` (and a quick-switch pill in the top bar/drawer) that locks the instrument to Guitar, hides Piano/Accompany toggles while active, and shows the 6 Foundations stages in Journey & List views.
  - **Option B (4th Instrument toggle)**: Add a **Foundations** button next to `Piano | Guitar | Accompany` in `#piece-setup`.
- **Goal**: Make all 13 Foundations lessons playable end-to-end inside Pieces with full visual parity: 6-string timing lane, fret guide SVG, phrase preview, theory/technique/creative prompt, fading cues (`support: 0 | 1 | 2`), "Bring back moving cues" button, and `byEar` auto-demo + hidden cues.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/view.ts`
  - `src/piece/hud.ts`
  - `src/piece/styles.css`
- **Exact changes**:
  - Wire `FOUNDATIONS_ID` into `loadPack()` / course selection in `src/piece/main.ts` so selecting Foundations builds `buildFoundationsCurriculum()`, uses `FOUNDATIONS_STAGES`, and calls `foundationsExercise(unit)` without requiring a `.piece.txt` file.
  - In `src/piece/view.ts` and `src/piece/main.ts`:
    - Render `fretGuide(lesson)` (imported from `../trainer/view` or moved to a shared pure helper) in `#unit-shapes` when in Foundations, plus the phrase note preview and `technique` text in `#piece-about-step`.
    - Respect `exercise.byEar`: auto-demonstrate before count-in and hide moving notes during playback even at `support === 0` (and hide phrase preview during playback when `support > 0 || byEar`).
    - Add a **"Bring back the cues"** button (`#piece-guided`, shown when `current().support > 0`) that resets `support = 0, clean = 0, hard = 0` without losing certified tempo.
    - Render the `releases` metric chip in `metricsHtml()` (`src/piece/hud.ts`) whenever `result.articulation !== null`.
    - Ensure `clearPieceProgress(progress, FOUNDATIONS_ID)` resets Foundations progress cleanly without touching other pieces or calibration.
- **Tests to add or update**:
  - Add tests in `tests/piece-hud.test.ts` for the `releases` metric chip, and in `tests/piece-progress-persist.test.ts` for `clearPieceProgress(progress, 'foundations')`.
- **Done when**:
  - Run `npm test && npm run typecheck && npm run build`.
  - Expected: All 743+ tests pass, production build succeeds, and Foundations is selectable and playable on `/piece.html`.
- **Risk or rollback**: Medium (`src/piece/main.ts` is large). Keep Foundations branching isolated behind `const isFoundations = () => packId === FOUNDATIONS_ID;` so existing Piano/Guitar/Accompany paths are untouched.

#### Step 7: Add "Make it yours" creative take, open-string tuner tones, tap tempo, and starting-point check
- **Goal**: Bring the remaining interactive features of the standalone guitar course into Pieces so Foundations reaches 100% feature parity.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/view.ts`
  - `src/piece/audio.ts`
  - `tests/piece-foundations.test.ts`
- **Exact changes**:
  - **"Make it yours" creative take**: Add `#piece-create` button (visible in Foundations) and display the lesson's `create` prompt in `#piece-about-step` / notice. Clicking `#piece-create` calls `start('creative')`; when the take finishes with `result === undefined`, show the take review panel (audio player, **Loop latest · play along**, previous/latest take buttons, WAV & JSON trace downloads) with the encouraging creative feedback and no score/comfort prompt.
  - **Open-string reference tones**: Add a compact 6-string tuner row (`6 E · 5 A · 4 D · 3 G · 2 B · 1 E`) inside Sound & timing (`#piece-settings`, visible whenever `instrument === 'guitar'`) that plays a 1-second reference guitar note via `audio` without opening the mic.
  - **Tap tempo**: Wire `TapTempo` (`src/audio/tap-tempo.ts`) to a **"Tap tempo"** button in `#piece-free` (and optionally `T` shortcut while stopped so `Space` keeps its Pieces "Start practice" contract without conflict).
  - **First-take auto-demo toggle & Starting-point check**: Expose the "Demonstrate a new lesson before my first take" checkbox in `#piece-settings` (or honor Pieces' existing first-take demo behavior) and wire Foundations' placement/starting-point check (`#piece-place` already exists in Pieces!).
- **Tests to add or update**:
  - Add unit tests in `tests/piece-foundations.test.ts` covering creative-take completion (no progress mutation, no score shown) and Foundations placement eligibility.
- **Done when**:
  - Run `npm test && npm run typecheck && npm run build`.
  - Expected: All 743+ tests pass and build succeeds.
- **Risk or rollback**: Low. All new UI controls are hidden when not in Foundations (except the guitar reference tuner, which also benefits Guitar/Accompany users).

#### Step 8: Verify Foundations parity with real Chrome smoke tests
- **Goal**: Confirm Foundations in Pieces passes real-Chrome CREPE, calibration, fading cues, `rests` articulation, `strum` rhythm-only, `byEar`, and creative take checks before retiring the old page.
- **Files**:
  - `scripts/piece-smoke.mjs`
  - `scripts/trainer-smoke.mjs`
- **Exact changes**:
  - Add a Foundations verification section to `scripts/piece-smoke.mjs` (or update `scripts/trainer-smoke.mjs` to target Foundations in Pieces) that exercises: selecting Foundations, calibration, a CREPE-graded single-note lesson, `rests`, `strum`, `ear`, "Make it yours" creative take + WAV download, and verifying localStorage migration from a pre-seeded `guitar.trainer.v1` key.
  - Confirm `dist/` contains zero references to private packs (checked automatically by `keep-private-packs-out` in `vite.config.ts:43-56`).
- **Tests to add or update**:
  - Run `npm run verify` and, with `npm run preview` running, run `node scripts/piece-smoke.mjs` and `node scripts/import-smoke.mjs`.
- **Done when**:
  - `npm run verify` passes cleanly and Chrome smoke tests pass on Foundations.
- **Risk or rollback**: Zero app risk (test scripts only). Do NOT proceed to Step 9 until Step 8 passes.
- **Reviewer notes for Step 8**:
  - Run each smoke script with `npm run build` first, then `node scripts/smoke-preview.mjs scripts/piece-smoke.mjs` (it starts `vite preview` in-process, sets `SMOKE_ORIGIN`, runs the script and closes the server). Do not start `npm run preview` yourself and do not kill any process.
  - Since Step 6, a fresh browser lands on Foundations instead of the first piece. Update the existing piano and guitar sections of `scripts/piece-smoke.mjs` to select their piece explicitly through `#piece-select` first, without weakening any existing check.
  - The pre-seeded `guitar.trainer.v1` migration check belongs to Step 9a (the one-time copy does not exist yet). Do not add it here.
  - If real Chrome or CREPE cannot run on this machine, say so and keep the script changes; do not fake a pass.

#### Step 9a: One-time copy of guitar-course progress into Pieces (v1 -> v2)
- **Goal**: Run the Step 2 converter once, through the versioned loader, before the old page retires (Owner Decision 2).
- **Files**:
  - `src/piece/progress.ts`
  - `src/storage/backup.ts` (only if the version constant needs sharing)
  - `tests/storage-migrate.test.ts` and/or `tests/piece-progress-persist.test.ts`
- **Exact changes**:
  - Set `PieceProgress['version']` to `2`; make `parsePieceProgress` accept version 2 (and still read version 1 values the same way).
  - In `readPieceProgress()`, call `loadVersioned` with `currentVersion: 2` and `migrations: { 1: (v1) => importTrainerProgress(v1, parseProgress(store.getItem('guitar.trainer.v1'))) }`, reading `guitar.trainer.v1` from the same store. Never write, move or delete `guitar.trainer.v1`.
  - `loadVersioned` must write `piece.trainer.v1.backup.v1` before the upgrade, quarantine unreadable JSON, and leave `version > 2` read-only.
- **Smoke**: add the pre-seeded `guitar.trainer.v1` migration check to `scripts/piece-smoke.mjs` (seed both keys, load, check the Foundations lesson shows its migrated progress) and run it with `node scripts/smoke-preview.mjs scripts/piece-smoke.mjs`.
- **Tests**: old-format fixture (v1 `piece.trainer.v1` + v1 `guitar.trainer.v1`): after load, the record is version 2, `.backup.v1` holds the original string, Foundations units and history are present, `guitar.trainer.v1` is byte-for-byte unchanged, a second load does not import again, corrupt JSON is quarantined, `version: 99` stays read-only, and a missing `guitar.trainer.v1` still migrates cleanly.
- **Done when**: `npm run verify` passes.
- **Risk or rollback**: Medium. One-way for older builds (they read v2 as read-only); `.backup.v1` keeps the original.

#### Step 9: Remove the standalone Trainer page and redirect its route (after Step 9a; Owner Decision 4 = Option A)
- **DECIDED (see Owner Decisions; Option A)** — *Canonical single-page URL and redirect direction*:
  - **Option A (Promote unified app to `/` — recommended)**: Make `index.html` load `src/entries/piece.ts` (the unified Pieces + Foundations app), replace `piece.html` with a static redirect in `public/piece.html` forwarding to `./` (preserving query/hash), and remove the second Rollup entry from `vite.config.ts`. Visitors to `/` land directly in Clean Take with no redirect hop.
  - **Option B (Keep `/piece.html`, redirect `/`)**: Keep `piece.html` as the unified app, replace `index.html` with a lightweight static redirect to `./piece.html?course=foundations` (following `public/play.html`), and remove `trainer` from `vite.config.ts` Rollup inputs.
- **Goal**: End with one app page, redirect the retired route cleanly on both Vercel and GitHub Pages (`base: './'`), and keep all 743+ tests passing.
- **Files**:
  - `src/styles.css` & `src/piece/styles.css` (absorb needed rules from `src/trainer/styles.css` first)
  - `src/piece/main.ts` (remove `import '../trainer/styles.css'`)
  - `vite.config.ts` (single HTML entry point)
  - `index.html` / `public/piece.html` (per Decision A or B) & `public/play.html` (update link text to single page)
  - Remove `src/entries/trainer.ts` and `src/trainer/main.ts` (keep `src/trainer/{curriculum,analyze,calibration,grader,progress,result,session,evidence,audio}.ts` only as needed by Foundations and the 6 existing `tests/trainer-*.test.ts` files so all 743 tests stay green and zero trainer-page bytes ship in `dist/`).
- **Exact changes**:
  - Move the shared base selectors still used by `main.piece` from `src/trainer/styles.css` into `src/piece/styles.css` (or `src/styles.css`), remove `import '../trainer/styles.css'` from `src/piece/main.ts:2`, and delete `src/trainer/styles.css`.
  - Update `vite.config.ts:12` to build a single HTML entry point; add the static redirect HTML (with `<meta http-equiv="refresh" content="0; url=...">` + tiny inline `location.replace` preserving query/hash + fallback `<a>` link) for the retired route.
  - Delete `src/entries/trainer.ts` and `src/trainer/main.ts`.
  - Update `README.md` / `AGENTS.md` references only if requested (note: do not edit docs unless included in the step).
- **Tests to add or update**:
  - Add a build-output check or test verifying the redirect HTML exists in `dist/` and uses relative `./` URLs (safe on GitHub Pages `/guitar/` subpath and Vercel root).
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 743+ tests pass, `vite build` emits one app bundle + static redirect page, and `keep-private-packs-out` passes.
- **Risk or rollback**: Medium (routing change on Vercel & GitHub Pages). Rollback by reverting this single commit; relative `./` redirect works identically on `/` and `/guitar/`.

---

### Phase 3 — UI Cleanup (Navigation, Layout/Mobile, Empty/Error States, Accessibility)

#### Step 10: Clean up single-page navigation, top bar, and welcome card
- **Goal**: Simplify `siteNav()` for a single-page app, eliminate the `-8px` overlapping hit targets in `.app-nav`, and stop `.welcome-card` from truncating onboarding steps.
- **Files**:
  - `src/ui/nav.ts`
  - `src/piece/view.ts`
  - `src/piece/stage.css`
  - `src/styles.css`
- **Exact changes**:
  - Simplify `src/ui/nav.ts` so it renders the brand name, a quick **Foundations / Pieces** switcher (or compact brand bar) with no broken link to a removed page, and clean `min-height: 44px` flex items without negative vertical margins (`src/piece/stage.css:6-25`).
  - Fix `main.piece .welcome-card` (`src/piece/stage.css:41-76`): remove `max-height: 80px`, `overflow: hidden`, and `-webkit-line-clamp: 1` so first-visit instructions are fully readable at every viewport width.
- **Tests to add or update**:
  - Update any snapshot/DOM assertions in `tests/piece-boot.test.ts` or `tests/piece-stage.test.ts` if nav markup changes.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All tests pass, zero overlap between nav and `.topbar` on desktop and 390px mobile.
- **Risk or rollback**: Low. Isolated to nav & welcome card markup/CSS.

#### Step 11: Standardize responsive breakpoints, layout spacing, and mobile widths (360px–430px)
- **Goal**: Consolidate inconsistent breakpoints across stylesheets, fix nested `@media` syntax, and prevent cramped or overflowing controls at 360px–390px mobile widths.
- **Files**:
  - `src/piece/stage.css`
  - `src/piece/hud.css`
  - `src/piece/styles.css`
  - `src/styles.css`
- **Exact changes**:
  - Standardize breakpoints to two clear thresholds: `700px` (mobile/desktop split, replacing `760px` in `src/styles.css:124`) and `420px` (compact phone, unifying `420px`/`399px`/`383px` in `src/piece/hud.css:524, 529, 590, 664`).
  - Flatten the nested `@media not all and (min-width: 701px) { @media (max-height: 700px) { ... } }` block at `src/piece/stage.css:1039-1040` into `@media (max-width: 700px) and (max-height: 700px)`.
  - Ensure `.topbar`, `.hud`, `.loop-form`, `.comfort-actions`, and `.review-actions` wrap cleanly with consistent spacing tokens (`gap`, `padding`) and no horizontal scrollbar at `360px` width.
- **Tests to add or update**:
  - Run `npm run verify` and manual/smoke check at `SMOKE_SIZE=390x844` (`node scripts/import-smoke.mjs`).
- **Done when**:
  - Run `npm run verify`.
  - Expected: All tests pass, clean build, zero horizontal overflow at 360px–390px.
- **Risk or rollback**: Low. CSS-only change; easy to revert.

#### Step 12: Clarify empty states and error states across Pieces & Foundations
- **Goal**: Give every list/panel a helpful empty state and make blocking errors (mic denied, storage read-only, invalid piece, CREPE load error) visually and programmatically distinct.
- **Files**:
  - `src/piece/view.ts`
  - `src/piece/main.ts`
  - `src/piece/notice.ts`
  - `src/piece/styles.css`
  - `tests/piece-notice.test.ts`
- **Exact changes**:
  - Add clear empty states in `src/piece/main.ts` for `#piece-journal-list` (`"Completed takes from this browser will appear here."`), `#today-list` (when all items are done or none exist), and `#map-body` (when a course has zero practiced steps yet, explain how cells fill in).
  - In `src/piece/notice.ts` and `src/piece/main.ts`, distinguish `tone: 'error'` notices (mic permission denied, corrupt/future storage read-only warning, failed piece compilation) with `role="alert"` on `#piece-notice-live` and a high-contrast error border/icon style in `src/piece/styles.css`.
  - Ensure `#piece-loop-from` / `#piece-loop-to` bar selectors show a clear inline message if the selected unit has fewer than 2 bars (rather than a confusing loop form).
- **Tests to add or update**:
  - Add unit tests in `tests/piece-notice.test.ts` for error-tone notices (`mic-denied`, `storage-readonly`, `pack-refused`).
- **Done when**:
  - Run `npm test && npm run typecheck`.
  - Expected: All 743+ tests pass.
- **Risk or rollback**: Low. Purely additive UI clarity and ARIA live-region semantics.

#### Step 13: Accessibility pass — focus rings, ARIA attributes, button types, and WCAG AA contrast
- **Goal**: Fix all identified WCAG AA contrast failures, missing focus rings, missing button `type="button"` attributes, and missing drawer/popover ARIA bindings.
- **Files**:
  - `src/styles.css`
  - `src/piece/styles.css`
  - `src/piece/add-panel.css`
  - `src/piece/reader.css`
  - `src/piece/view.ts`
- **Exact changes**:
  - **Focus rings**: Add `a:focus-visible, textarea:focus-visible` to `src/styles.css:33-38`. Replace `outline: none` on `.add-report:focus` (`src/piece/add-panel.css:174`) and `.add-reader-card:focus` (`src/piece/reader.css:156`) with `:focus:not(:focus-visible) { outline: none; }` and a visible `2px solid #bdcf91` ring on `:focus-visible`.
  - **Contrast (>= 4.5:1 on `#202a22` / `#171f1b`)**:
    - Raise `#6f7d72` (`src/piece/view.ts:119-120`) to `#8fa093` (>= 5.2:1 on `#171f1b`, >= 4.7:1 on `#202a22`).
    - Raise `#7f8f78` (`src/piece/styles.css:359, 420`) to `#92a38b` (>= 5.3:1 on `#202a22`).
    - Raise `#80927f` (`src/styles.css:160`) to `#94a693` (>= 5.5:1 on `#202a22`).
  - **Semantics & ARIA**: Add `type="button"` to all non-submit buttons in `src/piece/view.ts:59, 62, 64, 74, 79, 93, 96, 99, 100`. Add `aria-controls="piece-drawer"` and keep `aria-expanded` synced in `src/piece/main.ts` on `#piece-menu`, `#piece-today-chip`, and `#piece-status-chip`. Ensure `<dialog id="piece-drawer">` restores focus to the triggering button when closed.
- **Tests to add or update**:
  - Add a unit test in `tests/piece-honest-texts.test.ts` (or `tests/piece-stage.test.ts`) verifying contrast helper / button `type` / `aria-controls` invariants on `pieceShell()`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All tests pass, clean build.
- **Risk or rollback**: Low. Pure CSS & HTML attribute improvements.

---

### Phase 4 — Bundle Size, Dead Code, Performance & Test Gaps

#### Step 14: Lazy-load secondary Pieces panels (Add Piece & Journey Map) and detach dead account import
- **Goal**: Keep ~2,600 lines of secondary UI (`add-panel.ts`, `import.ts`, `compare.ts`, `import-guide.ts`, `journey.ts`, `journey-view.ts`) and dead `src/account/pieces.ts` out of the initial page bundle until the user opens those panels.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/add-panel.ts`
  - `src/piece/view.ts`
- **Exact changes**:
  - Replace the static `import { mountAddPanel } from './add-panel'` in `src/piece/main.ts:125` with a dynamic `import('./add-panel')` triggered on the first `toggle` (open) event of `<details id="piece-add">` (and move `addPanelMarkup()` inside the lazy mount, leaving a lightweight placeholder in `pieceShell()`).
  - Replace static `journey.ts` / `journey-view.ts` imports with a dynamic `import('./journey-view')` triggered when `<details id="piece-course">` opens.
  - In `src/piece/add-panel.ts:28`, remove the static `import { mountPieceAccount } from '../account/pieces'` (since `accountsEnabled` is permanently `false` per guardrails, `mountPieceAccount` is unreachable dead code).
- **Tests to add or update**:
  - Run `npm test` and verify `node scripts/import-smoke.mjs` still opens `#piece-add` and passes all checks.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 743+ tests pass; `vite build` output shows separate async chunks for `add-panel` and `journey-view` and a smaller main chunk.
- **Risk or rollback**: Low. Dynamic `import()` returns the exact same mount functions; guard against double-mounting if `<details>` toggles rapidly.

#### Step 15: Isolate CREPE / TensorFlow.js chunking and verify zero TFJS load on Piano
- **DECIDED (see Owner Decisions; Option A)** — *TensorFlow.js dependency scope*:
  - **Option A (Zero dependency changes — recommended first)**: Keep `@tensorflow/tfjs` in `package.json`, add explicit `manualChunks` in `vite.config.ts` so `@tensorflow/tfjs` + `src/audio/crepe.ts` + `src/audio/ear.ts` always emit into a dedicated async `crepe-ear` chunk, and verify `prefetchEar()` (`src/piece/main.ts:3031`) never fetches it when `instrument === 'piano'`.
  - **Option B (Modular TFJS packages — requires owner approval + `npm install`)**: Replace `@tensorflow/tfjs` with `@tensorflow/tfjs-core`, `@tensorflow/tfjs-layers`, `@tensorflow/tfjs-backend-webgl`, and `@tensorflow/tfjs-backend-cpu` in `package.json` and update `src/audio/crepe.ts:1` imports, dropping unused `tfjs-converter` and `tfjs-data` (~30–40% smaller CREPE chunk).
- **Goal**: Guarantee that CREPE and TensorFlow.js are strictly lazy-loaded only for pitch-checked guitar steps (including Foundations) and never downloaded or parsed during Piano sessions.
- **Files**:
  - `vite.config.ts`
  - `src/piece/audio.ts`
  - `src/audio/crepe.ts` (only if Option B is chosen)
- **Exact changes**:
  - Configure `build.rolldownOptions.output.manualChunks` in `vite.config.ts` to isolate `@tensorflow/tfjs` into its own async chunk (and `pdfjs-dist` into its own async chunk).
  - Verify `src/piece/audio.ts:226-229` (`prepareFor`) only invokes `loadEar()` when `exercise?.instrument === 'guitar' && exercise.events.some((e) => e.grade === 'pitch')` (so `strum` rhythm-only lessons and all Piano steps skip loading TFJS).
- **Tests to add or update**:
  - Add a unit test verifying `PieceAudio.prepareFor()` does NOT trigger `import('../audio/ear')` for Piano exercises or rhythm-only (`grade: 'onset'`) guitar exercises.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 743+ tests pass; `dist/assets/` has a dedicated async TFJS chunk not referenced by the main entry's static `<script>` / modulepreload tags.
- **Risk or rollback**: Low for Option A; medium for Option B (requires real Chrome CREPE smoke check + `third-party-licenses.md` check).

#### Step 16: Remove redundant sync writes and consolidate duplicated helpers
- **Goal**: Stop writing unused `guitar.sync.v1` metadata on every save in Pieces, and deduplicate small shared constants/helpers without breaking any existing tests.
- **Files**:
  - `src/piece/main.ts`
  - `src/piece/progress.ts`
  - `src/trainer/progress.ts`
  - `src/piece/guitar.ts`
  - `src/storage/migrate.ts` (or a small shared `src/music/tuning.ts` / `src/storage/bounds.ts`)
- **Exact changes**:
  - In `src/piece/main.ts`, replace `saveTracked(pieceProgressKey, ...)` with direct `localStorage.setItem(pieceProgressKey, ...)` (leaving `src/account/changes.ts` intact so `tests/account-sync.test.ts` keeps passing).
  - Extract shared `bounded()` and `REVIEW_DAYS` to a single helper imported by both `src/piece/progress.ts` and `src/trainer/progress.ts`.
  - Document or remove unused exports in `src/piece/midi.ts` (keep `src/piece/midi.ts` intact as long as `tests/piece-notation.test.ts` imports it).
- **Tests to add or update**:
  - Add a test in `tests/piece-progress-persist.test.ts` confirming saving piece progress does not write `guitar.sync.v1`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 743+ tests pass (including `tests/account-sync.test.ts`).
- **Risk or rollback**: Low. Pure internal refactor.

#### Step 17: Optimize `paint()` idle loop and close unit-test gaps
- **Goal**: Stop `src/piece/main.ts:2519-2590` from doing 26+ DOM lookups and `statusChip` recomputations at 60 fps while idle, and add unit tests for untested `src/piece/` modules.
- **Files**:
  - `src/piece/main.ts`
  - `tests/piece-voice.test.ts` (new)
  - `tests/piece-view-helpers.test.ts` (new)
- **Exact changes**:
  - In `src/piece/main.ts`:
    - Cache `el(id)` references in a `Map<string, HTMLElement>` (invalidated only if disconnected) instead of calling `document.getElementById` 30+ times per frame.
    - Track `lastRunning` and only run the 26-element `disable(id, running)` loop when `running` changes (or on explicit UI state change), rather than every animation frame.
    - Memoize `statusChip(...)` inputs so DOM text/class updates only run when `keys`, `midi`, `tooLoud`, or `calibrated` actually change.
  - Add focused unit tests for `src/piece/voice.ts` (Web Audio node scheduling & cleanup on `stop()`) and pure helper exports in `src/piece/view.ts` (`chordBox`, `handColour`, `setLaneHeight`/`laneResized`).
- **Tests to add or update**:
  - New `tests/piece-voice.test.ts` and `tests/piece-view-helpers.test.ts`.
- **Done when**:
  - Run `npm run verify`.
  - Expected: All 743+ existing tests plus new tests pass, Prettier and `vite build` pass cleanly.
- **Risk or rollback**: Low. If any button's disabled state lags after a non-`running` state change, call `syncDisabled()` from that event handler or revert the `lastRunning` guard.

---

## Open Questions

1. **Canonical URL after merge (Step 9)**: Should `/` (`index.html`) become the single unified Clean Take app with `/piece.html` redirecting to `./`, or should `/piece.html` remain the app with `/` redirecting to `./piece.html?course=foundations`?
2. **Foundations progression rules (Step 4)**: Should Foundations adopt Pieces' unified tempo ladder (80% clean bar, `LADDER` rungs, 2-day mastery) or preserve the standalone course's original 90% clean bar, 3-take support fade, and `+2 / -4 BPM` progression inside `piece.trainer.v1`?
3. **Foundations placement in Pieces UI (Step 6)**: Should Foundations appear as a top built-in item in the Piece/Course selector (`#piece-select`, locking instrument to Guitar) or as a 4th button in the Instrument toggle (`Piano | Guitar | Accompany | Foundations`)?
4. **Retiring legacy `src/trainer/` test modules**: Keeping all 743 existing tests passing requires keeping the pure `src/trainer/*.ts` modules that `tests/trainer-*.test.ts` import (even though none of them ship in `dist/` after Step 9 except `curriculum.ts`, `analyze.ts`, `calibration.ts`, `grader.ts`, and `progress.ts` for migration). Once Foundations parity is verified, do you want to keep all 6 `tests/trainer-*.test.ts` files permanently, or retire `tests/trainer-audio.test.ts` and `tests/trainer-session.test.ts` in a follow-up cleanup?
5. **Modular TensorFlow.js packages (Step 15)**: Do you want to stick with `@tensorflow/tfjs` + `manualChunks` (zero `package.json` changes), or approve replacing `@tensorflow/tfjs` with `@tensorflow/tfjs-core` + `@tensorflow/tfjs-layers` + `@tensorflow/tfjs-backend-webgl` + `@tensorflow/tfjs-backend-cpu` in a separate dependency PR?
6. **Historical `src/account/`, `api/`, `server/`, `db/`, and `pg` dependency**: `AGENTS.md` notes these remain in the repo for reference (and `tests/server/*.test.ts` plus `tests/account-sync.test.ts` are part of the 743 tests). Confirm they should stay untouched in this plan.
