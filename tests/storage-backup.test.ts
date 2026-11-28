import { describe, expect, it } from 'vitest';
import {
  backupFilename,
  backupText,
  BACKUP_KEYS,
  BACKUP_NUDGE_MS,
  createBackup,
  importBackup,
  NEVER_BACKUP_KEYS,
  readBackup,
  restoreBackup,
  shouldNudgeBackup,
  summaryOf,
  summaryText,
  type BackupStore,
} from '../src/storage/backup';
import { initialSkill, parseProgress, type Progress } from '../src/trainer/progress';
import { initialUnit, parsePieceProgress, type PieceProgress } from '../src/piece/progress';
import { FOUNDATIONS_ID } from '../src/piece/foundations-migrate';
import { VOCAL_FOUNDATIONS_ID } from '../src/piece/vocal-foundations';
import { lessons } from '../src/trainer/curriculum';
import type { Mine } from '../src/piece/mine';

class Store implements BackupStore {
  data = new Map<string, string>();
  writes: string[] = [];
  failOnce: string | null = null;
  private failed = false;
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.writes.push(key);
    if (key === this.failOnce && !this.failed) {
      this.failed = true;
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.writes.push(key);
    this.data.delete(key);
  }
}

const lesson = lessons[0];
const trainer = (): Progress => {
  const progress = parseProgress(null);
  progress.selected = lesson.id;
  progress.skills[lesson.id] = { ...initialSkill(lesson), bpm: 64, best: 64, last: 1000, attempts: 3 };
  progress.history = [{ date: 1000, lesson: lesson.id, bpm: 64, score: 0.92, trusted: true }];
  return progress;
};
const piece = (over: Partial<PieceProgress> = {}): PieceProgress => ({
  ...parsePieceProgress(null),
  ...over,
});
const mine = (id: string, title: string): Mine => ({ id, text: `title: ${title}\ncomposer: Test\n` });
const input = { keys: true, midiSound: false, calm: false, piano: 'simple', guitar: 'piece', leniency: 'tight' };

const filled = () => {
  const store = new Store();
  store.setItem('guitar.trainer.v1', JSON.stringify(trainer()));
  store.setItem(
    'piece.trainer.v1',
    JSON.stringify(
      piece({
        units: { 'one|R:1-4': { ...initialUnit(), rung: 2, best: 0.8, last: 1000, attempts: 4 } },
        goals: { one: 72 },
        history: [{ date: 1000, piece: 'one', unit: 'R:1-4', bpm: 60, score: 0.85, trusted: true }],
        log: [{ day: '2026-11-20', takes: 3, clean: 2, seconds: 240 }],
        selected: { piece: 'one', unit: 'R:1-4', instrument: 'piano' },
      }),
    ),
  );
  store.setItem('piece.imported.v1', JSON.stringify([mine('mine:one', 'One')]));
  store.setItem('piece.input.v1', JSON.stringify(input));
  return store;
};
const snapshot = (store: Store) => [...store.data.entries()].sort(([a], [b]) => a.localeCompare(b));

