import { describe, expect, it } from 'vitest';
import { LADDER } from '../src/piece/curriculum';
import { FOUNDATIONS_ID, importTrainerProgress } from '../src/piece/foundations-migrate';
import { initialUnit, parsePieceProgress, progressId } from '../src/piece/progress';
import { lessons } from '../src/trainer/curriculum';
import { parseProgress } from '../src/trainer/progress';

const pulseSkill = {
  bpm: 70,
  best: 60,
  support: 1,
  clean: 1,
  hard: 0,
  attempts: 3,
  mastered: false,
  due: 0,
  last: 1000,
  interval: 0,
};
const quartersSkill = {
  bpm: 110,
  best: 108,
  support: 2,
  clean: 0,
  hard: 0,
  attempts: 9,
  mastered: true,
  due: 5000,
  last: 4000,
  interval: 2,
};
const history = [
  { date: 1000, lesson: 'pulse', bpm: 60, score: 0.9, trusted: true },
  { date: 2000, lesson: 'quarters', bpm: 100, score: 0.85, trusted: true },
  // An exact duplicate, as an old save could hold: the import keeps one.
  { date: 2000, lesson: 'quarters', bpm: 100, score: 0.85, trusted: true },
];

function trainerRecord(
  over: { pulse?: object; quarters?: object; history?: unknown[]; calibrated?: boolean; offset?: number } = {},
) {
  return {
    version: 1,
    selected: 'pulse',
    skills: { pulse: { ...pulseSkill, ...over.pulse }, quarters: { ...quartersSkill, ...over.quarters } },
    history: over.history ?? history,
    offset: over.offset ?? 0.12,
    calibrated: over.calibrated ?? true,
    calibrationKey: 'laptop-mic',
    auto: true,
  };
}
const trainer = (over: Parameters<typeof trainerRecord>[0] = {}) => parseProgress(JSON.stringify(trainerRecord(over)));
const piece = (over: Record<string, unknown> = {}) => parsePieceProgress(JSON.stringify({ version: 1, ...over }));
const unitOf = (out: ReturnType<typeof importTrainerProgress>, lesson: string) =>
  out.units[progressId(FOUNDATIONS_ID, lesson)];

