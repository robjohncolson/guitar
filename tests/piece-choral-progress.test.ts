import { describe, expect, it } from 'vitest';
import { compile } from '../src/piece/notation';
import { choralParts, type OctaveShift } from '../src/piece/choral';
import {
  choralPartId,
  choralShiftsFromInput,
  CHORAL_SHIFTS_MAX,
  isChoralPartUnit,
  partsSungText,
  parseChoralShifts,
  partSung,
  recordPartSung,
  savedShift,
  sungRange,
  sungShifts,
  sungVoices,
  totalPartsSung,
  withChoralShift,
  withShift,
  yourRangeText,
} from '../src/piece/choral-progress';
import {
  clearPieceProgress,
  dayOf,
  initialUnit,
  parsePieceProgress,
  readPieceProgress,
  type PieceProgress,
} from '../src/piece/progress';
import { backupText, createBackup, readBackup, restoreBackup, type BackupStore } from '../src/storage/backup';

const now = Date.UTC(2026, 10, 28, 18);
const text = `title: Test chorale
composer: Test
source: test
licence: Public domain
redistributable: yes
verified: sources
pitch-mode: sounding
kind: choral
key: 1#
time: 4/4
voices: sop@1:R alt@1:L ten@2:R bas@2:L
== 1
sop: g4:4 a4:4 b4:4 c5:4
alt: d4:4 e4:4 f#4:4 g4:4
ten: g3:4 a3:4 b3:4 c4:4
bas: g2:4 a2:4 b2:4 c3:4
`;
const parts = () => choralParts(compile(text).score!);
const voices = () => parts().map((part) => part.voice);
const blank = (): PieceProgress => parsePieceProgress(null);
const sing = (
  progress: PieceProgress,
  voice: string,
  score = 0.9,
  trusted = true,
  comfortable = true,
  piece = 'choir',
  shift: OctaveShift = 0,
) =>
  recordPartSung(progress, {
    piece,
    voice,
    now,
    result: { trusted, score },
    comfortable,
    shift,
  });

