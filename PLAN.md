# PLAN.md — Resonance & Rhythm Studio (`studio.html`)

> Scope: Add `/studio.html` to Clean Take dedicated to alternate tunings (12-TET, Pythagorean pure fifths, 5-Limit Just Intonation), warm acoustic reference drones, pedal-tone harmonic ear training, and organic polyrhythmic / somatic time practice — while keeping the unified main app (`/`, `index.html`) contracts and tests completely intact.

---

## 1. Context & Architecture

- **Why `/studio.html`:** Clean Take's main app runs as a single-page app at `/` (`index.html`). Adding `studio.html` as a second entry point (`input: { main: 'index.html', studio: 'studio.html' }` in `vite.config.ts`) and rendering its own `.studio-nav` bar inside `src/studio/view.ts` keeps `src/ui/nav.ts` untouched and preserves all existing app behavior, storage keys, and tests (`BACKUP_KEYS`, `piece-*`, `theme-contrast`) with zero regressions.
- **Reused Infrastructure:**
  - `src/audio/context.ts` (`enableContext`, `outputDelay`) — single `AudioContext` per page and output-latency compensation (`AudioContext.currentTime - outputDelay(context)`).
  - `src/piece/clock.ts` (`AudioClock`) — smooth 60 fps audio-clock interpolation for canvas visuals.
  - `src/audio/tap-tempo.ts` (`TapTempo`) — tap-tempo median estimator.
  - `src/audio/ear.ts` + `src/audio/worklet-grabber.ts` (`Ear` + `Microphone`) — real local `crepe-tiny` pitch ear outputting continuous `hz` and `confidence` (never substituting YIN as default).
  - `src/music/notes.ts` (`noteNames`) — shared note spelling.
- **Conventions:**
  - TypeScript `strict: true` and `verbatimModuleSyntax: true` (`import type` for type-only imports).
  - Prettier: `singleQuote: true`, `printWidth: 120`, `endOfLine: "lf"`.
  - `Stop`, `Escape`, and `pagehide` immediately release the microphone and silence all audio.

---

## 2. File Map

### New Files
- `src/music/tuning.ts` — Temperament math (12-TET, Pythagorean, 5-Limit Just), presets, cent deviations, string matching.
- `src/music/intervals.ts` — Pedal-tone interval definitions, consonance/triadic/tension categories, weighted picker, octave-aware cent lock checker.
- `src/audio/drone.ts` — `DroneEngine` (warm `PeriodicWave`, lowpass/formant filtering, shimmer detune, string reference pluck/hold, interval voice).
- `src/audio/rhythm.ts` — Pure rhythm planner (`planWindowTicks`, `isBarSilent`, `rhythmStateAt`) + `RhythmTransport` (lookahead scheduler + organic percussion synthesis).
- `studio.html` — Static HTML shell for the third entry point.
- `src/entries/studio.ts` — Page entry calling `startPage('studio', () => import('../studio/main'))`.
- `src/studio/view.ts` — DOM shell (`studioShell()`).
- `src/studio/canvas.ts` — Breathing radial/orbital somatic pulse visualizer (`drawSomaticPulse`).
- `src/studio/styles.css` — Studio & full-screen somatic overlay styling in Clean Take's dark botanical palette.
- `src/studio/main.ts` — State, persistence (`studio.prefs.v1`), audio/mic lifecycle, live CREPE cent gauge, ear drill, keyboard shortcuts, and animation loop.
- `tests/tuning.test.ts` — Unit tests for temperaments, presets, ratios, and cent deviations.
- `tests/intervals.test.ts` — Unit tests for interval targets, category filtering, picker, and cent lock checks.
- `tests/rhythm.test.ts` — Unit tests for bar silence cycles, polyrhythms, intermittent drops, and phase tracking.

### Modified Files
- `vite.config.ts` — Register `input: { main: 'index.html', studio: 'studio.html' }` in `build.rolldownOptions`.

---

## 3. Phase 1 — Pure-Math Tuning Engine (`src/music/tuning.ts`)

### Types
- `Temperament = '12-tet' | 'pythagorean' | 'just-5'`
- `Ratio = readonly [number, number]`
- `TunedPitch = { midi: number; note: string; hz: number; tetHz: number; centsFromTet: number; ratio: Ratio | null; ratioLabel: string }`
- `GuitarPresetId = 'standard' | 'drop-d' | 'dadgad' | 'open-d' | 'open-g' | 'open-c' | 'double-drop-d'`
- `GuitarPreset = { id: GuitarPresetId; name: string; short: string; defaultTonic: number; description: string; strings: readonly [number, number, number, number, number, number] }` (string 6 low → string 1 high)
- `TunedString = TunedPitch & { stringNumber: number }` (6 down to 1)