describe('importTrainerProgress', () => {
  it('maps each saved lesson onto the Pieces ladder', () => {
    const out = importTrainerProgress(piece(), trainer());

    // pulse: maxBpm 100, so 70 BPM is the third rung (50, 60, 70, ...).
    expect(unitOf(out, 'pulse')).toMatchObject({
      rung: 2,
      learned: false,
      certified: [],
      clean: 0,
      support: 1,
      hard: 0,
      best: 0,
      attempts: 3,
      last: 1000,
      due: 0,
      interval: 0,
      days: [],
    });
    // quarters: mastered, so it sits at the top rung of the standard ladder.
    expect(unitOf(out, 'quarters')).toMatchObject({
      rung: LADDER.length - 1,
      learned: true,
      certified: [],
      clean: 0,
      support: 2,
      hard: 0,
      best: 0,
      attempts: 9,
      last: 4000,
      due: 5000,
      interval: 2,
      days: [],
    });
    // Lessons without a saved skill add nothing.
    expect(unitOf(out, 'two-notes')).toBeUndefined();

    // A record with only a pulse skill leaves the appended bridge lessons untouched.
    const onlyPulse = importTrainerProgress(
      piece(),
      parseProgress(
        JSON.stringify({
          version: 1,
          selected: 'pulse',
          skills: { pulse: pulseSkill },
          history: [],
          offset: 0,
          calibrated: false,
          calibrationKey: '',
          auto: true,
        }),
      ),
    );
    expect(unitOf(onlyPulse, 'gym-waltz')).toBeUndefined();
    expect(unitOf(onlyPulse, 'open-six')).toBeUndefined();
  });

  it('picks the highest ladder step at or below the saved tempo', () => {
    const rungAt = (bpm: number) => unitOf(importTrainerProgress(piece(), trainer({ pulse: { bpm } })), 'pulse').rung;
    expect(rungAt(40)).toBe(0); // slower than the first rung: stay at the start
    expect(rungAt(50)).toBe(0);
    expect(rungAt(65)).toBe(1); // 60 BPM, not the 70 above it
    expect(rungAt(99)).toBe(5); // 94 BPM, not the goal tempo above it
    expect(rungAt(100)).toBe(6);
  });

  it('keeps a Foundations step that Pieces already saved, and leaves other progress alone', () => {
    const kept = { ...initialUnit(), rung: 5, attempts: 9, learned: true, certified: [0.8] };
    const other = { ...initialUnit(), rung: 3 };
    const before = piece({
      units: { [progressId(FOUNDATIONS_ID, 'pulse')]: kept, 'song|LR:1-4': other },
      bests: { 'song|LR:1-4|70|mic': { score: 0.9, tight: 40, last: 0.8, memory: true, date: 900 } },
      log: [{ day: '2026-11-20', takes: 2, clean: 1, seconds: 120 }],
      weakSpots: { song: [{ unit: 'LR:1-4', from: 0, to: 1, hands: ['L'], due: 1, count: 1 }] },
      goals: { song: 90 },
      history: [{ date: 5000, piece: 'song', unit: 'LR:1-4', bpm: 70, score: 0.7, trusted: true }],
    });
    const out = importTrainerProgress(before, trainer());

    expect(unitOf(out, 'pulse')).toEqual(kept);
    expect(unitOf(out, 'quarters')).toMatchObject({ rung: LADDER.length - 1, learned: true });
    expect(out.units['song|LR:1-4']).toEqual(other);
    expect(out.bests).toEqual(before.bests);
    expect(out.log).toEqual(before.log);
    expect(out.weakSpots).toEqual(before.weakSpots);
    expect(out.goals).toEqual(before.goals);
    // The other piece's take stays; the converted takes are added in date order.
    expect(out.history.map((h) => [h.piece, h.date])).toEqual([
      ['foundations', 1000],
      ['foundations', 2000],
      ['song', 5000],
    ]);
  });

  it('adds the old takes once, in date order, without inventing a clean take', () => {
    const out = importTrainerProgress(piece(), trainer());

    expect(out.history).toEqual([
      { date: 1000, piece: FOUNDATIONS_ID, unit: 'pulse', bpm: 60, score: 0.9, trusted: true },
      { date: 2000, piece: FOUNDATIONS_ID, unit: 'quarters', bpm: 100, score: 0.85, trusted: true },
    ]);
    expect(out.history.every((h) => !('clean' in h))).toBe(true);
  });

  it('caps the combined history at the length a saved record keeps', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      date: 10_000 + i,
      piece: 'song',
      unit: 'LR:1-4',
      bpm: 70,
      score: 0.7,
      trusted: true,
    }));
    const out = importTrainerProgress(piece({ history: many }), trainer());
    expect(out.history).toHaveLength(200);
    expect(out.history[0]).toMatchObject({ piece: 'song', date: 10_000 });
  });

  it('copies calibration only when Pieces has none of its own', () => {
    const uncalibrated = importTrainerProgress(piece(), trainer());
    expect(uncalibrated).toMatchObject({ offset: 0.12, calibrated: true, calibrationKey: 'laptop-mic' });

    const measured = importTrainerProgress(
      piece({ calibrated: true, offset: 0.2, calibrationKey: 'my-mic' }),
      trainer(),
    );
    expect(measured).toMatchObject({ offset: 0.2, calibrated: true, calibrationKey: 'my-mic' });

    const noCourseCalibration = importTrainerProgress(piece(), trainer({ calibrated: false, offset: 0 }));
    expect(noCourseCalibration).toMatchObject({ offset: 0, calibrated: false, calibrationKey: '' });
  });

  it('does not mutate its inputs and gives the same record when run twice', () => {
    const before = piece();
    const beforeTrainer = trainer();
    const pieceCopy = structuredClone(before);
    const trainerCopy = structuredClone(beforeTrainer);

    const once = importTrainerProgress(before, beforeTrainer);
    expect(before).toEqual(pieceCopy);
    expect(beforeTrainer).toEqual(trainerCopy);

    const twice = importTrainerProgress(once, beforeTrainer);
    expect(twice).toEqual(once);
  });

  it('adds nothing for an empty or unreadable trainer record', () => {
    const empty = piece();
    expect(importTrainerProgress(empty, parseProgress(null))).toEqual(parsePieceProgress(JSON.stringify(empty)));
    expect(importTrainerProgress(empty, parseProgress('{not json'))).toEqual(parsePieceProgress(JSON.stringify(empty)));
    expect(
      importTrainerProgress(empty, parseProgress(JSON.stringify({ version: 99, skills: { pulse: pulseSkill } }))),
    ).toEqual(parsePieceProgress(JSON.stringify(empty)));
  });

  it('names the built-in course foundations', () => {
    expect(FOUNDATIONS_ID).toBe('foundations');
    expect(lessons.map((l) => l.id)).toContain('pulse');
  });
});