describe('a sung choral part is an ordinary unit record', () => {
  it('completes a part on a trusted 80% take and keeps it across a reload', () => {
    const first = sing(blank(), 'bas', 0.86);
    expect(first).toMatchObject({ completed: true, first: true });
    const id = choralPartId('choir', 'bas');
    expect(isChoralPartUnit('choral:bas')).toBe(true);
    expect(isChoralPartUnit('R:1-4')).toBe(false);
    expect(first.progress.units[id]).toMatchObject({
      best: 1,
      certified: [1],
      clean: 1,
      hard: 0,
      attempts: 1,
      last: now,
      due: 0,
      learned: false,
    });
    expect(first.progress.units[id].days).toEqual([dayOf(now)]);

    const reloaded = parsePieceProgress(JSON.stringify(first.progress));
    expect(partSung(reloaded, 'choir', 'bas')).toBe(true);
    expect(reloaded.units[id]).toMatchObject({ best: 1, attempts: 1, last: now });
    expect(partSung(reloaded, 'choir', 'sop')).toBe(false);
  });

  it('counts only declared parts and words the gain without a deficit', () => {
    let progress = blank();
    progress = sing(progress, 'bas').progress;
    progress = sing(progress, 'ten').progress;
    expect(sungVoices(progress, 'choir', voices())).toEqual(['ten', 'bas']);
    expect(partsSungText(2, 4)).toBe('2 of 4 parts sung');
    expect(partsSungText(1, 1)).toBe('1 of 1 part sung');
    expect(partsSungText(0, 3)).toBe('0 of 3 parts sung');
  });

  it('never regresses on a weaker, uncomfortable or interrupted take', () => {
    const sung = sing(blank(), 'bas', 0.95).progress,
      saved = sung.units[choralPartId('choir', 'bas')];
    for (const [score, trusted, comfortable] of [
      [0.4, true, true],
      [0.95, false, true],
      [0.95, true, false],
    ] as const) {
      const after = sing(sung, 'bas', score, trusted, comfortable);
      expect(after).toMatchObject({ completed: true, first: false });
      expect(after.progress).toBe(sung);
      expect(after.progress.units[choralPartId('choir', 'bas')]).toBe(saved);
    }
    // A weak take on a part not yet sung records nothing at all, so reloading cannot show a failure.
    const open = sing(blank(), 'sop', 0.5);
    expect(open).toMatchObject({ completed: false, first: false });
    expect(open.progress.units[choralPartId('choir', 'sop')]).toBeUndefined();
    expect(parsePieceProgress(JSON.stringify(open.progress)).units).toEqual({});
  });

  it('keeps every shift a part was sung at and adds a new one without removing the others', () => {
    const written = sing(blank(), 'bas').progress;
    expect(sungShifts(written, 'choir', 'bas')).toEqual([0]);

    // The same shift again changes nothing at all.
    const again = sing(written, 'bas');
    expect(again).toMatchObject({ completed: true, first: false });
    expect(again.progress).toBe(written);

    // An octave up adds that variant and keeps the written one exactly as it was.
    const up = sing(written, 'bas', 0.9, true, true, 'choir', 12);
    expect(up).toMatchObject({ completed: true, first: true });
    expect(sungShifts(up.progress, 'choir', 'bas')).toEqual([0, 12]);
    expect(up.progress.units[choralPartId('choir', 'bas', 0)]).toBe(written.units[choralPartId('choir', 'bas', 0)]);

    const down = sing(up.progress, 'bas', 0.9, true, true, 'choir', -12);
    expect(down).toMatchObject({ completed: true, first: true });
    expect(sungShifts(down.progress, 'choir', 'bas')).toEqual([-12, 0, 12]);
    expect(partSung(down.progress, 'choir', 'bas')).toBe(true);

    // A weak take at a shift not yet sung records nothing and removes nothing.
    const weak = sing(down.progress, 'sop', 0.5, true, true, 'choir', 12);
    expect(weak).toMatchObject({ completed: false, first: false });
    expect(weak.progress).toBe(down.progress);
    expect(sungShifts(down.progress, 'choir', 'sop')).toEqual([]);
  });

  it('needs a trusted take at 80% or better with a comfortable answer', () => {
    expect(sing(blank(), 'bas', 0.79).completed).toBe(false);
    expect(sing(blank(), 'bas', 0.8).completed).toBe(true);
    expect(sing(blank(), 'bas', 0.95, false).completed).toBe(false);
    expect(sing(blank(), 'bas', 0.95, true, false).completed).toBe(false);
    expect(sing(blank(), 'bas').completed).toBe(true);
  });

  it('leaves an unreadable save untouched and refuses to overwrite a newer one', () => {
    const corrupt = '{"version":3,';
    const store = new MapStore();
    store.setItem('piece.trainer.v1', corrupt);
    const loaded = readPieceProgress(undefined, store);
    expect(loaded.status).toBe('corrupt');
    expect(loaded.readOnly).toBe(false);
    expect(store.getItem('piece.trainer.v1')).toBe(corrupt);
    expect(store.getItem('piece.trainer.v1.quarantine')).toBe(corrupt);

    const future = JSON.stringify({ version: 4, units: {} });
    const newer = new MapStore();
    newer.setItem('piece.trainer.v1', future);
    newer.writes = [];
    const refused = readPieceProgress(undefined, newer);
    expect(refused.status).toBe('future');
    expect(refused.readOnly).toBe(true);
    expect(refused.value.version).toBe(3);
    expect(newer.getItem('piece.trainer.v1')).toBe(future);
    expect(newer.writes).toEqual([]);
  });

  it('resets sung parts with their own piece, never with another', () => {
    let progress = blank();
    progress = sing(progress, 'sop', 0.9, true, true, 'one').progress;
    progress = sing(progress, 'bas', 0.9, true, true, 'two').progress;
    clearPieceProgress(progress, 'one');
    expect(partSung(progress, 'one', 'sop')).toBe(false);
    expect(partSung(progress, 'two', 'bas')).toBe(true);
    expect(Object.keys(progress.units)).toEqual([choralPartId('two', 'bas')]);
  });
});

describe('per-part octave shifts in piece.input.v1', () => {
  it('reads only whole-octave shifts, bounded and sanitised', () => {
    expect(parseChoralShifts({ 'a|b': 12, 'a|c': 0, 'a|d': -12, 'a|e': 5, 'a|f': '12' })).toEqual({
      'a|b': 12,
      'a|c': 0,
      'a|d': -12,
    });
    expect(parseChoralShifts(null)).toEqual({});
    expect(parseChoralShifts([{ 'a|b': 12 }])).toEqual({});
    const many = Object.fromEntries(Array.from({ length: CHORAL_SHIFTS_MAX + 10 }, (_, i) => [`a|${i}`, 12]));
    expect(Object.keys(parseChoralShifts(many))).toHaveLength(CHORAL_SHIFTS_MAX);
    expect(parseChoralShifts({ ['x'.repeat(201)]: 12 })).toEqual({});
  });

  it('defaults to written pitch and saves one shift without touching the rest of the input record', () => {
    const shifts = withShift({}, 'choir', 'bas', 12);
    expect(savedShift(shifts, 'choir', 'bas')).toBe(12);
    expect(savedShift(shifts, 'choir', 'sop')).toBe(0);
    expect(savedShift({ 'choir|bas': 5 as never }, 'choir', 'bas')).toBe(0);

    const input = { keys: true, theme: 'light', choral: { shifts: { 'choir|sop': -12 }, other: true } },
      saved = withChoralShift(input, 'choir', 'bas', 12);
    expect(input.choral.shifts).toEqual({ 'choir|sop': -12 });
    expect(saved).toMatchObject({
      keys: true,
      theme: 'light',
      choral: { other: true, shifts: { 'choir|sop': -12, 'choir|bas': 12 } },
    });
    expect(choralShiftsFromInput(saved)).toEqual({ 'choir|sop': -12, 'choir|bas': 12 });
    expect(choralShiftsFromInput({ choral: 'not a record' })).toEqual({});
  });
});

