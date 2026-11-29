import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import donaNobisPacem from '../src/piece/packs/dona-nobis-pacem.piece.txt?raw';
import frereJacques from '../src/piece/packs/frere-jacques.piece.txt?raw';
import praiseGodOld100th from '../src/piece/packs/praise-god-old-100th.piece.txt?raw';
import tallisCanon from '../src/piece/packs/tallis-canon.piece.txt?raw';
import vivaLaMusica from '../src/piece/packs/viva-la-musica.piece.txt?raw';
import { choralParts, isChoral, partRange, type ChoralPart } from '../src/piece/choral';
import { CHOIR_PACKS } from '../src/piece/curriculum';
import { readMidi, type MidiFile } from '../src/piece/midi';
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

/** Read a copied fixture and check that it is the manifest's verified source file, not a re-render. */
const fixture = (name: string, sha256: string): MidiFile => {
  const bytes = readFileSync(new URL(`./fixtures/choral/${name}`, import.meta.url));
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256);
  return readMidi(bytes);
};

/** The MIDI track's notes whose onsets lie in the trimmed span [from, to), in beats. */
const trackNotes = (midi: MidiFile, track: number, from: number, to: number) =>
  midi.notes.filter(
    (note) => note.track === track && note.tick / midi.division >= from - 0.001 && note.tick / midi.division < to,
  );

/**
 * Compare one part with its own MIDI track inside the trimmed span, by pitch and onset only. The source MIDI
 * articulates notes short of their written length, so lengths are not compared; the PLAN's choral cross-check is
 * pitch plus onset. Both sides are measured from the part's first kept note.
 */
const expectPartMatchesTrack = (part: ChoralPart, midi: MidiFile, track: number, from: number, to: number) => {
  const notes = trackNotes(midi, track, from, to);
  expect(notes.length, `${part.voice} note count`).toBe(part.notes.length);
  const midiBase = notes[0].tick / midi.division,
    scoreBase = part.notes[0].beat,
    key = (beat: number, midiPitch: number) => `${beat.toFixed(2)}:${midiPitch}`,
    fromMidi = notes.map((note) => key(note.tick / midi.division - midiBase, note.midi)).sort(),
    fromScore = part.notes.map((note) => key(note.beat - scoreBase, note.midi)).sort();
  expect(fromScore, `${part.voice} against MIDI track ${track}`).toEqual(fromMidi);
};

/** No chord and no overlapping notes inside one voice. */
const expectMonophonic = (part: ChoralPart) => {
  const notes = part.notes.slice().sort((a, b) => a.beat - b.beat);
  for (let i = 1; i < notes.length; i++)
    expect(notes[i].beat, `${part.voice} at ${notes[i].beat}`).toBeGreaterThanOrEqual(
      notes[i - 1].beat + notes[i - 1].dur - 1e-6,
    );
};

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