describe('offline JSON backup', () => {
  it('round-trips the four saved parts and never includes the reader key or sync bookkeeping', () => {
    const source = filled();
    source.setItem('piece.reader.v1', JSON.stringify({ address: 'https://example.test', key: 'secret' }));
    source.setItem('guitar.sync.v1', JSON.stringify({ user: 'someone', keys: {} }));

    const { backup } = createBackup(source);
    expect(Object.keys(backup.data).sort()).toEqual([...BACKUP_KEYS].sort());
    expect(backup.data).not.toHaveProperty('piece.reader.v1');
    expect(backup.data).not.toHaveProperty('guitar.sync.v1');
    expect(NEVER_BACKUP_KEYS).toEqual(['piece.reader.v1', 'guitar.sync.v1']);
    expect(backupFilename(new Date('2026-11-27T12:00:00.000Z'))).toBe('clean-take-backup-2026-11-27.json');

    const summary = summaryOf(backup);
    expect(summary).toMatchObject({ pieces: 1, steps: 1, days: 1, lessons: 1 });

    const read = readBackup(backupText(backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.summary.parts).toEqual([...BACKUP_KEYS]);

    const target = new Store();
    const result = importBackup(backupText(backup), 'replace', target);
    expect(result.ok).toBe(true);
    expect(JSON.parse(target.getItem('guitar.trainer.v1')!)).toMatchObject({ selected: lesson.id });
    expect(JSON.parse(target.getItem('piece.trainer.v1')!).units['one|R:1-4'].rung).toBe(2);
    expect(JSON.parse(target.getItem('piece.imported.v1')!)).toEqual([mine('mine:one', 'One')]);
    expect(JSON.parse(target.getItem('piece.input.v1')!)).toEqual(input);
    expect(target.getItem('piece.reader.v1')).toBeNull();
    expect(target.getItem('guitar.sync.v1')).toBeNull();
  });

  it('round-trips saves with weak spots, and still reads saves without them', () => {
    const weak = { unit: 'R:1-4', from: 1, to: 2, hands: ['R'] as ('L' | 'R')[], due: 1000, count: 2 };
    const source = new Store();
    source.setItem('piece.trainer.v1', JSON.stringify(piece({ weakSpots: { one: [weak] } })));
    const { backup } = createBackup(source);
    const read = readBackup(backupText(backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const target = new Store();
    expect(restoreBackup(read.backup, 'replace', target).ok).toBe(true);
    expect(JSON.parse(target.getItem('piece.trainer.v1')!).weakSpots).toEqual({ one: [weak] });

    const old = new Store();
    old.setItem('piece.trainer.v1', JSON.stringify({ version: 1, units: {} }));
    const oldBackup = createBackup(old).backup;
    const oldRead = readBackup(backupText(oldBackup));
    expect(oldRead.ok).toBe(true);
    const oldTarget = new Store();
    expect(restoreBackup(oldBackup, 'replace', oldTarget).ok).toBe(true);
    expect(JSON.parse(oldTarget.getItem('piece.trainer.v1')!).weakSpots).toEqual({});
  });

  it('restores a legacy guitar record alongside a version 2 Pieces record and folds the lessons in', () => {
    const trainerData = trainer();
    const pieceData = piece({
      units: { 'one|R:1-4': { ...initialUnit(), rung: 2, best: 0.8, last: 1000, attempts: 4 } },
      goals: { one: 72 },
      history: [{ date: 1000, piece: 'one', unit: 'R:1-4', bpm: 60, score: 0.85, trusted: true }],
      log: [{ day: '2026-11-20', takes: 3, clean: 2, seconds: 240 }],
    });
    const text = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: { 'guitar.trainer.v1': trainerData, 'piece.trainer.v1': pieceData },
    });
    const read = readBackup(text);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    for (const mode of ['merge', 'replace'] as const) {
      const target = new Store();
      expect(restoreBackup(read.backup, mode, target).ok).toBe(true);
      expect(JSON.parse(target.getItem('guitar.trainer.v1')!)).toEqual(trainerData);
      const restored = JSON.parse(target.getItem('piece.trainer.v1')!) as PieceProgress;
      expect(restored.version).toBe(3);
      expect(restored.units['one|R:1-4']).toEqual(pieceData.units['one|R:1-4']);
      expect(restored.goals).toEqual(pieceData.goals);
      expect(restored.log).toEqual(pieceData.log);
      // The pending guitar lessons are visible in Foundations straight away instead of being orphaned.
      expect(restored.units[`${FOUNDATIONS_ID}|${lesson.id}`]).toBeDefined();
      expect(restored.history).toContainEqual({
        date: 1000,
        piece: FOUNDATIONS_ID,
        unit: lesson.id,
        bpm: 64,
        score: 0.92,
        trusted: true,
      });
    }
  });

  it('accepts a version 2 Pieces record and restores it as version 2', () => {
    const unit = { ...initialUnit(), rung: 3, attempts: 2, last: 2000 };
    const pieceData = { ...piece({ units: { 'foundations|pulse': unit } }), version: 2 };
    const text = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: { 'guitar.trainer.v1': trainer(), 'piece.trainer.v1': pieceData },
    });
    const read = readBackup(text);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    // The same lesson sits in the old course record and in a Foundations step: the summary counts it once.
    expect(read.summary.steps).toBe(1);
    expect(read.summary.lessons).toBe(1);
    for (const mode of ['merge', 'replace'] as const) {
      const target = new Store();
      expect(restoreBackup(read.backup, mode, target).ok).toBe(true);
      const restored = JSON.parse(target.getItem('piece.trainer.v1')!) as PieceProgress & { version: number };
      expect(restored.version).toBe(2);
      expect(restored.units['foundations|pulse']).toEqual(unit);
    }
  });

  it('carries the singer’s voice settings through a version 3 backup and keeps the learner’s own on merge', () => {
    const fileVoice = { preset: 'custom' as const, lowMidi: 50, highMidi: 72, toleranceCents: 20 };
    const ownVoice = { preset: 'tenor' as const, lowMidi: 48, highMidi: 69, toleranceCents: 50 };
    const source = new Store();
    source.setItem(
      'piece.trainer.v1',
      JSON.stringify(
        piece({
          voice: fileVoice,
          selected: { piece: 'one', unit: '', instrument: 'voice' },
          units: { 'one|R:1-4': { ...initialUnit(), rung: 2, attempts: 1, last: 1000 } },
        }),
      ),
    );
    const read = readBackup(backupText(createBackup(source).backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;

    const replaced = new Store();
    expect(restoreBackup(read.backup, 'replace', replaced).ok).toBe(true);
    const fromFile = JSON.parse(replaced.getItem('piece.trainer.v1')!) as PieceProgress;
    expect(fromFile.version).toBe(3);
    expect(fromFile.voice).toEqual(fileVoice);
    expect(fromFile.selected.instrument).toBe('voice');

    // A browser still on the untouched default range takes the file's own range.
    const untouched = new Store();
    untouched.setItem('piece.trainer.v1', JSON.stringify(piece({ units: {} })));
    expect(restoreBackup(read.backup, 'merge', untouched).ok).toBe(true);
    expect((JSON.parse(untouched.getItem('piece.trainer.v1')!) as PieceProgress).voice).toEqual(fileVoice);

    // A singer who has chosen their own range keeps it.
    const chosen = new Store();
    chosen.setItem('piece.trainer.v1', JSON.stringify(piece({ voice: ownVoice, units: {} })));
    expect(restoreBackup(read.backup, 'merge', chosen).ok).toBe(true);
    expect((JSON.parse(chosen.getItem('piece.trainer.v1')!) as PieceProgress).voice).toEqual(ownVoice);
  });

  it('counts and round-trips Vocal Foundations steps without calling them guitar lessons', () => {
    const vocalUnit = { ...initialUnit(), rung: 3, best: 0.8, last: 2000, attempts: 2, certified: [0.8] };
    const pieceUnit = { ...initialUnit(), rung: 1, attempts: 1, last: 1000 };
    const source = new Store();
    source.setItem(
      'piece.trainer.v1',
      JSON.stringify(
        piece({
          units: {
            [`${VOCAL_FOUNDATIONS_ID}|vocal-hold:long`]: vocalUnit,
            'one|R:1-4': pieceUnit,
          },
          selected: { piece: VOCAL_FOUNDATIONS_ID, unit: 'vocal-hold:long', instrument: 'voice' },
        }),
      ),
    );
    const { backup } = createBackup(source),
      summary = summaryOf(backup);
    expect(summary.steps).toBe(2);
    expect(summary.lessons).toBe(0);
    expect(summary.vocalLessons).toBe(1);
    expect(summaryText(summary)).toContain('1 vocal lesson');

    const read = readBackup(backupText(backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.summary.vocalLessons).toBe(1);
    for (const mode of ['merge', 'replace'] as const) {
      const target = new Store();
      expect(restoreBackup(read.backup, mode, target).ok).toBe(true);
      const restored = JSON.parse(target.getItem('piece.trainer.v1')!) as PieceProgress;
      expect(restored.units[`${VOCAL_FOUNDATIONS_ID}|vocal-hold:long`]).toEqual(vocalUnit);
      expect(restored.units['one|R:1-4']).toEqual(pieceUnit);
      expect(restored.selected).toEqual({
        piece: VOCAL_FOUNDATIONS_ID,
        unit: 'vocal-hold:long',
        instrument: 'voice',
      });
    }
  });

  it('folds a legacy guitar-only backup into a version 3 Pieces save instead of orphaning its lessons', () => {
    const localUnit = { ...initialUnit(), rung: 2, best: 0.8, last: 1000, attempts: 4 };
    const localPiece = JSON.stringify(piece({ units: { 'one|R:1-4': localUnit }, goals: { one: 72 } }));
    const text = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: { 'guitar.trainer.v1': trainer() },
    });
    const read = readBackup(text);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    for (const mode of ['merge', 'replace'] as const) {
      const target = new Store();
      target.setItem('piece.trainer.v1', localPiece);
      target.setItem('piece.trainer.v1.backup.v1', localPiece);
      expect(restoreBackup(read.backup, mode, target).ok).toBe(true);

      const restored = JSON.parse(target.getItem('piece.trainer.v1')!) as PieceProgress;
      expect(restored.version).toBe(3);
      // The file has no Pieces part, so this browser's own step is only added to, never replaced.
      expect(restored.units['one|R:1-4']).toEqual(localUnit);
      expect(restored.goals.one).toBe(72);
      // The restored guitar lessons are visible in Foundations straight away instead of being orphaned.
      expect(restored.units[`${FOUNDATIONS_ID}|${lesson.id}`]).toBeDefined();
      expect(JSON.parse(target.getItem('guitar.trainer.v1')!)).toEqual(trainer());
      expect(target.getItem('piece.trainer.v1.backup.v1')).toBe(localPiece);
    }
  });

  it('refuses a Pieces record from a newer schema without writing anything', () => {
    const store = new Store();
    store.setItem('guitar.trainer.v1', JSON.stringify(trainer()));
    const before = snapshot(store);
    const text = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: { 'piece.trainer.v1': { ...piece(), version: 4 } },
    });
    const result = importBackup(text, 'replace', store);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('Pieces progress');
    expect(snapshot(store)).toEqual(before);
  });

  it('never exports the reader key or sync bookkeeping, even when nothing else is saved', () => {
    const source = new Store();
    source.setItem('piece.reader.v1', JSON.stringify({ address: 'https://example.test', key: 'secret' }));
    source.setItem('guitar.sync.v1', JSON.stringify({ user: 'someone', keys: {} }));
    const { backup } = createBackup(source);
    expect(backup.data).toEqual({});
  });

  it('rejects malformed, future and foreign files without writing anything', () => {
    const store = new Store();
    store.setItem('guitar.trainer.v1', JSON.stringify(trainer()));
    const before = snapshot(store);
    const envelope = (data: unknown, version = 1) =>
      JSON.stringify({
        format: 'clean-take-backup',
        version,
        exportedAt: '2026-11-27T12:00:00.000Z',
        data,
      });
    const bad = [
      'not JSON',
      JSON.stringify({ format: 'something-else', version: 1, exportedAt: '2026-11-27T12:00:00.000Z', data: {} }),
      envelope({ 'guitar.trainer.v1': { version: 1, skills: 'nope' } }),
      envelope({}, 2),
      envelope({ 'piece.reader.v1': { key: 'secret' } }),
      envelope({ 'guitar.sync.v1': { user: 'someone' } }),
      envelope({ 'piece.imported.v1': [{ id: 'mine:x' }] }),
    ];
    for (const text of bad) {
      const result = importBackup(text, 'replace', store);
      expect(result.ok, text).toBe(false);
      expect(snapshot(store), text).toEqual(before);
    }
  });

  it('merge keeps this browser’s newer steps and own pieces, while replace uses the file’s copy', () => {
    const source = filled();
    source.setItem(
      'piece.trainer.v1',
      JSON.stringify(
        piece({
          units: {
            'one|R:1-4': { ...initialUnit(), rung: 1, best: 0.6, last: 5000, attempts: 2 },
            'one|R:5-8': { ...initialUnit(), rung: 3, best: 0.9, last: 4000, attempts: 5 },
          },
          goals: { one: 80 },
          selected: { piece: 'one', unit: 'R:5-8', instrument: 'piano' },
        }),
      ),
    );
    source.setItem('piece.imported.v1', JSON.stringify([mine('mine:one', 'File version'), mine('mine:two', 'Two')]));
    const read = readBackup(backupText(createBackup(source).backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;

    const local = () => {
      const store = filled();
      store.setItem(
        'piece.trainer.v1',
        JSON.stringify(
          piece({
            units: {
              'one|R:1-4': { ...initialUnit(), rung: 2, best: 0.8, last: 1000, attempts: 4 },
              'one|R:9-12': { ...initialUnit(), rung: 1, best: 0.7, last: 2000, attempts: 1 },
            },
            goals: { one: 72 },
          }),
        ),
      );
      store.setItem(
        'piece.imported.v1',
        JSON.stringify([mine('mine:one', 'This browser’s version'), mine('mine:three', 'Three')]),
      );
      store.setItem('piece.input.v1', JSON.stringify({ ...input, piano: 'grand' }));
      return store;
    };

    const merged = local();
    expect(restoreBackup(read.backup, 'merge', merged).ok).toBe(true);
    const mergedPiece = JSON.parse(merged.getItem('piece.trainer.v1')!) as PieceProgress;
    expect(Object.keys(mergedPiece.units).sort()).toEqual(
      ['one|R:1-4', 'one|R:5-8', 'one|R:9-12', `${FOUNDATIONS_ID}|${lesson.id}`].sort(),
    );
    expect(mergedPiece.units['one|R:1-4'].rung).toBe(1); // the file's copy of this step is newer
    expect(mergedPiece.units['one|R:9-12'].rung).toBe(1); // a step only this browser has stays
    expect(mergedPiece.goals.one).toBe(72); // the learner's own goal wins
    expect((JSON.parse(merged.getItem('piece.imported.v1')!) as Mine[]).map((p) => p.id).sort()).toEqual([
      'mine:one',
      'mine:three',
      'mine:two',
    ]);
    expect(
      (JSON.parse(merged.getItem('piece.imported.v1')!) as Mine[]).find((p) => p.id === 'mine:one')!.text,
    ).toContain('This browser’s version');
    expect(JSON.parse(merged.getItem('piece.input.v1')!).piano).toBe('grand');

    const replaced = local();
    expect(restoreBackup(read.backup, 'replace', replaced).ok).toBe(true);
    const replacedPiece = JSON.parse(replaced.getItem('piece.trainer.v1')!) as PieceProgress;
    expect(Object.keys(replacedPiece.units).sort()).toEqual(
      ['one|R:1-4', 'one|R:5-8', `${FOUNDATIONS_ID}|${lesson.id}`].sort(),
    );
    expect(replacedPiece.units['one|R:1-4'].rung).toBe(1);
    expect((JSON.parse(replaced.getItem('piece.imported.v1')!) as Mine[]).map((p) => p.id).sort()).toEqual([
      'mine:one',
      'mine:two',
    ]);
    expect(JSON.parse(replaced.getItem('piece.input.v1')!).piano).toBe('simple');
  });

  it('rolls every key back when a write fails', () => {
    const source = filled();
    const before = filled();
    const originals = snapshot(before);
    const target = before;
    target.failOnce = 'piece.trainer.v1';
    const result = importBackup(backupText(createBackup(source).backup), 'replace', target);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('nothing was changed');
    expect(snapshot(target)).toEqual(originals);
  });

  it('keeps the exact old text beside a key it had to replace, and refuses an unreadable backup part', () => {
    const source = filled();
    const target = new Store();
    target.setItem('guitar.trainer.v1', '{"version":1,');
    const result = importBackup(backupText(createBackup(source).backup), 'replace', target);
    expect(result.ok).toBe(true);
    expect(target.getItem('guitar.trainer.v1.quarantine')).toBe('{"version":1,');
    expect(JSON.parse(target.getItem('guitar.trainer.v1')!).version).toBe(1);

    const broken = new Store();
    broken.setItem('piece.imported.v1', JSON.stringify([mine('mine:bad', 'Bad')]));
    const before = snapshot(broken);
    const partial = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: {
        'guitar.trainer.v1': trainer(),
        'piece.imported.v1': [{ id: 'mine:two', text: 'title: Two\n', extra: true }],
      },
    });
    expect(importBackup(partial, 'merge', broken).ok).toBe(true);
    expect(snapshot(broken)).not.toEqual(before);

    const invalid = JSON.stringify({
      format: 'clean-take-backup',
      version: 1,
      exportedAt: '2026-11-27T12:00:00.000Z',
      data: { 'piece.imported.v1': [{ id: 'mine:two' }] },
    });
    const keep = snapshot(broken);
    expect(importBackup(invalid, 'merge', broken).ok).toBe(false);
    expect(snapshot(broken)).toEqual(keep);
  });
});