describe('the range gained comes from sung parts only', () => {
  it('counts every sung variant at the shift it was sung at and ignores parts not yet sung', () => {
    expect(sungRange(blank(), [{ piece: 'choir', parts: parts() }])).toBeUndefined();

    let progress = sing(blank(), 'bas').progress;
    expect(sungRange(progress, [{ piece: 'choir', parts: parts() }])).toEqual({ lowMidi: 43, highMidi: 48 });

    progress = sing(progress, 'sop').progress;
    expect(sungRange(progress, [{ piece: 'choir', parts: parts() }])).toEqual({ lowMidi: 43, highMidi: 72 });

    // Sung again an octave up, the same part adds that variant without losing the written one.
    progress = sing(progress, 'bas', 0.9, true, true, 'choir', 12).progress;
    expect(sungRange(progress, [{ piece: 'choir', parts: parts() }])).toEqual({ lowMidi: 43, highMidi: 72 });
  });

  it('counts a part only at the shifts it was actually sung at', () => {
    let progress = sing(blank(), 'bas', 0.9, true, true, 'choir', 12).progress;
    expect(sungRange(progress, [{ piece: 'choir', parts: parts() }])).toEqual({ lowMidi: 55, highMidi: 60 });

    progress = sing(progress, 'sop').progress;
    expect(sungRange(progress, [{ piece: 'choir', parts: parts() }])).toEqual({ lowMidi: 55, highMidi: 72 });
  });

  it('does not shrink when the saved shift for a sung part changes later', () => {
    let progress = sing(blank(), 'bas').progress;
    progress = sing(progress, 'sop').progress;
    const sets = [{ piece: 'choir', parts: parts() }];
    expect(sungRange(progress, sets)).toEqual({ lowMidi: 43, highMidi: 72 });

    // The learner later sets the bass an octave down in the part controls: nothing was sung there, so nothing changes.
    const shifts = withShift(withShift({}, 'choir', 'bas', -12), 'choir', 'sop', 12);
    expect(savedShift(shifts, 'choir', 'bas')).toBe(-12);
    expect(sungRange(progress, sets)).toEqual({ lowMidi: 43, highMidi: 72 });
    expect(sungShifts(progress, 'choir', 'bas')).toEqual([0]);
    expect(sungShifts(progress, 'choir', 'sop')).toEqual([0]);
  });

  it('adds sung parts across pieces without counting another piece’s parts', () => {
    let progress = sing(blank(), 'bas', 0.9, true, true, 'one').progress;
    progress = sing(progress, 'ten', 0.9, true, true, 'two').progress;
    const sets = [
      { piece: 'one', parts: parts() },
      { piece: 'two', parts: parts() },
    ];
    expect(sungRange(progress, sets)).toEqual({ lowMidi: 43, highMidi: 60 });
    expect(sungRange(progress, [{ piece: 'one', parts: parts() }])).toEqual({ lowMidi: 43, highMidi: 48 });
  });
});

