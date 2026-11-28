import { describe, expect, it } from 'vitest';
import { loadVersioned, type StorageLike } from '../src/storage/migrate';
import { FOUNDATIONS_ID } from '../src/piece/foundations-migrate';
import { readPieceProgress } from '../src/piece/progress';
import { readProgress } from '../src/trainer/progress';

/** A localStorage stand-in that also counts writes, so "idempotent" means the second read writes nothing. */
class Store implements StorageLike {
  data = new Map<string, string>();
  writes: string[] = [];
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.writes.push(key);
    this.data.set(key, value);
  }
}

const parse = (value: unknown) => value as Record<string, unknown>;
const KEY = 'piece.trainer.v1';
const OLD = JSON.stringify({ version: 1, units: { 'p|LR:1-4': { rung: 2 } }, dailyGoal: 9 });
const migrate12 = { 1: (value: Record<string, unknown>) => ({ ...value, migrated: true }) };

describe('versioned local storage', () => {
  it('migrates old-format data, keeps it readable, and backs up the exact old text', () => {
    const store = new Store();
    store.setItem(KEY, OLD);
    const loaded = loadVersioned(KEY, { currentVersion: 2, migrations: migrate12, parse }, store);

    expect(loaded.status).toBe('migrated');
    expect(loaded.changed).toBe(true);
    expect(loaded.readOnly).toBe(false);
    expect(loaded.value.version).toBe(2);
    expect(loaded.value.units).toEqual({ 'p|LR:1-4': { rung: 2 } });
    expect(loaded.value.dailyGoal).toBe(9);
    expect(loaded.value.migrated).toBe(true);
    expect(JSON.parse(store.getItem(KEY)!).version).toBe(2);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe(OLD);
  });

  it('reads an old key name into the current one without deleting or rewriting the old key', () => {
    const store = new Store(),
      oldKey = 'piece.trainer.old';
    store.setItem(oldKey, JSON.stringify({ version: 1, dailyGoal: 4 }));
    const loaded = loadVersioned(KEY, { currentVersion: 1, legacyKeys: [oldKey], parse }, store);

    expect(loaded.value.dailyGoal).toBe(4);
    expect(loaded.sourceKey).toBe(oldKey);
    expect(loaded.changed).toBe(true);
    expect(store.getItem(oldKey)).toBe(JSON.stringify({ version: 1, dailyGoal: 4 }));
    expect(JSON.parse(store.getItem(KEY)!).dailyGoal).toBe(4);
  });

  it('quarantines corrupt text and never deletes or rewrites the original', () => {
    for (const raw of ['{"version":1,', '[]', '{"units":{}}', 'null']) {
      const store = new Store();
      store.setItem(KEY, raw);
      const loaded = loadVersioned(KEY, { currentVersion: 1, parse }, store);

      expect(loaded.status, raw).toBe('corrupt');
      expect(loaded.readOnly, raw).toBe(false);
      expect(store.getItem(KEY), raw).toBe(raw);
      expect(store.getItem(`${KEY}.quarantine`), raw).toBe(raw);
      expect(loaded.warning, raw).toContain(`${KEY}.quarantine`);
    }
  });

  it('preserves future-version data untouched and refuses to overwrite it', () => {
    const store = new Store(),
      raw = JSON.stringify({ version: 99, units: { test: {} } });
    store.setItem(KEY, raw);
    store.writes = [];
    const loaded = loadVersioned(KEY, { currentVersion: 1, parse }, store);

    expect(loaded.status).toBe('future');
    expect(loaded.readOnly).toBe(true);
    expect(store.getItem(KEY)).toBe(raw);
    expect(store.getItem(`${KEY}.quarantine`)).toBeNull();
    expect(store.writes).toEqual([]);
    expect(loaded.warning).toContain('newer version');
  });

  it('does not overwrite a backup that already exists', () => {
    const store = new Store();
    store.setItem(KEY, OLD);
    store.setItem(`${KEY}.backup.v1`, 'the first saved copy');
    loadVersioned(KEY, { currentVersion: 2, migrations: migrate12, parse }, store);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe('the first saved copy');
  });

  it('is idempotent: a second read migrates nothing and writes nothing', () => {
    const store = new Store();
    store.setItem(KEY, OLD);
    const first = loadVersioned(KEY, { currentVersion: 2, migrations: migrate12, parse }, store);
    const writes = [...store.writes];
    const second = loadVersioned(KEY, { currentVersion: 2, migrations: migrate12, parse }, store);

    expect(first.status).toBe('migrated');
    expect(second.status).toBe('ok');
    expect(second.changed).toBe(false);
    expect(second.value).toEqual(first.value);
    expect(store.writes).toEqual(writes);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe(OLD);
  });

  it('quarantines an old version it has no migration for and leaves it in place', () => {
    const store = new Store();
    store.setItem(KEY, OLD);
    const loaded = loadVersioned(KEY, { currentVersion: 2, parse }, store);

    expect(loaded.status).toBe('unsupported');
    expect(store.getItem(KEY)).toBe(OLD);
    expect(store.getItem(`${KEY}.quarantine`)).toBe(OLD);
  });
});

