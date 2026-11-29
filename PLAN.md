# Reviewer notes (Dev, 2026-11-28) — read first; they override the plan where they differ

Open each file and use its real names before editing. The plan was written from a zip of the repo at 11ef95c.

## Steps (implement exactly one when asked; the plan's Tasks map to these)
1. Task 1 plus its tests from Task 4: `choirSongOptionsHtml` in `choral-view.ts`, the `#choir-song` select in `view.ts` inside `#piece-choir`, painting and onchange wiring in `main.ts`, and `'choir-song'` added to the disabled-while-running list. Add the unit tests in `tests/piece-choral-ui.test.ts`. The Choir tab must still open on the first piece that has an open part.
2. Task 2: desktop layout only, in the desktop media query of `src/piece/stage.css`. Mobile stays as it is. Update `tests/piece-stage.test.ts` only where a real assertion about the changed values needs it, and keep the intent of the existing assertions.
3. Task 3: the lane-hint copy. Choir (and Singing, where notes are lavender) must not say "green target notes". Piano and guitar copy stays as is. Fix tests and add one honest-text assertion.
4. Final verify only: run `npm run format`, then `npm run verify`, fix what fails without weakening tests, and stop.

## Guardrails (firm)
- No mic autostart: switching the song must only load the pack, never start a take, call `audio.start`, or open the microphone.
- Do not change `src/piece/listen.ts`, `src/trainer/grader.ts`, thresholds, or LENIENCY. No new dependencies; `package.json` and the lock file stay untouched.
- Choral copy stays gains-only with no lyrics. Use existing theme tokens only (see `tests/theme-contrast.test.ts`).
- The picker must offer all 10 `CHOIR_PACKS`. The `#piece-select` Piano/Guitar picker must keep excluding choral packs.
- Do not `git commit` or `git push`; the reviewer does.

---

# PLAN.md — Tighten Choir Layout & Make All Choir Songs Directly Selectable

**Target repo:** `robjohncolson/guitar` (local working copy)
**Executor:** DeepSeek 4.1 Flash (local CLI / IDE agent)
**Goal:**
1. Make all 10 bundled Choir songs (`CHOIR_PACKS`) directly selectable from the Choir stage without digging into the menu drawer.
2. Tighten the desktop stage layout—especially the Choir view—so the header, pitch lane, Choir controls/parts, and primary **Sing part** button fit cleanly on a standard laptop/desktop screen without clipping or awkward half-width stacking.
3. Fix the Choir lane-hint color copy mismatch (`green target notes` vs. lavender notes).

---

## Pre-Flight Check (Read First)

Before editing any file, inspect the existing tests that assert on Choir markup, picker behavior, and copy so you do not break invariants:
- `tests/piece-choral-ui.test.ts`
- `tests/piece-choral-packs.test.ts`
- `tests/piece-stage.test.ts`
- `tests/piece-single-page.test.ts`
- `tests/piece-honest-texts.test.ts`

Run the current test suite once to confirm a green baseline:
```bash
npm test
```

---

## Task 1: Make All Choir Songs Directly Selectable on the Choir Stage

### Context

* All 10 Choir packs are registered in `src/piece/curriculum.ts` (`CHOIR_PACKS` + `CHOIR_TIERS`: Rounds and canons, Hymns, Chorales):
  * `frere-jacques`, `dona-nobis-pacem`, `viva-la-musica`, `tallis-canon`
  * `praise-god-old-100th`, `amazing-grace`, `holy-holy-holy`, `o-sacred-head`, `be-thou-my-vision`
  * `bwv-269`
* Currently, `openChoir()` (`src/piece/main.ts`) auto-loads the first piece with an unsung part, and `paintPicker()` (`src/piece/main.ts`) deliberately keeps choral packs out of the Piano/Guitar `#piece-select` dropdown (rendering only a disabled option for the current choir title). The only list of all 10 choir songs is buried inside `#course-list` / `#map-body` in the drawer.
* **Do not** break `pickerPacks()` or the Piano/Guitar picker invariants if tests assert that choral packs stay out of `#piece-select`. Instead, expose a first-class song selector directly inside `#piece-choir`.

