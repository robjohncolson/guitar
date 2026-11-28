import { expect, it } from 'vitest';
import { choralParts, type OctaveShift } from '../src/piece/choral';
import { choralStack, choralStackPlan, choralTimbre, playChoralStack } from '../src/piece/choral-playback';
import { compile } from '../src/piece/notation';

const round = () =>
  `title: Test round
composer: Test
source: test
licence: Public domain
redistributable: yes
verified: sources
pitch-mode: sounding
kind: choral
key: 0
time: 4/4
voices: p1@1:R p2@1:L
== 1
p1: c4:4 d4:4 e4:4 f4:4
p2: c3:4 d3:4 e3:4 f3:4
== 2
p1: g4:4 a4:4 b4:4 c5:4
p2: g3:4 a3:4 b3:4 c4:4
`;

const fixture = () => {
  const { score, diagnostics } = compile(round());
  expect(diagnostics).toEqual([]);
  return score!;
};

const close = (values: number[], expected: number[]) =>
  expect(values.map((value) => Number(value.toFixed(6)))).toEqual(expected);

it('chooses the choir only for a part sung and reachable, and the guitar otherwise', () => {
  expect(choralTimbre('p1')).toBe('guitar');
  expect(choralTimbre('p1', { sung: ['p1'] })).toBe('choir');
  expect(choralTimbre('p1', { sung: ['p1'], unreachable: ['p1'] })).toBe('guitar');
  expect(choralTimbre('p2', { sung: ['p1'] })).toBe('guitar');
});

it('moves a part by its saved octave shift without changing the shared beat grid', () => {
  const parts = choralParts(fixture()),
    stack = choralStack(parts, { sung: ['p2'], shifts: { p1: 12, p2: -12 } });
  expect(stack.map((part) => [part.voice, part.timbre, part.octaveShift])).toEqual([
    ['p1', 'guitar', 12],
    ['p2', 'choir', -12],
  ]);
  expect(stack[0].notes.map((note) => note.midi)).toEqual([72, 74, 76, 77, 79, 81, 83, 84]);
  expect(stack[1].notes.map((note) => note.midi)).toEqual([36, 38, 40, 41, 43, 45, 47, 48]);
  // Beats and lengths line up note for note with the parts as written.
  expect(stack.map((part) => part.notes.map((note) => [note.beat, note.dur]))).toEqual(
    parts.map((part) => part.notes.map((note) => [note.beat, note.dur])),
  );
  // The input parts are left exactly as they were.
  expect(parts.map((part) => part.notes.map((note) => note.midi))).toEqual([
    [60, 62, 64, 65, 67, 69, 71, 72],
    [48, 50, 52, 53, 55, 57, 59, 60],
  ]);
});

it('ignores a saved shift that is not a whole octave', () => {
  const stack = choralStack(choralParts(fixture()), { shifts: { p1: 7 as OctaveShift } });
  expect(stack[0].octaveShift).toBe(0);
  expect(stack[0].notes.map((note) => note.midi)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
});

it('plans a count-in and every part on one beat grid, choir where sung and guitar elsewhere', () => {
  const plan = choralStackPlan(fixture(), { sung: ['p1'], shifts: { p2: 12 } }, 120, 100);
  // 4/4 at 120 BPM: the count-in is one bar (2 s), then the two bars of the round (4 s).
  expect(plan.kind).toBe('demo');
  expect(plan.period).toBeCloseTo(0.5, 9);
  expect(plan.beatsPerBar).toBe(4);
  expect(plan.support).toBe(0);
  expect(plan.start).toBeCloseTo(100.4, 9);
  expect(plan.playAt).toBeCloseTo(102.4, 9);
  expect(plan.end).toBeCloseTo(106.4, 9);
  expect(plan.finish).toBeCloseTo(107.6, 9);

  const clicks = plan.sounds.filter((sound) => sound.kind === 'click'),
    notes = plan.sounds.filter((sound) => sound.kind === 'note');
  close(
    clicks.map((sound) => sound.at),
    [100.4, 100.9, 101.4, 101.9],
  );
  expect(clicks.map((sound) => sound.accent)).toEqual([true, false, false, false]);
  expect(notes).toHaveLength(16);

  const line = (timbre: 'choir' | 'guitar') =>
    notes.filter((sound) => sound.timbre === timbre).map((sound) => [Number(sound.at.toFixed(6)), sound.midi]);
  // The sung soprano line sings as written; the unsung bass moves up an octave onto the guitar.
  expect(line('choir')).toEqual([
    [102.4, 60],
    [102.9, 62],
    [103.4, 64],
    [103.9, 65],
    [104.4, 67],
    [104.9, 69],
    [105.4, 71],
    [105.9, 72],
  ]);
  expect(line('guitar')).toEqual(line('choir'));
  close(
    plan.sounds.map((sound) => sound.at),
    [
      100.4, 100.9, 101.4, 101.9, 102.4, 102.4, 102.9, 102.9, 103.4, 103.4, 103.9, 103.9, 104.4, 104.4, 104.9, 104.9,
      105.4, 105.4, 105.9, 105.9,
    ],
  );
});

it('sounds a prepared stack through the voice, clicks and all, on its plan times', () => {
  const plan = choralStackPlan(fixture(), { sung: ['p1'] }, 120, 100),
    calls: unknown[][] = [],
    piece = {
      play: (...args: unknown[]) => void calls.push(['play', ...args]),
      click: (...args: unknown[]) => void calls.push(['click', ...args]),
    };
  playChoralStack(piece, plan);
  expect(calls).toHaveLength(plan.sounds.length);
  expect(calls.filter((call) => call[0] === 'click')).toHaveLength(4);
  const choir = calls.filter((call) => call[0] === 'play' && call[5] === 'choir');
  expect(choir).toHaveLength(8);
  expect(choir[0].slice(1, 3)).toEqual([60, 102.4]);
});
