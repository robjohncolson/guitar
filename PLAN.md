# Reviewer notes (Dev, 2026-11-28) — read these first; they override the plan where they differ

The plan's author could not read file contents. Before editing any file in a step, open it and use the real exported names and signatures. Do not invent APIs.

## Decisions taken
- D1 = A. Conversion happens at build/author time. Committed `.piece.txt` files are the source of truth, and they are cross-checked against the source MIDI in tests. There is no runtime importer.
- D2 = A. Add an additive/formant "ooh/aah" choir timbre to PieceVoice (`src/piece/voice.ts`). Leave the existing piano and guitar waves byte-for-byte unchanged. Add no audio files.
- D3 = B. Autotuned or pitch-corrected recordings are deferred. Raw takes are never played back as the choir.
- D4 = A. Choral completions live in `piece.trainer.v1` v3 plus optional defaults in `piece.input.v1`. Bump to v4 only if it is truly needed. A bump must write `.backup.v3` first, go through `src/storage/migrate.ts`, and come with a migrate test. It must never overwrite an unreadable save.
- D5 = A. The `voices:` header with `name@staff:hand` already exists, and every `ScoreNote` already carries `.voice`. Add an optional `kind: choral` header in `src/piece/notation.ts`; today unknown headers only produce a warning. `src/piece/choral.ts` extracts one monophonic line per named voice. `melodyFromScore` and the existing piano/guitar packs must not change behaviour.
- D6 = A. Choir is its own section under Singing: rounds, then Old 100th, then the hymns, then BWV 269.

## Guardrails (firm)
- AGENTS.md applies: no streaks, notifications, daily chains, or loss/deficit framing. Copy states gains only, e.g. "2 of 4 parts sung".
- Microphone listening thresholds are frozen. Do not touch `src/piece/listen.ts` thresholds, `src/trainer/grader.ts`, LENIENCY, or the guitar/piano timing windows.
- Grading uses the existing CREPE path (`voice-grade.ts`). YIN (`src/audio/ear.ts`) is only a labelled fallback and never grades. If CREPE is unavailable, or the take is silent or interrupted, refuse to score.
- Syllables are la, solfege, or note names only. Never show or store lyrics. Choral packs contain no `W:`/`w:` lines and no `lyric` fields.
- No new runtime dependencies and no runtime network calls. `package.json` and `package-lock.json` stay untouched.
- Use the existing black-and-pastel theme tokens (Singing lavender accent). Don't hard-code new colours that fail light/dark contrast.
- Show no live per-note grades. Never auto-start the mic on a piece or part switch; singing starts only from an explicit tap.

