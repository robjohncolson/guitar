import { expect, it } from 'vitest';
import praiseGodOld100th from '../src/piece/packs/praise-god-old-100th.piece.txt?raw';
import {
  choralParts,
  isChoral,
  OCTAVE_SHIFTS,
  octaveShiftFor,
  partMelody,
  partRange,
  shiftPart,
  suggestStartingPart,
} from '../src/piece/choral';
import { compile } from '../src/piece/notation';
import { melodyFromScore } from '../src/piece/singing';
import { VOICE_PRESETS } from '../src/piece/voice-range';

const choral = () =>
  `title: Test chorale
composer: Test
source: test
licence: Public domain
redistributable: yes
verified: sources
pitch-mode: sounding
kind: choral
key: 1#
time: 4/4
voices: sop@1:R alt@1:L ten@2:R bas@2:L
== 1
sop: g4:4 a4:4 b4:4 c5:4
alt: d4:4 e4:4 f#4:4 g4:4
ten: g3:4 a3:4 b3:4 c4:4
bas: g2:4 a2:4 b2:4 c3:4
`;

it('reads kind: choral and extracts one monophonic line per named voice', () => {
  const { score, diagnostics } = compile(choral());
  expect(diagnostics).toEqual([]);
  expect(score!.meta.kind).toBe('choral');
  expect(isChoral(score!)).toBe(true);

  const parts = choralParts(score!);
  expect(parts.map((part) => part.voice)).toEqual(['sop', 'alt', 'ten', 'bas']);
  expect(parts.map((part) => [part.lowMidi, part.highMidi])).toEqual([
    [67, 72],
    [62, 67],
    [55, 60],
    [43, 48],
  ]);
  expect(parts[3].notes.map((note) => note.midi)).toEqual([43, 45, 47, 48]);
  expect(parts[3].notes.map((note) => [note.beat, note.dur])).toEqual([
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ]);

  // The ordinary melody is still the top right-hand note; a choral part is its own line, not that line.
  const melody = melodyFromScore(score!, [0]).map((note) => note.midi);
  expect(melody).toEqual([67, 69, 71, 72]);
  expect(parts[3].notes.map((note) => note.midi)).not.toEqual(melody);
  expect(parts[2].notes.map((note) => note.midi)).not.toEqual(melody);
});

it('never carries lyrics into a choral part, even when the score has a W: line', () => {
  const text = choral().replace('bas: g2:4 a2:4 b2:4 c3:4\n', 'bas: g2:4 a2:4 b2:4 c3:4\nW: la la la la\n');
  const { score } = compile(text);
  expect(score!.notes.some((note) => note.lyric !== undefined)).toBe(true);
  expect(
    choralParts(score!)
      .flatMap((part) => part.notes)
      .every((note) => note.lyric === undefined),
  ).toBe(true);
});

it('takes one note per onset for a voice and skips declared voices with no notes', () => {
  const text = `title: t
pitch-mode: sounding
key: 0
time: 4/4
voices: mel@1:R empty@2:L
== 1
mel: <g4 b4>:4 c5:4 d5:4 e5:4
`;
  const { score, diagnostics } = compile(text);
  expect(diagnostics).toEqual([]);
  expect(partMelody(score!, 'mel').map((note) => note.midi)).toEqual([71, 72, 74, 76]);
  expect(choralParts(score!).map((part) => part.voice)).toEqual(['mel']);
});

it('moves a part by whole octaves without touching its rhythm', () => {
  const score = compile(choral()).score!,
    bass = choralParts(score)[3],
    rhythm = (part: typeof bass) => part.notes.map((note) => [note.bar, note.tick, note.beat, note.dur]);
  expect(OCTAVE_SHIFTS).toEqual([-12, 0, 12]);
  expect(shiftPart(bass, 0)).toBe(bass);

  const down = shiftPart(bass, -12),
    up = shiftPart(bass, 12);
  expect(down.notes.map((note) => note.midi)).toEqual([31, 33, 35, 36]);
  expect([down.lowMidi, down.highMidi]).toEqual([31, 36]);
  expect(up.notes.map((note) => note.midi)).toEqual([55, 57, 59, 60]);
  expect([up.lowMidi, up.highMidi]).toEqual([55, 60]);
  expect(rhythm(down)).toEqual(rhythm(bass));
  expect(rhythm(up)).toEqual(rhythm(bass));
});