### Changes

1. **`src/piece/view.ts` (`pieceMarkup`)**
   * Inside `<section id="piece-choir" class="choir" ...>`, add a `<select id="choir-song">` control inside `.choir-controls` (or a dedicated `.choir-head` row at the top of `#piece-choir`) with an accessible `<label>`:
     ```html
     <label class="choir-song-label">Piece <select id="choir-song" aria-label="Choir piece"></select></label>
     ```
   * Keep all existing IDs (`choir-gain`, `choir-range`, `choir-parts`, `choir-shift`, `choir-hear`, `choir-note`) intact so existing selectors and tests keep working.

2. **`src/piece/choral-view.ts`**
   * Add a pure helper `choirSongOptionsHtml(entries: readonly ChoirEntry[], currentId: string, tiers: readonly string[]): string`:
     * Groups `entries` by `entry.tier` into `<optgroup label="...">` elements using `tiers[tier]`.
     * Renders one `<option value="${escape(entry.id)}"${entry.id === currentId ? ' selected' : ''}>${escape(entry.title)} (${entry.parts} parts)</option>` per entry.
     * Verify every entry in `CHOIR_PACKS` that compiles via `choirEntries(packs())` is included and selectable (no `disabled` attribute on any song).

3. **`src/piece/main.ts`**
   * Import `choirSongOptionsHtml` from `./choral-view`.
   * In `paintChoir()`:
     * Populate `el<HTMLSelectElement>('choir-song').innerHTML = choirSongOptionsHtml(choirEntries(packs()), pack.id, CHOIR_TIERS);`
     * Set `el<HTMLSelectElement>('choir-song').value = pack.id;`
   * Wire the change handler next to `el<HTMLSelectElement>('choir-shift').onchange`:
     ```ts
     el<HTMLSelectElement>('choir-song').onchange = () => {
       if (active() || !isChoir()) return;
       const nextId = el<HTMLSelectElement>('choir-song').value;
       if (!nextId || nextId === pack?.id) return;
       cancelVoiceCheck();
       progress.selected.unit = '';
       loadPack(nextId);
     };
     ```
   * Add `'choir-song'` to the disabled-while-active controls list (around line 3980, right next to `'choir-hear'` and `'choir-shift'`) so the user cannot switch pieces mid-take.
   * Verify `choirEntries(packs())` returns all 10 entries from `CHOIR_PACKS` (check `src/piece/packs/*.piece.txt` loading in `src/piece/main.ts` to confirm none are accidentally omitted or failing to compile).

---

## Task 2: Tighten the Desktop Layout (Especially Choir View)

### Context

In `src/piece/stage.css`:

* In the desktop media query (`main.piece .stage`, around lines 1376–1477), `grid-template-areas` does **not** include an area for `main.piece .choir`. As a result, `#piece-choir` falls into an implicit grid slot in column 1 only (half-width underneath the pitch lane), leaving the right half empty and pushing `.trainer-actions` (**Sing part**) down to the bottom edge of the viewport.
* `.lane-wrap` is fixed at `height: 440px` on desktop, `.bpm-num` is `88px`, and `.choir-parts` stacks all 4 parts vertically in 1 column.

### Changes in `src/piece/stage.css`

1. **Explicit full-width grid area for `#piece-choir` on desktop:**
   * Update `main.piece .stage` `grid-template-areas` in the desktop media query to include `'choir choir'` directly below `'lane lane'` and above `'shapes shapes'` / `'actions actions'`:
     ```css
     grid-template-areas:
       'inst inst'
       'hud next'
       'head head'
       'vbar vbar'
       'lane lane'
       'choir choir'
       'shapes shapes'
       'notice notice'
       'spot spot'
       'actions actions'
       'result result'
       'choices choices';
     ```
   * Add a desktop rule:
     ```css
     main.piece .choir {
       grid-area: choir;
       padding: var(--sp-2) 0 0;
       gap: var(--sp-2);
     }
     ```

