# Real recorded takes

This folder holds the real-audio regression harness: short continuous vocal and guitar recordings that catch a
regression in CREPE or in the singing and guitar grading that the synthetic fixtures cannot. It is test-only and is
never shipped with the app.

No audio ships here yet. Every clip in `manifest.json` starts as `"status": "pending-recording"`, and a clip's test
skips while its entry is pending or its WAV file is missing, so `npm run verify` stays green until the clips are
recorded. The manifest itself is validated on every run.

## Provenance and consent

- Record only public-domain material or the app's own course exercises (Vocal Foundations and Guitar Foundations).
- Never record copyrighted music, even for a private test.
- These are Robert's own recordings, added deliberately. Do not drop in a recording of someone else without their
  permission.
- No personal information (names, addresses, spoken words) belongs in a clip.

## Recording spec

- **Mono PCM16 WAV.** The harness reads only uncompressed 16-bit PCM with one channel. It rejects float, stereo,
  24-bit and compressed files with a clear error.
- **16 kHz is recommended.** CREPE resamples every frame to 16 kHz anyway, and 16 kHz mono is small (about 32 KB per
  second, so an 8 s clip is about 256 KB). 44.1 kHz and 48 kHz are also accepted, as is any other sample rate; the
  harness does not resample and the grader handles the rate it is given.
- **4–8 seconds each.** Long enough for a short phrase, short enough to stay in the repo's size budget.
- **One continuous take.** No cuts, fades, reverb, compression, pitch correction or noise reduction. A little peak
  normalization is fine; do not change the timing or the pitch.
- **No click in the file.** A click is an attack and would be graded as a note. Use headphones if you need a guide,
  and check that none of it bleeds into the recording.
- **Quiet room, one microphone.** Keep the distance steady and leave the first note easy to find.
- **Start near beat 1.** If you leave silence first, set `playAt` to the moment the first note starts.

A typical conversion from a phone or interface recording:

```sh
ffmpeg -i take.m4a -ac 1 -ar 16000 -c:a pcm_s16le vocal-scale-clean.wav
```

## Clips

| File                        | Instrument | Lesson             | Tempo | What to record                                                   |
| --------------------------- | ---------- | ------------------ | ----- | ---------------------------------------------------------------- |
| `vocal-scale-clean.wav`     | voice      | `vocal-scale:five` | 72    | The five-note major scale up and down on "la", cleanly in tune.   |
| `vocal-scale-flat.wav`      | voice      | `vocal-scale:five` | 72    | The same scale, deliberately about 60–80¢ flat or a little late.  |
| `vocal-hold-short.wav`      | voice      | `vocal-hold:long`  | 60    | The first two long notes, cutting one off early (about 8 s total). |
| `guitar-lesson-clean.wav`   | guitar     | `two-notes`        | 60    | A and C alternating cleanly, one pluck every two beats.           |
| `guitar-lesson-sloppy.wav`  | guitar     | `two-notes`        | 60    | The same lesson with a deliberate wrong fret and a late or missed pluck. |

The sloppy clips are meant to be judged and scored low, not to be unscorable: keep them clear enough that the
microphone hears every pluck or note. An unclear take is reported as not scored, which is honest but not a useful
regression baseline.

## Manifest

`manifest.json` has `{ "version": 1, "clips": [ ... ] }`. Each clip has:

- `id` — a unique short name, also the test's name.
- `file` — the WAV's file name in this folder. No paths.
- `instrument` — `voice` or `guitar`.
- `lesson` — the Vocal Foundations lesson id or the Guitar Foundations lesson id.
- `status` — `"pending-recording"` or `"recorded"`. Only `recorded` clips with an existing WAV run.
- `bpm` — the tempo you recorded at. The grader needs the real tempo, not the lesson's goal tempo.
- `playAt` — seconds from the start of the WAV to the exercise's first beat. Use `0` if the first note starts the
  file.
- `offset` — optional, seconds the whole performance sits late (positive) or early (negative). Leave `0`; the grader
  estimates its own median offset.
- `duration` — optional, seconds of the performance to read. Defaults to the exercise's written length. Use it to
  stop before trailing room noise or to grade only the part you recorded.
- `range` — voice only, `{ "lowMidi": 45, "highMidi": 65 }`. The course is centred on
  `round((lowMidi + highMidi) / 2)` and moved to fit inside the range, exactly as the app does for a singer.
- `toleranceCents` — voice only, `20`, `35` (standard) or `50`.
- `expected` — optional inclusive bounds. Omitted keys are not checked. Keys: `trusted`, `reason`,
  `minScore`/`maxScore`, `minTiming`/`maxTiming`, `minPitch`/`maxPitch`, `minHold`/`maxHold`,
  `minCents`/`maxCents`. Scores and holds are `0–1`; cents are signed (negative is flat).

The values in `manifest.json` now are starting guesses. After the first real run, tighten them to the numbers that
take actually produced, with a little room (an observed `0.87` might become `minScore: 0.8`), but never so loose that
a clean take could fail or a sloppy one could pass.

## Human step (Robert)

1. Record the clips above and convert them to mono PCM16 WAV.
2. Put the WAV files in this folder.
3. Fill in your real `bpm`, `playAt`, `range` and `duration`, and flip each entry's `status` to `"recorded"`.
4. Run `npx vitest run tests/real-takes-regression.test.ts`. The test prints one summary line per recorded clip:
   trusted, score, timing, pitch, hold and cents error.
5. Set the `expected` bounds around those observed values, then run the test and `npm run verify` again.
6. Commit the WAV files with the manifest. They are small and deliberately part of the test suite.

A clip whose WAV is missing, or whose status is still `pending-recording`, is skipped cleanly. If a recorded clip
fails a bound, do not loosen the bound just to pass: decide whether the recording or the grader is wrong, and record
again if needed.