## Sources and conversion (steps 2, 6–9)
- Verified source files and `manifest.json` (URLs, licences, measured ranges) are in `C:\Users\rober\scratch\choral-sources\`, in the folders `wikimedia\`, `open-hymnal\` and `mutopia\`. Use these files and do not fetch anything else. Never use music21 corpus, KernScores, CPDL, or the 1931 ELHB settings.
- Transcribe from the source MIDI (Open Hymnal tracks are ordered S, A, T, B) and use ABC or LilyPond only to confirm spelling and bar lines. Never write notes from memory. Convert one verse, or one or two cycles of a canon.
- Copy each source MIDI used into `tests/fixtures/choral/` and add it to `tests/fixtures/NOTICE.md`. `tests/piece-choral-packs.test.ts` must cross-check every part (pitch plus onset, within the trimmed span) against its MIDI track with `readMidi` from `src/piece/midi.ts`, the same way `tests/piece-notation.test.ts` does for Gymnopédie.
- Every pack has these headers: `title`, `composer`, `source` (with URL), `licence`, `redistributable: yes`, `verified: sources`, `pitch-mode: sounding`, and `kind: choral`. Each one has an entry in `src/piece/packs/CHORAL-LICENSE.md`.
- Every part must be monophonic: no chords and no overlapping notes inside a voice.

## Process for each step
- Implement only the requested step. Do not `git commit` or `git push`; the reviewer commits. Run `npx vitest run --maxWorkers=2` and `npx prettier --check .` before stopping.

---

> Visibility note: Only the repository file listing at commit 985bee6e7d8c2cc3488a328748fc3d2f9d39b326 and the specifications in choral-gemini-prompt.md are visible here—the raw contents of the files inside the zip cannot be read directly. All file paths below are verified against the 985bee6 tree, and each step instructs the implementer to inspect exact signatures in those files before editing.
>

PLAN.md — Clean Take Choral Range-Test Mode

1. Mode Summary & Code Reuse

Choir (Choral Range-Test Mode) is a Singing mode (not a fourth instrument) that lets a learner sing real public-domain / CC0 multi-part choral arrangements—starting on the lowest part that fits their voice and working upward part by part. Completed parts lock in and play back as a clean synthetic choir; parts the learner has not yet completed or cannot reach play back on the existing guitar synth so the full harmony is always audible. Progress is framed strictly as a gain (e.g., "3 of 4 parts sung" and the vocal range gained), with no streaks, notifications, or loss framing.

Existing modules reused (verified at 985bee6):

- Singing & Vocal Grading: src/piece/voice-grade.ts (extractVocalContour, gradeVoice, VOICE_READING) and src/piece/audio.ts (CREPE pitch tracking; src/audio/ear.ts YIN fallback remains non-grading).
- Voice Range & Transposition: src/piece/voice-range.ts (range presets, custom range, transposeSemitones, transposeExercise, isSteadyVoice).
- Syllables: src/piece/syllables.ts (la, solfege, notes; lyrics are omitted and never displayed in choral mode).
- Notation & Packs: src/piece/notation.ts, src/piece/pack.ts, src/piece/score.ts, and src/piece/midi.ts (test-only MIDI cross-check, matching src/piece/packs/gymnopedie-1.piece.txt and PIECES.md).
- Playback & Synth: src/piece/voice.ts (PieceVoice—existing plucked-guitar periodic wave for unreachable parts, plus metronome/count-in) and src/piece/sampler.ts (PianoSampler—quiet practice guide).
- Theme & UI: src/piece/theme.ts, src/styles.css, src/piece/stage.ts, and src/piece/main.ts (black/charcoal default, optional Light/System, singing lavender accent).
- Storage: src/piece/progress.ts (piece.trainer.v1 v3, piece.input.v1), src/storage/migrate.ts, and src/storage/backup.ts.

Frozen / Do-Not-Touch Guardrails:

- Do not alter microphone listening thresholds in src/piece/listen.ts, src/trainer/grader.ts, LENIENCY, or guitar/piano timing windows.
- Do not add runtime network calls, cloud audio, paid APIs, or new runtime npm dependencies (package.json / package-lock.json stay untouched unless a dev-only script truly requires it).
- Work on a feature branch in a worktree; run npm run verify after every step.

2. Decisions

IDDecisionOptionsRecommendationOne-Line ReasonD1Import / conversion timing(A) Build-time converter → committed .piece.txt verified against source MIDI; (B) Runtime MusicXML/MIDI importer in browserA — Build-timeKeeps the bundle slim, enforces license/range review before shipping, matches PIECES.md, and avoids new runtime dependencies.D2Choir synth(A) Extend PieceVoice with in-browser additive/formant "ooh/aah" timbre; (B) Bundle a free soundfont; (C) Reuse sampled pianoA — Extend PieceVoiceZero new audio assets or bundle bloat, keeps piano as the quiet guide, and uses existing guitar timbre for unreachable parts.D3Autotuned recordings(A) Include in MVP; (B) Defer to a later optional on-device stepB — DeferSynthetic choir of satisfactory notes delivers the clean game-y payoff without pitch-correction DSP risk or raw-take playback complexity.D4Progress schema(A) Store choral parts as ordinary units in piece.trainer.v1 v3 + safe optional defaults in piece.input.v1; (B) Bump piece.trainer.v1 to v4 with .backup.v3A first; B only if requiredAvoids unnecessary migration churn while preserving strict src/storage/migrate.ts safety if a dedicated persisted choral record is needed.D5SATB in .piece.txt(A) Declare explicit named voices (e.g. sop@1:R alt@1:L ten@2:R bas@2:L) + optional kind: choral header and dedicated choral extractor; (B) Reuse melodyFromScoreA — Explicit voices + choral extractormelodyFromScore collapses a score to the top right-hand note, which would destroy inner and lower vocal parts.D6Curriculum shape(A) Dedicated "Choir" / "Your range" section under Singing (rounds first, then Old 100th, then hymns/chorales); (B) Mix into Vocal FoundationsA — Dedicated Singing sectionKeeps Vocal Foundations and melody singing intact while giving choral range testing a clear upward progression without auto-starting the mic.

3. Starter Set, Licenses & Attribution

Every bundled .piece.txt must include licence, source, and redistributable: yes headers (following PIECES.md and src/piece/packs/gymnopedie-1.piece.txt), omit all W: / w: lyrics, and be documented in a committed central attribution file (src/piece/packs/CHORAL-LICENSE.md). Fetch Open Hymnal files over HTTPS only.

Rounds / Canons (Build First)

1. Frère Jacques — Traditional French round, 4 equal parts (each G3–A4, C major, 4/4).
   MIDI: [https://upload.wikimedia.org/wikipedia/commons/d/dd/Fr%C3%A8re_Jacques.mid](https://upload.wikimedia.org/wikipedia/commons/d/dd/Fr%C3%A8re_Jacques.mid)
   Page: [https://commons.wikimedia.org/wiki/File:Fr%C3%A8re_Jacques.mid](https://commons.wikimedia.org/wiki/File:Fr%C3%A8re_Jacques.mid)
   License: Public Domain (PD-old / PD-US); credit Hyacinth & Wikimedia Commons.
2. Dona nobis pacem — Traditional 3-voice canon (4 tracks in C3–D5, F major; recover 3 staggered entries, trim to 1–2 cycles; offer per-part octave shift).
   MIDI: [https://upload.wikimedia.org/wikipedia/commons/a/af/Dona_nobis_pacem_%28Kanon%29.mid](https://upload.wikimedia.org/wikipedia/commons/a/af/Dona_nobis_pacem_%28Kanon%29.mid)
   Page: [https://commons.wikimedia.org/wiki/File:Dona_nobis_pacem_(Kanon).mid](https://commons.wikimedia.org/wiki/File:Dona_nobis_pacem_(Kanon).mid)
   License: CC0 1.0 (Rabanus Flavus, 2019).
3. Viva, viva la musica — Michael Praetorius (1571–1621), 3 equal parts (each C4–D5, G major).
   MIDI: [https://upload.wikimedia.org/wikipedia/commons/c/ca/Viva%2C_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid](https://upload.wikimedia.org/wikipedia/commons/c/ca/Viva%2C_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid)
   Page: [https://commons.wikimedia.org/wiki/File:Viva,_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid](https://commons.wikimedia.org/wiki/File:Viva,_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid)
   License: Public Domain (PD-old / PD-US); credit Hyacinth & Wikimedia Commons.
4. All Praise to Thee, My God, This Night (Tallis' Canon) — Thomas Tallis c. 1567, Episcopal A Hymnal 1916. SATB (S D4–D5, A G3–G4, T D3–D4, B G2–A3, G major, 4/4).
   ABC: [https://openhymnal.org/Abc/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.abc](https://openhymnal.org/Abc/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.abc)
   MIDI: [https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid](https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid)
   License: Public Domain (Open Hymnal 2008 Revision; [https://openhymnal.org/copying.html](https://openhymnal.org/copying.html)).

SATB Hymns & Chorales (One Verse / Stanza Each)

5. Praise God From Whom All Blessings Flow (Old 100th) — Genevan Psalter / Bourgeois c. 1551, Sternhold & Hopkins 1561 (~52 quarter-notes; S D4–D5, A B3–G4, T F#3–E4, B G2–G3, G major).
   ABC: [https://openhymnal.org/Abc/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.abc](https://openhymnal.org/Abc/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.abc)
   MIDI: [https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid](https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid)
   License: Public Domain (Open Hymnal 2006 Revision).
6. Amazing Grace — New Britain, Carrell & Clayton 1831, Excell 1900 (verse 1 only; S D4–D5, A B3–G4, T D3–D4, B G2–G3, G major, 3/4).
   ABC: [https://openhymnal.org/Abc/Amazing_Grace-New_Britain.abc](https://openhymnal.org/Abc/Amazing_Grace-New_Britain.abc)
   MIDI: [https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid](https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid)
   License: Public Domain (Open Hymnal 2006 Revision).
7. Holy, Holy, Holy — Nicaea, Dykes 1861, Hymns Ancient and Modern 1869 (one verse; S D4–D5, A A3–F#4, T D3–D4, B F#2–G3, D major, 4/4).
   ABC: [https://openhymnal.org/Abc/Holy_Holy_Holy-Nicaea.abc](https://openhymnal.org/Abc/Holy_Holy_Holy-Nicaea.abc)
   MIDI: [https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid](https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid)
   License: Public Domain (Open Hymnal 2005 Revision).
8. O Sacred Head, Now Wounded — Hassler 1601 / J. S. Bach 1729 (one stanza only; S D4–D5, A A3–G4, T F3–E4, B E2–A3).
   ABC: [https://openhymnal.org/Abc/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.abc](https://openhymnal.org/Abc/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.abc)
   MIDI: [https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid](https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid)
   License: Public Domain (Open Hymnal 2007 Revision, after Episcopal Hymnal 1916 #158).
9. Aus meines Herzens Grunde (Chorale 1), BWV 269 — J. S. Bach, Mutopia typeset by Laurent Ducos (Mutopia-2013/03/22-378; split into 4 monophonic vocal parts from LilyPond/MIDI; approx. S D4–D5, A B3–A4, T/B F#2–E4, G major, 3/4).
   Page: [https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=378](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=378)
   MIDI: [https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.mid](https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.mid)
   LilyPond: [https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.ly](https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.ly)
   License: Public Domain (typesetter dedicated edition to PD).
10. Be Thou My Vision — Traditional Irish Slane, setting Mark Hamilton Dewey 2007 (one verse; S Bb3–Eb5, A G#3–C5, T Eb3–Eb4, B G2–C4, Eb major, 3/4).
    ABC: [https://openhymnal.org/Abc/Be_Thou_My_Vision-Slane.abc](https://openhymnal.org/Abc/Be_Thou_My_Vision-Slane.abc)
    MIDI: [https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid](https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid)
    License: Public Domain (explicit 2007 PD dedication by Dewey; Open Hymnal 2008 Revision; credit Dewey).

Usable Alternates (Not in First Packs)

- All People That on Earth Do Dwell (PD): [https://openhymnal.org/Abc/All_People_That_On_Earth_Do_Dwell-Old_100th.abc](https://openhymnal.org/Abc/All_People_That_On_Earth_Do_Dwell-Old_100th.abc)
- Come Thou Fount (PD): [https://openhymnal.org/Abc/Come_Thou_Fount-Nettleton.abc](https://openhymnal.org/Abc/Come_Thou_Fount-Nettleton.abc)
- A Mighty Fortress isorhythmic setting only (PD): [https://openhymnal.org/Abc/A_Mighty_Fortress_Is_Our_God-Ein_Feste_Burg_Isorhythmic.abc](https://openhymnal.org/Abc/A_Mighty_Fortress_Is_Our_God-Ein_Feste_Burg_Isorhythmic.abc) (do not use the 1931 rhythmic setting or Now Thank We All Our God from that hymnal).
- Ich dank dir, lieber Herre, BWV 347 (PD, Mutopia 379): [https://www.mutopiaproject.org/ftp/BachJS/BWV347/bwv347/bwv347.mid](https://www.mutopiaproject.org/ftp/BachJS/BWV347/bwv347/bwv347.mid) and .ly.
- Row, Row, Row Your Boat (CC BY-SA 3.0 / GFDL, 2 parts): [https://upload.wikimedia.org/wikipedia/commons/9/9d/Row_Your_Boat_round.mid](https://upload.wikimedia.org/wikipedia/commons/9/9d/Row_Your_Boat_round.mid)
- Christ lag in Todesbanden, BWV 277 (CC BY-SA 4.0): [https://www.mutopiaproject.org/ftp/BachJS/BWV277/Bach_ChristLag/Bach_ChristLag.mid](https://www.mutopiaproject.org/ftp/BachJS/BWV277/Bach_ChristLag/Bach_ChristLag.mid)

Do Not Bundle

- music21 corpus Bach chorales (Margaret Greentree MusicXML — used by permission, not BSD-3-Clause).
- craigsapp/bach-370-chorales / KernScores (CC BY-NC-SA 4.0).
- CPDL License editions (copyleft-ish; not in this starter set).

4. Implementation Steps

Each step is sized for a single opencode run --auto -m deepseek/deepseek-flash "Read PLAN.md, implement step N only, run the tests, stop" pass and must leave npm run verify green. Steps 1–5 deliver the complete vertical slice (format + one round + grading + choir/guitar playback + UI); Steps 6–10 widen to the full starter set and polish.

Step 1 — Choral multi-part notation & part-extraction helpers

- Goal: Support explicit vocal parts in .piece.txt (e.g., kind: choral and named voices like p1..p4 or sop/alt/ten/bas) without breaking existing piano/guitar packs. Add a pure choral module that extracts one monophonic MelodyNote[] per named part, computes each part's pitch range, applies a per-part octave shift (reusing src/piece/voice-range.ts helpers), and suggests the lowest fitting starting part for the learner's vocal range.
- Files to inspect & edit/add:
  - Inspect src/piece/notation.ts, src/piece/score.ts, src/piece/singing.ts, src/piece/voice-range.ts.
  - Edit src/piece/notation.ts (minimal optional kind: choral header support if not already accepted).
  - Add src/piece/choral.ts.
  - Add tests/piece-choral.test.ts.
- Done when: Compiling a multi-part choral .piece.txt yields distinct monophonic part melodies (never collapsing to top right-hand note), per-part octave shifts (-12, 0, +12) preserve rhythm and update pitch range cleanly, and suggestStartingPart picks the lowest part that fits the learner's range (with optional octave shift).
- Test: tests/piece-choral.test.ts (unit tests for part extraction, octave shifting, lowest-fitting-part suggestion, and non-regression of melodyFromScore).

Step 2 — Attribution file & first round pack (Frère Jacques)

- Goal: Establish the bundled choral pack pipeline with the first round (Frère Jacques, 4 equal staggered parts, G3–A4, C major, 4/4) and the central attribution file.
- Files to inspect & edit/add:
  - Inspect PIECES.md, src/piece/packs/gymnopedie-1.piece.txt, src/piece/midi.ts, tests/piece-notation.test.ts.
  - Add src/piece/packs/CHORAL-LICENSE.md (with source URL, license, and attribution for Frère Jacques and template for the starter set).
  - Add src/piece/packs/frere-jacques.piece.txt (licence, source, redistributable: yes, kind: choral, 4 named parts, no W: lyrics).
  - Add tests/piece-choral-packs.test.ts.
- Done when: frere-jacques.piece.txt compiles cleanly with 4 monophonic parts, has required license/source headers, contains zero lyrics, and its notes/entries are verified in tests.
- Test: tests/piece-choral-packs.test.ts validating headers, absence of lyrics, part count, and pitch ranges.

Step 3 — Choir synth timbre & mixed-stack playback

- Goal: Add an in-browser additive/formant "ooh/aah" choir timbre to PieceVoice (no new audio files) and a choral stack scheduler that plays completed parts on the choir timbre (at each part's saved octave shift) and incomplete/unreachable parts on the existing guitar timbre, aligned to the same click/count-in grid.
- Files to inspect & edit/add:
  - Inspect src/piece/voice.ts, src/piece/sampler.ts, src/piece/clock.ts, tests/piece-voice.test.ts.
  - Edit src/piece/voice.ts (add choir periodic wave / formant voice method alongside existing piano and guitar waves).
  - Add src/piece/choral-playback.ts (maps each part to choir vs guitar timbre + per-part octave shift and schedules on the shared beat grid).
  - Update tests/piece-voice.test.ts and add tests/piece-choral-playback.test.ts.
- Done when: PieceVoice renders the new choir timbre cleanly without touching existing piano/guitar waves, and choral-playback.ts schedules mixed choir + guitar parts with exact beat alignment and octave shifts.
- Test: tests/piece-voice.test.ts and tests/piece-choral-playback.test.ts.

Step 4 — Choral progress persistence

- Goal: Persist per-piece, per-part completion, per-part octave shift, and derived vocal range gained in localStorage. Prefer storing choral part completions as ordinary unit records in piece.trainer.v1 v3 (plus safe optional defaults in piece.input.v1); only bump to v4 with .backup.v3 via src/storage/migrate.ts if a new persisted field is strictly required. Progress must never decrease except via explicit learner reset.
- Files to inspect & edit/add:
  - Inspect src/piece/progress.ts, src/storage/migrate.ts, src/storage/backup.ts, tests/piece-progress-persist.test.ts, tests/storage-migrate.test.ts.
  - Edit src/piece/progress.ts (and src/storage/migrate.ts only if bumping to v4).
  - Add src/piece/choral-progress.ts (pure helpers for recording a completed part, computing "X of Y parts sung", and deriving the lowest-to-highest completed pitch range).
  - Add tests/piece-choral-progress.test.ts (and update tests/storage-migrate.test.ts if v4 is used).
- Done when: Completing a part persists across reloads, never regresses on a weaker or interrupted take, survives JSON backup/restore, and never overwrites unreadable saves.
- Test: tests/piece-choral-progress.test.ts (plus tests/storage-migrate.test.ts if schema bumped).

Step 5 — Vertical slice UI: Choir mode under Singing (Frère Jacques)

- Goal: Wire the end-to-end choral range-test UI under the Singing instrument switcher (lavender accent, existing dark/light theme tokens). Learners can pick Frère Jacques, see the suggested lowest fitting part, adjust per-part octave shift, toggle la / solfege / notes (never lyrics), hear the stack (choir + guitar fallback), and sing a part graded by the existing CREPE gradeVoice / extractVocalContour pipeline.
- Files to inspect & edit/add:
  - Inspect src/piece/curriculum.ts, src/piece/main.ts, src/piece/view.ts, src/piece/stage.ts, src/piece/audio.ts, src/piece/styles.css, src/piece/theme.ts, tests/piece-honest-texts.test.ts.
  - Edit src/piece/curriculum.ts (register the Choir section with Frère Jacques).
  - Add src/piece/choral-view.ts (part list, octave shift control, "X of Y parts sung" gain readout, "Hear stack" / "Sing part" controls).
  - Edit src/piece/main.ts, src/piece/view.ts, src/piece/styles.css (wire Choir mode under Singing; never auto-start mic on piece/part switch; never show live per-note grades; refuse to score if CREPE is unavailable or take is silent/interrupted).
  - Add tests/piece-choral-ui.test.ts and update tests/piece-honest-texts.test.ts.
- Done when: A learner can complete a part of Frère Jacques in Singing → Choir, see "1 of 4 parts sung", hear the completed part on choir synth with the other 3 parts on guitar, and be offered the next part up.
- Test: tests/piece-choral-ui.test.ts and tests/piece-honest-texts.test.ts.

Step 6 — Add remaining rounds (Dona nobis pacem, Viva, viva la musica, Tallis' Canon)

- Goal: Complete the rounds/canons tier, bridging from equal-voice rounds to SATB (Tallis' Canon).
- Files to inspect & edit/add:
  - Add src/piece/packs/dona-nobis-pacem.piece.txt (3 staggered entries, 1–2 cycles, CC0 1.0).
  - Add src/piece/packs/viva-la-musica.piece.txt (3 equal parts, C4–D5, PD).
  - Add src/piece/packs/tallis-canon.piece.txt (SATB, 1 verse, no lyrics, PD).
  - Update src/piece/packs/CHORAL-LICENSE.md, src/piece/curriculum.ts, and tests/piece-choral-packs.test.ts.
- Done when: All four rounds compile, pass header/no-lyrics/range checks, and appear in order in the Choir curriculum.
- Test: tests/piece-choral-packs.test.ts.

Step 7 — Add first SATB chorale (Praise God From Whom All Blessings Flow — Old 100th)

- Goal: Validate the 4-part SATB hymn workflow with the shortest, cleanest chorale (~52 quarter-notes, one verse, G major).
- Files to inspect & edit/add:
  - Add src/piece/packs/praise-god-old-100th.piece.txt (SATB: sop, alt, ten, bas, one verse, no lyrics, PD).
  - Update src/piece/packs/CHORAL-LICENSE.md, src/piece/curriculum.ts, and tests/piece-choral-packs.test.ts.
- Done when: Old 100th compiles with 4 distinct monophonic SATB parts, suggests the lowest fitting voice part, and plays back completed choir parts + guitar fallback cleanly.
- Test: tests/piece-choral-packs.test.ts and tests/piece-choral.test.ts.

Step 8 — Add remaining Open Hymnal SATB hymns

- Goal: Bundle Amazing Grace (verse 1), Holy, Holy, Holy (1 verse), O Sacred Head, Now Wounded (1 stanza), and Be Thou My Vision (1 verse, crediting Mark Hamilton Dewey).
- Files to inspect & edit/add:
  - Add src/piece/packs/amazing-grace.piece.txt, src/piece/packs/holy-holy-holy.piece.txt, src/piece/packs/o-sacred-head.piece.txt, src/piece/packs/be-thou-my-vision.piece.txt.
  - Update src/piece/packs/CHORAL-LICENSE.md, src/piece/curriculum.ts, and tests/piece-choral-packs.test.ts.
- Done when: All four packs compile with 4 monophonic SATB parts, one verse/stanza each, zero lyrics, and verified pitch ranges/licenses.
- Test: tests/piece-choral-packs.test.ts.

Step 9 — Add Bach Chorale 1 (BWV 269 — Aus meines Herzens Grunde)

- Goal: Convert Mutopia BWV 269 (preferring the LilyPond source bwv_269.ly over the 2-staff MIDI) into 4 clean monophonic vocal parts (sop, alt, ten, bas), not two keyboard staves.
- Files to inspect & edit/add:
  - Add src/piece/packs/bwv-269.piece.txt (SATB, PD, crediting Laurent Ducos / Mutopia-2013/03/22-378).
  - Update src/piece/packs/CHORAL-LICENSE.md, src/piece/curriculum.ts, and tests/piece-choral-packs.test.ts.
- Done when: BWV 269 compiles into 4 monophonic vocal parts with no chords inside any single vocal line, verified headers, and zero lyrics.
- Test: tests/piece-choral-packs.test.ts (assert monophonic integrity on every part).

Step 10 — Range summary, upward progression & theme/offline verification

- Goal: Aggregate completed choral parts into a calm, factual "Your range" summary (e.g. lowest to highest completed note + total parts sung across pieces), polish the upward "next higher part" suggestion after completion, and verify Light/Dark theme contrast and offline PWA behavior.
- Files to inspect & edit/add:
  - Inspect tests/theme-contrast.test.ts, public/sw.js.
  - Edit src/piece/choral-progress.ts, src/piece/choral-view.ts, src/piece/styles.css.
  - Update tests/piece-choral-progress.test.ts, tests/piece-choral-ui.test.ts, and tests/piece-honest-texts.test.ts.
- Done when: Range summary updates monotonically as parts are completed, copy contains zero deficit/streak/loss framing, Light and Dark themes pass contrast checks, and npm run verify is completely green.
- Test: Full npm run verify suite including tests/theme-contrast.test.ts and tests/piece-honest-texts.test.ts.

5. Explicit Non-Goals (Out of Scope for This Run)

- Autotuned / pitch-corrected playback of raw recordings (deferred to a later optional on-device step).
- 6-part or larger choral arrangements (MVP is 3- and 4-part rounds and SATB).
- CPDL ingestion or bundling any music from the "Do not bundle" list (music21 corpus, craigsapp/KernScores, CPDL License editions).
- Runtime MusicXML / MIDI choral importer in the browser.
- Audio recording uploads, cloud storage, or any new network calls.
- Notifications, streaks, daily chains, or loss framing of any kind.
- Unnecessary storage schema bumps if piece.trainer.v1 v3 + piece.input.v1 defaults suffice.