describe('weekly backup nudge', () => {
  const now = Date.parse('2026-11-28T12:00:00.000Z'),
    day = 24 * 60 * 60 * 1000;

  it('remembers a whole week, never a day more often', () => {
    expect(BACKUP_NUDGE_MS).toBe(7 * day);
  });

  it('stays quiet for a fresh browser with nothing saved', () => {
    expect(shouldNudgeBackup({ now, hasProgress: false })).toBe(false);
  });

  it('asks once when there is saved progress and no earlier export', () => {
    expect(shouldNudgeBackup({ now, hasProgress: true })).toBe(true);
  });

  it('waits a week after an export', () => {
    expect(shouldNudgeBackup({ now, hasProgress: true, lastExportAt: now - 3 * day })).toBe(false);
    expect(shouldNudgeBackup({ now, hasProgress: true, lastExportAt: now - 8 * day })).toBe(true);
  });

  it('waits a week after "Not now"', () => {
    expect(shouldNudgeBackup({ now, hasProgress: true, lastDismissAt: now - 6 * day })).toBe(false);
    expect(shouldNudgeBackup({ now, hasProgress: true, lastDismissAt: now - 8 * day })).toBe(true);
  });

  it('keeps the later of an export and a dismissal', () => {
    expect(
      shouldNudgeBackup({ now, hasProgress: true, lastExportAt: now - 9 * day, lastDismissAt: now - 2 * day }),
    ).toBe(false);
    expect(
      shouldNudgeBackup({ now, hasProgress: true, lastExportAt: now - 2 * day, lastDismissAt: now - 9 * day }),
    ).toBe(false);
  });

  it('carries the reminder timestamps in input settings', () => {
    const source = filled();
    source.setItem('piece.input.v1', JSON.stringify({ ...input, lastBackupExportAt: 1000, lastBackupNudgeAt: 2000 }));
    expect(createBackup(source).backup.data['piece.input.v1']).toMatchObject({
      lastBackupExportAt: 1000,
      lastBackupNudgeAt: 2000,
    });
  });
});