it('keeps the three Dona nobis pacem entries and drops the doubling track', () => {
  const { score, diagnostics } = compile(donaNobisPacem);
  expect(diagnostics).toEqual([]);
  const s = score!;
  expect(s.voices.map((voice) => voice.name)).toEqual(['p1', 'p2', 'p3']);
  expect(s.bars).toHaveLength(20);
  expect(s.bars.every((bar) => bar.num === 6 && bar.den === 4)).toBe(true);
  expect(s.playOrder).toEqual([...Array(20)].map((_, i) => i));

  const parts = choralParts(s);
  expect(parts.map((part) => part.voice)).toEqual(['p1', 'p2', 'p3']);
  expect(parts.map((part) => part.notes.length)).toEqual([57, 57, 57]);
  // The three entries are the same twelve-bar melody, four bars (24 beats) apart.
  expect(parts.map((part) => [part.notes[0].bar, part.notes[0].beat])).toEqual([
    [0, 0],
    [4, 24],
    [8, 48],
  ]);
  expect(parts.map((part) => partRange(part.notes))).toEqual([
    { lowMidi: 48, highMidi: 62 },
    { lowMidi: 48, highMidi: 72 },
    { lowMidi: 48, highMidi: 62 },
  ]);
  for (const part of parts) expectMonophonic(part);

  const midi = fixture('dona-nobis-pacem.mid', 'be5f0f60d988592b044af5b9b3cbf7df5011f0f7fe6a180f6d016082275822b8');
  expect(midi.division).toBe(384);
  // Four sounding tracks: the three entries plus the spare octave doubling (track 4), which is not transcribed.
  expect([...new Set(midi.notes.map((note) => note.track))].sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  expectPartMatchesTrack(parts[0], midi, 1, 0.5, 72.5);
  expectPartMatchesTrack(parts[1], midi, 2, 24.5, 96.5);
  expectPartMatchesTrack(parts[2], midi, 3, 48.5, 120.5);
});

it('compiles Viva, viva la musica as three equal parts on the source range C4–D5', () => {
  const { score, diagnostics } = compile(vivaLaMusica);
  expect(diagnostics).toEqual([]);
  const s = score!;
  expect(s.bars).toHaveLength(11);
  expect(s.bars.every((bar) => bar.num === 4 && bar.den === 4)).toBe(true);
  expect(s.playOrder).toEqual([...Array(11)].map((_, i) => i));

  const parts = choralParts(s);
  expect(parts.map((part) => part.voice)).toEqual(['p1', 'p2', 'p3']);
  expect(parts.map((part) => part.notes.length)).toEqual([39, 31, 23]);
  // The same six-bar melody, entering two bars (8 beats) apart.
  expect(parts.map((part) => [part.notes[0].bar, part.notes[0].beat])).toEqual([
    [0, 0],
    [2, 8],
    [4, 16],
  ]);
  for (const part of parts) {
    expect(partRange(part.notes)).toEqual({ lowMidi: 60, highMidi: 74 });
    expectMonophonic(part);
  }

  const midi = fixture('viva-la-musica.mid', '11f4bee11450c27ec68e40ef4bc9afc17a95ab0d617ffb85a2f83106d5eb52ed');
  expect(midi.division).toBe(256);
  expectPartMatchesTrack(parts[0], midi, 1, 0, 44.5);
  expectPartMatchesTrack(parts[1], midi, 2, 8, 44.5);
  expectPartMatchesTrack(parts[2], midi, 3, 16, 44.5);
});

it("keeps verse 1 only of Tallis' Canon, with soprano, alto, tenor and bass in track order", () => {
  const { score, diagnostics } = compile(tallisCanon);
  expect(diagnostics).toEqual([]);
  const s = score!;
  expect(s.bars).toHaveLength(9);
  expect(s.bars[0].ticks).toBe(s.ppq);
  expect(s.bars[8].ticks).toBe(3 * s.ppq);
  expect(s.playOrder).toEqual([...Array(9)].map((_, i) => i));

  const parts = choralParts(s);
  expect(parts.map((part) => part.voice)).toEqual(['sop', 'alt', 'ten', 'bas']);
  // One verse: the same 32-note melody in every part, and no later verse is carried.
  expect(parts.map((part) => part.notes.length)).toEqual([32, 32, 32, 32]);
  expect(parts.map((part) => partRange(part.notes))).toEqual([
    { lowMidi: 62, highMidi: 74 },
    { lowMidi: 55, highMidi: 67 },
    { lowMidi: 50, highMidi: 62 },
    { lowMidi: 43, highMidi: 57 },
  ]);
  for (const part of parts) expectMonophonic(part);

  const midi = fixture('tallis-canon.mid', '72fe937a73ea1d2569dcbdd6d49d67666c6982e4d7e3f70d3ba21701f291cf14');
  expect(midi.division).toBe(480);
  expect(midi.timeSignatures.map((time) => [time.num, time.den])).toEqual([[4, 4]]);
  // Tracks 1–4 are S, A, T and B; only verse 1 (beats 8–39) is transcribed.
  for (let i = 0; i < 4; i++) expectPartMatchesTrack(parts[i], midi, i + 1, 8, 40);
  expect(midi.notes.filter((note) => note.track === 1).length).toBeGreaterThan(32);
});

it('keeps one full verse of Old 100th in four monophonic SATB parts, tracks S, A, T, B', () => {
  const { score, diagnostics } = compile(praiseGodOld100th);
  expect(diagnostics).toEqual([]);
  const s = score!;
  // One verse of 52 quarter-notes in thirteen 4/4 bars, with no introduction and no later repeat.
  expect(s.bars).toHaveLength(13);
  expect(s.bars.every((bar) => bar.num === 4 && bar.den === 4)).toBe(true);
  expect(s.playOrder).toEqual([...Array(13)].map((_, i) => i));

  const parts = choralParts(s);
  expect(parts.map((part) => part.voice)).toEqual(['sop', 'alt', 'ten', 'bas']);
  expect(parts.map((part) => part.notes.length)).toEqual([32, 33, 34, 33]);
  expect(parts.map((part) => partRange(part.notes))).toEqual([
    { lowMidi: 62, highMidi: 74 },
    { lowMidi: 59, highMidi: 67 },
    { lowMidi: 54, highMidi: 64 },
    { lowMidi: 43, highMidi: 55 },
  ]);
  for (const part of parts) expectMonophonic(part);

  const midi = fixture('praise-god-old-100th.mid', '972c266c091bc8174abcd21f6826730cf9e6f817e9c18abd91a211e63ee7cb6c');
  expect(midi.division).toBe(480);
  expect(midi.timeSignatures.map((time) => [time.num, time.den])).toEqual([[4, 4]]);
  expect([...new Set(midi.notes.map((note) => note.track))].sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  // The whole verse, from its first onset at beat 0 to the end of its last note at beat 52.
  for (let i = 0; i < 4; i++) expectPartMatchesTrack(parts[i], midi, i + 1, 0, 52);
});

it('offers the four rounds, then Old 100th as the first hymn, in the Choir curriculum', () => {
  expect(CHOIR_PACKS.map((pack) => pack.id)).toEqual([
    'frere-jacques',
    'dona-nobis-pacem',
    'viva-la-musica',
    'tallis-canon',
    'praise-god-old-100th',
  ]);
  expect(CHOIR_PACKS.map((pack) => pack.tier)).toEqual([0, 0, 0, 0, 1]);
});