### Ratio Tables (`pcOffset` `0..11` relative to tonic)
- `PYTHAGOREAN_RATIOS`:
  `[1,1], [256,243], [9,8], [32,27], [81,64], [4,3], [729,512], [3,2], [128,81], [27,16], [16,9], [243,128]`
- `JUST_5_RATIOS`:
  `[1,1], [16,15], [9,8], [6,5], [5,4], [4,3], [45,32], [3,2], [8,5], [5,3], [16,9], [15,8]`

### Guitar Presets
- `standard`: tonic `4` (E), `[40, 45, 50, 55, 59, 64]`
- `drop-d`: tonic `2` (D), `[38, 45, 50, 55, 59, 64]`
- `dadgad`: tonic `2` (D), `[38, 45, 50, 55, 57, 62]`
- `open-d`: tonic `2` (D), `[38, 45, 50, 54, 57, 62]`
- `open-g`: tonic `7` (G), `[38, 43, 50, 55, 59, 62]`
- `open-c`: tonic `0` (C), `[36, 43, 48, 55, 60, 64]`
- `double-drop-d`: tonic `2` (D), `[38, 45, 50, 55, 59, 62]`

### Core Math
- `midiTo12TetHz(midi, a4Hz = 440)` = `a4Hz * 2 ** ((midi - 69) / 12)`
- `centsBetween(hz, referenceHz)` = `hz > 0 && referenceHz > 0 ? 1200 * Math.log2(hz / referenceHz) : 0`
- `tuneMidi(midi, temperament, tonicPc, a4Hz = 440)`:
  - Anchor tonic at `tonicBaseMidi = 60 + mod12(tonicPc)` and `tonicBaseHz = midiTo12TetHz(tonicBaseMidi, a4Hz)`.
  - `diff = midi - tonicBaseMidi`, `pcOffset = mod12(diff)`, `octaves = (diff - pcOffset) / 12`.
  - `hz = tonicBaseHz * multiplier * 2 ** octaves`, `tetHz = midiTo12TetHz(midi, a4Hz)`, `centsFromTet = centsBetween(hz, tetHz)`.
- `tunePreset(preset, temperament, tonicPc = preset.defaultTonic, a4Hz = 440)` → `TunedString[]` (string 6 down to 1).
- `nearestTunedString(hz, strings)` → `{ string: TunedString; cents: number } | null`.

---

## 4. Phase 2 — Warm Resonance Drone & Pedal-Tone Interval Lab

### `src/music/intervals.ts`
- `IntervalCategory = 'consonant' | 'triadic' | 'tension'`
- `INTERVALS` (semitones `0..12`):
  - `consonant`: Unison (`0`), Perfect 4th (`5`), Perfect 5th (`7`), Octave (`12`)
  - `triadic`: Minor 3rd (`3`), Major 3rd (`4`), Minor 6th (`8`), Major 6th (`9`)
  - `tension`: Minor 2nd (`1`), Major 2nd (`2`), Tritone (`6`), Minor 7th (`10`), Major 7th (`11`)
- `droneRootMidi(tonicPc)`: keeps root in warm bass register (`tonicPc <= 1 ? 48 + tonicPc : 36 + tonicPc`, i.e., `D2..C♯3`).
- `intervalTarget(spec, tonicPc, temperament, a4Hz = 440, registerOffset = 12)`: uses `tuneMidi(droneRootMidi(tonicPc) + registerOffset + spec.semitones, ...)`.
- `pickInterval(pool, previousSemitones, rng = Math.random)`: picks without immediate repeat when `pool.length > 1`.
- `checkIntervalLock(heardHz, targetHz, toleranceCents = 15, octaveEquivalent = true)`: folds cent difference into `[-600, 600]` when `octaveEquivalent` is true, returning `{ locked, cents, direction }`.

