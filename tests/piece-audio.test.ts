import { afterEach, expect, it, vi } from 'vitest';

// Counts a real import of the pitch ear. The module is only ever reached through a dynamic import, so a Piano step
// that never needs pitch must leave this at zero (no CREPE, no TensorFlow.js chunk fetched or parsed).
const ear = vi.hoisted(() => ({ made: 0, loads: 0 }));
vi.mock('../src/audio/ear', () => ({
  Ear: class {
    constructor() {
      ear.made++;
    }
    async load() {
      ear.loads++;
    }
  },
}));

import { PieceAudio } from '../src/piece/audio';
import type { Exercise, XEvent } from '../src/piece/exercise';

afterEach(() => {
  ear.made = 0;
  ear.loads = 0;
});

const step = (instrument: Exercise['instrument'], grade: XEvent['grade']): Exercise => ({
  id: 'step',
  title: 'Step',
  instrument,
  beatsPerBar: 4,
  beats: 4,
  keySig: 0,
  events: [{ beat: 0, notes: [{ midi: 60, hand: 'R', dur: 1 }], grade }],
  bars: [],
  chords: [],
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('never loads the pitch ear for a Piano step or a rhythm-only guitar step', async () => {
  const audio = new PieceAudio();
  audio.prepareFor(step('piano', 'pitch'));
  audio.prepareFor(step('guitar', 'onset'));
  audio.prepareFor(step('guitar', 'none'));
  audio.prepareFor(undefined);
  await settle();
  expect(ear.made).toBe(0);
  expect(ear.loads).toBe(0);
});

it('loads the pitch ear for a guitar step that checks pitch', async () => {
  const audio = new PieceAudio();
  audio.prepareFor(step('guitar', 'pitch'));
  await settle();
  expect(ear.made).toBe(1);
  expect(ear.loads).toBe(1);
});
