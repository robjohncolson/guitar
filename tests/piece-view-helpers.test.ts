import { expect, it } from 'vitest';
import { chordBox, handColour, laneResized, setLaneHeight } from '../src/piece/view';
import { countInPhaseText, voiceSpan, voiceSyllables, voiceY } from '../src/piece/voice-lane';
import { DARK_THEME } from '../src/piece/theme';
import type { Exercise } from '../src/piece/exercise';

it('draws a chord box with the nut, open strings and finger numbers', () => {
  const html = chordBox({ name: 'E', frets: '022100', fingers: '023100' });
  expect(html.startsWith('<figure class="chord-box">')).toBe(true);
  expect(html).toContain('aria-label="E: 022100"');
  expect(html.match(/<line/g)).toHaveLength(12);
  expect(html).toContain('stroke-width="4"');
  expect(html.match(/<circle/g)).toHaveLength(6);
  expect(html).toContain('<figcaption>E</figcaption>');
});

it('marks muted strings and moves the nut down for a higher position', () => {
  const muted = chordBox({ name: 'A', frets: 'x02220', fingers: 'x01230' });
  expect(muted).toContain('aria-label="A: x02220"');
  expect(muted).toContain(`fill="${DARK_THEME.muted}">×</text>`);
  const high = chordBox({ name: 'C', frets: 'x35553', fingers: 'x12341' });
  expect(high).toContain(`<text x="100" y="39" font-size="12" fill="${DARK_THEME.muted}">3</text>`);
  expect(high).not.toContain('stroke-width="4"');
});

it('names the capo in the chord caption', () => {
  expect(chordBox({ name: 'G', frets: '320003', fingers: '210003' }, 2)).toContain(
    '<figcaption>G · capo 2</figcaption>',
  );
});

const exercise = (): Exercise => ({
  id: 'hands',
  title: 'Hands',
  instrument: 'piano',
  beatsPerBar: 4,
  beats: 4,
  keySig: 0,
  events: [
    {
      beat: 0,
      grade: 'pitch',
      notes: [
        { midi: 60, hand: 'L', dur: 1 },
        { midi: 64, hand: 'R', dur: 1 },
      ],
    },
  ],
  bars: [{ beat: 0, number: 1 }],
  chords: [],
});

it('colours a pitch by its hand and treats an unknown pitch as the right hand', () => {
  const ex = exercise();
  expect(handColour(ex, 60)).toBe(DARK_THEME.accentPiano);
  expect(handColour(ex, 64)).toBe(DARK_THEME.clean);
  expect(handColour(ex, 72)).toBe(DARK_THEME.clean);
});

it('reports a lane resize once, and only when the height changes', () => {
  setLaneHeight(120);
  expect(laneResized()).toBe(true);
  expect(laneResized()).toBe(false);
  setLaneHeight(120);
  expect(laneResized()).toBe(false);
  setLaneHeight(90);
  expect(laneResized()).toBe(true);
  expect(laneResized()).toBe(false);
});

const voiceExercise = (midis: number[]): Exercise => ({
  id: 'voice',
  title: 'Voice',
  instrument: 'voice',
  beatsPerBar: 4,
  beats: 4,
  keySig: 0,
  events: midis.map((midi, i) => ({ beat: i, grade: 'pitch' as const, notes: [{ midi, hand: 'R' as const, dur: 1 }] })),
  bars: [{ beat: 0, number: 1 }],
  chords: [],
});

it('maps the vocal lane from a pitch span padded by three semitones', () => {
  const ex = voiceExercise([60, 72]),
    span = voiceSpan(ex);
  expect(span).toEqual({ low: 57, high: 75 });
  // The span's low end sits on the lane's bottom line and its high end on the top line.
  expect(voiceY(57, span, 20, 220)).toBeCloseTo(220, 6);
  expect(voiceY(75, span, 20, 220)).toBeCloseTo(20, 6);
  expect(voiceY(66, span, 20, 220)).toBeCloseTo(120, 6);
  // Higher pitches are drawn higher up the lane.
  expect(voiceY(72, span, 20, 220)).toBeLessThan(voiceY(60, span, 20, 220));
  // A transposed exercise carries a matching span.
  expect(voiceSpan(voiceExercise([48, 53]))).toEqual({ low: 45, high: 56 });
});

it('keeps a vocal lane with no notes usable and puts a single pitch in its middle', () => {
  const empty = voiceExercise([]),
    emptySpan = voiceSpan(empty);
  expect(emptySpan).toEqual({ low: 57, high: 63 });
  expect(voiceY(60, emptySpan, 10, 210)).toBeCloseTo(110, 6);
  const one = voiceExercise([64]),
    oneSpan = voiceSpan(one);
  expect(oneSpan).toEqual({ low: 61, high: 67 });
  expect(voiceY(64, oneSpan, 0, 60)).toBeCloseTo(30, 6);
});

it('asks a singer to breathe on the final count-in beat only', () => {
  // 4/4 counts down 4, 3, 2 and then asks for the breath on the last beat.
  expect(countInPhaseText(4, 3.2, 'voice')).toEqual({ text: 'Count in · 4', breathe: false });
  expect(countInPhaseText(4, 2.5, 'voice')).toEqual({ text: 'Count in · 3', breathe: false });
  expect(countInPhaseText(4, 1.2, 'voice')).toEqual({ text: 'Count in · 2', breathe: false });
  expect(countInPhaseText(4, 0.8, 'voice')).toEqual({ text: 'Breathe', breathe: true });
  expect(countInPhaseText(4, 1, 'voice')).toEqual({ text: 'Breathe', breathe: true });
  // In 3/4 the breath lands on the third count, not a fixed beat four.
  expect(countInPhaseText(3, 0.5, 'voice')).toEqual({ text: 'Breathe', breathe: true });
  expect(countInPhaseText(3, 1.5, 'voice')).toEqual({ text: 'Count in · 2', breathe: false });
  // Before the count-in starts there is no beat to breathe on.
  expect(countInPhaseText(4, 0, 'voice')).toEqual({ text: 'Count in · 1', breathe: false });
});

it('leaves piano and guitar count-ins exactly as they were', () => {
  for (const instrument of ['piano', 'guitar'] as const)
    for (const [beatsPerBar, beatLeft, text] of [
      [4, 3.9, 'Count in · 4'],
      [4, 2.1, 'Count in · 3'],
      [4, 1.1, 'Count in · 2'],
      [4, 0.9, 'Count in · 1'],
      [3, 0.9, 'Count in · 1'],
    ] as const)
      expect(countInPhaseText(beatsPerBar, beatLeft, instrument)).toEqual({ text, breathe: false });
});

it('writes one syllable under every vocal bar in each mode', () => {
  const ex = voiceExercise([60, 62, 64]);
  expect(voiceSyllables(ex, 'la')).toEqual(['la', 'la', 'la']);
  expect(voiceSyllables(ex, 'solfege')).toEqual(['do', 're', 'mi']);
  expect(voiceSyllables(ex, 'notes')).toEqual(['C4', 'D4', 'E4']);
  // A piece with no `W:` words has nothing of its own to sing, so it falls back to the neutral syllable.
  expect(voiceSyllables(ex, 'lyrics')).toEqual(['la', 'la', 'la']);
  // An event with no note carries no label.
  const gap: typeof ex = { ...ex, events: [{ beat: 0, grade: 'pitch', notes: [] }] };
  expect(voiceSyllables(gap, 'la')).toEqual([undefined]);
});