describe('the range gained across the whole Choir', () => {
  const choir = () => [{ piece: 'choir', parts: parts() }];
  const line = (progress: PieceProgress, sets = choir()) => yourRangeText(totalPartsSung(progress, sets));

  it('shows one calm line with the range, the parts sung and the pieces, gains only', () => {
    expect(totalPartsSung(blank(), choir())).toBeUndefined();
    expect(line(blank())).toBe('');

    let progress = sing(blank(), 'bas').progress;
    expect(totalPartsSung(progress, choir())).toEqual({
      lowMidi: 43,
      highMidi: 48,
      sung: 1,
      total: 4,
      pieces: 1,
    });
    expect(line(progress)).toBe('Your range so far: G2 to C3 · 1 of 4 parts sung across 1 piece');

    progress = sing(progress, 'sop').progress;
    expect(line(progress)).toBe('Your range so far: G2 to C5 · 2 of 4 parts sung across 1 piece');
    expect(line(progress)).not.toMatch(/left|remain|missed|missing|lost|behind|yet to/i);
  });

  it('counts a part once however many octave variants were sung', () => {
    let progress = sing(blank(), 'bas').progress;
    progress = sing(progress, 'bas', 0.9, true, true, 'choir', 12).progress;
    expect(totalPartsSung(progress, choir())).toMatchObject({ sung: 1, total: 4 });
    expect(line(progress)).toBe('Your range so far: G2 to C4 · 1 of 4 parts sung across 1 piece');
  });

  it('grows only: adding parts never lowers the low note, raises the high note or loses a count', () => {
    let progress = blank(),
      previous = totalPartsSung(progress, choir());
    for (const voice of ['bas', 'ten', 'alt', 'sop']) {
      progress = sing(progress, voice).progress;
      const gain = totalPartsSung(progress, choir())!;
      if (previous) {
        expect(gain.lowMidi).toBeLessThanOrEqual(previous.lowMidi);
        expect(gain.highMidi).toBeGreaterThanOrEqual(previous.highMidi);
        expect(gain.sung).toBeGreaterThanOrEqual(previous.sung);
      }
      previous = gain;
    }
    expect(previous).toEqual({ lowMidi: 43, highMidi: 72, sung: 4, total: 4, pieces: 1 });
  });

  it('adds the parts of every registered piece into one line', () => {
    let progress = sing(blank(), 'bas', 0.9, true, true, 'one').progress;
    progress = sing(progress, 'ten', 0.9, true, true, 'two').progress;
    const sets = [
      { piece: 'one', parts: parts() },
      { piece: 'two', parts: parts() },
    ];
    expect(totalPartsSung(progress, sets)).toEqual({
      lowMidi: 43,
      highMidi: 60,
      sung: 2,
      total: 8,
      pieces: 2,
    });
    expect(line(progress, sets)).toBe('Your range so far: G2 to C4 · 2 of 8 parts sung across 2 pieces');
  });
});

class MapStore implements BackupStore {
  data = new Map<string, string>();
  writes: string[] = [];
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.writes.push(key);
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.writes.push(key);
    this.data.delete(key);
  }
}

describe('sung parts and shifts through a JSON backup', () => {
  it('restores sung parts and saved shifts on a new browser', () => {
    const source = new MapStore(),
      input = { keys: true, choral: { shifts: { 'choir|bas': 12 } } },
      saved = sing(blank(), 'bas', 0.9, true, true, 'choir', 12).progress;
    source.setItem('piece.trainer.v1', JSON.stringify(saved));
    source.setItem('piece.input.v1', JSON.stringify(input));

    const { backup } = createBackup(source);
    expect(Object.keys(backup.data).sort()).toEqual(['piece.input.v1', 'piece.trainer.v1']);
    const read = readBackup(backupText(backup));
    expect(read.ok).toBe(true);
    if (!read.ok) return;

    const target = new MapStore();
    expect(restoreBackup(read.backup, 'replace', target).ok).toBe(true);
    const restored = parsePieceProgress(target.getItem('piece.trainer.v1'));
    expect(partSung(restored, 'choir', 'bas')).toBe(true);
    expect(restored.units[choralPartId('choir', 'bas', 12)]).toMatchObject({ best: 1, attempts: 1 });
    expect(choralShiftsFromInput(JSON.parse(target.getItem('piece.input.v1')!))).toEqual({ 'choir|bas': 12 });
    expect(sungRange(restored, [{ piece: 'choir', parts: parts() }])).toEqual({
      lowMidi: 55,
      highMidi: 60,
    });
  });

  it('merges a sung part into a browser that has other progress, and keeps a gain already there', () => {
    const source = new MapStore(),
      incoming = sing(blank(), 'bas').progress;
    source.setItem('piece.trainer.v1', JSON.stringify(incoming));
    const local = blank();
    local.units['other|R:1-4'] = { ...initialUnit(), best: 0.8, attempts: 4, last: now - 1000 };
    const target = new MapStore();
    target.setItem('piece.trainer.v1', JSON.stringify(local));

    const { backup } = createBackup(source);
    expect(restoreBackup(backup, 'merge', target).ok).toBe(true);
    const merged = parsePieceProgress(target.getItem('piece.trainer.v1'));
    expect(partSung(merged, 'choir', 'bas')).toBe(true);
    expect(merged.units['other|R:1-4']).toMatchObject({ best: 0.8, attempts: 4 });
  });

  it('does not offer a backup whose choral defaults are malformed', () => {
    const store = new MapStore();
    store.setItem('piece.input.v1', JSON.stringify({ keys: true, choral: { shifts: { 'choir|bas': 5 } } }));
    const created = createBackup(store);
    expect(created.skipped).toEqual(['piece.input.v1']);
    expect(created.backup.data['piece.input.v1']).toBeUndefined();
  });
});
