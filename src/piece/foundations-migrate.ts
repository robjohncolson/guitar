import { lessons } from '../trainer/curriculum';
import { parseProgress, type Progress } from '../trainer/progress';
import { LADDER } from './curriculum';
import { initialUnit, parsePieceProgress, progressId, type PieceProgress, type PieceTake } from './progress';

/** The built-in guitar course in Pieces. Defined here once; Step 4 imports it from this module. */
export const FOUNDATIONS_ID = 'foundations';
/** The history length `parsePieceProgress` keeps. */
const HISTORY_MAX = 200;

/**
 * Converts one saved standalone guitar-course record into Foundations progress for Pieces. Pure: it reads no storage,
 * returns a new record and never mutates either input. Step 9a runs it once through the versioned loader.
 */
export function importTrainerProgress(piece: PieceProgress, trainer: Progress): PieceProgress {
  // Both records go through their own parsers first, so only bounded, known values are copied.
  const base = parsePieceProgress(JSON.stringify(piece)),
    saved = parseProgress(JSON.stringify(trainer)),
    next: PieceProgress = { ...base, units: { ...base.units }, history: [...base.history] };

  for (const lesson of lessons) {
    const skill = saved.skills[lesson.id];
    if (!skill) continue;
    const id = progressId(FOUNDATIONS_ID, lesson.id);
    // A Foundations step already saved in Pieces was practised there and is newer than the old course's record.
    if (next.units[id]) continue;
    // The goal tempo is the lesson's maxBpm, so the rung is the highest LADDER step at or below the saved BPM
    // (a mastered lesson was carried at its goal tempo, which is the top rung).
    let rung = 0;
    if (skill.mastered) rung = LADDER.length - 1;
    else for (let i = 0; i < LADDER.length; i++) if (Math.round(LADDER[i] * lesson.maxBpm) <= skill.bpm) rung = i;
    next.units[id] = {
      ...initialUnit(),
      rung,
      learned: skill.mastered,
      // No certificate is invented: only the learner's own takes in Pieces can certify a tempo.
      certified: [],
      clean: 0,
      support: skill.support,
      hard: skill.hard,
      // `UnitProgress.best` is a fraction of the goal tempo while `Skill.best` is a BPM, so it does not carry over.
      best: 0,
      attempts: skill.attempts,
      last: skill.last,
      due: skill.due,
      interval: skill.interval,
      days: [],
    };
  }

  const seen = new Set(next.history.map((h) => `${h.piece}|${h.unit}|${h.date}|${h.bpm}`)),
    added: PieceTake[] = [];
  for (const h of saved.history) {
    const key = `${FOUNDATIONS_ID}|${h.lesson}|${h.date}|${h.bpm}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // No `clean` flag: the old course did not save whether a take was clean by Pieces' rules.
    added.push({ date: h.date, piece: FOUNDATIONS_ID, unit: h.lesson, bpm: h.bpm, score: h.score, trusted: h.trusted });
  }
  if (added.length)
    next.history = [...next.history, ...added]
      .map((h, i) => ({ h, i }))
      .sort((a, b) => a.h.date - b.h.date || a.i - b.i)
      .map(({ h }) => h)
      .slice(-HISTORY_MAX);

  // A timing offset is the learner's own measurement: adopt the old course's only when Pieces has none.
  if (!next.calibrated && saved.calibrated) {
    next.offset = saved.offset;
    next.calibrated = true;
    next.calibrationKey = saved.calibrationKey;
  }
  return next;
}
