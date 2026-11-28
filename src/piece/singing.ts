import { chunks, type Chunk } from './analysis';
import { LADDER, repeats, type Unit } from './curriculum';
import { fromBars, toEvents, type Exercise, type XEvent, type XNote } from './exercise';
import { performedBeat, type Score, type ScoreNote } from './score';
import { transposeExercise, transposeSemitones, type VoiceRange } from './voice-range';

/** The four singing stages, in teaching order. */
export const SINGING_STAGES = ['Hear the melody', 'Phrases', 'Joins', 'Sections and the whole piece'];

/** One note of the monophonic vocal line, placed in beats from the first requested bar. */
export interface MelodyNote {
  /** Bar index in the score. */
  bar: number;
  tick: number;
  /** Beat from the start of the requested bars, with the bar's own swing applied. */
  beat: number;
  /** Length in beats, clipped to the end of the requested bars. */
  dur: number;
  midi: number;
  lyric?: string;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const barsLabel = (score: Score, from: number, to: number) =>
  from === to ? `Bar ${score.bars[from].number}` : `Bars ${score.bars[from].number}–${score.bars[to].number}`;

/**
 * The top right-hand note at each onset in the requested bars, in score order: the melody a singer carries.
 * A chord on the melody staff contributes its highest note, so the line stays monophonic. Written durations and any
 * user-supplied lyric stay with the note they belong to.
 */
export function melodyFromScore(score: Score, bars: number[]): MelodyNote[] {
  const melody: MelodyNote[] = [];
  let offset = 0;
  for (const index of bars) {
    const bar = score.bars[index];
    if (!bar) continue;
    const top = new Map<number, ScoreNote>();
    for (const note of score.notes) {
      if (note.bar !== index || note.hand !== 'R') continue;
      const found = top.get(note.tick);
      if (!found || note.midi > found.midi) top.set(note.tick, note);
    }
    for (const tick of [...top.keys()].sort((a, b) => a - b)) {
      const note = top.get(tick)!,
        start = performedBeat(bar, note.tick, score.ppq),
        end =
          note.tick + note.dur <= bar.ticks
            ? performedBeat(bar, note.tick + note.dur, score.ppq)
            : (note.tick + note.dur) / score.ppq;
      melody.push({
        bar: index,
        tick: note.tick,
        beat: offset + start,
        dur: Math.max(0.05, end - start),
        midi: note.midi,
        ...(note.lyric === undefined ? {} : { lyric: note.lyric }),
      });
    }
    offset += bar.ticks / score.ppq;
  }
  for (const note of melody) note.dur = Math.min(note.dur, offset - note.beat);
  return melody;
}

/**
 * Listen, phrase, join, section and whole-piece steps for singing any piece. The ladder is the standard Pieces
 * ladder; phrases are the piece's own phrase boundaries, and a section or phrase without a melody is not a step.
 */
export function singingUnits(score: Score, goalBpm = score.tempo.bpm): Unit[] {
  const units: Unit[] = [],
    parts = chunks(score),
    phraseIds = new Map<Chunk, string>();

  units.push({
    id: 'sing-listen',
    kind: 'listen',
    stage: 0,
    title: 'Hear the melody',
    goal: `Listen once at ${goalBpm} BPM. Follow the tune; the accompaniment only supports it.`,
    why: `${score.meta.title}${score.meta.composer ? ` · ${score.meta.composer}` : ''}. One voice carries the melody.`,
    bars: score.playOrder,
    hands: ['R'],
    requires: [],
    rungs: [1],
    certify: [],
    goalBpm,
  });

  for (const chunk of parts) {
    if (!melodyFromScore(score, range(chunk.from, chunk.to)).length) continue;
    const id = `sing-phrase:${score.bars[chunk.from].number}-${score.bars[chunk.to].number}`;
    phraseIds.set(chunk, id);
    units.push({
      id,
      kind: 'hand',
      stage: 1,
      title: `${barsLabel(score, chunk.from, chunk.to)} · melody`,
      goal: 'Sing the phrase alone, in tune and in time. Breathe where the phrase allows it.',
      why: 'A phrase is short enough to hear as one shape and long enough to carry a breath.',
      bars: range(chunk.from, chunk.to),
      hands: ['R'],
      requires: [],
      rungs: LADDER,
      certify: [0.8, 1],
      goalBpm,
    });
  }

  const chunkOf = (bar: number) => parts.find((chunk) => bar >= chunk.from && bar <= chunk.to),
    joins = new Set<string>();
  for (let i = 1; i < score.playOrder.length; i++) {
    const a = score.playOrder[i - 1],
      b = score.playOrder[i],
      ca = chunkOf(a),
      cb = chunkOf(b);
    if (!ca || !cb || (ca === cb && b === a + 1)) continue;
    const first = phraseIds.get(ca),
      second = phraseIds.get(cb);
    if (!first || !second) continue;
    const id = `sing-seam:${score.bars[a].number}-${score.bars[b].number}`;
    if (joins.has(id)) continue;
    joins.add(id);
    units.push({
      id,
      kind: 'seam',
      stage: 2,
      title: `Join bars ${score.bars[a].number} → ${score.bars[b].number}`,
      goal: b < a ? 'Carry the tune across the repeat without a breath.' : 'Cross into the next phrase without a gap.',
      why: 'A join is where a phrase otherwise ends with a pause.',
      bars: [a, b],
      hands: ['R'],
      requires: [...new Set([first, second])].map((id) => ({ id, at: 0.7 })),
      rungs: LADDER,
      certify: [0.8, 1],
      goalBpm,
    });
  }

  const sections = score.sections.length
      ? score.sections
      : [{ name: 'Piece', from: 0, to: score.bars.length - 1, note: '' }],
    sectionSteps: { id: string; at: number }[] = [];
  for (const section of sections) {
    const bars = range(section.from, section.to);
    if (!melodyFromScore(score, bars).length) continue;
    const id = `sing-section:${section.name}`,
      inside = parts.filter((chunk) => chunk.from >= section.from && chunk.to <= section.to);
    sectionSteps.push({ id, at: 0.88 });
    units.push({
      id,
      kind: 'section',
      stage: 3,
      title: `${section.name.replace(/(\d)$/, ' $1')} · ${barsLabel(score, section.from, section.to).toLowerCase()}`,
      goal: 'Sing the whole section without stopping. Keep the tune going past a slip.',
      why: section.note ?? '',
      bars,
      hands: ['R'],
      requires: [...new Set(inside.map((chunk) => phraseIds.get(chunk)).filter((id): id is string => !!id))].map(
        (id) => ({ id, at: 0.8 }),
      ),
      rungs: LADDER,
      certify: [0.8, 1],
      goalBpm,
    });
  }
  units.push({
    id: 'sing-performance',
    kind: 'performance',
    stage: 3,
    title: 'The whole melody',
    goal: `From the first phrase to the last${repeats(score) ? ', following the repeats' : ''} (${score.playOrder.length} bars). No stopping.`,
    why: 'A run-through of the tune. A slip is information for tomorrow, not a reason to restart.',
    bars: score.playOrder,
    hands: ['R'],
    requires: sectionSteps,
    rungs: LADDER,
    certify: [0.8, 1],
    goalBpm,
  });
  return units;
}

/**
 * The take a singing step asks for: its melody, moved by the smallest shift that fits the singer's range. The written
 * bars and their numbers stay as they are, so the lane and the coaching still point at the piece.
 */
export function singingExercise(score: Score, unit: Unit, range: VoiceRange): Exercise {
  const bars = unit.bars.length ? unit.bars : score.playOrder,
    melody = melodyFromScore(score, bars),
    semitones = transposeSemitones(
      melody.map((note) => note.midi),
      range,
    ),
    notes: (XNote & { beat: number })[] = melody.map((note) => ({
      beat: note.beat,
      midi: note.midi + semitones,
      hand: 'R',
      dur: note.dur,
      ...(note.lyric === undefined ? {} : { lyric: note.lyric }),
    })),
    marks: Exercise['bars'] = [];
  let offset = 0;
  for (const index of bars) {
    const bar = score.bars[index];
    if (!bar) continue;
    marks.push({ beat: offset, number: bar.number });
    offset += bar.ticks / score.ppq;
  }
  const first = score.bars[bars[0]];
  return {
    id: unit.id,
    title: unit.title,
    instrument: 'voice',
    beatsPerBar: first.ticks / score.ppq,
    beats: Math.max(1e-6, offset),
    keySig: first.key,
    events: toEvents(notes, 'pitch'),
    bars: marks,
    chords: [],
    ...(semitones ? { transposedSemitones: semitones } : {}),
    ...(unit.byEar ? { byEar: true } : {}),
  };
}

/** The left-hand accompaniment for the singer to hear under a take, moved by the same shift. Never graded. */
export function singingBacking(score: Score, bars: number[], semitones: number): XEvent[] {
  if (!bars.length) return [];
  const backing = fromBars(score, bars, ['L'], 'singing-backing', 'Backing'),
    moved = transposeExercise({ ...backing, instrument: 'voice' }, semitones);
  return moved.events.map((event) => ({ ...event, grade: 'none' }));
}
