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

import { PieceAudio, tapPitch } from '../src/piece/audio';
import type { Exercise, XEvent } from '../src/piece/exercise';
import { planExercise } from '../src/piece/plan';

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

it('loads the pitch ear for a singing step that checks pitch', async () => {
  const audio = new PieceAudio();
  audio.prepareFor(step('voice', 'pitch'));
  await settle();
  expect(ear.made).toBe(1);
  expect(ear.loads).toBe(1);
});

it('stop releases the microphone and clears the live pitch guide', () => {
  const audio = new PieceAudio();
  const stop = vi.fn();
  const track = { stop };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  // A stand-in microphone, so the release path can be checked without opening a real one.
  (audio as unknown as { stream: unknown }).stream = stream;
  audio.liveMidi = 57;
  audio.liveConfidence = 0.9;
  audio.rangeCheck = true;
  expect(audio.micActive).toBe(true);
  audio.stop();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(audio.micActive).toBe(false);
  expect(audio.liveMidi).toBe(0);
  expect(audio.liveConfidence).toBe(0);
  expect(audio.rangeCheck).toBe(false);
});

it('reads a clear pitch from the live tap and nothing from silence', () => {
  const rate = 16000,
    samples = new Float32Array(1024);
  for (let i = 0; i < samples.length; i++) samples[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / rate);
  const heard = tapPitch(samples, rate);
  expect(heard.midi).toBeCloseTo(57, 1);
  expect(heard.confidence).toBeGreaterThan(0.9);
  const silent = tapPitch(new Float32Array(1024), rate);
  expect(silent).toEqual({ midi: 0, confidence: 0 });
});

it('sounds a singing step’s starting pitch before the count-in, and only when asked', () => {
  const ex = step('voice', 'pitch'),
    withCue = planExercise(ex, 60, 0, 'practice', 0, false, [], 60),
    cue = withCue.sounds.find((s) => s.kind === 'note' && s.midi === 60),
    firstClick = withCue.sounds.find((s) => s.kind === 'click'),
    without = planExercise(ex, 60, 0, 'practice');
  expect(cue).toBeDefined();
  expect(cue!.at).toBeLessThan(withCue.playAt);
  expect(firstClick!.at).toBeGreaterThan(cue!.at);
  expect(firstClick!.at).toBeLessThan(withCue.playAt);
  expect(without.sounds.some((s) => s.kind === 'note')).toBe(false);
});