2. **Compact 2-column parts grid & single-row controls on desktop:**
   * Inside the desktop media query:
     * Set `main.piece .choir-parts` to `grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px;` so a 4-part piece takes 2 rows instead of 4.
     * Tighten `main.piece .choir-part` vertical padding on desktop (e.g., `padding: 5px var(--sp-2);`).
     * Keep `main.piece .choir-controls` as a single wrapping flex row (`gap: var(--sp-2) var(--sp-3); align-items: center;`) so **Piece**, **Part octave**, and **Hear stack** sit cleanly on one line.
     * Put `.choir-gain` and `.choir-range` on a compact header row (or inline with subtle spacing) so they don't eat two tall vertical blocks.

3. **Tighten overall desktop vertical rhythm so the primary button stays above the fold:**
   * In the desktop media query (`src/piece/stage.css`):
     * Change `main.piece .lane-wrap` height from `440px` to `clamp(260px, 34vh, 360px)` so it scales gracefully on 768p–1080p laptop screens without squashing the pitch lane.
     * Tighten `main.piece .hud` padding to `var(--sp-1) 0`.
     * Tighten `main.piece .bpm-num` from `88px` / `line-height: 84px` to `64px` / `line-height: 60px`, and `main.piece .readout` `min-height` from `84px` to `64px`.
     * Tighten `main.piece #piece-next-take` `margin-top` from `var(--sp-3)` to `var(--sp-1)`.
     * Tighten `main.piece .trainer-actions` `padding` from `var(--sp-3) 0 0` to `var(--sp-2) 0 0`.
   * Ensure mobile layout (outside the desktop media query) remains single-column, readable, and meets tap-target minimums (`var(--tap)`).

---

## Task 3: Fix Choir Lane-Hint Copy Mismatch

### Context

* In `src/piece/main.ts` around line 577, the pitch-lane hint says:
  `Pitch runs up the lane · green target notes show the melody · your voice is the amber line while you sing · a guide only, recorded takes are graded after you stop`
* In Choir mode, target notes are rendered in lavender/purple (`--accent-singing`), not green.

### Changes

* Check `tests/piece-honest-texts.test.ts` and `tests/piece-choral-ui.test.ts` to see if that exact string is asserted.
* Update the lane-hint text when `isChoir()` (or for Singing/Choir if appropriate without breaking tests) so it does not claim target notes are green when they are lavender (e.g., `lavender target notes show the melody` or neutral `target notes show the melody`).

---

## Task 4: Tests & Verification

1. **Add / update unit tests in `tests/piece-choral-ui.test.ts`:**
   * Test `choirSongOptionsHtml()` renders `<optgroup>`s for all `CHOIR_TIERS` and selectable `<option>` elements for all 10 entries in `CHOIR_PACKS`, with the active `currentId` selected and no options disabled.
   * Verify `pieceMarkup()` includes `#choir-song` inside `#piece-choir`.

2. **Verify CSS grid & layout integrity:**
   * Run `tests/piece-stage.test.ts`, `tests/piece-single-page.test.ts`, and `tests/theme-contrast.test.ts` to confirm no layout or contrast regressions.

3. **Run full repo verification:**
   ```bash
   npm run format
   npm run verify
   ```
   (`npm run verify` runs `prettier --check .`, `vitest run`, `tsc --noEmit`, `tsc --noEmit -p tsconfig.server.json`, and `vite build`.)

4. **Manual spot-check (if dev server is started):**
   * Open `npm run dev`, switch to the **Choir** tab at `1280×800` and `1440×900`.
   * Confirm all 10 songs appear in the **Piece** dropdown and switching between them loads each piece's parts and pitch lane cleanly.
   * Confirm the top bar, mode tabs, pitch lane, 2-column Choir parts, controls, and **Sing part** button all fit cleanly in the viewport without horizontal overflow or bottom clipping.
