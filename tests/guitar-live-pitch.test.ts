import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GuitarLivePitchTracker } from '../src/audio/guitar-live-pitch';
import type { GuitarLivePitch } from '../src/audio/guitar-live-pitch';
import { FrameBuffer } from '../src/audio/frame-buffer';
import { noteLabel } from '../src/music/tuning';

function tone(hz: number, amp = 0.25, harmonics = false): Float32Array {
  const frame = new Float32Array(1024);
  for (let i = 0; i < frame.length; i++) {
    const t = i / 16000;
    let s = Math.sin(2 * Math.PI * hz * t);
    if (harmonics) {
      s += 0.55 * Math.sin(2 * Math.PI * 2 * hz * t);
      s += 0.28 * Math.sin(2 * Math.PI * 3 * hz * t);
      s += 0.12 * Math.sin(2 * Math.PI * 4 * hz * t);
      s /= 1.8;
    }
    frame[i] = s * amp;
  }
  return frame;
}

const OPEN_STRINGS = [
  { hz: 82.41, name: 'E2' },
  { hz: 110, name: 'A2' },
  { hz: 146.83, name: 'D3' },
  { hz: 196, name: 'G3' },
  { hz: 246.94, name: 'B3' },
  { hz: 329.63, name: 'E4' },
];

function expectFinite(result: GuitarLivePitch): void {
  expect(Number.isFinite(result.cents)).toBe(true);
  expect(Number.isFinite(result.confidence)).toBe(true);
  expect(Number.isFinite(result.rms)).toBe(true);
  if (result.hz !== null) expect(Number.isFinite(result.hz)).toBe(true);
  if (result.midi !== null) expect(Number.isFinite(result.midi)).toBe(true);
}

function expectLocks(results: GuitarLivePitch[], hz: number, name: string): void {
  expect(results[0].hz).toBeNull();
  expect(results[0].isAttack).toBe(true);
  expect(results[0].confidence).toBe(0);
  expect(results[0].cents).toBe(0);
  for (const result of results.slice(1)) {
    expect(result.noteName).toBe(name);
    expect(Math.abs(result.cents)).toBeLessThan(10);
    expect(result.hz).not.toBeNull();
    expect(Math.abs((result.hz ?? 0) - hz)).toBeLessThan(1.5);
    expect(result.confidence).toBeGreaterThan(0.9);
    expect(result.isAttack).toBe(false);
    expect(result.rms).toBeGreaterThan(0.008);
  }
  for (const result of results) expectFinite(result);
}

describe('open strings', () => {
  for (const { hz, name } of OPEN_STRINGS) {
    it(`locks ${name}`, () => {
      const tracker = new GuitarLivePitchTracker();
      const results = Array.from({ length: 4 }, () => tracker.push(tone(hz)));
      expectLocks(results, hz, name);
    });
  }
});

describe('harmonic-rich plucks', () => {
  for (const { hz, name } of OPEN_STRINGS) {
    it(`locks ${name}`, () => {
      const tracker = new GuitarLivePitchTracker();
      const results = Array.from({ length: 4 }, () => tracker.push(tone(hz, 0.25, true)));
      expectLocks(results, hz, name);
    });
  }
});

it('keeps a quiet frame unvoiced behind the RMS gate', () => {
  const result = new GuitarLivePitchTracker().push(tone(110, 0.001));
  expect(result.hz).toBeNull();
  expect(result.isAttack).toBe(false);
  expect(result.confidence).toBe(0);
  expect(Number.isFinite(result.rms)).toBe(true);
  expect(result.rms).toBeLessThan(0.008);
});

it('rejects pitches below the guitar range', () => {
  const tracker = new GuitarLivePitchTracker();
  for (let i = 0; i < 4; i++) {
    const result = tracker.push(tone(40, 0.25));
    expect(result.hz).toBeNull();
    expectFinite(result);
  }
});

it('rejects pitches above the guitar range', () => {
  const tracker = new GuitarLivePitchTracker();
  for (let i = 0; i < 4; i++) {
    const result = tracker.push(tone(1000, 0.25));
    expect(result.hz).toBeNull();
    expect(result.rms).toBeGreaterThan(0.008);
    expectFinite(result);
  }
});