describe('saved progress through the loader', () => {
  it('keeps existing piece progress readable and carries it to version 2', () => {
    const store = new Store();
    store.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        units: { 'x|LR:1-4': { rung: 2, attempts: 3, best: 0.8 } },
        dailyGoal: 9,
        selected: { piece: 'x', unit: 'LR:1-4', instrument: 'piano' },
      }),
    );
    const loaded = readPieceProgress(undefined, store);
    expect(loaded.status).toBe('migrated');
    expect(loaded.value.version).toBe(2);
    expect(loaded.value.units['x|LR:1-4']).toMatchObject({ rung: 2, attempts: 3, best: 0.8 });
    expect(loaded.value.dailyGoal).toBe(9);
    expect(loaded.value.selected.piece).toBe('x');
  });

  it('keeps existing guitar course progress readable', () => {
    const store = new Store();
    store.setItem(
      'guitar.trainer.v1',
      JSON.stringify({ version: 1, selected: 'pulse', offset: 0.05, calibrated: true, skills: {} }),
    );
    const loaded = readProgress(store);
    expect(loaded.status).toBe('ok');
    expect(loaded.value.selected).toBe('pulse');
    expect(loaded.value.offset).toBeCloseTo(0.05);
    expect(loaded.value.calibrated).toBe(true);
  });
});

