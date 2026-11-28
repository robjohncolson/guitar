import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import frereJacques from '../src/piece/packs/frere-jacques.piece.txt?raw';
import { choralParts, isChoral, partRange } from '../src/piece/choral';
import { readMidi } from '../src/piece/midi';
import { compile } from '../src/piece/notation';
import type { Score } from '../src/piece/score';

/** Every bundled piece, keyed by its file path. */
const packs = import.meta.glob('../src/piece/packs/*.piece.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const choral = Object.entries(packs).filter(([, text]) => /^kind:\s*choral\s*$/m.test(text));
const licenceFile = readFileSync(new URL('../src/piece/packs/CHORAL-LICENSE.md', import.meta.url), 'utf8');

/** The value of a header line, trimmed, or undefined when the pack does not have it. */
const header = (text: string, name: string): string | undefined =>
  new RegExp(`^${name}:\\s*(.+)$`, 'm').exec(text)?.[1].trim();

/** Absolute start of a score note, in ticks from the beginning of the piece. */
const startOf = (score: Score, note: { bar: number; tick: number }): number => score.bars[note.bar].start + note.tick;

it('gives every choral pack its source and licence headers and keeps lyrics out', () => {
  expect(choral.length).toBeGreaterThan(0);
  for (const [path, text] of choral) {
    expect(header(text, 'title'), path).toBeTruthy();
    expect(header(text, 'composer'), path).toBeTruthy();
    expect(header(text, 'source'), path).toMatch(/https:\/\//);
    expect(header(text, 'licence') ?? header(text, 'license'), path).toBeTruthy();
    expect(header(text, 'redistributable'), path).toBe('yes');
    expect(header(text, 'verified'), path).toBe('sources');
    expect(header(text, 'pitch-mode'), path).toBe('sounding');
    // Every bundled choral pack has its own attribution entry.
    expect(licenceFile, path).toContain(path.split('/').pop()!);
    expect(licenceFile, path).toContain(header(text, 'title')!);
    // No words are ever carried: choral mode sings la, solfège or note names.
    expect(text, path).not.toMatch(/^\s*[Ww]:/m);
    expect(text, path).not.toMatch(/^\s*[Ll]yric\s*:/m);

    const { score, diagnostics } = compile(text);
    expect(
      diagnostics.filter((d) => d.level === 'error'),
      path,
    ).toEqual([]);
    expect(isChoral(score!), path).toBe(true);
    expect(
      score!.notes.every((note) => note.lyric === undefined),
      path,
    ).toBe(true);
  }
});

it('compiles Frère Jacques into four monophonic parts on the source range G3–A4', () => {
  const { score, diagnostics } = compile(frereJacques);
  expect(diagnostics).toEqual([]);
  const s = score!;
  expect(s.voices.map((voice) => voice.name)).toEqual(['p1', 'p2', 'p3', 'p4']);
  expect(s.bars.map((bar) => bar.number)).toEqual([...Array(14)].map((_, i) => i + 1));
  expect(s.bars[13]).toMatchObject({ num: 5, den: 4 });

  const parts = choralParts(s);
  expect(parts.map((part) => part.voice)).toEqual(['p1', 'p2', 'p3', 'p4']);
  expect(parts.map((part) => part.notes.length)).toEqual([32, 32, 32, 32]);
  // The same eight-bar entry, staggered by two bars in performance order.
  expect(parts.map((part) => [part.notes[0].bar, part.notes[0].beat])).toEqual([
    [0, 0],
    [2, 8],
    [4, 16],
    [6, 24],
  ]);
  for (const part of parts) {
    expect(partRange(part.notes), part.voice).toEqual({ lowMidi: 55, highMidi: 69 });
    // One note at a time, with no overlap into the next note of the same voice.
    const notes = part.notes.slice().sort((a, b) => startOf(s, a) - startOf(s, b));
    for (let i = 0; i < notes.length; i++) {
      if (i === 0) continue;
      const previous = notes[i - 1];
      expect(startOf(s, notes[i]), `${part.voice} at ${startOf(s, notes[i])}`).toBeGreaterThanOrEqual(
        startOf(s, previous) + Math.round(previous.dur * s.ppq),
      );
    }
  }
  // One complete statement of the round, with no repeat: every entry finishes.
  expect(s.playOrder).toEqual([...Array(14)].map((_, i) => i));
});

it('matches every part, pitch, onset and length against its own Wikimedia MIDI track', () => {
  const s = compile(frereJacques).score!;
  const bytes = readFileSync(new URL('./fixtures/choral/frere-jacques.mid', import.meta.url));
  // The copied fixture is the manifest's verified source file, not a re-render.
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(
    '964715dce3df2489eb66e2c5a7106c8be525718dfc0b8392df3725eb25ce1d76',
  );
  const midi = readMidi(bytes);
  expect(midi.division).toBe(960);
  expect(midi.timeSignatures.map((time) => [time.tick, time.num, time.den])).toEqual([
    [0, 4, 4],
    [49920, 5, 4],
  ]);
  const tracks = [...new Set(midi.notes.map((note) => note.track))].sort((a, b) => a - b);
  const parts = choralParts(s);
  expect(tracks).toHaveLength(parts.length);

  const at = (beat: number, midiPitch: number, beats: number) => `${beat}:${midiPitch}:${beats}`;
  tracks.forEach((track, index) => {
    const part = parts[index],
      fromMidi = midi.notes
        .filter((note) => note.track === track)
        .map((note) => at(note.tick / midi.division, note.midi, note.dur / midi.division))
        .sort(),
      fromScore = part.notes.map((note) => at(startOf(s, note) / s.ppq, note.midi, note.dur)).sort();
    expect(fromScore, `part ${part.voice} against MIDI track ${track}`).toEqual(fromMidi);
  });
});
