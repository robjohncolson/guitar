import { expect, it } from 'vitest';
import { chordBox, handColour, laneResized, setLaneHeight } from '../src/piece/view';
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
  expect(muted).toContain('fill="#e1ad88">×</text>');
  const high = chordBox({ name: 'C', frets: 'x35553', fingers: 'x12341' });
  expect(high).toContain('<text x="100" y="39" font-size="12" fill="#a9b6a6">3</text>');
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
  expect(handColour(ex, 60)).toBe('#8fb9d9');
  expect(handColour(ex, 64)).toBe('#c8d8a7');
  expect(handColour(ex, 72)).toBe('#c8d8a7');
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