### `src/audio/drone.ts`
- `DroneConfig`: `tonicPc`, `temperament`, `a4Hz`, `fifth`, `sub`, `third`, `warmth` (`0..1`), `body` (`0..1`), `shimmer` (`0..1`, `0` = beatless pure unison), `volume` (`0..1`).
- `DroneEngine(context: AudioContext)`:
  - Custom `PeriodicWave` (`real = [0, 1, 0.52, 0.34, 0.22, 0.14, 0.08, 0.05, 0.03]`).
  - Dual oscillators per active drone voice (`±shimmer * 3.5` cents) → voice gain → shared lowpass (`220 * (2800 / 220) ** warmth`, `Q = 0.7 + body * 3.5`) + parallel `320 Hz` bandpass (`Q = 1.6`, gain scaled by `body * 0.45`) → master gain → `context.destination`.
  - Smooth `setTargetAtTime` (`0.06 s`) updates so live temperament switching (`12-TET ↔ Pythagorean ↔ Just`) is click-free.
  - `playReference(hz, mode: 'pluck' | 'hold', volume)` for per-string ear tuning.
  - `playInterval(hz, duration, volume)` for singing melody/interval tones over the drone.
  - `stop()` / `stopReference()` / `stopAll()` clean up all oscillators and gain nodes.

---

## 5. Phase 3 — Organic Rhythm, Polyrhythm & Accent-Drop Engine (`src/audio/rhythm.ts`)

### Pure Functions
- `Polyrhythm = 'off' | '2' | '3' | '4' | '3:2' | '4:3' | '5:4' | '7:4'`
- `AccentMode = 'downbeat' | 'backbeat' | 'none'`
- `isBarSilent(barIndex, barsOn, barsOff)`: returns `(barIndex % (barsOn + barsOff)) >= barsOn` when `barsOff > 0`.
- `isAccentedBeat(beatIndex, beatsPerBar, mode)`: handles `'downbeat'`, `'backbeat'`, and `'none'`.
- `polySpec(poly)`: returns `{ num, den, skipOnBeat }` (`skipOnBeat: true` for `'2' | '3' | '4'`, `false` for cross-rhythms `'3:2' | '4:3' | '5:4' | '7:4'`).
- `planWindowTicks(fromTime, toTime, startTime, config, rng = Math.random)`: emits primary + poly ticks inside `[fromTime, toTime)`, applying `barSilent` and `dropChance` (honoring `dropDownbeat`).
- `rhythmStateAt(now, startTime, config)`: computes `{ running, bar, beat, beatProgress, barProgress, barSilent, polyPhase, polyCount, lastPrimaryMuted }`.

### `RhythmTransport`
- Lookahead scheduler (`20 ms` interval, `120 ms` lookahead, `30 ms` stale threshold) scheduling at `Math.max(context.currentTime, tick.time - outputDelay(context))`.
- Re-anchors `startTime` on live BPM/meter changes so tempo adjustments never cause jumps.
- Organic synthesized percussion: warm low wood/frame-drum downbeat, mid woodblock beat, soft kalimba/rim cross-rhythm pulse.

---

## 6. Phase 4 — Studio UI, Live CREPE Gauge & Full-Screen Somatic View

- `studio.html` & `src/entries/studio.ts` — entry page matching `index.html` / `piece.html`.
- `src/ui/nav.ts` & `vite.config.ts` — add Studio nav link and Rollup/Rolldown entry.
- `src/studio/view.ts` & `src/studio/styles.css`:
  1. **Tuning & Reference Drone card:** Temperament selector, tonic & `A4 Hz` (`432`/`440` quick buttons), 7 guitar preset buttons, 6-string Hz/Ratio/Δ12-TET table (`Pluck` + `Hold`), Live CREPE mic cent gauge (`-50¢..+50¢` vs pure target), and Drone voicing/timbre controls.
  2. **Harmonic Ear Training card:** Explore mode + Ear Drill mode over pedal drone, category filters, A/B temperament comparison readout, and optional CREPE pitch-lock feedback.
  3. **Organic Rhythm & Somatic Time card:** Transport, BPM + Tap Tempo, beats/bar, accent mode, polyrhythm + mix, intermittent drop % + structured `barsOn / barsOff` bar gaps, and embedded pulse canvas.
  4. **Full-Screen Somatic View (`#somatic-overlay`):** Minimal `#0e1210` view (`F` / `Esc`) with large geometric `drawSomaticPulse` canvas, subtle readout, and transport/drone controls.
- `src/studio/main.ts` — Coordinates `DroneEngine`, `RhythmTransport`, `AudioClock`, `TapTempo`, lazy `Ear` (real CREPE) + `Microphone`, `localStorage['studio.prefs.v1']`, keyboard shortcuts (`Space`, `D`, `F`, `T`, `Esc`), `fullscreenchange`, and `pagehide`.

---

## 7. Verification Checklist

1. `npm run format`
2. `npm run verify` (`format:check` + `vitest run` + `tsc --noEmit` + `tsc --noEmit -p tsconfig.server.json` + `vite build`)
3. Confirm `dist/studio.html`, `dist/index.html`, and `dist/piece.html` are emitted cleanly and all existing + new tests pass.