it('holds the lock through a silent gap', () => {
  const tracker = new GuitarLivePitchTracker();
  expect(tracker.push(tone(110)).hz).toBeNull();
  expect(tracker.push(tone(110)).noteName).toBe('A2');

  expect(tracker.push(new Float32Array(1024)).hz).toBeNull();

  const repluck = tracker.push(tone(110));
  expect(repluck.hz).toBeNull();
  expect(repluck.isAttack).toBe(true);

  const back = tracker.push(tone(110));
  expect(back.noteName).toBe('A2');
  expect(Math.abs(back.cents)).toBeLessThan(10);
  expect(back.isAttack).toBe(false);
  expectFinite(back);
});

it('rejects a one-frame octave blip with the median window', () => {
  const tracker = new GuitarLivePitchTracker();
  const locked = Array.from({ length: 5 }, () => tracker.push(tone(110)));
  for (const result of locked.slice(1)) expect(result.hz).not.toBeNull();

  const blip = tracker.push(tone(220, 0.25));
  expect(blip.midi).not.toBeNull();
  expect(Math.abs((blip.midi ?? 0) - 45)).toBeLessThanOrEqual(0.5);
  expect(blip.hz).not.toBeNull();
  expect(Math.abs((blip.hz ?? 0) - 110)).toBeLessThan(15);
  expectFinite(blip);
});

it('returns an unvoiced payload for non-finite or empty frames', () => {
  const tracker = new GuitarLivePitchTracker();

  const nan = new Float32Array(1024).fill(NaN);
  const invalid = tracker.push(nan);
  expect(invalid.hz).toBeNull();
  expect(invalid.rms).toBe(0);
  expectFinite(invalid);

  const empty = tracker.push(new Float32Array(0));
  expect(empty.hz).toBeNull();
  expect(empty.rms).toBe(0);
  expectFinite(empty);
});

it('starts over after reset', () => {
  const tracker = new GuitarLivePitchTracker();
  tracker.push(tone(110));
  expect(tracker.push(tone(110)).noteName).toBe('A2');

  tracker.reset();

  const blanked = tracker.push(tone(110));
  expect(blanked.hz).toBeNull();
  expect(blanked.isAttack).toBe(true);

  const relocked = tracker.push(tone(110));
  expect(relocked.noteName).toBe('A2');
  expect(Math.abs(relocked.cents)).toBeLessThan(10);
});

describe('recorded guitar plucks', () => {
  const meta = JSON.parse(readFileSync(new URL('./fixtures/guitar-plucks.json', import.meta.url), 'utf8'));
  const wav = readFileSync(new URL('./fixtures/guitar-plucks.wav', import.meta.url));
  const rate = meta.rate as number;
  const each = Math.round(rate * meta.secondsPerPluck);

  for (let index = 0; index < (meta.midis as number[]).length; index++) {
    const target = (meta.midis as number[])[index];

    it(`locks recorded midi ${target}`, () => {
      const samples = Float32Array.from(
        { length: each },
        (_, i) => wav.readInt16LE(44 + 2 * (index * each + i)) / 32768,
      );
      const tracker = new GuitarLivePitchTracker();
      const buffer = new FrameBuffer(rate);
      const results: GuitarLivePitch[] = [];
      for (let start = 0; start < samples.length; start += 1024) {
        const block = samples.subarray(start, start + 1024);
        for (const frame of buffer.push(block, start / rate)) results.push(tracker.push(frame.samples, frame.t));
      }

      const voiced = results.filter((result) => result.hz !== null);
      let correct = 0;
      for (const result of results) expectFinite(result);
      for (const result of voiced) {
        expect(result.hz ?? 0).toBeGreaterThanOrEqual(75);
        expect(result.hz ?? 0).toBeLessThanOrEqual(750);
        expect(result.midi).not.toBeNull();
        const rounded = Math.round(result.midi ?? 0);
        if (rounded === target) correct++;
        expect(result.noteName).toBe(noteLabel(rounded));
      }
      expect(correct).toBeGreaterThanOrEqual(15);
    });
  }
});