describe('one-time copy of guitar-course progress', () => {
  const GUITAR = 'guitar.trainer.v1',
    PIECE_V1 = JSON.stringify({
      version: 1,
      units: { 'other|listen': { rung: 1, attempts: 1, best: 0.6 } },
      goals: { other: 72 },
      history: [{ date: 500, piece: 'other', unit: 'listen', bpm: 60, score: 0.8, trusted: true }],
      log: [{ day: '2026-11-20', takes: 2, clean: 1, seconds: 120 }],
      selected: { piece: 'other', unit: 'listen', instrument: 'piano' },
      offset: 0,
      calibrated: false,
    }),
    GUITAR_V1 = JSON.stringify({
      version: 1,
      selected: 'pulse',
      offset: 0.05,
      calibrated: true,
      calibrationKey: 'device-a',
      skills: {
        pulse: {
          bpm: 70,
          best: 60,
          support: 1,
          clean: 2,
          hard: 0,
          attempts: 5,
          mastered: false,
          due: 0,
          last: 1000,
          interval: 0,
        },
        rests: {
          bpm: 90,
          best: 90,
          support: 2,
          clean: 0,
          hard: 0,
          attempts: 7,
          mastered: true,
          due: 5000,
          last: 2000,
          interval: 4,
        },
      },
      history: [
        { date: 1000, lesson: 'pulse', bpm: 60, score: 0.9, trusted: true },
        { date: 2000, lesson: 'rests', bpm: 90, score: 0.85, trusted: true },
      ],
    });

  it('copies the old course once into a version 2 Pieces record and keeps both saved texts', () => {
    const store = new Store();
    store.setItem(KEY, PIECE_V1);
    store.setItem(GUITAR, GUITAR_V1);
    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('migrated');
    expect(loaded.readOnly).toBe(false);
    expect(loaded.value.version).toBe(2);
    expect(JSON.parse(store.getItem(KEY)!).version).toBe(2);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe(PIECE_V1);
    // The old course record is read, never written, moved or deleted.
    expect(store.getItem(GUITAR)).toBe(GUITAR_V1);

    expect(loaded.value.units['other|listen']).toMatchObject({ rung: 1, attempts: 1, best: 0.6 });
    expect(loaded.value.units[`${FOUNDATIONS_ID}|pulse`]).toMatchObject({
      rung: 2,
      learned: false,
      support: 1,
      attempts: 5,
      due: 0,
      interval: 0,
    });
    expect(loaded.value.units[`${FOUNDATIONS_ID}|rests`]).toMatchObject({
      rung: 6,
      learned: true,
      support: 2,
      attempts: 7,
      due: 5000,
      interval: 4,
    });
    expect(loaded.value.history.map((take) => take.date)).toEqual([500, 1000, 2000]);
    expect(loaded.value.history[1]).toMatchObject({ piece: FOUNDATIONS_ID, unit: 'pulse', bpm: 60 });
    expect(loaded.value.history[2]).toMatchObject({ piece: FOUNDATIONS_ID, unit: 'rests', bpm: 90 });
    expect(loaded.value.log).toEqual([{ day: '2026-11-20', takes: 2, clean: 1, seconds: 120 }]);
    // Pieces had no timing offset, so the learner's old course measurement is adopted.
    expect(loaded.value).toMatchObject({ offset: 0.05, calibrated: true, calibrationKey: 'device-a' });
  });

  it('does not copy the old course again on a second load', () => {
    const store = new Store();
    store.setItem(KEY, PIECE_V1);
    store.setItem(GUITAR, GUITAR_V1);
    readPieceProgress(undefined, store);
    const saved = store.getItem(KEY)!;
    store.writes = [];

    const second = readPieceProgress(undefined, store);

    expect(second.status).toBe('ok');
    expect(second.value.version).toBe(2);
    expect(second.value.history).toHaveLength(3);
    expect(store.writes).toEqual([]);
    expect(store.getItem(KEY)).toBe(saved);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe(PIECE_V1);
  });

  it('quarantines unreadable Pieces text and leaves the old course untouched', () => {
    const store = new Store();
    const raw = '{"version":1,';
    store.setItem(KEY, raw);
    store.setItem(GUITAR, GUITAR_V1);
    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('corrupt');
    expect(loaded.readOnly).toBe(false);
    expect(store.getItem(KEY)).toBe(raw);
    expect(store.getItem(`${KEY}.quarantine`)).toBe(raw);
    expect(store.getItem(GUITAR)).toBe(GUITAR_V1);
  });

  it('quarantines a corrupt guitar-course record during the 1 -> 2 copy without blocking Pieces', () => {
    const store = new Store();
    const raw = '{"version":1,';
    store.setItem(KEY, PIECE_V1);
    store.setItem(GUITAR, raw);
    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('migrated');
    expect(loaded.value.version).toBe(2);
    expect(JSON.parse(store.getItem(KEY)!).version).toBe(2);
    expect(store.getItem(`${KEY}.backup.v1`)).toBe(PIECE_V1);
    expect(loaded.value.units['other|listen']).toMatchObject({ rung: 1 });
    // The corrupt old-course text is copied aside, never deleted or rewritten, and never blocks the Pieces save.
    expect(store.getItem(GUITAR)).toBe(raw);
    expect(store.getItem(`${GUITAR}.quarantine`)).toBe(raw);
  });

  it('leaves a newer schema read-only', () => {
    const store = new Store();
    const raw = JSON.stringify({ version: 99, units: {} });
    store.setItem(KEY, raw);
    store.setItem(GUITAR, GUITAR_V1);
    store.writes = [];
    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('future');
    expect(loaded.readOnly).toBe(true);
    expect(store.getItem(KEY)).toBe(raw);
    expect(store.writes).toEqual([]);
    expect(store.getItem(GUITAR)).toBe(GUITAR_V1);
  });

  it('copies the old course for a learner who has no Pieces save yet, without writing anything', () => {
    const store = new Store();
    store.setItem(GUITAR, GUITAR_V1);
    store.writes = [];

    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('missing');
    expect(loaded.readOnly).toBe(false);
    expect(loaded.value.version).toBe(2);
    expect(loaded.value.units['foundations|pulse']).toBeDefined();
    expect(loaded.value.units['foundations|rests']?.learned).toBe(true);
    expect(loaded.value.history.filter((h) => h.piece === 'foundations')).toHaveLength(2);
    expect(store.writes).toEqual([]);
    expect(store.getItem(KEY)).toBeNull();
    expect(store.getItem(GUITAR)).toBe(GUITAR_V1);
  });

  it('migrates cleanly when the old course has nothing saved', () => {
    const store = new Store();
    store.setItem(KEY, PIECE_V1);
    const loaded = readPieceProgress(undefined, store);

    expect(loaded.status).toBe('migrated');
    expect(loaded.value.version).toBe(2);
    expect(loaded.value.units[`${FOUNDATIONS_ID}|pulse`]).toBeUndefined();
    expect(loaded.value.units['other|listen']).toMatchObject({ rung: 1 });
    expect(store.getItem(GUITAR)).toBeNull();
  });
});
