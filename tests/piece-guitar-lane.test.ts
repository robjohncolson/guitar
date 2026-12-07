import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cueAt, guitarLaneDataset, guitarLaneView, type GuitarLaneState } from '../src/piece/guitar-lane';

const idle: GuitarLaneState = { lockedSince: null };
const cue = { string: 3, fret: 2, midi: 57 };
const heard = (midi: number | null, hz: number | null = midi === null ? null : 220) => ({
  hz,
  midi,
  rms: 0.05,
});

describe('guitar lane view', () => {
  it('is idle with no reading and remembers no lock', () => {
    const { state, view } = guitarLaneView(idle, undefined, cue, 0);
    expect(view.mode).toBe('idle');
    expect(view.bloom).toBe(false);
    expect(view.lockedForMs).toBe(0);
    expect(state.lockedSince).toBeNull();
  });

  it('listens when the room is loud but no pitch is read', () => {
    const { view } = guitarLaneView(idle, { hz: null, midi: null, rms: 0.02 }, cue, 0);
    expect(view.mode).toBe('listening');
  });

  it('names the string, fret and note in its only badge', () => {
    const { view } = guitarLaneView(idle, undefined, { string: 3, fret: 2, midi: 57 }, 0);
    expect(view.badge).toBe('String 3 · Fret 2 · A3');
  });

  it('shows a flat note as an upward amber drift', () => {
    const { view } = guitarLaneView(idle, heard(56.7), cue, 0);
    expect(view.mode).toBe('flat');
    expect(view.drift).toBe('up');
    expect(view.bloom).toBe(false);
  });

  it('shows a sharp note as a downward amber drift', () => {
    const { view } = guitarLaneView(idle, heard(57.4), cue, 0);
    expect(view.mode).toBe('sharp');
    expect(view.drift).toBe('down');
  });

  it('locks at once and blooms only after the hold time', () => {
    const first = guitarLaneView(idle, heard(57.1), cue, 0);
    expect(first.view.mode).toBe('locked');
    expect(first.view.bloom).toBe(false);

    const before = guitarLaneView(first.state, heard(57.1), cue, 119);
    expect(before.view.bloom).toBe(false);
    expect(before.view.lockedForMs).toBe(119);

    const bloom = guitarLaneView(before.state, heard(57.1), cue, 120);
    expect(bloom.view.bloom).toBe(true);
    expect(bloom.view.lockedForMs).toBeGreaterThanOrEqual(120);

    const drift = guitarLaneView(bloom.state, heard(57.4), cue, 121);
    expect(drift.view.bloom).toBe(false);
    expect(drift.state.lockedSince).toBeNull();
  });

  it('marks the canvas dataset with the mode, bloom and drift', () => {
    const { view } = guitarLaneView(idle, heard(56.7), cue, 0);
    expect(guitarLaneDataset(view)).toEqual({ guitarLane: 'flat', guitarBloom: 'false', guitarDrift: 'up' });
  });
});

describe('guitar cue', () => {
  const events = [
    { beat: 1, notes: [{ midi: 45, string: 5, fret: 0 }] },
    { beat: 2, notes: [{ midi: 47, string: 5, fret: 2 }] },
  ];

  it('takes the first cue before the playhead reaches either note', () => {
    expect(cueAt(events, 0.5)).toEqual({ string: 5, fret: 0, midi: 45 });
  });

  it('takes the later cue once the playhead passes it', () => {
    expect(cueAt(events, 2)).toEqual({ string: 5, fret: 2, midi: 47 });
    expect(cueAt(events, 2.5)).toEqual({ string: 5, fret: 2, midi: 47 });
  });
});

describe('guitar lane sources', () => {
  const source = (path: string) => readFileSync(new URL(`../src/piece/${path}`, import.meta.url), 'utf8');

  it('stays a visual guide with no microphone, grading or error colour', () => {
    const lane = source('guitar-lane.ts');
    expect(lane).not.toContain('getUserMedia');
    expect(lane).not.toContain('gradeFoundations');
    expect(lane).not.toContain('liveMidi');
    expect(lane).not.toContain('missed');
    const css = source('guitar-lane.css');
    expect(css).not.toContain('F2A7A7');
    expect(css).not.toContain('red');
  });

  it('taps the microphone for a Foundations take without writing the singing fields', () => {
    const audio = source('audio.ts');
    expect(audio).toContain('sampleGuitarGuide');
    expect(audio).toContain("exercise.instrument === 'guitar' && Boolean(exercise.lessonId)");
    expect(audio).toMatch(/sampleGuitarGuide\(\)\s*:\s*void/);
  });

  it('draws the guitar lane in the page and keeps the fretboard lane', () => {
    const main = source('main.ts');
    expect(main).toContain('drawGuitarLane');
    expect(main).toContain('drawStrings(');
  });
});
