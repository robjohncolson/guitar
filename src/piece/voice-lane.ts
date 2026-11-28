import type { Exercise, XEvent, XNote } from './exercise';
import type { PieceGrade } from './grade';
import type { PiecePlan } from './plan';
import { noteName } from './score';
import { laneContext, laneSize, VERDICT } from './view';
import { DARK_THEME } from './theme';
import { syllableForNote, tonicForExercise, type SyllableMode } from './syllables';

/**
 * Singing's own stage: time runs left to right and pitch runs up the lane, so the learner sees the shape of the melody
 * and, while singing, her own line against it. This is a guide only. Nothing drawn here decides a grade, a star or a
 * tempo-ladder step: CREPE's reading of the recorded take does that (voice-grade.ts), and it is what the result
 * overlay shows after the take.
 */

/** One reading of a voice in the lane: `beat` is from the exercise's first beat, `midi` its heard pitch. */
export interface VoicePoint {
  beat: number;
  midi: number;
  confidence: number;
}
/** The pitch span the lane draws: every note's pitch, padded by three semitones at each end. */
export interface VoiceSpan {
  low: number;
  high: number;
}

/** The same confidence floor the voice reading uses: below it a rough live reading draws no line at all. */
const VOICED = 0.55;
const PAD = 3;
const TARGET = DARK_THEME.accentSinging,
  TRACE = DARK_THEME.close,
  WRONG = DARK_THEME.missed;

/**
 * The pitch span of a transposed singing exercise, padded by three semitones so no target bar sits on the lane's edge.
 * An exercise with no notes (a warm-up that only waits) still gets a small, usable middle-of-the-voice span.
 */
export function voiceSpan(ex: Exercise): VoiceSpan {
  const midis = ex.events.flatMap((e) => e.notes.map((n) => n.midi)).filter((midi) => Number.isFinite(midi));
  if (!midis.length) return { low: 60 - PAD, high: 60 + PAD };
  return { low: Math.min(...midis) - PAD, high: Math.max(...midis) + PAD };
}

/**
 * Where a pitch sits in the lane: `high` at the top, `low` at `bottom`. Both ends inclusive, so a lane of one pitch
 * still has a stable middle. Pure, so the mapping can be checked without a canvas.
 */
export function voiceY(midi: number, span: VoiceSpan, top: number, bottom: number): number {
  const range = Math.max(1, span.high - span.low);
  return bottom - ((midi - span.low) / range) * (bottom - top);
}

/** The note a vocal event sings: its highest pitch, the same one the lane bar and its name are drawn from. */
function topNote(event: XEvent): XNote | undefined {
  return event.notes.reduce<XNote | undefined>(
    (highest, n) => (!highest || n.midi > highest.midi ? n : highest),
    undefined,
  );
}

/**
 * The syllable written under each vocal bar, one per event in order, in the chosen mode. `undefined` marks an event
 * with no note to label. Pure, so the labels a singer sees can be checked without a canvas; the lane draws exactly
 * these strings, from the same note and the same tonic.
 */
export function voiceSyllables(ex: Exercise, mode: SyllableMode): (string | undefined)[] {
  const tonic = tonicForExercise(ex);
  return ex.events.map((event) => {
    const note = topNote(event);
    return note
      ? syllableForNote({ midi: note.midi, lyric: event.lyric ?? note.lyric }, mode, tonic, ex.keySig)
      : undefined;
  });
}

/**
 * What the phase chip says while the count-in runs, and whether this beat is a singer's breath. Beats count down as
 * they always have on every instrument ("Count in · 4" … "Count in · 1"); the final beat is named "Breathe" for a
 * voice only, so piano and guitar count-ins are unchanged. Pure, so the rule can be checked without a canvas.
 */
export function countInPhaseText(
  beatsPerBar: number,
  beatLeft: number,
  instrument: 'piano' | 'guitar' | 'voice',
): { text: string; breathe: boolean } {
  const beats = Math.max(1, Math.floor(beatsPerBar) || 1),
    count = Math.min(beats, Math.max(1, Math.ceil(beatLeft)));
  if (instrument === 'voice' && beatLeft > 0 && beatLeft <= 1) return { text: 'Breathe', breathe: true };
  return { text: `Count in · ${count}`, breathe: false };
}

