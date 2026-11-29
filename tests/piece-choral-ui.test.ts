import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import frereJacques from '../src/piece/packs/frere-jacques.piece.txt?raw';
import gymnopedie from '../src/piece/packs/gymnopedie-1.piece.txt?raw';
import { compile } from '../src/piece/notation';
import { choralParts } from '../src/piece/choral';
import { choralTimbre } from '../src/piece/choral-playback';
import { CHOIR_PACKS, CHOIR_STAGES, CHOIR_TIERS } from '../src/piece/curriculum';
import { noteName } from '../src/piece/score';
import {
  CHOIR_STACK_ID,
  choralExercise,
  choralRangeText,
  choralStackExercise,
  choralUnitId,
  choralUnits,
  choralVoiceOf,
  choirEntries,
  choirListHtml,
  choirPartsHtml,
  choirSetting,
  choirShiftOptions,
  choirSongOptionsHtml,
  isChoralText,
  lowToHighParts,
  octaveShiftText,
  partTitle,
  suggestNextPart,
} from '../src/piece/choral-view';
import { recordPartSung, sungVoices, type ChoralShifts } from '../src/piece/choral-progress';
import { parsePieceProgress } from '../src/piece/progress';
import { pieceMarkup } from '../src/piece/view';

/** Every bundled pack as a `ChoirPackRef`, keyed by its file name. */
const allPacks = Object.entries(
  import.meta.glob('../src/piece/packs/*.piece.txt', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
).map(([path, text]) => ({ id: path.split('/').pop()!.replace('.piece.txt', ''), text }));

const score = compile(frereJacques).score!,
  parts = choralParts(score),
  unitFor = (voice: string) => choralUnits(score).find((u) => u.id === choralUnitId(voice))!,
  tenor = { lowMidi: 48, highMidi: 69 },
  view = (over: Partial<Parameters<typeof choirPartsHtml>[0]> = {}) => ({
    parts,
    sung: [],
    shifts: {} as ChoralShifts,
    piece: 'frere-jacques',
    selected: 'p1',
    range: tenor,
    key: score.key,
    ...over,
  });

describe('the Choir section is Singing only', () => {
  it('recognises a choral pack and leaves ordinary pieces alone', () => {
    expect(isChoralText(frereJacques)).toBe(true);
    expect(isChoralText(gymnopedie)).toBe(false);
    expect(isChoralText('not a piece')).toBe(false);
  });

  it('offers the registered packs in teaching order, with their part counts', () => {
    const entries = choirEntries([
      { id: 'gymnopedie-1', text: gymnopedie },
      { id: 'frere-jacques', text: frereJacques },
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: 'frere-jacques',
      title: 'Frère Jacques',
      composer: 'Traditional French round',
      parts: 4,
      tier: 0,
    });
    expect(CHOIR_TIERS[entries[0].tier]).toBe('Rounds and canons');
    // A registered pack that is missing or no longer choral is simply not offered.
    expect(choirEntries([{ id: 'frere-jacques', text: gymnopedie }])).toEqual([]);
    expect(choirEntries([])).toEqual([]);
  });

  it('lists the choral packs under the Singing course list only when they are registered', () => {
    const entries = choirEntries([{ id: 'frere-jacques', text: frereJacques }]),
      html = choirListHtml(entries, 'frere-jacques', CHOIR_TIERS);
    expect(html).toContain('Choir · Rounds and canons');
    expect(html).toContain('data-choir="frere-jacques"');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('4 parts · Traditional French round');
    expect(choirListHtml([], '', CHOIR_TIERS)).toBe('');
  });

  it('offers every registered pack in a tiered song menu, with the open one selected and none disabled', () => {
    const entries = choirEntries(allPacks);
    // All ten bundled choral packs compile and are offered, in teaching order.
    expect(entries).toHaveLength(10);
    expect(entries.map((entry) => entry.id)).toEqual(CHOIR_PACKS.map((pack) => pack.id));
    const html = choirSongOptionsHtml(entries, 'amazing-grace', CHOIR_TIERS);
    for (const tier of new Set(entries.map((entry) => entry.tier)))
      expect(html).toContain(`<optgroup label="${CHOIR_TIERS[tier]}">`);
    expect(html.match(/<optgroup/g)).toHaveLength(new Set(entries.map((entry) => entry.tier)).size);
    expect(html.match(/<option/g)).toHaveLength(10);
    expect(html.match(/ selected/g)).toHaveLength(1);
    expect(html).toContain('<option value="amazing-grace" selected>Amazing Grace (4 parts)</option>');
    expect(html).toContain('<option value="frere-jacques">Frère Jacques (4 parts)</option>');
    // Choosing a song only loads it, so no song is ever disabled.
    expect(html).not.toContain('disabled');
  });

  it('keeps the Choir song menu inside the Choir section, beside the part octave menu', () => {
    const page = pieceMarkup(),
      start = page.indexOf('id="piece-choir"'),
      end = page.indexOf('</section>', start),
      choir = page.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(choir).toContain('id="choir-song"');
    expect(choir).toContain('aria-label="Choir piece"');
    expect(choir).toMatch(/class="choir-controls">[\s\S]*id="choir-song"[\s\S]*id="choir-shift"/);
  });
});

describe('a choral pack as parts', () => {
  it('gives one listen step and one step per declared part, lowest first, at the written tempo', () => {
    const units = choralUnits(score);
    expect(units.map((u) => u.id)).toEqual([
      CHOIR_STACK_ID,
      choralUnitId('p1'),
      choralUnitId('p2'),
      choralUnitId('p3'),
      choralUnitId('p4'),
    ]);
    expect(CHOIR_STAGES[units[0].stage]).toBe('Hear the stack');
    expect(CHOIR_STAGES[units[1].stage]).toBe('Sing the parts');
    for (const u of units) {
      expect(u.rungs).toEqual([1]);
      expect(u.certify).toEqual([]);
      expect(u.hands).toEqual(['R']);
      expect(u.bars).toEqual(score.playOrder);
    }
    expect(units.slice(1).map((u) => u.title)).toEqual(['Part 1', 'Part 2', 'Part 3', 'Part 4']);
    expect(choralVoiceOf('choral:p3')).toBe('p3');
    expect(choralVoiceOf('sing-phrase:1-2')).toBeUndefined();
  });

  it('takes its notes from the named part, never the top right-hand note', () => {
    const p2 = parts.find((part) => part.voice === 'p2')!,
      ex = choralExercise(score, unitFor('p2'), 0);
    expect(ex.instrument).toBe('voice');
    expect(ex.transposedSemitones).toBeUndefined();
    expect(ex.events.map((e) => e.beat)).toEqual(p2.notes.map((n) => n.beat));
    expect(ex.events.map((e) => e.notes[0].midi)).toEqual(p2.notes.map((n) => n.midi));
    expect(ex.events.every((e) => e.notes.length === 1 && e.grade === 'pitch')).toBe(true);
    // No lyric ever reaches the lane, even if a malformed pack carried one.
    expect(JSON.stringify(ex)).not.toContain('lyric');
  });

  it('moves a part by whole octaves and keeps its rhythm exactly', () => {
    const written = choralExercise(score, unitFor('p1'), 0),
      down = choralExercise(score, unitFor('p1'), -12),
      up = choralExercise(score, unitFor('p1'), 12);
    expect(down.events.map((e) => e.beat)).toEqual(written.events.map((e) => e.beat));
    expect(up.events.map((e) => e.notes[0].dur)).toEqual(written.events.map((e) => e.notes[0].dur));
    expect(down.events.map((e) => e.notes[0].midi)).toEqual(written.events.map((e) => e.notes[0].midi - 12));
    expect(up.events.map((e) => e.notes[0].midi)).toEqual(written.events.map((e) => e.notes[0].midi + 12));
    expect(down.transposedSemitones).toBe(-12);
  });

  it('shows the whole stack on the lane without grading a single note', () => {
    const stack = choralStackExercise(score);
    expect(stack.instrument).toBe('voice');
    expect(stack.events.every((e) => e.grade === 'none')).toBe(true);
    expect(stack.events.flatMap((e) => e.notes)).toHaveLength(parts.reduce((n, part) => n + part.notes.length, 0));
  });
});

describe('the part list and the range gained', () => {
  it('offers the next part upward and asks for an octave only when that is what fits', () => {
    expect(suggestNextPart(parts, [], tenor)?.voice).toBe('p1');
    expect(suggestNextPart(parts, ['p1'], tenor)?.voice).toBe('p2');
    expect(suggestNextPart(parts, ['p1', 'p2', 'p3'], tenor)?.voice).toBe('p4');
    expect(suggestNextPart(parts, ['p1', 'p2', 'p3', 'p4'], tenor)).toBeUndefined();
    // A high part that only fits an octave down is offered at that octave.
    const soprano = { lowMidi: 60, highMidi: 81 },
      high = parts.map((part) => ({
        ...part,
        notes: part.notes.map((note) => ({ ...note, midi: note.midi + 12 })),
        lowMidi: part.lowMidi + 12,
        highMidi: part.highMidi + 12,
      }));
    expect(suggestNextPart(high, [], soprano)?.octaveShift).toBe(0);
    const low = { lowMidi: 43, highMidi: 70 },
      lowOffer = suggestNextPart(high, [], low);
    expect(lowOffer?.voice).toBe('p1');
    expect(lowOffer?.octaveShift).toBe(-12);
  });

  it('offers the next part up once a part is actually sung', () => {
    const now = Date.UTC(2026, 10, 28, 18),
      voices = parts.map((part) => part.voice);
    let progress = parsePieceProgress(null);
    const sing = (voice: string) => {
      progress = recordPartSung(progress, {
        piece: 'frere-jacques',
        voice,
        now,
        result: { trusted: true, score: 0.9 },
        comfortable: true,
      }).progress;
    };
    sing('p1');
    expect(sungVoices(progress, 'frere-jacques', voices)).toEqual(['p1']);
    expect(suggestNextPart(parts, sungVoices(progress, 'frere-jacques', voices), tenor)).toMatchObject({
      voice: 'p2',
      octaveShift: 0,
    });
    sing('p2');
    expect(sungVoices(progress, 'frere-jacques', voices)).toEqual(['p1', 'p2']);
    expect(suggestNextPart(parts, sungVoices(progress, 'frere-jacques', voices), tenor)?.voice).toBe('p3');
  });

  it('paints one row per part, lowest first, marking the sung ones and the next part', () => {
    const html = choirPartsHtml(view({ sung: ['p1'], selected: 'p2', suggested: 'p2' }));
    expect(html.match(/data-part=/g)).toHaveLength(4);
    expect(html.indexOf('data-part="p1"')).toBeLessThan(html.indexOf('data-part="p2"'));
    expect(html).toContain('aria-pressed="true"');
    expect(html).toMatch(/data-part="p1"[^>]*class="choir-part sung"|class="choir-part sung"[^>]*data-part="p1"/);
    expect(html).toContain('sung · as written');
    expect(html).toContain('next part');
    expect(html).toContain('G3–A4');
    // The written shift is shown for every part, and an octave shift moves the row's range.
    const moved = choirPartsHtml(view({ sung: ['p2'], shifts: { 'frere-jacques|p2': 12 } }));
    expect(moved).toContain('an octave up');
    expect(moved).toContain('G4–A5');
  });

  it('offers exactly the three octave choices, each with the range it would sound', () => {
    const part = parts[0],
      html = choirShiftOptions(part, 12, score.key);
    expect(html.match(/<option/g)).toHaveLength(3);
    for (const value of [-12, 0, 12]) expect(html).toContain(`value="${value}"`);
    expect(html).toContain('selected');
    expect(html).toContain(choralRangeText(part.lowMidi + 12, part.highMidi + 12, score.key));
    expect(octaveShiftText(-12)).toBe('an octave down');
    expect(octaveShiftText(0)).toBe('as written');
    expect(octaveShiftText(12)).toBe('an octave up');
  });

  it('sings a completed part on the choir and keeps every other part on the guitar', () => {
    const setting = choirSetting(view({ sung: ['p1'], shifts: { 'frere-jacques|p1': 12 } }));
    expect(setting.shifts).toMatchObject({ p1: 12, p2: 0, p3: 0, p4: 0 });
    expect(choralTimbre('p1', setting)).toBe('choir');
    expect(choralTimbre('p2', setting)).toBe('guitar');
    // The part list offers the same shifts the stack uses.
    expect(setting.unreachable).toEqual([]);
    // A part that was actually sung always sings, even when the saved range cannot reach it; open parts stay guitar.
    const narrow = choirSetting(view({ sung: ['p1'], range: { lowMidi: 45, highMidi: 65 } }));
    expect(narrow.unreachable).not.toContain('p1');
    expect(narrow.unreachable).toEqual(expect.arrayContaining(['p2', 'p3', 'p4']));
    expect(choralTimbre('p1', narrow)).toBe('choir');
    expect(choralTimbre('p2', narrow)).toBe('guitar');
  });

  it('names parts plainly and never with a number it does not know', () => {
    expect(partTitle(0, 'p1')).toBe('Part 1');
    expect(partTitle(3, 'p4')).toBe('Part 4');
    expect(partTitle(0, 'sop')).toBe('Soprano');
    expect(partTitle(1, 'alt')).toBe('Alto');
    expect(partTitle(2, 'ten')).toBe('Tenor');
    expect(partTitle(3, 'bas')).toBe('Bass');
    expect(partTitle(2, 'other')).toBe('Part 3');
    expect(lowToHighParts(parts).map((p) => p.voice)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('spells a range in the piece’s own key and reads the same as the lane', () => {
    expect(choralRangeText(55, 69)).toBe('G3–A4');
    expect(noteName(55, 0)).toBe('G3');
    const flat = choralRangeText(58, 63, -3);
    expect(flat).toBe('B♭3–E♭4');
  });
});

describe('the Choir is wired to the existing Singing take flow', () => {
  const source = readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8'),
    block = (from: string, to: string) => {
      const a = source.indexOf(from);
      expect(a, `${from} is in main.ts`).toBeGreaterThan(-1);
      const b = source.indexOf(to, a);
      expect(b, `${to} follows ${from}`).toBeGreaterThan(a);
      return source.slice(a, b);
    };

  it('keeps choral packs out of the piano and guitar picker', () => {
    expect(block('const pickerPacks =', 'const stagesNow')).toContain('isChoralText(p.text)');
    expect(block('function paintPicker', 'function paintVerified')).toContain('pickerPacks(all)');
  });

  it('sings a part at its saved shift and records it through recordPartSung', () => {
    expect(block('const stepExercise =', 'function selectUnit')).toContain('choirExerciseFor(unit)');
    expect(block('function choirExerciseFor', '}')).toContain('choirShift(voice)');
    expect(block('function answerChoralPart', 'function answer(comfortable')).toContain('recordPartSung(progress');
    expect(block('function answerChoralPart', 'function answer(comfortable')).toContain('shift: choirShift(voice)');
    // The next part is offered, never started: no take and no microphone in the answer.
    expect(block('function answerChoralPart', 'function answer(comfortable')).not.toMatch(
      /start\('practice'\)|audio\.start/,
    );
  });

  it('saves each part’s octave shift in piece.input.v1 through withChoralShift and saveInput', () => {
    const save = block('function saveChoralShift', 'const choirPartsNow');
    expect(save).toContain('withChoralShift(inputPrefs');
    expect(save).toContain('saveInput()');
  });

  it('opens the microphone only from the explicit Sing part / Listen tap', () => {
    expect(block("el('choir-parts').onclick", "el<HTMLSelectElement>('choir-shift')")).not.toMatch(
      /audio\.start|start\('practice'\)|startRangeCheck/,
    );
    expect(
      block("el<HTMLSelectElement>('choir-shift').onchange", "for (const id of ['course-list', 'map-body'])"),
    ).not.toMatch(/audio\.start|start\('practice'\)|startRangeCheck/);
    expect(block('function hearStack', '/** The range-check flow')).not.toMatch(
      /audio\.start|start\('practice'\)|startRangeCheck|microphone/,
    );
    expect(block("el('piece-start').onclick", "el('piece-place').onclick")).toContain("start('practice')");
    expect(source.match(/audio\.startRangeCheck\(/g) ?? []).toHaveLength(1);
  });

  it('names the Choir’s target notes lavender, the colour the lane draws them, and never green', () => {
    const help = block('function voiceLaneHelp', 'function paintLaneHelp'),
      voiceLaneHelp = new Function(`${help}; return voiceLaneHelp;`)() as () => string;
    expect(voiceLaneHelp()).toContain('lavender target notes show the melody');
    expect(voiceLaneHelp()).not.toMatch(/green/i);
    expect(voiceLaneHelp()).toContain('your voice is the amber line');
    // Singing and the Choir both take this branch; the piano and guitar help lines keep their own colours.
    const paint = block('function paintLaneHelp', 'const heard');
    expect(paint).toContain('? voiceLaneHelp()');
    expect(paint).toContain('Left hand blue · right hand green');
    expect(paint).toContain('blue is bass, green is melody');
  });

  it('shows the range gained across every registered choral pack as one line', () => {
    expect(block('const choirRangeSets', 'const toleranceKey')).toContain('choirEntries(packs())');
    expect(block('const choirRangeSets', 'const toleranceKey')).toContain('totalPartsSung(progress, choirRangeSets())');
    expect(block('function paintChoir', 'function hearStack')).toContain("text('choir-range'");
  });

  it('puts a visible Choir tab in the stage switcher, beside Singing and outside the drawer', () => {
    const page = pieceMarkup(),
      tab = page.indexOf('id="stage-inst-choir"'),
      voice = page.indexOf('id="stage-inst-voice"'),
      drawer = page.indexOf('<dialog id="piece-drawer"');
    expect(tab).toBeGreaterThan(voice);
    expect(tab).toBeLessThan(drawer);
    expect(page).toMatch(/id="stage-inst-choir"[^>]*>Choir<\/button>/);
  });

  it('opens the first choral piece with a part still to sing from the Choir tab, without the microphone', () => {
    const open = block('const openChoir', "el('stage-inst-choir').onclick");
    expect(open).toContain('choirEntries(packs())');
    expect(open).toContain('loadPack(target.id)');
    expect(open).not.toMatch(/audio\.start|start\('practice'\)|startRangeCheck/);
    expect(source).toContain("el('stage-inst-choir').onclick = openChoir");
    // The tab is pressed only inside the Choir, Singing only outside it, and the tab locks during a take.
    expect(source).toContain("el('stage-inst-choir').setAttribute('aria-pressed', String(isChoir()))");
    expect(source).toContain("String(instrument === 'voice' && !isChoir())");
    expect(source).toMatch(/'stage-inst-voice',\s*'stage-inst-choir'/);
  });

  it('lets the Singing tab leave the Choir instead of doing nothing', () => {
    expect(block('const stageSwitch =', "el('stage-inst-guitar').onclick")).toContain('leaveChoir(target)');
  });

  it('reaches the choir through Singing’s own course list', () => {
    expect(block('function paintCourse', 'function lessonJourneyUnits')).toContain('choirListHtml(');
    expect(source).toMatch(/isChoir\(\)\s*\?\s*sUnits/);
    expect(source).toMatch(/isChoir\(\)\s*\?\s*CHOIR_STAGES/);
  });
});