it('suggests the lowest part that fits the learner range, moving it by an octave when needed', () => {
  const parts = choralParts(compile(choral()).score!);
  // E2–E4: the bass part already fits as written.
  expect(suggestStartingPart(parts, VOICE_PRESETS.bass!)).toEqual({
    voice: 'bas',
    octaveShift: 0,
    lowMidi: 43,
    highMidi: 48,
  });
  // A2–F4 and F3–D5: the bass part fits an octave up.
  expect(suggestStartingPart(parts, VOICE_PRESETS.baritone!)).toEqual({
    voice: 'bas',
    octaveShift: 12,
    lowMidi: 55,
    highMidi: 60,
  });
  expect(suggestStartingPart(parts, VOICE_PRESETS.alto!)).toEqual({
    voice: 'bas',
    octaveShift: 12,
    lowMidi: 55,
    highMidi: 60,
  });
  // C4–A5: the bass cannot reach it even an octave up, so the tenor moves up and is the lowest part that fits.
  expect(suggestStartingPart(parts, VOICE_PRESETS.soprano!)).toEqual({
    voice: 'ten',
    octaveShift: 12,
    lowMidi: 67,
    highMidi: 72,
  });
  // No part fits a range narrower than every part's own span.
  expect(suggestStartingPart(parts, { lowMidi: 60, highMidi: 61 })).toBeUndefined();
  expect(suggestStartingPart([], VOICE_PRESETS.bass!)).toBeUndefined();
});

it('suggests the lowest fitting Old 100th part and walks upward as the range rises', () => {
  const parts = choralParts(compile(praiseGodOld100th).score!);
  expect(suggestStartingPart(parts, VOICE_PRESETS.bass!)).toEqual({
    voice: 'bas',
    octaveShift: 0,
    lowMidi: 43,
    highMidi: 55,
  });
  // A2–F4: the bass is out of reach, so the tenor is the lowest part that fits as written.
  expect(suggestStartingPart(parts, VOICE_PRESETS.baritone!)).toEqual({
    voice: 'ten',
    octaveShift: 0,
    lowMidi: 54,
    highMidi: 64,
  });
  // C4–A5: the tenor moves up an octave.
  expect(suggestStartingPart(parts, VOICE_PRESETS.soprano!)).toEqual({
    voice: 'ten',
    octaveShift: 12,
    lowMidi: 66,
    highMidi: 76,
  });
});

it('reports a part shift only when it is a whole octave', () => {
  const parts = choralParts(compile(choral()).score!),
    tenor = parts[2],
    bass = parts[3];
  expect(octaveShiftFor(tenor, VOICE_PRESETS.soprano!)).toBe(12);
  expect(octaveShiftFor(bass, VOICE_PRESETS.soprano!)).toBeUndefined();
  expect(octaveShiftFor(tenor, { lowMidi: 55, highMidi: 60 })).toBe(0);
  expect(partRange([])).toBeUndefined();
});

it('leaves ordinary pieces alone and only warns about an unknown kind', () => {
  const plain = compile(choral().replace('kind: choral\n', ''));
  expect(plain.diagnostics).toEqual([]);
  expect(plain.score!.meta.kind).toBeUndefined();
  expect(isChoral(plain.score!)).toBe(false);

  const hymn = compile(choral().replace('kind: choral', 'kind: hymn'));
  expect(hymn.score!.meta.kind).toBeUndefined();
  expect(hymn.diagnostics).toEqual([
    { line: 8, level: 'warn', message: 'Kind "hymn" is not understood; only kind: choral is.' },
  ]);
});

it('never reports a fit for a part wider than the range, even when centring it would mean no shift', () => {
  const wide = { notes: [40, 80].map((midi, i) => ({ bar: 0, tick: i * 480, beat: i, dur: 1, midi })) };
  expect(octaveShiftFor(wide, { lowMidi: 50, highMidi: 70 })).toBeUndefined();
});