/** Where the take is in beats and whether it is moving or being sung, read from the plan exactly as the instrument lanes do. */
function position(
  ex: Exercise,
  plan: PiecePlan | undefined,
  now: number,
): { beat: number; moving: boolean; playing: boolean } {
  if (!plan || plan.kind === 'calibration') return { beat: 0, moving: false, playing: false };
  if (plan.kind === 'demo') return { beat: (now - plan.start) / plan.period, moving: true, playing: false };
  const demoEnd = plan.playAt - plan.beatsPerBar * plan.period - 1.5 * plan.period;
  if (plan.sounds.some((s) => s.kind === 'note' && s.at < demoEnd + 0.01) && now < demoEnd)
    return { beat: (now - plan.start) / plan.period, moving: true, playing: false };
  return { beat: (now - plan.playAt) / plan.period, moving: true, playing: now >= plan.playAt && now < plan.end };
}

const median = (values: number[]): number => {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A smooth line through the voiced readings, broken wherever the voice was unclear. */
function tracePath(
  p: CanvasRenderingContext2D,
  points: readonly VoicePoint[],
  xOf: (beat: number) => number,
  yOf: (midi: number) => number,
): void {
  let previous: { x: number; y: number } | undefined, last: { x: number; y: number } | undefined;
  p.beginPath();
  for (const point of points) {
    if (point.confidence < VOICED || !Number.isFinite(point.midi)) {
      previous = undefined;
      continue;
    }
    const x = xOf(point.beat),
      y = yOf(point.midi);
    if (!previous) p.moveTo(x, y);
    else p.quadraticCurveTo(previous.x, previous.y, (previous.x + x) / 2, (previous.y + y) / 2);
    previous = last = { x, y };
  }
  if (previous && last) p.lineTo(last.x, last.y);
  p.stroke();
}

/**
 * Draws the vocal pitch lane. Target bars sit at their written pitch with the note's name and the syllable to sing
 * (a mode's own word, or a user-supplied lyric); the time window scrolls under a steady playhead. During a live take the learner's own pitch guide is drawn as
 * a smooth line (a guide, never a verdict), and after a trusted take the recorded CREPE contour and its cents
 * deviations replace it. Cues fade exactly as the instrument lanes do: with help turned down, or in a by-ear lesson,
 * the bars leave while the take is sung. `reduced` drops the decorative glow; the lane keeps every piece of
 * information.
 */
export function drawVoiceLane(
  canvas: HTMLCanvasElement,
  ex: Exercise,
  plan: PiecePlan | undefined,
  now: number,
  support: number,
  liveTrace: readonly VoicePoint[] | undefined,
  result: PieceGrade | undefined,
  reduced: boolean,
  syllableMode: SyllableMode = 'la',
  breathe = false,
): void {
  const { w, h } = laneSize(canvas),
    p = laneContext(canvas, h),
    small = w < 600,
    span = voiceSpan(ex),
    top = small ? 16 : 18,
    bottom = h - (small ? 34 : 42),
    yOf = (midi: number) => voiceY(midi, span, top, bottom),
    semitonePx = (bottom - top) / Math.max(1, span.high - span.low);

  // The stage: a quiet vertical gradient, then horizontal semitone lines. Every C is named; when the lane is tall
  // enough, the other naturals are named too, so a singer can find her place without counting lines.
  const ground = p.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, rgba(DARK_THEME.bg, 0.72));
  ground.addColorStop(1, rgba(DARK_THEME.surface, 0));
  p.fillStyle = ground;
  p.fillRect(0, 0, w, h);
  p.font = `${small ? 9 : 10}px Segoe UI`;
  p.textBaseline = 'middle';
  p.textAlign = 'left';
  for (let midi = Math.ceil(span.low); midi <= Math.floor(span.high); midi++) {
    const y = Math.round(yOf(midi)) + 0.5,
      pc = ((midi % 12) + 12) % 12,
      c = pc === 0,
      named = c || (semitonePx >= 14 && [2, 4, 5, 7, 9, 11].includes(pc));
    p.strokeStyle = c
      ? rgba(DARK_THEME.outline, 0.45)
      : pc === 5
        ? rgba(DARK_THEME.outline, 0.18)
        : rgba(DARK_THEME.outline, 0.1);
    p.beginPath();
    p.moveTo(0, y);
    p.lineTo(w, y);
    p.stroke();
    if (named) {
      p.fillStyle = c ? DARK_THEME.muted : rgba(DARK_THEME.muted, 0.6);
      p.fillText(noteName(midi), 4, y - (small ? 6 : 7));
    }
  }

  const { beat, moving, playing } = position(ex, plan, now),
    // A take scrolls past a playhead near the left, leaving most of the lane for the notes still to come. Idle and
    // after a take, the whole exercise fits, so the learner can read it end to end.
    visible = moving ? Math.max(4, ex.beatsPerBar * (small ? 1.2 : 1.8)) : Math.max(4, ex.beats),
    headX = moving ? Math.min(w * 0.3, w - 40) : 10,
    pxPerBeat = (w - headX - 10) / Math.max(1e-6, visible),
    xOf = (b: number) => headX + (b - (moving ? beat : 0)) * pxPerBeat;

  // Bar lines and numbers, faint enough to stay under the melody.
  p.font = `${small ? 9 : 10}px Segoe UI`;
  p.textAlign = 'left';
  p.fillStyle = DARK_THEME.muted;
  for (const bar of ex.bars) {
    const x = Math.round(xOf(bar.beat)) + 0.5;
    if (x < -10 || x > w + 10) continue;
    p.strokeStyle = rgba(DARK_THEME.outline, 0.4);
    p.beginPath();
    p.moveTo(x, top - 8);
    p.lineTo(x, bottom + 4);
    p.stroke();
    p.fillText(`bar ${bar.number}`, x + 4, top - 9);
  }

  // The bars leave while a take is sung when the help is down or the lesson is learned by ear, as on the other lanes.
  const hide = playing && (support >= 1 || Boolean(ex.byEar));
  const events = new Map(result?.trusted ? result.events.map((e) => [e.index, e]) : []);
  const barHeight = Math.max(6, Math.min(12, semitonePx * 0.8));
  const syllables = voiceSyllables(ex, syllableMode);
  for (const [index, event] of ex.events.entries()) {
    const note = topNote(event);
    if (!note) continue;
    const x = xOf(event.beat),
      end = xOf(event.beat + Math.max(0.05, note.dur));
    if (end < -20 || x > w + 20) continue;
    const y = yOf(note.midi),
      verdict = events.get(index)?.notes[0]?.verdict,
      colour = verdict ? (VERDICT[verdict] ?? TARGET) : TARGET,
      width = Math.max(4, end - x);
    if (!hide) {
      p.globalAlpha = verdict === 'unclear' || verdict === 'unchecked' ? 0.55 : 1;
      p.fillStyle = colour;
      p.beginPath();
      p.roundRect(x, y - barHeight / 2, width, barHeight, Math.min(4, barHeight / 2));
      p.fill();
      p.globalAlpha = 1;
      // The note is named above its bar when there is room; in Notes mode the syllable below already names it.
      p.textAlign = 'center';
      if (width >= 24 && syllableMode !== 'notes') {
        p.fillStyle = rgba(DARK_THEME.text, 0.8);
        p.fillText(noteName(note.midi), x + width / 2, y - barHeight / 2 - 7, width);
      }
      // The syllable (or a user-supplied lyric) sits under every visible bar: the one word to sing on that note.
      const syllable = syllables[index];
      if (syllable !== undefined) {
        p.fillStyle = DARK_THEME.text;
        p.font = `${small ? 10 : 11}px Segoe UI`;
        p.fillText(syllable, x + width / 2, y + barHeight / 2 + (small ? 12 : 14), Math.max(18, width));
        p.font = `${small ? 9 : 10}px Segoe UI`;
      }
    }
    // A counted result names where a note was not at its pitch: the recorded median is drawn off the target with its
    // cents distance, so the learner sees flat or sharp rather than only reading the words.
    if (
      result?.trusted &&
      result.contour &&
      (verdict === 'wrong' || verdict === 'unclear' || verdict === 'not-heard')
    ) {
      const sung = result.contour.filter(
        (frame) =>
          frame.confidence >= VOICED &&
          frame.beat >= event.beat - 0.05 &&
          frame.beat <= event.beat + Math.max(0.05, note.dur) + 0.05,
      );
      if (sung.length) {
        const midi = median(sung.map((frame) => frame.midi)),
          sungY = yOf(midi);
        if (Math.abs(sungY - y) >= 1.5) {
          const centre = x + width / 2,
            marker = verdict === 'wrong' ? WRONG : DARK_THEME.muted,
            cents = Math.round((midi - note.midi) * 100);
          p.strokeStyle = rgba(marker, 0.55);
          p.lineWidth = 1;
          p.setLineDash([3, 3]);
          p.beginPath();
          p.moveTo(centre, y);
          p.lineTo(centre, sungY);
          p.stroke();
          p.setLineDash([]);
          p.strokeStyle = marker;
          p.lineWidth = 2;
          p.beginPath();
          p.moveTo(centre - 5, sungY);
          p.lineTo(centre + 5, sungY);
          p.stroke();
          if (width >= 28) {
            p.fillStyle = marker;
            p.textAlign = 'center';
            p.font = `${small ? 8 : 9}px Segoe UI`;
            p.fillText(`${cents > 0 ? '+' : ''}${cents}¢`, centre, sungY - 7, width);
            p.font = `${small ? 9 : 10}px Segoe UI`;
          }
        }
      }
    }
  }

  // The learner's own line. During a take it is the live pitch guide; after a trusted take it is CREPE's recorded
  // contour. Neither is a pass or fail mark: the bars carry the result, this shows how the voice moved.
  const trace = result?.trusted ? result.contour : liveTrace;
  if (trace?.length) {
    p.lineCap = 'round';
    p.lineJoin = 'round';
    if (!reduced) {
      p.strokeStyle = rgba(TRACE, 0.2);
      p.lineWidth = 7;
      tracePath(p, trace, xOf, yOf);
    }
    p.strokeStyle = TRACE;
    p.lineWidth = 2.5;
    tracePath(p, trace, xOf, yOf);
    p.lineWidth = 1;
  }
  if (!result && liveTrace?.length) {
    p.textAlign = 'right';
    p.fillStyle = rgba(DARK_THEME.close, 0.72);
    p.fillText('Pitch guide · not graded', w - 8, top - 9);
  }

  // When the bars have left for a sung take, say why in plain words, as the instrument lanes do.
  if (hide) {
    p.textAlign = 'center';
    p.fillStyle = DARK_THEME.muted;
    p.font = `${small ? 12 : 13}px Segoe UI`;
    p.fillText(support >= 2 ? 'Carry the pulse.' : 'From memory, or from your music.', w / 2, top + (bottom - top) / 2);
  }

  // The steady playhead. It is a position, never a judgement.
  if (moving) {
    const x = Math.round(headX) + 0.5;
    p.strokeStyle = rgba(DARK_THEME.outline, 0.9);
    p.lineWidth = 1;
    p.beginPath();
    p.moveTo(x, top - 8);
    p.lineTo(x, bottom + 4);
    p.stroke();
    p.fillStyle = rgba(DARK_THEME.outline, 1);
    p.beginPath();
    p.moveTo(x - 4, top - 13);
    p.lineTo(x + 4, top - 13);
    p.lineTo(x, top - 7);
    p.closePath();
    p.fill();
    // A calm breath cue at the head of the playhead on the final count-in beat. It is static: with reduced motion it
    // loses only its soft halo, never its word.
    if (breathe) {
      const pillX = Math.round(headX) + 8,
        pillY = Math.max(1, top - 20),
        pillW = 62,
        pillH = 18;
      p.textAlign = 'center';
      p.textBaseline = 'middle';
      p.font = `600 ${small ? 11 : 12}px Segoe UI`;
      if (!reduced) {
        p.fillStyle = rgba(DARK_THEME.accentSinging, 0.2);
        p.beginPath();
        p.roundRect(pillX - 2, pillY - 2, pillW + 4, pillH + 4, 11);
        p.fill();
      }
      p.fillStyle = DARK_THEME.accentSinging;
      p.beginPath();
      p.roundRect(pillX, pillY, pillW, pillH, 9);
      p.fill();
      p.fillStyle = DARK_THEME.onFill;
      p.fillText('Breathe', pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      p.font = `${small ? 9 : 10}px Segoe UI`;
      p.textAlign = 'left';
    }
  }
  p.globalAlpha = 1;
}
