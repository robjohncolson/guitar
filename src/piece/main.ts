import '../styles.css';
import './styles.css';
import './hud.css';
import './stage.css';
import './guitar-wizard.css';
import { compile, type Diagnostic } from './notation';
import { pickPack } from './pack';
import {
  buildCurriculum,
  CHOIR_STAGES,
  CHOIR_TIERS,
  exerciseFor,
  STAGES,
  type Curriculum,
  type Unit,
} from './curriculum';
import { choralParts, isChoral, type OctaveShift } from './choral';
import {
  choralShiftsFromInput,
  partSung,
  partsSungText,
  recordPartSung,
  savedShift,
  sungVoices,
  totalPartsSung,
  withChoralShift,
  yourRangeText,
  type ChoralShifts,
} from './choral-progress';
import { choralStackPlan } from './choral-playback';
import {
  CHOIR_STACK_ID,
  choralExercise,
  choralRangeText,
  choralStackExercise,
  choralUnits,
  choralUnitId,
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
} from './choral-view';
import { arrange, guitarExerciseFor, guitarUnits, GUITAR_STAGES, melodyBacking, type Arrangement } from './guitar';
import { fromBars, sliceExercise, type Exercise, type XEvent } from './exercise';
import { arrangePiece, guitarPieceUnits, otherLayer, pieceExercise, PIECE_STAGES, type PieceArrangement } from './solo';
import { singingExercise, singingUnits, SINGING_STAGES } from './singing';
import {
  advanceUnit,
  canPlace,
  CLEAN,
  clearPieceProgress,
  dayOf,
  initialUnit,
  logDay,
  parsePieceProgress,
  pieceProgressKey,
  placeHands,
  placeUnit,
  progressId,
  readPieceProgress,
  ready,
  rowDone,
  rungBpm,
  suggestToday,
  unitState,
  week,
  type AdvanceEvent,
  type PieceProgress,
  type PlanRow,
  type UnitProgress,
} from './progress';
import { pieceMap } from './map';
import {
  buildFoundationsCurriculum,
  FOUNDATIONS_ID,
  FOUNDATIONS_STAGES,
  FOUNDATIONS_TITLE,
  foundationsExercise,
} from './foundations';
import {
  buildVocalFoundationsCurriculum,
  VOCAL_FOUNDATIONS_ID,
  VOCAL_FOUNDATIONS_TITLE,
  VOCAL_STAGES,
  vocalFoundationsExercise,
} from './vocal-foundations';
import { lessons, openStrings } from '../trainer/curriculum';
import { bestKey, compareTake, keyStats, pruneBests, tightness, timingSummary } from './bests';
import { PieceAudio, type PieceTake } from './audio';
import {
  canAutoRepeat,
  celebrate,
  chordBox,
  clearMoment,
  DEFAULT_PIECE_ID,
  drawKeys,
  drawStrings,
  fretGuide,
  handColour,
  keyHit,
  laneAnimating,
  laneResized,
  lightProbe,
  phrasePreview,
  pieceShell,
  setLaneHeight,
  settingVisible,
  showMoment,
  switchInstrumentTarget,
  takeAction,
  transposeLabel,
  voiceRangeLabel,
} from './view';
import { countInPhaseText, drawVoiceLane, type VoicePoint } from './voice-lane';
import { cueAt, drawGuitarLane, guitarLaneView, type GuitarLaneState } from './guitar-lane';
import {
  applyWizard,
  foundationsRunningClass,
  readFoundationsWizard,
  tunerMarks,
  wizardHtml,
  type FoundationsWizard,
  type WizardAction,
} from './guitar-wizard';
import { defaultSyllableMode, type SyllableMode } from './syllables';
import {
  defaultVoiceSettings,
  isSteadyVoice,
  VOICE_PRESETS,
  VOICE_PRESET_IDS,
  VOICE_TOLERANCES,
  type VoicePreset,
  type VoiceSettings,
} from './voice-range';
import { KeyInput, keyLabels, layoutFor, reaches } from './keys';
import { noteKey, WaitRun } from './wait';
import { chordSpans, prettyChord } from './analysis';
import {
  barAt,
  keyPerfect,
  keyReach,
  keyWindow,
  LENIENCY,
  setLeniency,
  type KeyLive,
  type Leniency,
  type PieceGrade,
} from './grade';
import { noteName, type Hand, type Score } from './score';
import { TapTempo } from '../audio/tap-tempo';
import {
  barsText,
  fasterBpm,
  isSpotId,
  pickSpot,
  rememberWeakSpot,
  rescheduleWeakSpot,
  slowerBpm,
  spotExercise,
  spotId,
  spotOffered,
  type SpotPick,
} from './spot';
import {
  answerLines,
  capNote,
  comfortAsk,
  firstSentence,
  floorPct,
  nextLine,
  nextState,
  outcome,
  routeTake,
  takeStatus,
  type NextLine,
  type TakeFacts,
} from './loop';
import { earText, ladderHtml, metricsHtml, scoreHtml, starsHtml } from './hud';
import {
  countUp,
  keyWin,
  LiveRun,
  pieceStars,
  revealStars,
  starChip,
  starCount,
  starMoment,
  starNews,
  starTitle,
  starsFor,
  takeRun,
} from './game';
import { audioNotice, notice as noticeFor, type Notice, type NoticeDetail, type NoticeSource } from './notice';
import { keyAllowed, laneHeight, overlayOpen, statusChip, stepFinished, todayChip } from './stage';
import {
  backupFilename,
  backupText,
  createBackup,
  readBackup,
  restoreBackup,
  shouldNudgeBackup,
  summaryOf,
  summaryText,
  type Backup,
  type RestoreMode,
} from '../storage/backup';
import { isDraft, pickerLabel, pieceMeta, readMine } from './mine';
import type { JourneyState } from './journey-view';
import { finishView, pieceCourses, titleIn, Visit } from './summary';

pieceShell();
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
interface Pack {
  id: string;
  text: string;
  origin: 'bundled' | 'local' | 'mine';
}
const bundled = import.meta.glob('./packs/*.piece.txt', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;
// Private packs (git-ignored, often copyrighted) are read by the dev server only, so no production build can ship them.
const localFiles: Record<string, string> = import.meta.env.DEV
  ? import.meta.glob('./packs/local/*.piece.txt', { query: '?raw', import: 'default', eager: true })
  : {};
const packs = (): Pack[] => [
  ...Object.entries(bundled).map(([path, text]) => ({
    id: path.split('/').pop()!.replace('.piece.txt', ''),
    text,
    origin: 'bundled' as const,
  })),
  ...Object.entries(localFiles).map(([path, text]) => ({
    id: `local:${path.split('/').pop()!.replace('.piece.txt', '')}`,
    text,
    origin: 'local' as const,
  })),
  ...readMine().map((m) => ({ ...m, origin: 'mine' as const })),
];
const trainerCalibration = (() => {
  try {
    const v = JSON.parse(localStorage.getItem('guitar.trainer.v1') ?? '{}');
    return {
      offset: Number(v.offset) || 0,
      calibrated: v.calibrated === true,
      calibrationKey: String(v.calibrationKey ?? ''),
    };
  } catch {
    return undefined;
  }
})();
const pieceLoad = (() => {
  try {
    return readPieceProgress(trainerCalibration);
  } catch {
    return {
      value: parsePieceProgress(null, trainerCalibration),
      status: 'missing' as const,
      version: null,
      changed: false,
      readOnly: false,
      raw: null,
      sourceKey: pieceProgressKey,
      warning: undefined as string | undefined,
    };
  }
})();
const progress: PieceProgress = pieceLoad.value;
/** Boot reads must not rewrite saved text that was never understood; a future or unsafe save stays read-only. */
let booting = true;
/** Set once an imported backup is written: the page is about to reload, so nothing in memory may overwrite it. */
let restoring = false;
const storageBlocked = pieceLoad.readOnly;
const audio = new PieceAudio();
// Browser checks reach the audio engine in development builds only.
if (import.meta.env.DEV)
  (window as unknown as { __pieceDev: unknown }).__pieceDev = {
    audio,
    light: () => lightProbe(),
    exercise: () => exercise,
    layout: () => keyInput.layout,
    tiers: () => [...tiers],
    streak: () => streak,
    revealing: () => Boolean(reveal),
    moment: () => Boolean(after),
    pending: () => Boolean(pending),
    spot: () =>
      spot && {
        id: spot.id,
        bars: spot.exercise.bars.map((b) => b.number),
        bpm: spot.bpm,
        clean: spot.clean,
        hands: spot.hands,
      },
    choice: () => choice,
    take: (result: PieceGrade, bpm?: number) => {
      const take: PieceTake = {
        id: Date.now(),
        exercise,
        unit: spot ? spot.id : unit.id,
        bpm: bpm ?? bpmNow(),
        support: 0,
        kind: 'practice',
        offset: progress.offset,
        samples: new Float32Array(4800),
        rate: 48000,
        levelGain: 1,
        result,
      };
      audio.previous = audio.take;
      audio.take = take;
      audio.onTake(take);
    },
  };
const player = el<HTMLAudioElement>('piece-player'),
  reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** The menu (a modal dialog), the free-tempo box, and the phone layout (the take details then live in the menu). */
const drawer = el<HTMLDialogElement>('piece-drawer'),
  freePop = el('piece-free'),
  phone = matchMedia('not all and (min-width: 701px)');
const overlayNow = () => overlayOpen(drawer.open || document.querySelector('dialog[open]') !== null, !freePop.hidden);
audio.checkPitch = progress.checkPitch;
let pack: Pack,
  score: Score,
  curriculum: Curriculum,
  arrangement: Arrangement,
  gUnits: Unit[] = [],
  pieceArr: PieceArrangement,
  pUnits: Unit[] = [],
  sUnits: Unit[] = [];
let instrument: 'piano' | 'guitar' | 'voice' = progress.selected.instrument,
  unit: Unit,
  exercise: Exercise,
  manualBpm: number | undefined;
/** What is written under each vocal note, and the course the learner last picked it for. */
let syllableMode: SyllableMode = 'la';
/** A trouble-spot loop: bars of the step played alone, away from the tempo ladder. While it runs, `exercise` is the spot and `unit` stays the step. */
let spot:
  | {
      parent: Unit;
      from: number;
      to: number;
      lead: boolean;
      hands: Hand[];
      bpm: number;
      exercise: Exercise;
      id: string;
      clean: number;
    }
  | undefined;
let choiceAt = 0;
/** Loop bars: whether a trusted spot take starts the next one on its own, and the pending repeat. */
let autoRepeat = false,
  repeatTimer: number | undefined,
  rangeOpen = false;
/** The tempo step a placement would target (default the top one), and the step a placement take in progress is aimed at. */
let placeAt: number | undefined, placing: number | undefined;
let choice: 'offer' | 'pass' | undefined, offer: { pick: SpotPick | 'choose'; bpm: number } | undefined;
let pending:
    { take: PieceTake; before: UnitProgress; entry: PieceProgress['history'][number]; place?: number } | undefined,
  wavUrl = '',
  traceUrl = '';
/** NOTICE: the one non-take message on stage (see notice.ts), and what the ladder said about the last answered take. */
let notice: Notice | undefined,
  noticeAction: Notice['action'],
  ladderSaid = '',
  placedNow = false,
  focusAnswer = false;
let noticeFrom: NoticeSource | undefined;
const say = (source: NoticeSource, detail?: NoticeDetail) => {
  const n = noticeFor(source, detail);
  if (n) {
    notice = n;
    noticeFrom = source;
  }
};
/** A one-sentence status that is not a take result (e.g. a weak spot that is loaded): Start practice or leaving the spot clears it. */
const showStatus = (text: string) => {
  notice = { text, warn: false };
  noticeFrom = undefined;
};
/** Clears a NOTICE that only described something now stopped (a loop, a calibration, a Wait for me run). */
const dropStale = () => {
  if (noticeFrom === 'loop' || noticeFrom === 'calibrating' || noticeFrom === 'wait-start') notice = undefined;
};
/** LAST TAKE: what the last answered take did; cleared when the step, instrument or piece changes. A clean answer pops the ladder briefly. */
let lastTake = '',
  tooLoud = false,
  pop: { kind: 'pip' | 'climb'; until: number } | undefined,
  nextAction: NextLine['action'];
// Computer keyboard and MIDI input: a per-browser preference, kept apart from practice progress.
const INPUT = 'piece.input.v1';
const THEME_PREFS = ['dark', 'light', 'system'] as const;
type ThemePref = (typeof THEME_PREFS)[number];
const SYLLABLE_MODES: readonly SyllableMode[] = ['la', 'solfege', 'notes', 'lyrics'];
const inputPrefs = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(INPUT) ?? '{}');
    return {
      keys: v.keys === true,
      midiSound: v.midiSound !== false,
      calm: v.calm === true,
      piano: v.piano === 'simple' ? ('simple' as const) : ('grand' as const),
      guitar: v.guitar === 'accompany' ? ('accompany' as const) : ('piece' as const),
      leniency: (v.leniency in LENIENCY ? v.leniency : 'relaxed') as Leniency,
      firstDemo: v.firstDemo !== false,
      refTone: v.refTone !== false,
      piece: typeof v.piece === 'string' ? v.piece : '',
      syllable: SYLLABLE_MODES.includes(v.syllable) ? (v.syllable as SyllableMode) : undefined,
      syllableCourse: typeof v.syllableCourse === 'string' ? v.syllableCourse : '',
      lastBackupExportAt: typeof v.lastBackupExportAt === 'number' ? v.lastBackupExportAt : undefined,
      lastBackupNudgeAt: typeof v.lastBackupNudgeAt === 'number' ? v.lastBackupNudgeAt : undefined,
      theme: THEME_PREFS.includes(v.theme) ? (v.theme as ThemePref) : ('dark' as const),
      /** Choir: per-part octave shifts live beside the other device preferences (read by choral-progress). */
      choral:
        v.choral && typeof v.choral === 'object' && !Array.isArray(v.choral)
          ? (v.choral as Record<string, unknown>)
          : {},
      foundations: readFoundationsWizard(v.foundations),
    };
  } catch {
    return {
      keys: false,
      midiSound: true,
      calm: false,
      piano: 'grand' as const,
      guitar: 'piece' as const,
      leniency: 'relaxed' as Leniency,
      firstDemo: true,
      refTone: true,
      piece: '',
      syllable: undefined as SyllableMode | undefined,
      syllableCourse: '',
      lastBackupExportAt: undefined as number | undefined,
      lastBackupNudgeAt: undefined as number | undefined,
      theme: 'dark' as ThemePref,
      choral: {} as Record<string, unknown>,
      foundations: readFoundationsWizard(undefined),
    };
  }
})();
audio.leniency = inputPrefs.leniency;
setLeniency(inputPrefs.leniency);
audio.piano = inputPrefs.piano;
audio.referenceTone = inputPrefs.refTone;
audio.voiceToleranceCents = (progress.voice ?? defaultVoiceSettings()).toleranceCents;
const saveInput = () => {
  try {
    localStorage.setItem(INPUT, JSON.stringify(inputPrefs));
  } catch {
    /* preference lasts for this page */
  }
};
/**
 * Theme: Dark by default, Light on request, or follow the device. It lives in piece.input.v1 with the other
 * device-local preferences, so it is never part of practice progress and never enters a backup.
 */
const systemLight = matchMedia('(prefers-color-scheme: light)');
function paintTheme(): void {
  const pref = inputPrefs.theme;
  document.documentElement.dataset.theme =
    pref === 'light' || (pref === 'system' && systemLight.matches) ? 'light' : 'dark';
  const select = document.getElementById('piece-theme') as HTMLSelectElement | null;
  if (select) select.value = pref;
}
function mountThemePicker(): void {
  const settings = el('piece-settings'),
    summary = settings.querySelector('summary');
  const row = document.createElement('label');
  row.id = 'piece-theme-row';
  row.innerHTML =
    'Theme <select id="piece-theme"><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select>';
  if (summary) summary.insertAdjacentElement('afterend', row);
  else settings.prepend(row);
  el<HTMLSelectElement>('piece-theme').onchange = () => {
    const value = el<HTMLSelectElement>('piece-theme').value;
    inputPrefs.theme = THEME_PREFS.includes(value as ThemePref) ? (value as ThemePref) : 'dark';
    saveInput();
    paintTheme();
  };
}
/** The Foundations setup wizard: preferences and markup only. It never starts audio or opens the microphone. */
function paintGuitarWizard(): void {
  const show = isFoundations() && !inputPrefs.foundations.done && !active();
  wizardHost.hidden = !show;
  if (!show) return;
  const html = wizardHtml(inputPrefs.foundations, tunerMarks(undefined));
  if (wizardHost.dataset.html === html) return;
  wizardHost.dataset.html = html;
  wizardHost.innerHTML = html;
}
// A device change only repaints while the learner is following the device.
systemLight.addEventListener?.('change', () => {
  if (inputPrefs.theme === 'system') paintTheme();
});
mountThemePicker();
const wizardHost = document.createElement('div');
wizardHost.id = 'guitar-wizard-host';
document.querySelector('main.piece')?.append(wizardHost);
wizardHost.addEventListener('click', (event) => {
  const trigger = (event.target as Element | null)?.closest<HTMLElement>('[data-wizard]');
  if (!trigger) return;
  const kind = trigger.dataset.wizard;
  let action: WizardAction | undefined;
  if (kind === 'next' || kind === 'back' || kind === 'skip' || kind === 'begin') action = { type: kind };
  else if (kind === 'pace') {
    const pace = trigger.dataset.pace;
    if (pace === 'wait' || pace === 'flow') action = { type: 'pace', pace };
  }
  if (!action) return;
  const next: FoundationsWizard = applyWizard(inputPrefs.foundations, action);
  inputPrefs.foundations = next;
  saveInput();
  paintGuitarWizard();
});
paintTheme();
let labels = keyLabels({ lower: 48, upper: 60 });
const keyInput = new KeyInput(
  {
    down: (midi, stamp, source) => {
      const before = audio.pressCount;
      void audio.keyDown(midi, stamp, source === 'keys' || inputPrefs.midiSound);
      judgePress(midi, audio.pressCount > before);
    },
    up: (midi) => audio.keyUp(midi),
  },
  () => {
    labels = keyLabels(keyInput.layout);
    paintLaneHelp();
  },
  () => overlayNow(),
);
/** Keys mode applies to piano only; guitar always listens through the microphone. */
const usingKeys = () => inputPrefs.keys && instrument === 'piano';
/** Key presses need no sound-delay calibration: their timing is measured on the audio clock directly. */
const timed = (take?: PieceTake) => Boolean(take?.presses) || progress.calibrated;
/**
 * Sound & timing shows the rows for the active instrument only: the piano's sound and key settings are gone while a
 * guitar course is open, and the open-string tuner is gone on the piano. Shared rows carry no data-inst.
 */
function paintSettings(): void {
  for (const row of document.querySelectorAll<HTMLElement>('#piece-settings [data-inst]'))
    row.hidden = !settingVisible(row.dataset.inst, instrument);
}
function applyInput(): void {
  const keys = usingKeys();
  // A timer must never open the microphone: leaving Keyboard · MIDI turns Repeat takes off.
  if (!canAutoRepeat(keys) && autoRepeat) {
    autoRepeat = false;
    clearRepeat();
    el<HTMLInputElement>('piece-loop-repeat').checked = false;
  }
  audio.input = keys ? 'keys' : 'mic';
  keyInput.enabled = keys;
  if (!keys) {
    keyInput.releaseAll();
    for (const m of [...audio.held]) audio.keyUp(m);
  }
  el('input-mic').setAttribute('aria-pressed', String(!inputPrefs.keys));
  el('input-keys').setAttribute('aria-pressed', String(inputPrefs.keys));
  el('input-toggle').hidden = instrument !== 'piano';
  paintSettings();
  if (keys) void keyInput.connectMidi();
  if (exercise) {
    keyInput.setLayout(layoutFor(exercise.events.flatMap((e) => e.notes.map((n) => n.midi))));
    labels = keyLabels(keyInput.layout);
  }
  if (unit) paintWait();
  paintLaneHelp();
}
/**
 * With computer keys, notes the two rows cannot reach are played by the app and left out of grading; with a MIDI
 * keyboard (or the microphone) every note is the player's.
 */
function reachSplit(ex: Exercise): { mine: Exercise; auto: XEvent[] } {
  if (!usingKeys() || keyInput.midiDevices) return { mine: ex, auto: [] };
  const can = (m: number) => reaches(keyInput.layout, m);
  return {
    mine: {
      ...ex,
      events: ex.events.map((e) => ({ ...e, notes: e.notes.filter((n) => can(n.midi)) })).filter((e) => e.notes.length),
    },
    auto: ex.events.map((e) => ({ ...e, notes: e.notes.filter((n) => !can(n.midi)) })).filter((e) => e.notes.length),
  };
}
/** Notes the app plays in this take or wait run, as lane keys; and the wait run's notes still to sound. */
let autoKeys = new Set<string>(),
  autoQueue: XEvent[] = [];
/** Wait for me is offered on keys only, on the stage and on the result card. */
function paintWait(): void {
  const off = !usingKeys() || unit.kind === 'listen';
  el('piece-wait').hidden = off;
  el('piece-card-wait').hidden = off;
}
/** The lane header's one line: the help level when some help is faded, else the start of the lane help. */
let laneLine = '';
/** Guitar is the written piece on the fretboard. Accompany is the chord course, unchanged. */
const pieceCourse = () => instrument === 'guitar' && inputPrefs.guitar !== 'accompany';
/** Singing and the Choir draw their target notes in lavender, so their lane help never calls them green. */
function voiceLaneHelp() {
  return 'Pitch runs up the lane · lavender target notes show the melody · your voice is the amber line while you sing · a guide only, recorded takes are graded after you stop';
}
function paintLaneHelp(): void {
  if (!exercise) return;
  const out = reachSplit(exercise).auto.reduce((n, e) => n + e.notes.length, 0);
  const midi = keyInput.midiDevices
    ? `${keyInput.midiDevices} MIDI input${keyInput.midiDevices > 1 ? 's' : ''} connected`
    : keyInput.midiError || 'no MIDI keyboard connected';
  const bothLayers =
    exercise.events.some((e) => e.notes.some((n) => n.hand === 'L')) &&
    exercise.events.some((e) => e.notes.some((n) => n.hand === 'R' || n.also === 'R'));
  el('lane-help').textContent =
    instrument === 'piano'
      ? `Left hand blue · right hand green · numbers are suggested fingers${usingKeys() ? ` · your keys light amber · letters are computer keys (Z row and Q row), left/right arrows change octave · ${midi}${out ? ` · ${out} note${out > 1 ? 's' : ''} out of reach of the keys (dimmed) will be played for you` : ''}` : ''}`
      : instrument === 'voice'
        ? voiceLaneHelp()
        : pieceCourse() && bothLayers
          ? 'Thin string at the top · blue is bass, green is melody · numbers are frets'
          : `Thin string at the top · numbers are frets${exercise.capo ? ` from the capo at ${exercise.capo}` : ''} · brackets are strums or pinches`;
  laneLine = (el('lane-help').textContent ?? '').split(' · ').slice(0, 2).join(' · ');
}
const heard = new Set<string>(),
  session = { takes: 0, seconds: 0, notes: [] as string[] },
  visit = new Visit(progress.units);

const courseTag = () =>
  isBuiltIn()
    ? ''
    : instrument === 'piano'
      ? ''
      : instrument === 'voice'
        ? '#voice'
        : pieceCourse()
          ? '#guitar-piece'
          : '#guitar';
/** Foundations is a guitar-only built-in course with its own stages. */
function isFoundations(): boolean {
  return pack?.id === FOUNDATIONS_ID;
}
/** Vocal Foundations is a voice-only built-in course with its own five stages. */
function isVocalFoundations(): boolean {
  return pack?.id === VOCAL_FOUNDATIONS_ID;
}
/** A built-in course has no piece file and locks its own instrument while it is open. */
const isBuiltIn = () => isFoundations() || isVocalFoundations();
/** A choral pack (`kind: choral`): Singing only, reached through the Choir section, never the piano/guitar picker. */
const isChoir = (): boolean => !isBuiltIn() && Boolean(score && isChoral(score));
/** The pieces the piano and guitar picker offers: choral packs are reached only through Singing → Choir. */
const pickerPacks = (all: Pack[]): Pack[] => all.filter((p) => !isChoralText(p.text));
const foundationLesson = (u: Unit) =>
  isFoundations() ? lessons.find((lesson) => lesson.id === (u.lessonId ?? u.id)) : undefined;
const stagesNow = () =>
  isFoundations()
    ? FOUNDATIONS_STAGES
    : isVocalFoundations()
      ? VOCAL_STAGES
      : isChoir()
        ? CHOIR_STAGES
        : instrument === 'piano'
          ? STAGES
          : instrument === 'voice'
            ? SINGING_STAGES
            : pieceCourse()
              ? PIECE_STAGES
              : GUITAR_STAGES;
const units = () =>
  isFoundations()
    ? curriculum.units
    : isVocalFoundations()
      ? curriculum.units
      : isChoir()
        ? sUnits
        : instrument === 'piano'
          ? curriculum.units
          : instrument === 'voice'
            ? sUnits
            : pieceCourse()
              ? pUnits
              : gUnits;
const key = (id: string) => progressId(`${pack.id}${courseTag()}`, id);
const get = (id: string): UnitProgress | undefined => progress.units[key(id)];
const current = () => get(unit.id) ?? initialUnit();
const goal = () => progress.goals[pack.id] ?? (isBuiltIn() ? curriculum.goalBpm : score.tempo.bpm);
const bpmNow = () => (spot ? spot.bpm : (manualBpm ?? rungBpm(unit, current())));
const placeTarget = () => {
  const top = unit.rungs.length - 1;
  return placeAt !== undefined && placeAt > current().rung ? Math.min(placeAt, top) : top;
};
const placeBpm = () => rungBpm(unit, { ...current(), rung: placeTarget() });
const placeable = () =>
  !isChoir() && unit.kind !== 'listen' && !spot && !wait && canPlace(unit, current(), placeTarget());
const active = () => Boolean(wait || audio.plan || audio.busy || audio.playing || !player.paused);
/** Singing's saved settings: range and tolerance travel in `piece.trainer.v1` through backups. */
const voiceSettings = (): VoiceSettings => progress.voice ?? defaultVoiceSettings();
const voiceRange = () => {
  const v = voiceSettings();
  return { lowMidi: v.lowMidi, highMidi: v.highMidi };
};
/**
 * The Choir section's state, all read from the open choral pack, saved progress and `piece.input.v1`. A part is sung
 * from its own voice; its octave shift is a device preference, saved through the usual input path and never progress.
 */
const choralShifts = (): ChoralShifts => choralShiftsFromInput(inputPrefs);
const choirShift = (voice: string): OctaveShift => savedShift(choralShifts(), pack?.id ?? '', voice);
function saveChoralShift(piece: string, voice: string, shift: OctaveShift): void {
  const next = withChoralShift(inputPrefs as Record<string, unknown>, piece, voice, shift);
  (inputPrefs as Record<string, unknown>).choral = next.choral;
  saveInput();
}
const choirPartsNow = (): ReturnType<typeof choralParts> => (score ? choralParts(score) : []);
const choirSung = () =>
  score
    ? sungVoices(
        progress,
        pack.id,
        choirPartsNow().map((part) => part.voice),
      )
    : [];
const choirSelected = () => choralVoiceOf(unit?.id) ?? lowToHighParts(choirPartsNow())[0]?.voice ?? '';
const choirSuggested = () => {
  const next = suggestNextPart(choirPartsNow(), choirSung(), voiceRange());
  return next?.voice;
};
const choirView = () => ({
  parts: choirPartsNow(),
  sung: choirSung(),
  shifts: choralShifts(),
  piece: pack?.id ?? '',
  selected: choirSelected(),
  suggested: choirSuggested(),
  range: voiceRange(),
  key: score?.key ?? 0,
});
/** The one sentence above the part list: a gain ("2 of 4 parts sung"), never a remainder. */
const choirGainText = () => {
  const parts = choirPartsNow();
  return partsSungText(choirSung().length, parts.length);
};
/**
 * Every registered choral pack as progress sets, so the range line counts the whole Choir rather than the open pack.
 * The packs come from the page's own list; a registered pack that is missing or not choral is simply left out.
 */
const choirRangeSets = () =>
  choirEntries(packs()).map((entry) => ({ piece: entry.id, parts: choralParts(entry.score) }));
/** The range gained across every registered piece, as one calm line; empty until a part has been sung. */
const choirRangeLine = () => yourRangeText(totalPartsSung(progress, choirRangeSets()));
/** The take one part asks for, at the octave shift saved for it. */
function choirExerciseFor(u: Unit) {
  const voice = choralVoiceOf(u.id);
  return score ? choralExercise(score, u, voice ? choirShift(voice) : 0) : exercise;
}

const toleranceKey = (cents: number) =>
  (Object.keys(VOICE_TOLERANCES) as (keyof typeof VOICE_TOLERANCES)[]).find((k) => VOICE_TOLERANCES[k] === cents) ??
  'standard';
/** Spot practice and placement read a unit's bars the piano way; Singing's melody steps are phrases, so they do too. */
const spotInstrument = (): 'piano' | 'guitar' => (instrument === 'voice' ? 'piano' : instrument);
/** A quick range check: the learner's own Start press opens the microphone; opening the flow never does. */
type VoiceCheck = {
  step: 'low' | 'high';
  listening: boolean;
  samples: number[];
  started: number;
  lowMidi?: number;
  message: string;
};
let voiceCheck: VoiceCheck | undefined,
  voiceRangeSaid = '';
/** The live pitch guide's points for this take. A guide only: never a grade, a star or a ladder step. */
let voiceTrace: VoicePoint[] = [];
/** The guitar lane's lock memory. A guide only: never a grade, a star or a ladder step. */
let guitarLane: GuitarLaneState = { lockedSince: null };
/**
 * The last few confident live pitches, for the calm "Hearing a steady voice" cue during a range check and the unscored
 * warm-ups. A presence indicator only: it never compares against a target note and earns nothing.
 */
const STEADY_VOICE_WINDOW = 6;
let steadyVoiceSamples: number[] = [];
const rememberSteadyVoice = (): void => {
  if (audio.liveConfidence < 0.55 || !Number.isFinite(audio.liveMidi) || audio.liveMidi <= 0) return;
  steadyVoiceSamples.push(audio.liveMidi);
  if (steadyVoiceSamples.length > STEADY_VOICE_WINDOW) steadyVoiceSamples.shift();
};
const hearsSteadyVoice = () => isSteadyVoice(steadyVoiceSamples, audio.liveConfidence);
const forgetSteadyVoice = () => {
  steadyVoiceSamples = [];
};
const medianOf = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
// Live feedback for keys: which notes have been played (so only they glow) and when each wrong key went down.
let wait: WaitRun | undefined;
const wrong = new Map<number, number>();
/**
 * A timed keys take, live: each played note's judgement (the same rules as the grade; the take's KeyJudge keeps it up
 * to date) and on-time notes in a row (streak, which warms the hit line). runFrom: what the visible run counter is
 * read from (game.ts LiveRun gives liveRun's count of attacks, like the card's "Longest run").
 */
let tiers: ReadonlyMap<string, KeyLive> = new Map(),
  streak = 0,
  runFrom: LiveRun | undefined;
const lively = () => !inputPrefs.calm && !reduced.matches;
let lastFrame = 0;
/**
 * Judge a key press as it happens: in wait mode it moves the lane on; in a timed take the presses so far are judged by
 * the grade's own rules (judgeKeys, kept up to date press by press by KeyJudge), so the lane never says more than the
 * result will. Only a confirmed on-time key earns a flash; early or late shows calmly; a key that matches nothing
 * tints as wrong.
 */
function judgePress(midi: number, recorded: boolean): void {
  if (wait) {
    if (wait.press(midi) === 'wrong') wrong.set(midi, performance.now());
    return;
  }
  const plan = audio.plan;
  if (!plan || plan.kind !== 'practice' || audio.input !== 'keys' || !recorded) return;
  const judged = audio.judge();
  if (!judged) return;
  const { judge, diff } = judged;
  if (judge.wrong.has(audio.pressCount - 1)) {
    wrong.set(midi, performance.now());
    streak = 0;
  }
  // The notes whose tier this press set or changed, in the judgement's order; after a reset of the lane, all of them.
  const changed =
    tiers === judge.live
      ? diff.changed
      : judge.inOrder([...judge.live.keys()].filter((key) => tiers.get(key) !== judge.live.get(key)));
  for (const key of changed) {
    if (Number(key.split(':')[1]) !== midi) continue;
    const tier = judge.live.get(key)!;
    keyHit(midi, tier, handColour(exercise, midi));
    streak = tier === 'perfect' || tier === 'good' ? streak + 1 : tier === 'played' ? streak : 0;
  }
  tiers = judge.live;
  if (runFrom?.judge === judge) runFrom.update(diff);
  else runFrom = new LiveRun(judge);
}
function resetLive(): void {
  tiers = new Map();
  streak = 0;
  runFrom = undefined;
  wrong.clear();
  voiceTrace = [];
  guitarLane = { lockedSince: null };
  forgetSteadyVoice();
}
function startWait(): void {
  if (active() || !usingKeys() || unit.kind === 'listen') return;
  closeOverlays();
  // A take waiting for its answer stays answerable: Wait for me grades nothing and never moves the ladder.
  player.pause();
  el('piece-session').hidden = true;
  endReveal();
  endMoment(false);
  resetLive();
  lastFrame = 0;
  const { mine, auto } = reachSplit(exercise);
  wait = new WaitRun(mine, bpmNow());
  autoQueue = auto;
  autoKeys = new Set(auto.flatMap((e) => e.notes.map((n) => noteKey(e.beat, n.midi))));
  for (const k of autoKeys) wait.hits.add(k);
  void audio.prepare().then(
    () => audio.lockPiano(),
    () => {},
  );
  say('wait-start');
}
function stopWait(said = false): void {
  if (!wait) return;
  wait = undefined;
  audio.lockPiano(false);
  if (said) say('wait-stopped');
}
function finishWait(run: WaitRun): void {
  const { notes, mistakes, seconds } = run.summary();
  wait = undefined;
  audio.lockPiano(false);
  session.seconds += seconds;
  progress.log = logDay(progress.log, Date.now(), { seconds });
  persist();
  paintToday();
  say('wait-done', { notes, mistakes, seconds });
  if (mistakes === 0) celebrate();
}
function persist(): void {
  // Opening the page must never overwrite a save that was not read (corrupt or from a newer version).
  if (booting || restoring) return;
  if (storageBlocked) {
    el('piece-storage').textContent =
      pieceLoad.warning ?? 'Saved progress was left untouched because it could not be read safely.';
    return;
  }
  try {
    // Saved directly: sync is switched off, so no sync bookkeeping is written on a take.
    localStorage.setItem(pieceProgressKey, JSON.stringify(progress));
    el('piece-storage').textContent = 'Progress stays in this browser. Audio is never saved automatically.';
  } catch {
    el('piece-storage').textContent = 'Storage is unavailable: progress will last only for this page.';
  }
}
const title = (id: string) => units().find((u) => u.id === id)?.title ?? id;
function stateLabel(u: Unit): string {
  const p = get(u.id),
    state = unitState(u, p, Date.now());
  if (u.kind === 'listen') return p?.attempts ? 'heard' : 'start here';
  if (state === 'covered') return `same as ${title(u.sameAs!)}`;
  const bpm = rungBpm(u, p ?? initialUnit());
  return state === 'new'
    ? `begin at ${bpm} BPM`
    : state === 'practising'
      ? `${bpm} BPM · tempo ${Math.min(p!.rung, u.rungs.length - 1) + 1} of ${u.rungs.length}`
      : state === 'done'
        ? u.rungs[u.rungs.length - 1] < 1
          ? 'done · top for one hand'
          : 'done'
        : state === 'due'
          ? 'review due'
          : 'learned';
}

/** A piece file's first errors, in the one plain sentence the stage shows. */
function pieceProblems(diagnostics: readonly Diagnostic[]): string {
  const errors = diagnostics.filter((d) => d.level === 'error');
  return (errors.length ? errors : diagnostics)
    .slice(0, 3)
    .map((d) => `line ${d.line}: ${d.message}`)
    .join(' ');
}
function loadPack(id: string): void {
  audio.stop();
  player.pause();
  clearRepeat();
  spot = undefined;
  choice = undefined;
  offer = undefined;
  const all = packs(),
    wasBuiltIn = isBuiltIn();
  if (id === FOUNDATIONS_ID) {
    loadFoundations(all);
    return;
  }
  if (id === VOCAL_FOUNDATIONS_ID) {
    loadVocalFoundations(all);
    return;
  }
  // A built-in course locks its own instrument while it is open; another piece gets the learner's own choice back.
  if (wasBuiltIn) instrument = progress.selected.instrument;
  const asked = all.find((p) => p.id === id),
    load = pickPack(asked && isChoralText(asked.text) ? all : pickerPacks(all), id);
  if (!load) {
    // Nothing readable at all: say why, keep whatever was open in place, and still fill the picker.
    const broken = all.find((p) => p.id === id) ?? all[0];
    say('pack-refused', broken ? pieceProblems(compile(broken.text).diagnostics) : '');
    paintPicker(all);
    return;
  }
  pack = load.pack;
  score = load.compiled.score;
  {
    const midis = score.notes.map((n) => n.midi);
    if (midis.length) audio.pianoRange = [Math.min(...midis), Math.max(...midis)];
  }
  if (isChoir()) {
    // A choral pack is Singing only: its parts are the course, and the piano/guitar courses stay empty.
    instrument = 'voice';
    progress.selected.instrument = 'voice';
    sUnits = choralUnits(score, goal());
    curriculum = {
      title: score.meta.title,
      key: '',
      goalBpm: goal(),
      units: sUnits,
      summary: [
        score.meta.title,
        score.meta.composer || 'Choral parts',
        `${choralParts(score).length} parts · ${choralParts(score).length === 1 ? 'one voice' : 'one voice each'}`,
      ],
    };
    arrangement = arrange(score);
    gUnits = [];
    pieceArr = arrangePiece(score);
    pUnits = [];
  } else {
    curriculum = buildCurriculum(score, goal());
    arrangement = arrange(score);
    gUnits = guitarUnits(score, arrangement, goal());
    pieceArr = arrangePiece(score);
    pUnits = guitarPieceUnits(score, pieceArr, goal());
    sUnits = singingUnits(score, goal());
  }
  progress.selected.piece = pack.id;
  // The stage switcher returns here from a built-in course or the Choir, so remember the last ordinary piece.
  if (!isChoir()) {
    inputPrefs.piece = pack.id;
    saveInput();
  }
  pressCourse();
  paintPicker(all);
  el('piece-title').textContent = score.meta.title;
  el('piece-composer').textContent = score.meta.composer;
  el('piece-summary').textContent = curriculum.summary.slice(1).join(' · ');
  paintVerified();
  el<HTMLInputElement>('piece-goal').value = String(goal());
  el('piece-goal-help').textContent = `Marked "${score.tempo.text || 'no tempo'}"; ${score.tempo.bpm} BPM suggested`;
  disable('piece-goal', false);
  paintAbout();
  const wanted =
    progress.selected.unit && units().some((u) => u.id === progress.selected.unit) ? progress.selected.unit : landing();
  selectUnit(wanted);
  // selectUnit clears NOTICE, so a piece file's problem is said once the fallback step has opened.
  if (load.refused) say('pack-refused', pieceProblems(load.refused.compiled.diagnostics));
}
/**
 * The built-in guitar course as one Pieces course: no piece file, no score. Its lessons keep their own goal tempo, so
 * the piece's goal field only says what the course holds. The instrument is locked to Guitar while it is open.
 */
function loadFoundations(all: Pack[]): void {
  pack = { id: FOUNDATIONS_ID, text: '', origin: 'bundled' };
  instrument = 'guitar';
  curriculum = buildFoundationsCurriculum();
  gUnits = [];
  pUnits = [];
  progress.selected.piece = FOUNDATIONS_ID;
  pressCourse();
  paintPicker(all);
  el('piece-title').textContent = FOUNDATIONS_TITLE;
  el('piece-composer').textContent = `${lessons.length} lessons · ${FOUNDATIONS_STAGES.length} stages`;
  el('piece-summary').textContent = curriculum.summary.slice(1).join(' · ');
  paintVerified();
  el<HTMLInputElement>('piece-goal').value = String(goal());
  el('piece-goal-help').textContent = 'Each lesson keeps its own goal tempo';
  // Each lesson keeps its own goal tempo, so the field is a read-out here and cannot be edited.
  disable('piece-goal', true);
  paintAbout();
  const wanted =
    progress.selected.unit && units().some((u) => u.id === progress.selected.unit) ? progress.selected.unit : landing();
  selectUnit(wanted);
}
/**
 * The built-in vocal course as one Pieces course: no piece file, no score. Every lesson is moved into the singer's own
 * range when its take is built, and each keeps its own goal tempo, so the piece's goal field is only a read-out. The
 * instrument is locked to Singing while it is open.
 */
function loadVocalFoundations(all: Pack[]): void {
  pack = { id: VOCAL_FOUNDATIONS_ID, text: '', origin: 'bundled' };
  instrument = 'voice';
  curriculum = buildVocalFoundationsCurriculum();
  gUnits = [];
  pUnits = [];
  sUnits = [];
  progress.selected.piece = VOCAL_FOUNDATIONS_ID;
  pressCourse();
  paintPicker(all);
  el('piece-title').textContent = VOCAL_FOUNDATIONS_TITLE;
  el('piece-composer').textContent = '13 lessons · five stages';
  el('piece-summary').textContent = curriculum.summary.slice(1).join(' · ');
  paintVerified();
  el<HTMLInputElement>('piece-goal').value = String(goal());
  el('piece-goal-help').textContent = 'Each lesson keeps its own goal tempo';
  // Each lesson keeps its own goal tempo, so the field is a read-out here and cannot be edited.
  disable('piece-goal', true);
  paintAbout();
  const wanted =
    progress.selected.unit && units().some((u) => u.id === progress.selected.unit) ? progress.selected.unit : landing();
  selectUnit(wanted);
}
/** The piece picker (pickerLabel: his own pieces say "yours", and "draft" until he has confirmed them by ear). */
function paintPicker(all = packs()): void {
  const choir = isChoir() ? `<option value="" disabled selected>${escape(score.meta.title)} · Choir</option>` : '';
  el<HTMLSelectElement>('piece-select').innerHTML =
    `<option value="${FOUNDATIONS_ID}"${isFoundations() ? ' selected' : ''}>${escape(FOUNDATIONS_TITLE)} (${lessons.length} lessons)</option>` +
    `<option value="${VOCAL_FOUNDATIONS_ID}"${isVocalFoundations() ? ' selected' : ''}>${escape(VOCAL_FOUNDATIONS_TITLE)} (13 lessons)</option>` +
    choir +
    pickerPacks(all)
      .map((p) => {
        const meta = pieceMeta(p.text);
        return `<option value="${escape(p.id)}"${p.id === pack?.id ? ' selected' : ''}>${escape(pickerLabel(meta.title ?? p.id, p.origin, meta.verified))}</option>`;
      })
      .join('');
}
function paintVerified(): void {
  if (isFoundations()) {
    el('piece-verified').textContent = `${FOUNDATIONS_STAGES.length} stages · ${lessons.length} short guitar lessons`;
    return;
  }
  if (isVocalFoundations()) {
    el('piece-verified').textContent = `${VOCAL_STAGES.length} stages · 13 short vocal lessons`;
    return;
  }
  el('piece-verified').textContent =
    pack.origin === 'mine' && isDraft(score.meta.verified)
      ? 'Draft: listen with Hear the whole piece, then confirm it under Add your own piece'
      : {
          sources: 'Notes checked against an independent source',
          owner: 'Notes confirmed by you',
          checks: 'Notes compiled and checked; listen through once',
          none: 'Notes not yet checked',
        }[score.meta.verified];
}
function paintAbout(): void {
  if (isFoundations() || isVocalFoundations()) {
    const stages = isFoundations() ? FOUNDATIONS_STAGES : VOCAL_STAGES,
      title = isFoundations() ? FOUNDATIONS_TITLE : VOCAL_FOUNDATIONS_TITLE,
      course = isFoundations()
        ? 'The microphone checks timing and pitch. Two or more strings at once, and strums, are timing only. Fingering, tone and posture stay for you to judge.'
        : 'The microphone checks pitch, timing and hold. Warming up is never scored, and an unclear take never counts either way.';
    el('piece-about-body').innerHTML =
      `<p>${escape(`${title}: ${curriculum.summary.join('. ')}.`)}</p>` +
      `<h3>${escape(`${stages.length} stages`)}</h3><ul class="plain">${stages
        .map((name, i) => {
          const members = curriculum.units.filter((u) => u.stage === i);
          return `<li><strong>${escape(name)}</strong> · ${members.map((u) => escape(u.title)).join(', ')}</li>`;
        })
        .join('')}</ul>` +
      `<p class="muted">${escape(course)}</p>`;
    el('piece-listen').hidden = true;
    return;
  }
  if (isChoir()) {
    const parts = lowToHighParts(choirPartsNow());
    el('piece-about-body').innerHTML =
      `<p>${escape(`${score.meta.title}${score.meta.composer ? ` · ${score.meta.composer}` : ''}. ${parts.length} part${parts.length === 1 ? '' : 's'}, each one voice.`)}</p>` +
      `<h3>Parts</h3><ul class="plain">${parts.map((part, i) => `<li><strong>${escape(partTitle(i, part.voice))}</strong> · ${escape(choralRangeText(part.lowMidi, part.highMidi, score.key))}</li>`).join('')}</ul>` +
      `<p>Sing la, solfège or note names. No words are shown or stored, and nothing you sing is kept as audio.</p>` +
      `<p class="muted">${escape(score.meta.source)}${score.meta.licence ? ` · ${escape(score.meta.licence)}` : ''}</p>`;
    el('piece-listen').hidden = true;
    return;
  }
  const spans = chordSpans(score),
    counts = new Map<string, number>();
  for (const s of spans) counts.set(s.symbol, (counts.get(s.symbol) ?? 0) + 1);
  el('piece-about-body').innerHTML =
    `<p>${escape(curriculum.summary.join('. '))}.</p><p class="muted">${escape(score.meta.source)}${score.meta.licence ? ` · ${escape(score.meta.licence)}` : ''}</p>
    <h3>Sections</h3><ul class="plain">${score.sections.map((s) => `<li><strong>${escape(s.name.replace(/(\d)$/, ' $1'))}</strong> · bars ${score.bars[s.from].number}–${score.bars[s.to].number}. ${escape(s.note ?? '')}</li>`).join('')}</ul>
    <h3>Chords</h3><p>${[...counts.entries()].map(([s, n]) => `${escape(prettyChord(s))} <span class="muted">×${n}</span>`).join(' · ')}</p>
    <h3>Play it on guitar</h3><p>${pieceArr.review.map((line) => escape(line)).join(' ')}</p>
    <h3>Guitar accompaniment</h3><p>${arrangement.capo ? `Capo at fret ${arrangement.capo}. ` : 'No capo. '}Bass note on beat 1, then index, middle and ring fingers together, letting the chord ring like the piano's left hand.${arrangement.review.length ? ` Simplified: ${escape(arrangement.review.join(' '))}` : ''}</p><div class="unit-shapes">${arrangement.shapes.map((s) => chordBox(s, arrangement.capo)).join('')}</div>`;
}
/**
 * The pitch ear starts loading when a guitar step that checks pitch is opened, so its first take need not wait. The
 * step the page opens on waits for the first paint and an idle moment (as the guitar course does): fetching and
 * starting the model would otherwise slow the page as it opens.
 */
let painted = false;
function prepareEar(): void {
  if (painted) audio.prepareFor(exercise);
}
const stepExercise = () =>
  isFoundations()
    ? foundationsExercise(unit)
    : isVocalFoundations()
      ? vocalFoundationsExercise(unit, voiceRange())
      : isChoir()
        ? unit.kind === 'listen'
          ? choralStackExercise(score)
          : choirExerciseFor(unit)
        : instrument === 'voice'
          ? singingExercise(score, unit, voiceRange())
          : instrument === 'piano'
            ? exerciseFor(score, unit)
            : pieceCourse()
              ? pieceExercise(score, pieceArr, unit)
              : guitarExerciseFor(score, arrangement, unit);
function selectUnit(id: string): void {
  const dropped = Boolean(pending);
  audio.stop();
  player.pause();
  clearRepeat();
  stopWait();
  resetLive();
  voiceCheck = undefined;
  endReveal();
  endMoment(false);
  pending = undefined;
  manualBpm = undefined;
  spot = undefined;
  choice = undefined;
  offer = undefined;
  placeAt = undefined;
  placing = undefined;
  lastTake = '';
  pop = undefined;
  placedNow = false;
  el<HTMLDetailsElement>('piece-about-step').open = false;
  unit = units().find((u) => u.id === id) ?? units()[0];
  exercise = stepExercise();
  syncSyllableMode();
  prepareEar();
  progress.selected.unit = unit.id;
  // A built-in course locks its own instrument; another piece gets back the learner's own instrument choice.
  if (!isBuiltIn()) progress.selected.instrument = instrument;
  const stages = stagesNow();
  el('unit-stage').textContent = `${String(unit.stage + 1).padStart(2, '0')} · ${stages[unit.stage].toUpperCase()}`;
  el('unit-title').textContent = unit.title;
  el('unit-goal').textContent = unit.goal;
  el('unit-caption').textContent = firstSentence(unit.goal);
  const missing = unit.requires.filter((r) => !ready({ ...unit, requires: [r] }, get)).map((r) => title(r.id));
  el('unit-why').textContent =
    `${unit.why}${unit.difficulty?.reasons.length ? ` Watch for: ${unit.difficulty.reasons.join(', ')}.` : ''}${missing.length ? ` Suggested first: ${missing.slice(0, 3).join('; ')}.` : ''}${capNote(unit) ? ` ${capNote(unit)}` : ''}`;
  const part = (hand: 'L' | 'R') =>
    instrument === 'voice'
      ? ''
      : pieceCourse()
        ? hand === 'L'
          ? ' bass'
          : ' melody'
        : hand === 'L'
          ? ' left'
          : ' right';
  el('unit-text').textContent = exercise.events
    .map((e) => {
      const at = barAt(exercise, e.beat);
      return `Bar ${at.number}, beat ${at.beat}: ${e.notes.map((n) => `${noteName(n.midi, exercise.keySig)}${n.finger ? ` finger ${n.finger}` : ''}${part(n.hand)}`).join(', ')}`;
    })
    .join('. ');
  const lesson = foundationLesson(unit),
    technique = lesson?.technique ?? unit.technique ?? '';
  el('unit-technique').textContent = technique;
  el('unit-technique').hidden = !technique;
  el('unit-create').textContent = lesson?.create ? `Make it yours: ${lesson.create}` : '';
  el('unit-create').hidden = !lesson;
  el('piece-create').hidden = !lesson;
  el('piece-create').title = lesson?.create ?? '';
  el('piece-create').textContent = 'Make it yours';
  el('piece-tuner').hidden = instrument !== 'guitar';
  el('unit-phrase').innerHTML = lesson ? phrasePreview(lesson) : '';
  el('unit-phrase').hidden = !lesson;
  el('unit-shapes').innerHTML = lesson
    ? `<div class="unit-fret-guide">${fretGuide(lesson)}</div>`
    : exercise.shapes
      ? exercise.shapes
          .filter((s, i, all) => all.findIndex((x) => x.name === s.name) === i)
          .map((s) => chordBox(s, exercise.capo))
          .join('')
      : '';
  el('piece-listen').hidden = isBuiltIn() || isChoir();
  applyInput();
  const backing = el<HTMLInputElement>('piece-backing');
  const other =
    instrument === 'voice'
      ? false
      : pieceCourse()
        ? unit.hands.length === 1 && unit.bars.length > 0 && unit.kind !== 'drill'
        : instrument === 'guitar'
          ? ['section', 'performance'].includes(unit.kind)
          : unit.hands.length === 1 && unit.bars.length > 0 && unit.kind !== 'drill';
  backing.parentElement!.hidden = !other;
  backing.checked = other && instrument === 'guitar' && !pieceCourse();
  paintWait();
  el('piece-backing-label').textContent = pieceCourse()
    ? 'Play the other part with me (headphones)'
    : instrument === 'guitar'
      ? 'Play the melody with me (headphones)'
      : 'Play the other hand with me (headphones)';
  el<HTMLInputElement>('piece-bpm').value = String(bpmNow());
  el('piece-start').textContent = unit.kind === 'listen' ? 'Listen' : isChoir() ? 'Sing part' : 'Start practice';
  el('piece-result').hidden = true;
  notice = undefined;
  paintVoiceDetails();
  paintVoiceLaneBar();
  paintChoir();
  if (dropped) say('unanswered');
  paintCourse();
  paintToday();
  persist();
}
/** The Singing settings group: range, transposition readout, tolerance, reference tone and the range-check flow. */
function paintVoiceDetails(): void {
  const v = voiceSettings();
  el<HTMLSelectElement>('voice-range').value = v.preset;
  el<HTMLSelectElement>('voice-tolerance').value = String(v.toleranceCents);
  el<HTMLInputElement>('voice-ref-tone').checked = inputPrefs.refTone;
  text('voice-range-notes', voiceRangeLabel(v.lowMidi, v.highMidi));
  const shift = instrument === 'voice' ? (exercise?.transposedSemitones ?? 0) : 0;
  text(
    'voice-transpose',
    instrument === 'voice'
      ? isChoir()
        ? (() => {
            const voice = choirSelected(),
              part = choirPartsNow().find((candidate) => candidate.voice === voice),
              moved = voice ? choirShift(voice) : 0;
            return part
              ? `${partTitle(
                  Math.max(
                    0,
                    lowToHighParts(choirPartsNow()).findIndex((p) => p.voice === voice),
                  ),
                  part.voice,
                )} · ${octaveShiftText(moved)} · ${choralRangeText(part.lowMidi + moved, part.highMidi + moved, score.key)}`
              : '';
          })()
        : shift
          ? `${transposeLabel(shift)} to fit ${voiceRangeLabel(v.lowMidi, v.highMidi)}`
          : `At written pitch · fits ${voiceRangeLabel(v.lowMidi, v.highMidi)}`
      : '',
  );
  text('voice-range-status', voiceRangeSaid);
  updateVoiceCheck();
}
/**
 * The syllable mode a step opens in: its own default, unless the learner picked one for this same course. `Lyrics`
 * survives only where the piece really has `W:` words; on every built-in course it falls back to that step's default.
 */
function syncSyllableMode(): void {
  const course = pack?.id ?? '',
    hasLyrics = Boolean(exercise?.events.some((event) => event.lyric)),
    chosen = inputPrefs.syllableCourse === course ? inputPrefs.syllable : undefined;
  syllableMode = chosen && (chosen !== 'lyrics' || hasLyrics) ? chosen : defaultSyllableMode(course, unit, hasLyrics);
}
/**
 * Singing's own bar above the lane: the step's one-line cue and the syllable pills. It is hidden on the piano and the
 * guitar, and `Lyrics` appears only when the active user-imported piece carries its own `W:` syllables.
 */
function paintVoiceLaneBar(): void {
  const voice = instrument === 'voice' && Boolean(exercise);
  el('voice-lane-bar').hidden = !voice;
  if (!voice) return;
  const hasLyrics = Boolean(exercise.events.some((event) => event.lyric));
  el('syl-lyrics').hidden = !hasLyrics;
  for (const [id, mode] of [
    ['syl-la', 'la'],
    ['syl-solfege', 'solfege'],
    ['syl-notes', 'notes'],
    ['syl-lyrics', 'lyrics'],
  ] as const)
    el(id).setAttribute('aria-pressed', String(syllableMode === mode));
  const cue =
    unit.cue ??
    (isChoir()
      ? `Sing this part on ${syllableMode === 'notes' ? 'note names' : syllableMode === 'solfege' ? 'solfège' : 'la'}. No words are shown.`
      : syllableMode === 'la' && !isBuiltIn()
        ? "Sing on 'la' — the L marks each note"
        : '');
  text('voice-cue', cue);
  el('voice-cue').hidden = !cue;
}
/** Paints the Choir section: the gain, one row per part, the open part's octave menu and what Hear stack does. */
function paintChoir(): void {
  const on = isChoir();
  setHidden('piece-choir', !on);
  if (!on) return;
  const view = choirView(),
    ordered = lowToHighParts(view.parts),
    at = ordered.findIndex((part) => part.voice === view.selected),
    selected = ordered[at >= 0 ? at : 0];
  el('choir-song').innerHTML = choirSongOptionsHtml(choirEntries(packs()), pack.id, CHOIR_TIERS);
  el<HTMLSelectElement>('choir-song').value = pack.id;
  el('choir-gain').textContent = choirGainText();
  text('choir-range', choirRangeLine());
  el('choir-parts').innerHTML = choirPartsHtml(view);
  if (!selected) {
    el('choir-shift').innerHTML = '';
    text('choir-note', '');
    return;
  }
  const shift = choirShift(selected.voice);
  el('choir-shift').innerHTML = choirShiftOptions(selected, shift, score.key);
  el<HTMLSelectElement>('choir-shift').value = String(shift);
  text(
    'choir-note',
    unit?.kind === 'listen'
      ? `Hear every part together. The next part to sing is ${partTitle(at >= 0 ? at : 0, selected.voice)} (${choralRangeText(selected.lowMidi + shift, selected.highMidi + shift, score.key)}). Choose a part below, then press Sing part. Hear stack is a demonstration only.`
      : `${partTitle(at >= 0 ? at : 0, selected.voice)} sounds ${choralRangeText(selected.lowMidi + shift, selected.highMidi + shift, score.key)}. Hear stack is a demonstration only; the microphone opens only when you start singing a part.`,
  );
}
/**
 * Hear stack: every part on one beat grid, the parts already sung on the choir and the rest on the guitar. This never
 * opens the microphone and nothing is recorded or scored.
 */
function hearStack(): void {
  if (active() || !score || !isChoir()) return;
  cancelVoiceCheck();
  player.pause();
  closeOverlays();
  const view = choirView(),
    bpm = bpmNow(),
    stack = choralStackExercise(score);
  void audio.playPrepared(
    (now, delay) => choralStackPlan(score, choirSetting(view), bpm, now + delay),
    stack,
    CHOIR_STACK_ID,
    bpm,
  );
}
/** The range-check flow's words and buttons. It is open only after the learner asked for it. */
function updateVoiceCheck(): void {
  const check = voiceCheck;
  el('voice-check-flow').hidden = !check;
  if (!check) {
    text('voice-check-status', '');
    el('voice-check-start').hidden = false;
    el('voice-check-stop').hidden = true;
    setHidden('voice-steady', true);
    return;
  }
  text('voice-check-status', check.message);
  el('voice-check-start').hidden = check.listening;
  el('voice-check-stop').hidden = !check.listening;
  if (!check.listening) setHidden('voice-steady', true);
}
/** Ends a quick range check. Only a listening check holds the microphone, and Stop releases it at once. */
function cancelVoiceCheck(stopMic = true): void {
  forgetSteadyVoice();
  setHidden('voice-steady', true);
  const check = voiceCheck;
  if (!check) return;
  if (stopMic && check.listening) audio.stop();
  voiceCheck = undefined;
  updateVoiceCheck();
}
/**
 * The one place a range check opens the microphone: the learner's own Start press. Opening the flow, switching to
 * Singing or changing a setting never does.
 */
function startVoiceCheck(): void {
  const check = voiceCheck;
  if (!check || check.listening || active()) return;
  check.message = 'Listening… hold one comfortable note.';
  check.samples = [];
  check.started = 0;
  updateVoiceCheck();
  void audio.startRangeCheck().then((listening) => {
    if (voiceCheck !== check) return;
    if (!listening) {
      check.listening = false;
      check.message = audio.error || 'The microphone could not open. Try again when it is ready.';
      updateVoiceCheck();
      return;
    }
    check.listening = true;
    check.started = performance.now();
    check.samples = [];
    updateVoiceCheck();
  });
}
/**
 * Reads the live pitch guide during a range check and settles each step on one steady, comfortable note. The reading is
 * only used to choose a range; it is never a grade, a score or a ladder step.
 */
function rangeCheckFrame(): void {
  const check = voiceCheck;
  if (!check?.listening) return;
  audio.sampleLivePitch();
  rememberSteadyVoice();
  setHidden('voice-steady', !hearsSteadyVoice());
  const now = performance.now();
  if (
    now - check.started >= 120 &&
    audio.liveConfidence >= 0.55 &&
    Number.isFinite(audio.liveMidi) &&
    audio.liveMidi > 0
  )
    check.samples.push(audio.liveMidi);
  if (now - check.started < 1100 || check.samples.length < 8) {
    if (now - check.started < 5000) return;
  }
  const sung = Math.round(medianOf(check.samples));
  audio.stop();
  check.listening = false;
  check.samples = [];
  if (!sung) {
    check.message = 'No steady note was heard. Press Start and hold one comfortable note.';
    updateVoiceCheck();
    return;
  }
  if (check.step === 'low') {
    check.lowMidi = sung;
    check.step = 'high';
    check.message = `Saved ${noteName(sung)} as your lowest note. Press Start to sing your highest comfortable note.`;
    updateVoiceCheck();
    return;
  }
  const low = Math.min(check.lowMidi ?? sung, sung),
    high = Math.max(check.lowMidi ?? sung, sung),
    v = voiceSettings();
  progress.voice = { preset: 'custom', lowMidi: low, highMidi: high, toleranceCents: v.toleranceCents };
  persist();
  voiceRangeSaid = `Range saved: ${voiceRangeLabel(low, high)}.`;
  voiceCheck = undefined;
  selectUnit(unit.id);
}
/** The fields the course list needs; the same shape journey-view.ts uses for its own rows. */
type CourseRowState = {
  units: readonly Unit[];
  get: (id: string) => UnitProgress | undefined;
  now: number;
  current?: string;
  label: (u: Unit) => string;
};
/** A step's stars as every list draws them, sameAs resolved, or nothing for a step that has none. */
function stepStarsMarkup(
  units: readonly Unit[],
  u: Unit,
  get: (id: string) => UnitProgress | undefined,
  now: number,
): string {
  const stars = starsFor(units, u, get, now);
  return stars ? starsHtml(stars) : '';
}
/** A step's row as the List view shows it (kept here so the list paints without loading the journey map). */
function courseRowHtml(u: Unit, s: CourseRowState): string {
  return `<button class="course-lesson${u.sameAs ? ' covered' : ''}" data-unit="${escape(u.id)}" aria-current="${u.id === s.current}"><span>${escape(u.title)}${!u.sameAs && !ready(u, s.get) ? ' <span class="muted">· later</span>' : ''}${u.optional ? ' <span class="muted">· optional</span>' : ''}</span><span>${stepStarsMarkup(s.units, u, s.get, s.now)}${escape(s.label(u))}</span></button>`;
}
/** The List view: every step under its stage's heading, in course order. */
function courseListHtml(stages: readonly string[], s: CourseRowState): string {
  return stages
    .map((name, i) => {
      const members = s.units.filter((u) => u.stage === i);
      if (!members.length) return '';
      return `<div class="course-stage">${i + 1} · ${escape(name)}</div>${members.map((u) => courseRowHtml(u, s)).join('')}`;
    })
    .join('');
}
/** A choral part's row says whether it is sung or open; the stack step says what it is for. No tempo language. */
function choirStateLabel(u: Unit): string {
  const voice = choralVoiceOf(u.id);
  return voice ? (partSung(progress, pack.id, voice) ? 'sung' : 'sing this part') : 'hear it';
}
function paintCourse(): void {
  const list = units(),
    now = Date.now(),
    row = { units: list, get, now, current: unit?.id, label: stateLabel },
    choirRow = { ...row, label: choirStateLabel },
    practised = list.some((u) => (get(u.id)?.attempts ?? 0) > 0),
    mapEmpty = practised
      ? ''
      : '<p class="map-empty muted">No step has been practised yet. Each cell fills in from saved takes: a clean take at a tempo step lights its cell, and the map only ever shows progress saved in this browser.</p>',
    choir =
      instrument === 'voice' || isChoir()
        ? choirListHtml(choirEntries(packs()), isChoir() ? pack.id : '', CHOIR_TIERS)
        : '';
  if (isChoir()) {
    el('course-count').textContent = `· ${choirGainText()}`;
    if (unit) el('unit-stars').innerHTML = '';
    el('course-list').innerHTML = choir + courseListHtml(CHOIR_STAGES, choirRow);
    const journeyRow = { ...choirRow, units: lessonJourneyUnits(list) };
    journey.paint(() => ({
      ...journeyRow,
      score: lessonJourneyScore(CHOIR_STAGES, list),
      plan: new Set(todayPlan().map((r) => r.unit.id)),
    }));
    el('map-count').textContent = `· ${CHOIR_STAGES.length} stages`;
    el('map-body').innerHTML = mapEmpty + choir + courseListHtml(CHOIR_STAGES, choirRow);
    return;
  }
  el('course-count').textContent =
    `· all ${list.filter((u) => !u.sameAs).length} steps · ${starCount(pieceStars(list, get))}`;
  if (unit) el('unit-stars').innerHTML = stepStarsMarkup(list, unit, get, now);
  el('course-list').innerHTML = (instrument === 'voice' ? choir : '') + courseListHtml(stagesNow(), row);
  if (isBuiltIn()) {
    // A built-in course is its own stops, grouped by stage, instead of a map of written bars: each lesson in turn.
    const stages = isFoundations() ? FOUNDATIONS_STAGES : VOCAL_STAGES,
      journeyRow = { ...row, units: lessonJourneyUnits(list) };
    journey.paint(() => ({
      ...journeyRow,
      score: lessonJourneyScore(stages, list),
      plan: new Set(todayPlan().map((r) => r.unit.id)),
    }));
    el('map-count').textContent = `· ${stages.length} stages`;
    el('map-body').innerHTML = mapEmpty + (instrument === 'voice' ? choir : '') + courseListHtml(stages, row);
    return;
  }
  journey.paint(() => ({ ...row, score, plan: new Set(todayPlan().map((r) => r.unit.id)) }));
  if (instrument === 'voice') {
    // Singing's map is the course itself, and above it the Choir section: the choral packs reached only from here.
    el('map-count').textContent = `· ${SINGING_STAGES.length} stages`;
    el('map-body').innerHTML = mapEmpty + choir + courseListHtml(SINGING_STAGES, row);
    return;
  }
  // The headline progress: a map of the piece from saved progress only.
  const map = pieceMap(score, list, get, now, instrument, unit?.id);
  el('map-count').textContent = `· ${map.headline}`;
  el('map-body').innerHTML = mapEmpty + map.html;
}
/** A built-in course's lessons as journey stops, one per lesson: each gets its own bar so the map groups them by stage. */
function lessonJourneyUnits(list: Unit[]): Unit[] {
  return list.map((u, i) => ({ ...u, kind: 'section' as const, bars: [i] }));
}
/** The stage sections and one synthetic bar per lesson, for the journey map only. Nothing here is saved. */
function lessonJourneyScore(
  stages: readonly string[],
  list: readonly Unit[],
): {
  sections: { name: string; from: number; to: number }[];
  bars: { number: number }[];
} {
  const at = new Map(list.map((u, i) => [u.id, i]));
  return {
    sections: stages.map((name, i) => {
      const members = list.filter((u) => u.stage === i),
        first = members[0],
        last = members[members.length - 1];
      return { name, from: first ? at.get(first.id)! : 0, to: last ? at.get(last.id)! : 0 };
    }),
    bars: list.map((_, i) => ({ number: i + 1 })),
  };
}
/** Today's checklist for this course, fixed the first time it is shown each day so that it has an end. */
const courseKey = () => `${pack.id}${courseTag()}`;
/**
 * The course as the daily plan reads it. Foundations lessons are each their own stop, like a passage: the plan walks
 * them one at a time. This mapping is for the plan only; it is never saved.
 */
const planUnits = () =>
  isBuiltIn() ? units().map((u, i) => ({ ...u, kind: 'section' as const, bars: [i] })) : units();
const planCourse = () => ({ ...curriculum, units: planUnits() });
/** The Choir's own list: every part, the one offered next first. A part is sung or open; there is no tempo ladder. */
function choirPlan(): PlanRow[] {
  const suggested = choirSuggested();
  return lowToHighParts(choirPartsNow())
    .slice()
    .sort((a, b) => Number(b.voice === suggested) - Number(a.voice === suggested))
    .flatMap((part) => {
      const u = units().find((candidate) => candidate.id === choralUnitId(part.voice));
      return u
        ? [
            {
              unit: u,
              reason: partSung(progress, pack.id, part.voice) ? 'Already sung' : 'Sing this part',
              slot: 'run' as const,
            },
          ]
        : [];
    });
}
function todayPlan(): PlanRow[] {
  if (isChoir()) return choirPlan();
  const now = Date.now(),
    day = dayOf(now),
    saved = progress.today[courseKey()];
  if (saved?.day === day)
    return saved.rows.flatMap((r) => {
      const u = units().find((x) => x.id === r.id);
      return u ? [{ unit: u, reason: r.reason, slot: r.slot }] : [];
    });
  const rows = suggestToday(planCourse(), get, now, progress.weakSpots[courseKey()] ?? []);
  for (const [k, t] of Object.entries(progress.today)) if (t.day !== day) delete progress.today[k];
  progress.today[courseKey()] = { day, rows: rows.map((r) => ({ id: r.unit.id, reason: r.reason, slot: r.slot })) };
  return rows;
}
const takesToday = (id: string) => {
  const day = dayOf(Date.now());
  return progress.history.filter((h) => h.piece === pack.id && h.unit === id && dayOf(h.date) === day);
};
const isDone = (r: PlanRow) => {
  const voice = choralVoiceOf(r.unit.id);
  if (isChoir() && voice) return partSung(progress, pack.id, voice);
  return r.slot === 'weak'
    ? !(progress.weakSpots[courseKey()] ?? []).some((s) => s.unit === r.unit.id && s.due <= Date.now())
    : rowDone(r, get(r.unit.id), takesToday(r.unit.id), Date.now());
};
/** Where a visit lands: the part offered next in the Choir, else the first unfinished row of today's plan. */
const landing = () => {
  if (isChoir()) {
    const next = choirSuggested(),
      wanted = next ? choralUnitId(next) : '',
      first = units().find((u) => u.kind !== 'listen');
    return (wanted && units().some((u) => u.id === wanted) ? wanted : first?.id) ?? units()[0].id;
  }
  const plan = todayPlan();
  return (plan.find((r) => !isDone(r)) ?? plan[0])?.unit.id ?? units()[0].id;
};
/** The next step: today's first unfinished row, then fresh suggestions once the plan is done. Continuing is always allowed. */
function nextRow(): PlanRow | undefined {
  if (isChoir()) return choirPlan().find((r) => r.unit.id !== unit?.id && !isDone(r));
  const fresh = suggestToday(planCourse(), get, Date.now(), progress.weakSpots[courseKey()] ?? []);
  return (
    [...todayPlan(), ...fresh].find((r) => r.unit.id !== unit.id && !isDone(r)) ??
    fresh.find((r) => r.unit.id !== unit.id && r.slot === 'phrase') ??
    fresh.find((r) => r.unit.id !== unit.id)
  );
}
const todayLog = () => week(progress.log, Date.now()).days[6];
function paintToday(): void {
  const plan = todayPlan(),
    done = plan.map(isDone),
    finished = plan.length > 0 && done.every(Boolean);
  el('today-list').innerHTML =
    plan
      .map((p, i) => {
        const w =
            p.slot === 'weak'
              ? (progress.weakSpots[courseKey()] ?? []).find(
                  (s) => s.unit === p.unit.id && s.due <= Date.now() && s.to < p.unit.bars.length,
                )
              : undefined,
          bars = w ? ` · ${escape(barsText(problemNumbers(p.unit, { from: w.from, to: w.to, lead: false })))}` : '',
          weak = w ? ` data-weak="${w.from}-${w.to}"` : '';
        return `<li><button class="today-step${done[i] ? ' done' : ''}" data-unit="${escape(p.unit.id)}"${weak} aria-current="${p.unit.id === unit?.id}"><span>${done[i] ? '<span class="tick" aria-hidden="true">✓</span> ' : ''}${escape(p.unit.title)}</span><span class="muted">${done[i] ? 'done today' : `${escape(p.reason)}${bars}`} · ${escape(isChoir() ? choirStateLabel(p.unit) : stateLabel(p.unit))}</span></button></li>`;
      })
      .join('') +
      (finished
        ? '<li class="today-empty"><span class="muted">All of today\'s plan is done. Keep going if you like, or let the next day fill itself.</span></li>'
        : '') ||
    '<li class="muted">Nothing is due yet. Each step you practise adds itself to this plan; a step you have learned stays in the map for review.</li>';
  el('today-count').textContent = plan.length ? `· ${done.filter(Boolean).length} of ${plan.length} done` : '';
  const chip = todayChip(done.filter(Boolean).length, plan.length);
  el('piece-today-long').textContent = chip.long;
  el('piece-today-short').textContent = chip.short;
  el('piece-today-chip').setAttribute('aria-label', chip.label);
  el('piece-today-ring').setAttribute(
    'stroke-dasharray',
    `${plan.length ? Math.round((done.filter(Boolean).length / plan.length) * 100) : 0} 100`,
  );
  const log = todayLog(),
    moved = session.notes.length ? ` ${session.notes.join('. ')}.` : '';
  el('today-done').hidden = !finished;
  el('today-done').textContent = finished
    ? `Today's plan is done: ${plan.length} step${plan.length > 1 ? 's' : ''} played, ${log.clean} clean take${log.clean === 1 ? '' : 's'} today.${moved} Keep going if you like; the next step is ready.`
    : '';
  el('piece-next').textContent = el('piece-next-stage').textContent = finished ? 'Keep going' : "Next in today's plan";
  paintRhythm();
  paintJournal();
}
/** Clean work today against the learner's own aim, the last seven days and days played this week. Nothing resets. */
function paintRhythm(): void {
  const now = Date.now(),
    w = week(progress.log, now),
    today = w.days[6],
    aim = progress.dailyGoal;
  el('today-clean').textContent =
    `Clean takes today: ${today.clean} of ${aim}${today.clean >= aim ? ' · aim reached' : ''}`;
  el('today-meter').querySelector('i')!.style.width = `${Math.min(100, Math.round((today.clean / aim) * 100))}%`;
  el<HTMLSelectElement>('piece-daily-goal').value = String(aim);
  const top = Math.max(aim, ...w.days.map((d) => d.clean)),
    names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  el('today-week').innerHTML = `<span class="week-days">${w.days
    .map((d) => {
      const name = names[new Date(`${d.day}T12:00:00`).getDay()],
        label = `${d.day}: ${d.clean} clean of ${d.takes} take${d.takes === 1 ? '' : 's'}`;
      return `<span class="week-day${d.takes ? ' played' : ''}" title="${label}" aria-label="${label}"><span class="week-bar"><i style="height:${d.clean ? Math.max(12, Math.round((d.clean / top) * 100)) : 0}%"></i></span>${name}</span>`;
    })
    .join('')}</span><span class="muted">Days played this week: ${w.played}</span>`;
}
/** This piece's takes today, one line per step: takes, clean takes, best trusted score. */
function paintJournal(): void {
  const day = dayOf(Date.now()),
    rows = new Map<string, { takes: number; clean: number; best: number }>();
  for (const h of progress.history)
    if (h.piece === pack.id && dayOf(h.date) === day && units().some((u) => u.id === h.unit)) {
      const r = rows.get(h.unit) ?? { takes: 0, clean: 0, best: -1 };
      r.takes++;
      if (h.clean) r.clean++;
      if (h.trusted) r.best = Math.max(r.best, h.score);
      rows.set(h.unit, r);
    }
  el('piece-journal-list').innerHTML = rows.size
    ? [...rows]
        .map(
          ([id, r]) =>
            `<div class="journal-entry"><span>${escape(title(id))}</span><span class="muted">${r.takes} take${r.takes > 1 ? 's' : ''} · ${r.clean} clean${r.best >= 0 ? ` · best ${floorPct(r.best)}%` : ''}</span></div>`,
        )
        .join('')
    : '<p class="muted">Completed takes from this browser will appear here.</p>';
}
function otherPart(): XEvent[] {
  if (isBuiltIn() || isChoir()) return [];
  if (!el<HTMLInputElement>('piece-backing').checked || audio.mode !== 'headphones') return [];
  if (pieceCourse()) {
    const hands = spot?.hands ?? unit.hands;
    if (hands.length !== 1) return [];
    return otherLayer(score, pieceArr, spot ? unit.bars.slice(spot.from, spot.to + 1) : unit.bars, hands[0]);
  }
  if (instrument === 'guitar') return melodyBacking(score, unit.bars);
  const other = unit.hands[0] === 'L' ? 'R' : 'L';
  return fromBars(score, spot ? unit.bars.slice(spot.from, spot.to + 1) : unit.bars, [other], 'backing', 'backing')
    .events;
}
/** place: a placement take aimed at that tempo step. */
async function start(kind: 'practice' | 'demo' | 'creative', place?: number): Promise<void> {
  clearRepeat();
  cancelVoiceCheck();
  hideBackupNudge();
  if (
    place !== undefined &&
    (kind !== 'practice' || wait || spot || unit.kind === 'listen' || !canPlace(unit, current(), place))
  )
    return;
  if (place === undefined && el('piece-bpm').getAttribute('aria-invalid') === 'true') {
    say('bpm-invalid');
    return;
  }
  endReveal();
  endMoment(false);
  // A finished take is kept until it is answered (NEXT TAKE says so); hearing the demo meanwhile does not drop it.
  if (pending && kind !== 'demo' && unit.kind !== 'listen') {
    el(defaultComfort() ? 'piece-comfortable' : 'piece-struggling').focus();
    return;
  }
  closeOverlays();
  notice = undefined;
  focusAnswer = false;
  if (kind === 'practice') placedNow = false;
  player.pause();
  el('piece-session').hidden = true;
  resetLive();
  if (kind !== 'demo') {
    pending = undefined;
    choice = undefined;
    offer = undefined;
    el('piece-result').hidden = true;
    // The lane is sized only while nothing plays: give it back its full height before this take begins.
    document.querySelector('main.piece')!.classList.remove('slot-taken', 'card-open');
    shown.delete('stage');
    layoutLane();
  }
  if (isChoir()) {
    // Singing only: the stack is a demonstration (no microphone), and a part is the ordinary sung take at its own
    // octave shift. Nothing here opens the microphone until this call, which only the Sing part / Listen tap makes.
    if (unit.kind === 'listen') {
      hearStack();
      return;
    }
    audio.offsetLatency = progress.latency;
    await audio.start(
      exercise,
      unit.id,
      bpmNow(),
      kind === 'creative' ? 'practice' : kind,
      0,
      progress.offset,
      false,
      [],
    );
    return;
  }
  if (unit.kind === 'listen') {
    listenId = key(unit.id);
    await audio.start(exercise, unit.id, goal(), 'demo');
    listenPlan = audio.plan;
    return;
  }
  // New short steps are demonstrated once before the count-in; a by-ear lesson always is. Long sections are not (use Hear it).
  const demonstrate =
    !spot &&
    place === undefined &&
    kind === 'practice' &&
    (Boolean(exercise.byEar) || (inputPrefs.firstDemo && !heard.has(unit.id) && !unit.sameAs && exercise.beats <= 24));
  const { mine, auto } = kind === 'practice' ? reachSplit(exercise) : { mine: exercise, auto: [] };
  autoKeys = new Set(auto.flatMap((e) => e.notes.map((n) => noteKey(e.beat, n.midi))));
  if (kind === 'practice') placing = place;
  audio.offsetLatency = progress.latency;
  await audio.start(
    mine,
    spot ? spot.id : unit.id,
    place !== undefined ? rungBpm(unit, { ...current(), rung: place }) : bpmNow(),
    kind,
    spot || place !== undefined || kind === 'creative' ? 0 : current().support,
    progress.offset,
    demonstrate,
    kind === 'practice' ? [...otherPart(), ...auto] : [],
  );
  if (kind === 'demo' || demonstrate) heard.add(unit.id);
  if (
    !usingKeys() &&
    audio.deviceKey &&
    progress.calibrated &&
    progress.calibrationKey &&
    progress.calibrationKey !== audio.deviceKey
  ) {
    progress.calibrated = false;
    el('piece-calibration-feedback').textContent = 'The audio path changed. Recalibrate to count tempo steps.';
    say('path-changed');
    persist();
  }
}
/** The listen step counts as heard only after the whole piece has played to its end. */
let listenPlan: unknown,
  listenId = '';
audio.onDemoEnd = (plan) => {
  if (plan !== listenPlan) return;
  listenPlan = undefined;
  const id = listenId || progressId(pack.id, 'listen'),
    p = { ...(progress.units[id] ?? initialUnit()) };
  p.attempts++;
  p.last = Date.now();
  progress.units[id] = p;
  persist();
  paintToday();
  paintCourse();
};
function showTake(take: PieceTake): void {
  URL.revokeObjectURL(wavUrl);
  URL.revokeObjectURL(traceUrl);
  const keys = Boolean(take.presses);
  traceUrl = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            version: 1,
            piece: pack.id,
            unit: take.unit,
            instrument,
            bpm: take.bpm,
            support: take.support,
            offset: take.offset,
            result: take.result,
            presses: take.presses,
            interruption: take.interruption,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  );
  // Keys takes have no audio: they replay on the piano voice with the lane instead.
  for (const id of ['piece-player', 'piece-loop', 'piece-download']) el(id).hidden = keys;
  el('piece-review-note').textContent = keys
    ? 'Your keys replay on the piano sound while the notes scroll. Takes stay in this page.'
    : 'Playback stops the microphone. Takes stay in this page.';
  el<HTMLAnchorElement>('piece-trace').href = traceUrl;
  el('piece-review').hidden = false;
  el('piece-last-empty').hidden = true;
  el('piece-take').textContent = `${take.exercise.title} · ${take.bpm} BPM`;
  if (keys) return;
  wavUrl = URL.createObjectURL(new Blob([audio.wav(take)!], { type: 'audio/wav' }));
  player.src = wavUrl;
  el<HTMLAnchorElement>('piece-download').href = wavUrl;
  el<HTMLAnchorElement>('piece-trace').href = traceUrl;
  el<HTMLAnchorElement>('piece-download').download =
    `${pack.id}-${take.unit.replace(/[^\w-]+/g, '_')}-${take.bpm}bpm.wav`;
  el('piece-review').hidden = false;
  el('piece-take').textContent = `${take.exercise.title} · ${take.bpm} BPM`;
}
/**
 * The end of a take: the result is rendered at once in its final form, then revealed. Lane notes turn to their verdict
 * colours in a quick sweep while the on-time share counts up, then the callouts appear. Any key or click skips to the
 * end. Untrusted takes, the calm look and reduced motion show the final state at once and are never celebrated.
 */
let reveal:
    | { start: number; ms: number; first: number; last: number; final: number; score: number; celebrate: boolean }
    | undefined,
  revealBeat = 0;
const defaultComfort = () => {
  const r = pending?.take.result;
  return !r || !r.trusted || r.score >= 0.65;
};
/** Personal bests for a step at this tempo and input; only trusted, timed takes count. Returns what the take beat. */
function recordBest(take: PieceTake, trusted: boolean, now: number): string[] {
  const result = take.result!,
    keys = Boolean(take.presses),
    id = bestKey(key(take.unit), take.bpm, keys);
  const compared = compareTake(
    progress.bests[id],
    {
      score: result.score,
      timing: result.timing,
      tight: tightness(result.events, !keys),
      support: take.support,
      date: now,
    },
    trusted,
    !keys,
  );
  if (compared.after) {
    progress.bests[id] = compared.after;
    pruneBests(progress.bests);
  }
  return compared.wins;
}
audio.onTake = (take) => {
  const played = take.presses ? (take.exercise.beats * 60) / take.bpm : take.samples.length / take.rate;
  session.takes++;
  session.seconds += played;
  take.calibrated = timed(take);
  const place = placing;
  placing = undefined;
  // A creative answer is free play: it is kept to hear back, but it earns nothing, costs nothing and shows no score.
  if (takeAction(take) === 'free') {
    showTake(take);
    el('piece-result').hidden = true;
    el('piece-take-status').textContent = '';
    focusAnswer = false;
    el('piece-review-note').textContent = 'Free play: this take is not scored. Listen back, loop it and play along.';
    lastTake = 'Free play · nothing here is scored';
    const create = foundationLesson(unit)?.create;
    showStatus(
      `${create ? `Make it yours: ${create} ` : ''}Your take is saved to hear back. Start practice or Make it yours again when you like.`,
    );
    openDrawer('piece-last', el('piece-create'));
    return;
  }
  // The day log counts every take and its seconds; clean takes are added only when the answer confirms one.
  progress.log = logDay(progress.log, Date.now(), { takes: 1, seconds: played });
  showTake(take);
  const result = take.result;
  if (!result) return;
  endMoment(false);
  const keys = Boolean(take.presses),
    trusted = result.trusted && timed(take),
    now = Date.now();
  const wins: string[] = [],
    isSpot = Boolean(spot && take.unit === spot.id);
  if (isSpotId(take.unit) && !isSpot) return;
  if (!isSpot) {
    const entry = { date: now, piece: pack.id, unit: take.unit, bpm: take.bpm, score: result.score, trusted };
    pending = { take, before: current(), entry, place };
    if (place === undefined) {
      progress.history.push(entry);
      progress.history = progress.history.slice(-200);
      wins.push(...recordBest(take, trusted, now));
    }
  }
  const autoCount = take.presses ? autoKeys.size : 0,
    period = 60 / take.bpm;
  if (keys && trusted) {
    const line = keyWin(keyStats(result.events).perfect, Math.round(keyPerfect(period) * 1000));
    if (line) wins.push(line);
  }
  // The card's longest run is the live counter's own count at the end of the take, so the two always agree.
  const run = keys && trusted && take.presses ? takeRun(take.exercise, take.bpm, take.presses) : undefined;
  const placed = result.events.filter((e) => e.mark === 'good').length;
  if (trusted && !wins.length) wins.push(`${placed} of ${result.events.length} attacks on time.`);
  const clean =
    result.events.every(
      (e) =>
        e.mark === 'good' &&
        e.notes.every(
          (n) =>
            n.verdict === 'heard' ||
            n.verdict === 'unchecked' ||
            n.verdict === 'cannot-check' ||
            n.verdict === 'unclear',
        ),
    ) &&
    !result.extras &&
    !result.extraNotes.length;
  el('piece-wins').innerHTML = wins.map((w) => `<li>${escape(w)}</li>`).join('');
  // The take's own coaching line stays on the card (an untrusted take's reason is already on its score); the question is asked once, above the answer buttons.
  el('piece-fix').textContent = (
    (!result.trusted ? '' : clean ? result.feedback : `One thing to try: ${result.feedback}`) +
    (timed(take)
      ? ''
      : isChoir()
        ? ' Timing is an estimate until you calibrate.'
        : ' Timing is an estimate until you calibrate; tempo steps wait for calibration.') +
    (autoCount
      ? ` ${autoCount} note${autoCount > 1 ? 's' : ''} out of reach of the computer keys ${autoCount > 1 ? 'were' : 'was'} played for you and not graded.`
      : '')
  ).trim();
  el('piece-comfort-ask').hidden = isSpot;
  el('piece-comfortable').parentElement!.hidden = isSpot;
  for (const [id, yes] of isSpot
    ? []
    : ([
        ['piece-comfortable', defaultComfort()],
        ['piece-struggling', !defaultComfort()],
      ] as const)) {
    el(id).classList.toggle('primary', yes);
    el(id).innerHTML =
      `<kbd>${id === 'piece-comfortable' ? '↑' : '↓'}</kbd> ${id === 'piece-comfortable' ? 'Felt comfortable' : 'Needs more room'}${yes ? ' <span class="kbd-or">or <kbd>Space</kbd></span>' : ''}`;
  }
  if (!isSpot) {
    const [ask, space] = comfortAsk(defaultComfort()).split(/(?=Space = )/);
    el('piece-comfort-ask').innerHTML =
      `${escape(ask.trim())} <span class="comfort-default">${escape(space ?? '')}</span>`;
    const owner = units().find((x) => x.id === take.unit),
      lines = owner && pending ? answerLines(owner, pending.before, takeFacts(pending), now) : undefined,
      choir = (comfortable: boolean) =>
        !result.trusted
          ? 'Not scored, so this take changes nothing.'
          : comfortable === false
            ? 'This part stays open. Nothing is taken away.'
            : result.score >= CLEAN
              ? 'Adds this part to your choir.'
              : 'A take at 80% or better, felt comfortable, adds this part.';
    el('piece-comfortable-note').textContent = isChoir() ? choir(true) : (lines?.comfortable ?? '');
    el('piece-struggling-note').textContent = isChoir() ? choir(false) : (lines?.struggling ?? '');
  }
  el('piece-score').hidden = isSpot;
  el('piece-take-status').textContent = isSpot ? '' : takeStatus(result);
  el('piece-score').innerHTML = scoreHtml({
    trusted: result.trusted,
    reason: result.reason,
    score: result.score,
    timing: result.timing,
    pitch: result.pitch,
    keys,
    estimate: !timed(take),
    run,
  });
  paintToday();
  const notes = result.events.flatMap((e) => e.notes),
    count = (v: string) => notes.filter((n) => n.verdict === v).length;
  const marks = result.events.map((e) => e.mark),
    mark = (m: string) => marks.filter((x) => x === m).length;
  const final = floorPct(result.timing);
  el('piece-metrics').innerHTML = metricsHtml({
    trusted: result.trusted,
    timing: result.timing,
    pitch: result.pitch,
    keys,
    timed: timed(take),
    piano: instrument === 'piano',
    articulation: result.articulation ?? null,
  });
  el('piece-verdicts').innerHTML = [
    ['heard', 'heard', count('heard')],
    ['wrong', 'wrong or missing', count('wrong') + count('not-heard')],
    ['unclear', 'unclear', count('unclear')],
    ['cannot', "can't check", count('cannot-check')],
    ['missed', 'attacks missed', mark('missed')],
    ['unsure', 'attacks unsure', mark('unsure')],
  ]
    .filter(([, , n]) => Number(n) > 0)
    .map(
      ([cls, label, n]) =>
        `<span class="verdict ${cls}">${n} ${n === 1 ? String(label).replace('attacks', 'attack') : label}</span>`,
    )
    .join('');
  el('piece-strip').innerHTML = timed(take) ? timingStrip(result, period, !keys) : '';
  const problems = result.events
    .filter((e) => e.mark !== 'good' || e.notes.some((n) => n.verdict === 'wrong' || n.verdict === 'not-heard'))
    .slice(0, 8)
    .map((e) => {
      const at = barAt(take.exercise, e.beat),
        wrong = e.notes
          .filter((n) => n.verdict === 'wrong' || n.verdict === 'not-heard')
          .map((n) =>
            n.verdict === 'wrong'
              ? `${noteName(n.midi, take.exercise.keySig)} ${take.presses ? 'played' : 'sounded'} as ${noteName(n.heardAs!, take.exercise.keySig)}`
              : `${noteName(n.midi, take.exercise.keySig)} ${take.presses ? 'missing' : 'not heard'}`,
          );
      return `bar ${at.number} beat ${at.beat}: ${e.mark}${e.offset !== undefined && e.mark !== 'good' ? ` (${e.offset > 0 ? '+' : ''}${Math.round(e.offset * 1000)} ms)` : ''}${wrong.length ? `, ${wrong.join(', ')}` : ''}`;
    });
  el('piece-details').textContent =
    `${problems.join(' · ')}${result.extraNotes.length ? ` · possible extra note${result.extraNotes.length > 1 ? 's' : ''} near ${[...new Set(result.extraNotes.map((x) => noteName(x.midi, take.exercise.keySig)))].join(', ')}` : ''}${result.trusted ? '' : ` · ${result.reason}`}${Math.abs(result.tuning) >= 8 ? ` · your piano reads about ${Math.round(result.tuning)} cents from A440; checks allowed for it` : ''}`;
  const hint =
    !isSpot && spotOffered(spotInstrument(), unit) ? pickSpot(take.exercise, result, timed(take)) : undefined;
  if (!isSpot && trusted && hint && hint !== 'choose')
    progress.weakSpots[courseKey()] = rememberWeakSpot(progress.weakSpots[courseKey()] ?? [], unit.id, hint, now);
  el('piece-spot-hint').hidden = !hint || hint === 'choose';
  if (hint && hint !== 'choose')
    el('piece-spot-hint').textContent =
      `Practise ${barsText(problemNumbers(unit, hint))}: that is where this take's confirmed problems are.`;
  if (isSpot) {
    spot!.clean = trusted && clean ? spot!.clean + 1 : 0;
    if (trusted && clean)
      progress.weakSpots[courseKey()] = rescheduleWeakSpot(
        progress.weakSpots[courseKey()] ?? [],
        unit.id,
        spot!.from,
        spot!.to,
        now,
      );
    choice = 'pass';
    paintChoices();
    if (autoRepeat && spot!.clean < 2) scheduleRepeat();
  }
  el<HTMLDetailsElement>('piece-details-disclosure').open = false;
  el('piece-result').hidden = false;
  persist();
  focusAnswer = !isSpot;
  const beats = result.events.map((e) => e.beat),
    first = Math.min(...beats, 0),
    last = Math.max(...beats, 0);
  reveal = {
    start: performance.now(),
    ms: Math.min(1200, 400 + 45 * result.events.length),
    first,
    last,
    final,
    score: result.score,
    celebrate: trusted && result.score >= CLEAN,
  };
  el('piece-result').classList.add('revealing');
  if (!trusted || !lively()) endReveal();
  else {
    // Lively: the stars fill one by one as the count rises (stepReveal); calm and reduced motion show them filled.
    el('piece-score').querySelector('.take-stars')?.classList.add('filling');
    stepReveal();
  }
};
/** The per-attack timing strip: early above the line, late below, the on-time band shaded. Unsure attacks stay neutral. */
function timingStrip(result: PieceGrade, period: number, approx: boolean): string {
  const events = result.events,
    n = events.length;
  if (!n) return '';
  const reach = keyReach(period),
    band = keyWindow(period),
    W = 520,
    H = 60,
    mid = H / 2,
    y = (o: number) => mid + Math.max(-1, Math.min(1, o / reach)) * (mid - 6);
  const x = (i: number) => (n === 1 ? W / 2 : 10 + (i * (W - 20)) / (n - 1));
  const dots = events
    .map((e, i) =>
      e.offset !== undefined
        ? `<circle data-beat="${e.beat}" cx="${x(i).toFixed(1)}" cy="${y(e.offset).toFixed(1)}" r="3.4" class="dot ${e.mark === 'good' ? 'good' : 'off'}"/>`
        : `<circle data-beat="${e.beat}" cx="${x(i).toFixed(1)}" cy="${mid}" r="3" class="dot ${e.mark === 'unsure' ? 'unsure' : 'missed'}"/>`,
    )
    .join('');
  const summary = timingSummary(events, approx);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Timing of each attack. ${escape(summary)}"><rect x="0" y="${(mid - (band / reach) * (mid - 6)).toFixed(1)}" width="${W}" height="${(2 * (band / reach) * (mid - 6)).toFixed(1)}" class="band"/><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="beat"/>${dots}</svg><div class="strip-legend"><span>early ↑ · late ↓</span><span>${escape(summary)}</span></div>`;
}
function stepReveal(): void {
  if (!reveal) return;
  const t = (performance.now() - reveal.start) / reveal.ms;
  if (t >= 1) {
    endReveal();
    return;
  }
  revealBeat = reveal.first + (reveal.last - reveal.first + 0.001) * t;
  const count = document.getElementById('piece-count'),
    shownCount = `${Math.floor(reveal.final * countUp(t))}%`;
  if (count && count.textContent !== shownCount) count.textContent = shownCount;
  const filled = revealStars(reveal.score, t);
  el('piece-score')
    .querySelectorAll('.take-stars .star.on')
    .forEach((star, i) => star.classList.toggle('later', i >= filled));
  const hidden = shown.get('strip-beat'),
    at = String(Math.floor(revealBeat * 4));
  if (hidden !== at) {
    shown.set('strip-beat', at);
    for (const c of el('piece-strip').querySelectorAll<SVGElement>('[data-beat]'))
      c.classList.toggle('later', Number(c.dataset.beat) > revealBeat);
  }
}
/** Jumps a reveal to its end state: final number, every dot, the callouts, and the small spark for a clean take. */
function endReveal(): void {
  const r = reveal;
  if (!r) return;
  reveal = undefined;
  if (choice) choiceAt = performance.now();
  shown.delete('strip-beat');
  const count = document.getElementById('piece-count');
  if (count) count.textContent = `${r.final}%`;
  for (const c of el('piece-strip').querySelectorAll('.later')) c.classList.remove('later');
  for (const star of el('piece-score').querySelectorAll('.star.later')) star.classList.remove('later');
  el('piece-result').classList.remove('revealing');
  layoutDirty = true;
  if (r.celebrate && lively()) celebrate('small');
}
/** A milestone moment after an answer, then (unless the step is now learned or reviewed) the next take. */
let after: { until: number; next: boolean } | undefined;
function endMoment(startNext: boolean): void {
  const a = after;
  if (!a) return;
  after = undefined;
  clearMoment();
  if (startNext && a.next) void start('practice');
}
audio.onCalibration = (result) => {
  el('piece-calibration-feedback').textContent = result.message;
  say('calibration', { ok: result.ok, message: result.message });
  if (result.ok) {
    progress.offset = result.offset;
    progress.latency = result.latency;
    progress.calibrated = true;
    progress.calibrationKey = audio.deviceKey;
    el<HTMLInputElement>('piece-offset').value = String(Math.round(result.offset * 1000));
    persist();
  }
};
/** A placement take's answer: placed moves the step (and its one-hand steps) and records the take as clean; otherwise nothing is recorded. */
function placeTake(u: Unit, done: NonNullable<typeof pending>, comfortable: boolean): AdvanceEvent {
  const now = Date.now(),
    t = done.place!,
    result = done.take.result!,
    r = placeUnit(u, done.before, t, result, comfortable, now, timed(done.take));
  placeAt = undefined;
  ladderSaid = r.message;
  if (r.placed) {
    done.entry.clean = true;
    progress.history.push(done.entry);
    progress.history = progress.history.slice(-200);
    recordBest(done.take, result.trusted && timed(done.take), now);
    progress.log = logDay(progress.log, now, { clean: 1 });
    progress.units[key(u.id)] = r.progress;
    for (const [id, p] of placeHands(units(), u, u.rungs[t], get)) progress.units[key(id)] = p;
    session.notes.push(`${u.title}: placed at ${done.take.bpm} BPM`);
  }
  manualBpm = undefined;
  el<HTMLInputElement>('piece-bpm').value = String(bpmNow());
  paintCourse();
  paintToday();
  persist();
  return r.event;
}
/** The answered take as the ladder sees it, for the card's consequence lines and LAST TAKE. */
const takeFacts = (done: NonNullable<typeof pending>): TakeFacts => ({
  bpm: done.take.bpm,
  place: done.place,
  result: done.take.result!,
  calibrated: timed(done.take),
});
function nextTake(comfortable: boolean): AdvanceEvent | undefined {
  const done = pending;
  if (!done?.take.result) return;
  pending = undefined;
  el('piece-result').hidden = true;
  const u = units().find((x) => x.id === done.take.unit);
  if (!u) return;
  const route = routeTake(u, done.before, { bpm: done.take.bpm, place: done.place });
  if (route === 'place') return placeTake(u, done, comfortable);
  if (route === 'free') {
    done.entry.clean = false;
    persist();
    paintToday();
    ladderSaid = `Free tempo: tempo steps count at ${rungBpm(u, done.before)} BPM, the tempo you are on.`;
    return;
  }
  const change = advanceUnit(u, done.before, done.take.result, comfortable, Date.now(), timed(done.take));
  // Clean is the ladder's own judgement: trusted, calibrated, 80% or better and comfortable.
  done.entry.clean = change.event.clean;
  if (change.event.clean) progress.log = logDay(progress.log, Date.now(), { clean: 1 });
  progress.units[key(u.id)] = change.progress;
  ladderSaid = change.message;
  if (change.event.overnight) session.notes.push(`${u.title}: stuck overnight`);
  if (change.progress.learned && !done.before.learned) session.notes.push(`${u.title}: learned`);
  else if (change.progress.certified.length > done.before.certified.length)
    session.notes.push(
      `${u.title}: certified at ${Math.round(change.progress.certified[change.progress.certified.length - 1] * 100)}%`,
    );
  manualBpm = undefined;
  el<HTMLInputElement>('piece-bpm').value = String(bpmNow());
  paintCourse();
  paintToday();
  persist();
  return change.event;
}
/**
 * A choral part's answer: the take is recorded through recordPartSung at the octave it was sung at, and the next part
 * is offered. Nothing starts a take here: the microphone still waits for an explicit Sing part tap.
 */
function answerChoralPart(comfortable: boolean): void {
  const done = pending;
  if (!done?.take.result) return;
  const voice = choralVoiceOf(done.take.unit);
  if (!voice) return;
  endReveal();
  const result = done.take.result,
    now = Date.now(),
    ordered = lowToHighParts(choirPartsNow()),
    title = partTitle(
      Math.max(
        0,
        ordered.findIndex((part) => part.voice === voice),
      ),
      voice,
    ),
    recorded = recordPartSung(progress, {
      piece: pack.id,
      voice,
      now,
      result: { trusted: result.trusted, score: result.score },
      comfortable,
      shift: choirShift(voice),
    });
  // recordPartSung returns a copy; the page's one progress object takes its units (the rest is untouched).
  progress.units = recorded.progress.units;
  done.entry.clean = recorded.first;
  pending = undefined;
  choice = undefined;
  offer = undefined;
  el('piece-result').hidden = true;
  ladderSaid = recorded.message;
  lastTake = recorded.first ? `${title}: part sung` : recorded.message;
  if (recorded.first) {
    progress.log = logDay(progress.log, now, { clean: 1 });
    session.notes.push(`${title}: part sung`);
  }
  const next = choirSuggested(),
    nextTitle = next
      ? partTitle(
          Math.max(
            0,
            ordered.findIndex((part) => part.voice === next),
          ),
          next,
        )
      : '';
  persist();
  paintCourse();
  paintToday();
  paintChoir();
  showStatus(recorded.first && next ? `${recorded.message} Next: ${nextTitle}.` : recorded.message);
  (document.activeElement as HTMLElement | null)?.blur();
  if (rendered(el('piece-start'))) el('piece-start').focus();
}
/**
 * The learner's own comfort answer, then the next take. Confirmed progress gets a moment scaled by how rare it is:
 * learned, a review passed and a clean first take on a new day are the biggest; a step up or a certification is
 * medium; a fade step is small; holding or stepping down gets none. Learned and review leave the next choice to the learner.
 */
function answer(comfortable: boolean): void {
  if (!pending || active() || after) return;
  if (isChoir() && choralVoiceOf(pending.take.unit)) {
    answerChoralPart(comfortable);
    return;
  }
  endReveal();
  const taken = pending?.take,
    place = pending?.place,
    before = current(),
    owner = units().find((x) => x.id === pending!.take.unit);
  const chip =
    owner && pending!.take.result
      ? outcome(owner, pending!.before, takeFacts(pending!), comfortable, Date.now()).chip
      : '';
  ladderSaid = '';
  notice = undefined;
  placedNow = false;
  const starsBefore = pending!.before;
  const event = nextTake(comfortable),
    message = ladderSaid;
  visit.answered(event, owner && key(owner.id), progress.units);
  // A new star is named only when the saved progress (a counted, confirmed answer) earned it.
  const news = owner && event ? starNews(owner, starsBefore, get(owner.id) ?? starsBefore) : undefined;
  if (event?.kind === 'placed') placedNow = true;
  // Every look names the new star on the Last take line, and a screen reader hears it; the lively look also shows it below.
  if (chip) lastTake = starChip(chip, news);
  if (news) el('piece-take-status').textContent = starTitle(undefined, news);
  (document.activeElement as HTMLElement | null)?.blur();
  const pct = (f: number) => `${Math.round(f * 100)}%`,
    last = current().certified[current().certified.length - 1];
  const earlier = !event
    ? undefined
    : event.kind === 'learned'
      ? {
          title: event.overnight ? 'Learned. It stuck overnight.' : 'Learned',
          ms: 3500,
          size: 'big' as const,
          next: false,
        }
      : event.kind === 'review'
        ? { title: 'It stuck: review passed', ms: 3500, size: 'big' as const, next: false }
        : event.kind === 'placed'
          ? { title: `Placed at ${taken!.bpm} BPM`, ms: 1800, size: 'medium' as const, next: false }
          : event.overnight
            ? { title: 'It stuck overnight', ms: 3500, size: 'big' as const, next: true }
            : event.kind === 'certified'
              ? {
                  title: `Certified at ${pct(last ?? unit.rungs[Math.min(before.rung, unit.rungs.length - 1)])}`,
                  ms: 2200,
                  size: 'medium' as const,
                  next: true,
                }
              : event.kind === 'climb'
                ? { title: 'Up a step', ms: 1600, size: 'medium' as const, next: true }
                : event.kind === 'fade'
                  ? { title: 'Less help next take', ms: 1200, size: 'small' as const, next: true }
                  : undefined;
  const moment = starMoment(earlier, news);
  // No reward effect in a microphone take: a mic take's count-in starts at once unless a milestone moment holds it.
  pop =
    event?.clean && lively() && (usingKeys() || moment)
      ? { kind: current().rung !== before.rung ? 'climb' : 'pip', until: performance.now() + 700 }
      : undefined;
  if (!moment) {
    if (place !== undefined) return;
    const result = taken?.result,
      pick =
        result && (!comfortable || (result.trusted && result.score < 0.65)) && spotOffered(spotInstrument(), unit)
          ? pickSpot(taken.exercise, result, timed(taken))
          : undefined;
    if (pick) {
      choice = 'offer';
      offer = { pick, bpm: taken.bpm };
      paintChoices();
      return;
    }
    void start('practice');
    return;
  }
  const placed = event!.kind === 'placed',
    sub = placed
      ? message.replace(/^Placed at [^.]*\.\s*/, '')
      : event!.overnight && event!.kind !== 'learned'
        ? `Clean on today's first take. ${message}`
        : message;
  if (!lively()) {
    if (moment.next) void start('practice');
    return;
  }
  showMoment(moment.title, sub, moment.ms, moment.size === 'big');
  celebrate(moment.size);
  after = { until: performance.now() + moment.ms, next: moment.next };
}

const problemNumbers = (u: Unit, p: { from: number; to: number; lead: boolean }) =>
  u.bars.slice(p.from + (p.lead ? 1 : 0), p.to + 1).map((i) => score.bars[i].number);
const barNumber = (u: Unit, position: number) => score.bars[u.bars[position]].number;
el('piece-fix').insertAdjacentHTML('afterend', '<p id="piece-spot-hint" class="muted spot-hint" hidden></p>');
el('piece-result').insertAdjacentHTML(
  'afterend',
  '<div id="piece-choices" class="spot-choices" hidden><p id="piece-choices-ask" class="comfort-ask"></p><div id="piece-choices-actions" class="comfort-actions"></div></div>',
);
/** The choices after a take: practise a trouble spot or carry on (offer), or what to do after a spot pass. */
function paintChoices(): void {
  const actions = el('piece-choices-actions'),
    button = (what: string, label: string, primary: boolean, keyName = '', off = false) =>
      `<button data-choice="${what}"${keyName ? ` data-key="${keyName}"` : ''}${primary ? ' class="primary"' : ''}${off ? ' data-off="1"' : ''}>${label}</button>`;
  const space = '<kbd>Space</kbd> ',
    up = '<kbd>↑</kbd> ',
    down = '<kbd>↓</kbd> ';
  if (choice === 'offer' && offer) {
    const { pick, bpm } = offer,
      slower = slowerBpm(unit, bpm);
    const text = pick === 'choose' ? '' : barsText(problemNumbers(unit, pick));
    el('piece-choices-ask').textContent =
      pick === 'choose'
        ? 'Too much of that take was unclear to pick the bars. Choose the bars to practise.'
        : 'Practise the trouble spot, or carry on.';
    const options = (at: number) =>
      unit.bars
        .map((_, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${barNumber(unit, i)}</option>`)
        .join('');
    actions.innerHTML =
      (pick === 'choose'
        ? `<label class="inline-check">From bar <select id="piece-spot-from">${options(0)}</select></label> <label class="inline-check">to bar <select id="piece-spot-to">${options(1)}</select></label> `
        : '') +
      button(
        'spot',
        `${space}${pick === 'choose' ? 'Practise these bars' : `Practise ${text}`} at ${slower} BPM`,
        true,
        'Space',
      ) +
      (usingKeys()
        ? button('wait', `${down}Wait for me${pick === 'choose' ? '' : ` on ${text}`}`, false, 'ArrowDown')
        : '') +
      (pick !== 'choose' && unit.hands.length === 2
        ? button(
            'hand',
            `${pieceCourse() ? (pick.hand === 'L' ? 'Bass and chords only' : 'Melody only') : `${pick.hand === 'L' ? 'Left' : 'Right'} hand only`}, ${text}`,
            false,
          )
        : '') +
      button('next', `${up}Next take as usual`, false, 'ArrowUp');
  } else if (choice === 'pass' && spot) {
    const slower = slowerBpm(spot.parent, spot.bpm),
      canSlow = slower < spot.bpm,
      first = barNumber(spot.parent, 0),
      last = barNumber(spot.parent, spot.parent.bars.length - 1),
      twice = spot.clean >= 2;
    el('piece-choices-ask').textContent = twice
      ? 'Two clean passes in a row. Put them back in context.'
      : spot.clean === 1
        ? 'Clean pass. One more in a row, then back to the step.'
        : 'Again until it comes out clean, or slow it down.';
    const slowBtn = button('slower', `${down}Slower (${slower} BPM)`, false, 'ArrowDown', !canSlow),
      faster = fasterBpm(spot.parent, spot.bpm, rungBpm(spot.parent, current()));
    actions.innerHTML = twice
      ? button('back', `${space}Back to ${first === last ? `bar ${first}` : `bars ${first}–${last}`}`, true, 'Space') +
        (faster > spot.bpm ? button('faster', `Step up to ${faster} BPM`, false) : '') +
        button('again', `${up}Again`, false, 'ArrowUp') +
        slowBtn
      : button('again', `${space}Again`, true, 'Space') +
        slowBtn +
        button('back', `${up}Back to the step`, false, 'ArrowUp');
  }
  shown.delete('choices:disabled');
}
function clearRepeat(): void {
  if (repeatTimer !== undefined) {
    window.clearTimeout(repeatTimer);
    repeatTimer = undefined;
  }
}
/** Loop bars with Repeat takes: a spot pass leads straight into the next, stopping when two come out clean. Keyboard · MIDI only: a timer never opens the microphone. */
function scheduleRepeat(): void {
  clearRepeat();
  const id = spot?.id;
  if (!autoRepeat || !id || !canAutoRepeat(usingKeys())) return;
  repeatTimer = window.setTimeout(() => {
    repeatTimer = undefined;
    if (autoRepeat && canAutoRepeat(usingKeys()) && spot?.id === id && !active() && choice === 'pass')
      void start('practice');
  }, 1000);
}
/** The Loop bars control: any A–B range of the step, by play-order position, with an optional repeat. */
function paintRange(running: boolean): void {
  const offered = Boolean(unit) && !isChoir() && spotOffered(spotInstrument(), unit),
    short = Boolean(unit) && !offered && !spot && unit.kind !== 'listen' && unit.bars.length < 2,
    visible = Boolean(unit) && (offered || Boolean(spot) || short);
  if (shown.get('range:hidden') !== String(!visible)) {
    shown.set('range:hidden', String(!visible));
    el('piece-loop-bars').hidden = !visible;
    el('piece-practice-tools').hidden = !visible;
  }
  if (!visible) return;
  if (short) text('piece-loop-note', `Looping needs at least two bars, so ${unit.title} plays from start to finish.`);
  el('piece-loop-note').hidden = !short;
  el('piece-loop-open').hidden = short;
  const sig = `${unit.id}|${spot?.id ?? ''}`;
  if (shown.get('range:options') !== sig) {
    shown.set('range:options', sig);
    const from = el<HTMLSelectElement>('piece-loop-from'),
      to = el<HTMLSelectElement>('piece-loop-to');
    if (spot) {
      from.value = String(spot.from);
      to.value = String(spot.to);
    } else {
      const options = unit.bars.map((_, i) => `<option value="${i}">${barNumber(unit, i)}</option>`).join('');
      from.innerHTML = to.innerHTML = options;
      from.value = '0';
      to.value = String(Math.min(1, unit.bars.length - 1));
    }
  }
  el('piece-loop-form').hidden = short || !rangeOpen;
  el('piece-loop-open').setAttribute('aria-expanded', String(rangeOpen));
  el<HTMLInputElement>('piece-loop-repeat').checked = autoRepeat;
  el('piece-loop-start').hidden = Boolean(spot);
  el('piece-loop-stop').hidden = !spot;
  const repeats = canAutoRepeat(usingKeys());
  text('piece-loop-repeat-text', repeats ? 'Repeat takes' : 'Repeat takes · Keyboard · MIDI only');
  disable('piece-loop-open', running);
  disable('piece-loop-from', running || Boolean(spot));
  disable('piece-loop-to', running || Boolean(spot));
  disable('piece-loop-start', running);
  disable('piece-loop-stop', running);
  disable('piece-loop-repeat', running || Boolean(spot) || !repeats);
}
function enterSpot(pick: { from: number; to: number; lead: boolean }, hands: Hand[], bpm: number): void {
  const id = spotId(unit.id, pick.from, pick.to, hands);
  const title = `${unit.title}: ${barsText(unit.bars.slice(pick.from, pick.to + 1).map((i) => score.bars[i].number))}`;
  const built = pieceCourse()
    ? sliceExercise(stepExercise(), pick.from, pick.to, hands, id, title)
    : spotExercise(score, unit, pick.from, pick.to, hands);
  spot = { parent: unit, from: pick.from, to: pick.to, lead: pick.lead, hands, bpm, exercise: built, id, clean: 0 };
  exercise = spot.exercise;
  manualBpm = undefined;
  choice = undefined;
  offer = undefined;
  el<HTMLInputElement>('piece-bpm').value = String(bpm);
  el<HTMLInputElement>('piece-bpm').removeAttribute('aria-invalid');
  applyInput();
}
function leaveSpot(): void {
  clearRepeat();
  spot = undefined;
  choice = undefined;
  offer = undefined;
  manualBpm = undefined;
  notice = undefined;
  if (!pending) el('piece-result').hidden = true;
  exercise = stepExercise();
  el<HTMLInputElement>('piece-bpm').value = String(bpmNow());
  el<HTMLInputElement>('piece-bpm').removeAttribute('aria-invalid');
  applyInput();
}
function choose(what: string): void {
  if (active()) return;
  clearRepeat();
  if (what === 'back') {
    if (!spot) return;
    leaveSpot();
    return;
  }
  if (what === 'next') {
    if (choice !== 'offer' || !offer) return;
    choice = undefined;
    offer = undefined;
    void start('practice');
    return;
  }
  if (what === 'again' || what === 'slower' || what === 'faster') {
    if (!spot) return;
    if (what === 'slower') {
      const slower = slowerBpm(spot.parent, spot.bpm);
      if (slower >= spot.bpm) return;
      spot.bpm = slower;
      spot.clean = 0;
      el<HTMLInputElement>('piece-bpm').value = String(slower);
    } else if (what === 'faster') {
      const faster = fasterBpm(spot.parent, spot.bpm, rungBpm(spot.parent, current()));
      if (faster <= spot.bpm) return;
      spot.bpm = faster;
      spot.clean = 0;
      el<HTMLInputElement>('piece-bpm').value = String(faster);
    }
    void start('practice');
    return;
  }
  if (choice !== 'offer' || !offer) return;
  const { pick, bpm } = offer,
    slower = slowerBpm(unit, bpm);
  const at =
    pick === 'choose'
      ? [
          Number(el<HTMLSelectElement>('piece-spot-from').value),
          Number(el<HTMLSelectElement>('piece-spot-to').value),
        ].sort((a, b) => a - b)
      : [];
  const where = pick === 'choose' ? { from: at[0], to: at[1], lead: false } : pick;
  if (what === 'spot') {
    enterSpot(where, unit.hands, slower);
    void start('practice');
  } else if (what === 'wait') {
    enterSpot(where, unit.hands, slower);
    startWait();
  } else if (what === 'hand' && pick !== 'choose') {
    enterSpot(where, [pick.hand], slower);
    void start('practice');
  }
}
for (const id of ['piece-choices', 'piece-spot-banner'])
  el(id).onclick = (event) => {
    const b = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-choice]');
    if (b && !b.disabled) choose(b.dataset.choice!);
  };
el('piece-loop-open').onclick = () => {
  rangeOpen = !rangeOpen;
  el('piece-loop-form').hidden = !rangeOpen;
  el('piece-loop-open').setAttribute('aria-expanded', String(rangeOpen));
};
el<HTMLInputElement>('piece-loop-repeat').onchange = () => {
  const box = el<HTMLInputElement>('piece-loop-repeat');
  autoRepeat = box.checked && canAutoRepeat(usingKeys());
  if (!autoRepeat) {
    box.checked = false;
    clearRepeat();
  }
};
el('piece-loop-start').onclick = () => {
  if (!unit || active()) return;
  const a = Number(el<HTMLSelectElement>('piece-loop-from').value),
    b = Number(el<HTMLSelectElement>('piece-loop-to').value),
    from = Math.min(a, b),
    to = Math.max(a, b);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to >= unit.bars.length) return;
  const bars = barsText(unit.bars.slice(from, to + 1).map((i) => score.bars[i].number));
  clearRepeat();
  enterSpot({ from, to, lead: false }, unit.hands, rungBpm(unit, current()));
  showStatus(`Loop set for ${bars}. Press Start practice when ready.`);
};
el('piece-loop-stop').onclick = () => {
  if (active()) return;
  clearRepeat();
  leaveSpot();
};
el<HTMLSelectElement>('piece-select').onchange = () => {
  progress.selected.unit = '';
  loadPack(el<HTMLSelectElement>('piece-select').value);
};
el('piece-guided').onclick = () => {
  if (active() || pending) return;
  const p = get(unit.id);
  if (!p) return;
  progress.units[key(unit.id)] = { ...p, support: 0, clean: 0, hard: 0 };
  persist();
  showStatus('Moving cues are back. Your certified tempo is kept.');
  paintCourse();
};
const pressCourse = () => {
  // The stylesheets pick the instrument's pastel accent from this attribute (`main.piece[data-instrument]`).
  document.querySelector<HTMLElement>('main.piece')!.dataset.instrument = instrument;
  const locked = isBuiltIn();
  el('inst-piano').hidden = locked;
  el('inst-voice').hidden = isFoundations();
  el('inst-guitar').hidden = isVocalFoundations();
  el('inst-accompany').hidden = locked;
  el('inst-piano').setAttribute('aria-pressed', String(instrument === 'piano'));
  el('inst-guitar').setAttribute('aria-pressed', String(pieceCourse()));
  el('inst-voice').setAttribute('aria-pressed', String(instrument === 'voice'));
  el('inst-accompany').setAttribute('aria-pressed', String(instrument === 'guitar' && !pieceCourse()));
  el('stage-inst-guitar').setAttribute('aria-pressed', String(instrument === 'guitar'));
  el('stage-inst-piano').setAttribute('aria-pressed', String(instrument === 'piano'));
  el('stage-inst-voice').setAttribute('aria-pressed', String(instrument === 'voice' && !isChoir()));
  el('stage-inst-choir').setAttribute('aria-pressed', String(isChoir()));
  paintSettings();
};
/** Leaving the Choir for another instrument: open the last ordinary piece, or Gymnopédie when none is remembered. */
function leaveChoir(target: 'piano' | 'guitar' | 'voice'): void {
  cancelVoiceCheck();
  instrument = target;
  progress.selected.instrument = target;
  progress.selected.unit = '';
  if (target === 'guitar') inputPrefs.guitar = 'piece';
  saveInput();
  loadPack(inputPrefs.piece && inputPrefs.piece !== pack.id ? inputPrefs.piece : DEFAULT_PIECE_ID);
}
const chooseCourse = (next: 'piano' | 'piece' | 'accompany' | 'voice') => {
  if (active() || isBuiltIn()) return;
  if (isChoir()) {
    leaveChoir(next === 'voice' ? 'voice' : next === 'piano' ? 'piano' : 'guitar');
    return;
  }
  const same =
    next === 'voice'
      ? instrument === 'voice'
      : next === 'piano'
        ? instrument === 'piano'
        : instrument === 'guitar' && (next === 'piece') === pieceCourse();
  if (same) return;
  cancelVoiceCheck();
  instrument = next === 'voice' ? 'voice' : next === 'piano' ? 'piano' : 'guitar';
  if (next === 'piece' || next === 'accompany') inputPrefs.guitar = next;
  saveInput();
  progress.selected.instrument = instrument;
  progress.selected.unit = '';
  pressCourse();
  selectUnit(landing());
};
el('inst-piano').onclick = () => chooseCourse('piano');
el('inst-guitar').onclick = () => chooseCourse('piece');
el('inst-voice').onclick = () => chooseCourse('voice');
el('inst-accompany').onclick = () => chooseCourse('accompany');
/**
 * The one-tap stage switcher: guitar, piano or singing on the active piece, and a smart jump from either built-in
 * course (Option A). It is locked during a take, calls `cancelVoiceCheck()` to end a listening range check, and never
 * starts a take or opens the microphone by itself.
 */
const stageSwitch = (target: 'guitar' | 'piano' | 'voice') => {
  if (active()) return;
  if (isChoir()) {
    leaveChoir(target);
    return;
  }
  const next = switchInstrumentTarget(target, pack?.id ?? '', inputPrefs.piece),
    same = next.pack === pack?.id && next.instrument === instrument && (target !== 'guitar' || pieceCourse());
  if (same) return;
  cancelVoiceCheck();
  if (target === 'guitar') inputPrefs.guitar = 'piece';
  saveInput();
  progress.selected.instrument = next.instrument;
  progress.selected.unit = '';
  // A built-in course locks its own instrument, so leaving it reloads the piece the target asks for.
  if (next.pack !== pack?.id) {
    loadPack(next.pack);
    return;
  }
  instrument = next.instrument;
  pressCourse();
  selectUnit(landing());
};
el('stage-inst-guitar').onclick = () => stageSwitch('guitar');
el('stage-inst-piano').onclick = () => stageSwitch('piano');
el('stage-inst-voice').onclick = () => stageSwitch('voice');
/**
 * The Choir tab: the one visible way in. It opens the first choral piece that still has a part to sing (the first piece
 * once every part is sung) and only loads it; it never starts a take or opens the microphone.
 */
const openChoir = () => {
  if (active() || isChoir()) return;
  const entries = choirEntries(packs()),
    open = entries.find((entry) => choralParts(entry.score).some((part) => !partSung(progress, entry.id, part.voice))),
    target = open ?? entries[0];
  if (!target) return;
  cancelVoiceCheck();
  progress.selected.unit = '';
  loadPack(target.id);
};
el('stage-inst-choir').onclick = openChoir;
/**
 * The syllable pills write one word under every vocal note. The learner's pick is remembered for this course, and a
 * take in progress keeps its labels; picking a mode never starts a take or touches the microphone.
 */
const chooseSyllable = (mode: SyllableMode) => {
  if (active() || instrument !== 'voice') return;
  if (mode === 'lyrics' && !exercise?.events.some((event) => event.lyric)) return;
  syllableMode = mode;
  inputPrefs.syllable = mode;
  inputPrefs.syllableCourse = pack?.id ?? '';
  saveInput();
  paintVoiceLaneBar();
};
for (const mode of SYLLABLE_MODES) el(`syl-${mode}`).onclick = () => chooseSyllable(mode);
el('piece-start').onclick = () => {
  void start('practice');
};
el('piece-place').onclick = () => {
  if (placeable() && !active()) void start('practice', placeTarget());
};
el('piece-pips').onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-rung]');
  if (b && !active() && placeable()) placeAt = Number(b.dataset.rung);
};
for (const keys of [false, true])
  el(keys ? 'input-keys' : 'input-mic').onclick = () => {
    if (active() || inputPrefs.keys === keys) return;
    inputPrefs.keys = keys;
    saveInput();
    if (spot) leaveSpot();
    choice = undefined;
    offer = undefined;
    if (!pending) el('piece-result').hidden = true;
    applyInput();
    audio.error = '';
    if (keys) say('keys-on');
    else notice = undefined;
  };
el<HTMLInputElement>('piece-midi-sound').checked = inputPrefs.midiSound;
function paintEffects(): void {
  const select = el<HTMLSelectElement>('piece-effects');
  select.value = lively() ? 'lively' : 'calm';
  select.disabled = reduced.matches;
  el('piece-effects-help').textContent = reduced.matches
    ? 'Calm, because this device asks for reduced motion.'
    : 'Lively adds a short flash and sparks for on-time keys. Calm changes colours only.';
}
el<HTMLSelectElement>('piece-effects').onchange = () => {
  inputPrefs.calm = el<HTMLSelectElement>('piece-effects').value === 'calm';
  saveInput();
  paintEffects();
};
reduced.addEventListener?.('change', paintEffects);
paintEffects();
// Start the audio clock and voice on the first gesture, so the first note and the first take do not wait for them.
const warm = () => {
  window.removeEventListener('pointerdown', warm, true);
  window.removeEventListener('keydown', warm, true);
  void audio.prepare().catch(() => {});
};
window.addEventListener('pointerdown', warm, true);
window.addEventListener('keydown', warm, true);
el<HTMLSelectElement>('piece-piano').value = inputPrefs.piano;
el<HTMLSelectElement>('piece-piano').onchange = () => {
  inputPrefs.piano = el<HTMLSelectElement>('piece-piano').value === 'simple' ? 'simple' : 'grand';
  audio.piano = inputPrefs.piano;
  saveInput();
};
el<HTMLSelectElement>('piece-leniency').value = inputPrefs.leniency;
el<HTMLSelectElement>('piece-leniency').onchange = () => {
  const v = el<HTMLSelectElement>('piece-leniency').value;
  if (!(v in LENIENCY) || active()) {
    el<HTMLSelectElement>('piece-leniency').value = inputPrefs.leniency;
    return;
  }
  inputPrefs.leniency = v as Leniency;
  audio.leniency = inputPrefs.leniency;
  setLeniency(inputPrefs.leniency);
  saveInput();
};
el<HTMLInputElement>('piece-midi-sound').onchange = () => {
  inputPrefs.midiSound = el<HTMLInputElement>('piece-midi-sound').checked;
  saveInput();
};
el('piece-demo').onclick = () => {
  void start('demo');
};
el('piece-create').onclick = () => {
  void start('creative');
};
/**
 * The Choir's controls. Picking a part only loads its take; picking an octave only reloads it at that shift. The
 * microphone is never touched here, and Hear stack is a demonstration.
 */
el('choir-hear').onclick = () => hearStack();
el('choir-parts').onclick = (event) => {
  if (active() || !isChoir()) return;
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-part]'),
    voice = button?.dataset.part,
    chosen = voice ? units().find((u) => u.id === choralUnitId(voice)) : undefined;
  if (chosen) selectUnit(chosen.id);
};
el<HTMLSelectElement>('choir-shift').onchange = () => {
  if (active() || !isChoir()) return;
  const voice = choirSelected(),
    value = Number(el<HTMLSelectElement>('choir-shift').value);
  if (!voice || (value !== -12 && value !== 0 && value !== 12)) {
    paintChoir();
    return;
  }
  saveChoralShift(pack.id, voice, value);
  if (unit.kind === 'listen') {
    paintChoir();
    return;
  }
  selectUnit(unit.id);
};
/**
 * The Choir song menu. Switching only loads the chosen pack: it never starts a take or opens the microphone, and it
 * is disabled while a take runs.
 */
el<HTMLSelectElement>('choir-song').onchange = () => {
  if (active() || !isChoir()) return;
  const nextId = el<HTMLSelectElement>('choir-song').value;
  if (!nextId || nextId === pack?.id) return;
  cancelVoiceCheck();
  progress.selected.unit = '';
  loadPack(nextId);
};
for (const id of ['course-list', 'map-body'])
  el(id).addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-choir]');
    if (!button || active()) return;
    closeOverlays();
    progress.selected.unit = '';
    loadPack(button.dataset.choir!);
  });
// Open-string reference tones: the guitar voice only, so the microphone never opens and nothing is graded.
const pitchClass = (midi: number) => noteName(midi).replace(/\d+$/, '');
el('string-tones').innerHTML = [...openStrings]
  .reverse()
  .map(
    (midi, i) =>
      `<button type="button" data-tone="${midi}" aria-label="String ${6 - i}, open ${pitchClass(midi)}">${6 - i} · ${pitchClass(midi)}</button>`,
  )
  .join('');
el('string-tones').onclick = (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tone]');
  if (!button || active()) return;
  const midi = Number(button.dataset.tone);
  void audio.reference(midi).catch((e) => (audio.error = String(e)));
  showStatus(`Reference ${pitchClass(midi)} · string ${openStrings.indexOf(midi) + 1}. Match the open string by ear.`);
};
el<HTMLInputElement>('piece-first-demo').checked = inputPrefs.firstDemo;
el<HTMLInputElement>('piece-first-demo').onchange = () => {
  inputPrefs.firstDemo = el<HTMLInputElement>('piece-first-demo').checked;
  saveInput();
};
el('piece-listen').onclick = () => {
  if (isBuiltIn() || isChoir()) return;
  const piece = pieceCourse(),
    listen = (piece ? pUnits : curriculum.units).find((u) => u.kind === 'listen')!;
  const ex = piece ? pieceExercise(score, pieceArr, listen) : exerciseFor(score, listen);
  listenId = progressId(`${pack.id}${piece ? '#guitar-piece' : ''}`, listen.id);
  audio.stop();
  closeOverlays();
  void audio.start(ex, listen.id, goal(), 'demo').then(() => {
    listenPlan = audio.plan;
  });
};
for (const id of ['piece-next', 'piece-next-stage'])
  el(id).onclick = () => {
    if (active()) return;
    const next = nextRow();
    if (next) {
      closeOverlays();
      selectUnit(next.unit.id);
    }
  };
el('map-body').onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLElement>('[data-unit]');
  if (b && !active()) {
    closeOverlays();
    selectUnit(b.dataset.unit!);
  }
};
el<HTMLSelectElement>('piece-daily-goal').onchange = () => {
  const v = Number(el<HTMLSelectElement>('piece-daily-goal').value);
  if (Number.isFinite(v) && v > 0) {
    progress.dailyGoal = v;
    persist();
    paintRhythm();
  }
};
el('piece-wait').onclick = startWait;
/** Stop everything (Stop, Esc). A take stopped before its end says it was not recorded; a stopped calibration drops its instructions. */
function stopAll(): void {
  stopEverything('stopped');
}
/** A take (or its analysis) stopped says so; a Wait for me run says it stopped; anything else drops a NOTICE it made obsolete. */
function stopEverything(said: 'stopped' | 'hidden'): void {
  clearRepeat();
  const take = audio.plan?.kind === 'practice' || (audio.busy && Boolean(audio.analysis)),
    waiting = Boolean(wait);
  stopWait();
  audio.stop();
  cancelVoiceCheck(false);
  player.pause();
  if (take) say(said);
  else if (waiting) say('wait-stopped');
  else dropStale();
}
el('piece-stop').onclick = stopAll;
player.onplay = () => {
  audio.stop();
  closeOverlays();
};
el('piece-comfortable').onclick = () => answer(true);
el('piece-struggling').onclick = () => answer(false);
const hear = (take?: PieceTake) => {
  if (!take || active()) return;
  closeOverlays();
  showTake(take);
  if (take.presses) {
    player.pause();
    void audio.replayKeys(take);
  } else
    player.play().catch((e) => {
      if ((e as Error)?.name !== 'AbortError') audio.error = String(e);
    });
};
el('piece-latest').onclick = () => hear(audio.take);
el('piece-previous').onclick = () => hear(audio.previous);
el('piece-loop').onclick = () => {
  if (!audio.take) return;
  closeOverlays();
  player.pause();
  say('loop');
  void audio.playTake(audio.take, true);
};
el('piece-card-hear').onclick = () => hear(audio.take);
el('piece-card-demo').onclick = () => {
  void start('demo');
};
el('piece-card-wait').onclick = startWait;
el('course-list').onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLElement>('[data-unit]');
  if (b && !active()) {
    closeOverlays();
    selectUnit(b.dataset.unit!);
  }
};
// The Journey map (journey.ts/journey-view.ts) is loaded the first time the Course panel opens, so its layout code is
// not parsed on boot. The List view is painted above without it, and the map draws the latest state once it arrives.
type JourneyMount = { paint: (state: () => JourneyState) => void };
let journeyMount: JourneyMount | undefined,
  journeyLatest: (() => JourneyState) | undefined,
  journeyLoading: Promise<void> | undefined;
const journey: JourneyMount = {
  paint: (state) => {
    journeyLatest = state;
    journeyMount?.paint(state);
  },
};
function loadJourney(): Promise<void> {
  journeyLoading ??= import('./journey-view')
    .then(({ mountJourney }) => {
      journeyMount = mountJourney();
      if (journeyLatest) journeyMount.paint(journeyLatest);
    })
    .catch(() => {
      // Leaving the map empty is honest; a later open tries again.
      journeyLoading = undefined;
    });
  return journeyLoading;
}
const coursePanel = el<HTMLDetailsElement>('piece-course');
coursePanel.addEventListener('toggle', () => {
  if (coursePanel.open) void loadJourney();
});
el('today-list').onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLElement>('[data-unit]');
  if (b && !active()) {
    closeOverlays();
    selectUnit(b.dataset.unit!);
    const [from, to] = (b.dataset.weak ?? '').split('-').map(Number);
    if (Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= from && to < unit.bars.length) {
      const bars = barsText(unit.bars.slice(from, to + 1).map((i) => score.bars[i].number));
      enterSpot({ from, to, lead: false }, unit.hands, rungBpm(unit, current()));
      showStatus(`Weak spot loaded (${bars}). Press Start practice when ready.`);
    }
  }
};
function clearBpmError(): void {
  el('piece-bpm-error').textContent = el('piece-bpm-live').textContent = '';
}
el<HTMLInputElement>('piece-bpm').oninput = () => {
  const input = el<HTMLInputElement>('piece-bpm'),
    value = input.valueAsNumber;
  if (active()) {
    input.value = String(bpmNow());
    return;
  }
  if (!Number.isFinite(value) || value < 20 || value > 240) {
    input.setAttribute('aria-invalid', 'true');
    el('piece-bpm-error').textContent = el('piece-bpm-live').textContent = 'Enter a tempo from 20 to 240';
    return;
  }
  input.removeAttribute('aria-invalid');
  clearBpmError();
  if (noticeFrom === 'bpm-invalid') notice = undefined;
  if (spot) {
    spot.bpm = Math.round(value);
    return;
  }
  manualBpm = Math.round(value) === rungBpm(unit, current()) ? undefined : Math.round(value);
};
/** Back from a free tempo to the step's own, exactly as typing the step's tempo does. */
const freeBack = () => {
  if (active() || spot) return;
  manualBpm = undefined;
  const input = el<HTMLInputElement>('piece-bpm');
  input.value = String(bpmNow());
  input.removeAttribute('aria-invalid');
  clearBpmError();
};
/** Keeps keyboard focus on the page when the button that had it disappears: it moves to the free-tempo pencil. */
const toBpm = (button: string, act: () => void) => {
  const had = document.activeElement === el(button);
  act();
  if (had) el('piece-free-open').focus();
};
el('piece-free-back').onclick = () => {
  freeBack();
  closeFree(true);
};
el('piece-next-action').onclick = () => {
  const action = nextAction;
  if (active() || !action) return;
  toBpm('piece-next-action', () => {
    if (action.kind === 'calibrate') el('piece-calibrate').click();
    else if (action.kind === 'free-back') freeBack();
    else if (unit.sameAs) selectUnit(unit.sameAs);
  });
};
el('piece-notice-action').onclick = () => {
  const action = noticeAction;
  if (active() || !action) return;
  if (action.kind === 'calibrate') el('piece-calibrate').click();
  else if (instrument === 'piano') {
    audio.error = '';
    el('input-keys').click();
  }
};
/**
 * The menu: one modal dialog whose sections all start closed; the chip that opened it opens its own section. It cannot
 * open while anything plays, and closing it returns focus to the button that opened it.
 */
let opener: HTMLElement | undefined;
/** The three header buttons that open the menu all advertise the same dialog; only the one that opened it says so. */
const drawerOpeners = ['piece-menu', 'piece-today-chip', 'piece-status-chip'] as const;
function setDrawerExpanded(open: boolean, from?: HTMLElement): void {
  for (const id of drawerOpeners) el(id).setAttribute('aria-expanded', String(open && el(id) === from));
}
/** Opens a section and every disclosure above it, so a nested panel is never opened out of sight. */
function openSection(id: string): void {
  const target = el(id);
  for (let node: HTMLElement | null = target; node && node !== drawer; node = node.parentElement)
    if (node instanceof HTMLDetailsElement) node.open = true;
  target.querySelector('summary')?.focus();
}
function openDrawer(section: string | undefined, from: HTMLElement): void {
  if (active() || drawer.open) return;
  closeFree(false);
  endReveal();
  endMoment(false);
  el<HTMLDetailsElement>('piece-about-step').open = false;
  for (const d of drawer.querySelectorAll('details')) d.open = false;
  opener = from;
  keyInput.releaseAll();
  drawer.showModal();
  setDrawerExpanded(true, from);
  if (section) openSection(section);
}
/** True while the element takes up room on the page (not display:none, itself or through a parent). */
const rendered = (e: Element) => e.getClientRects().length > 0;
/** Focus on the stage: the default answer while one is owed, else Start or Stop. */
function focusStage(): void {
  const target =
    pending && !el('piece-result').hidden
      ? el(defaultComfort() ? 'piece-comfortable' : 'piece-struggling')
      : el(el('piece-start').hidden ? 'piece-stop' : 'piece-start');
  if (rendered(target)) target.focus();
}
drawer.addEventListener('close', () => {
  const back = opener;
  opener = undefined;
  setDrawerExpanded(false);
  if (back && rendered(back)) back.focus();
  else focusStage();
});
let downOnBackdrop = false;
drawer.addEventListener('pointerdown', (event) => {
  downOnBackdrop = event.target === drawer;
});
drawer.addEventListener('click', (event) => {
  if (event.target === drawer && downOnBackdrop) drawer.close();
  downOnBackdrop = false;
});
el('piece-drawer-close').onclick = () => drawer.close();
for (const [id, section] of [
  ['piece-menu', undefined],
  ['piece-today-chip', 'piece-today'],
  ['piece-status-chip', 'piece-settings'],
  ['piece-card-review', 'piece-last'],
] as const)
  el(id).onclick = () => openDrawer(section, el(id));
/** The free-tempo box under the pencil: the BPM input with a stepper, and the way back to the step's own tempo. */
let taps = new TapTempo();
function openFree(focus = true): void {
  if (active() || !freePop.hidden) return;
  taps = new TapTempo();
  freePop.hidden = false;
  el('piece-free-open').setAttribute('aria-expanded', 'true');
  keyInput.releaseAll();
  const input = el<HTMLInputElement>('piece-bpm');
  el('piece-tap-help').textContent = 'Tap the tempo four times, or press T while stopped.';
  if (focus) {
    input.focus();
    input.select();
  }
}
/**
 * Tap tempo: four or more steady taps set the free tempo exactly as typing it does. It never starts a take, and the
 * first tap opens the free-tempo box (without moving keyboard focus into its number field).
 */
function tapTempo(): void {
  if (active()) return;
  if (freePop.hidden) openFree(false);
  const bpm = taps.tap(performance.now() / 1000);
  if (bpm === null) {
    el('piece-tap-help').textContent = `Keep tapping: ${taps.taps.length} of 4.`;
    return;
  }
  const input = el<HTMLInputElement>('piece-bpm');
  input.value = String(Math.round(bpm));
  input.dispatchEvent(new Event('input'));
  el('piece-tap-help').textContent = `About ${Math.round(bpm)} BPM. Tap again to settle it.`;
}
function closeFree(focus: boolean): void {
  if (freePop.hidden) return;
  freePop.hidden = true;
  el('piece-free-open').setAttribute('aria-expanded', 'false');
  const input = el<HTMLInputElement>('piece-bpm');
  if (input.getAttribute('aria-invalid') === 'true') {
    input.value = String(bpmNow());
    input.removeAttribute('aria-invalid');
    clearBpmError();
  }
  if (focus) el('piece-free-open').focus();
}
function closeOverlays(): void {
  if (drawer.open) drawer.close();
  closeFree(false);
  el<HTMLDetailsElement>('piece-about-step').open = false;
}
el('piece-free-open').onclick = () => {
  if (freePop.hidden) openFree();
  else closeFree(true);
};
el('piece-free-done').onclick = () => closeFree(true);
el('piece-tap').onclick = tapTempo;
freePop.addEventListener('focusout', (event) => {
  const to = event.relatedTarget as Node | null;
  if (to && !freePop.contains(to) && to !== el('piece-free-open')) closeFree(false);
});
const nudge = (by: number) => {
  const input = el<HTMLInputElement>('piece-bpm'),
    from = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : bpmNow();
  input.value = String(Math.max(20, Math.min(240, from + by)));
  input.dispatchEvent(new Event('input'));
};
el('piece-bpm-down').onclick = () => nudge(-1);
el('piece-bpm-up').onclick = () => nudge(1);
/**
 * A phone keeps only the menu and the piece in its top bar: the tool links (and the account button that account code adds to
 * them) move to the top of the menu, and the phase chip moves into the top bar, shown only while something plays.
 */
function placeChrome(): void {
  const main = document.querySelector<HTMLElement>('main.piece')!,
    nav = main.querySelector('.app-nav'),
    phase = el('piece-phase');
  if (phone.matches) {
    if (nav) el('piece-drawer-tools').append(nav);
    main.querySelector('.topbar .brand')!.after(phase);
    phase.after(el('piece-meter'));
  } else {
    if (nav) {
      main.prepend(nav);
      const card = drawer.querySelector('.welcome-card');
      if (card) nav.after(card);
    }
    main.querySelector('.practice-state')!.prepend(phase);
    phase.after(el('piece-meter'));
  }
}
placeChrome();
phone.addEventListener?.('change', () => {
  placeChrome();
  layoutDirty = true;
});
/**
 * The lane's height (stage.ts laneHeight), measured when nothing plays so the lane never changes size during a take.
 * Phones: the room above the sticky block (measured while no result card is open). Desktop: the room above Start, or
 * above the answer buttons while a card is open.
 */
let layoutDirty = true,
  layoutNow = false,
  dockHeight = 0,
  laneSet = 0;
function layoutLane(): void {
  const wrap = el('piece-lane').parentElement!,
    box = wrap.getBoundingClientRect(),
    card = !el('piece-result').hidden,
    small = phone.matches;
  let below: number;
  if (small) {
    if (!card || !dockHeight) dockHeight = document.querySelector('main.piece .dock')!.getBoundingClientRect().height;
    below = dockHeight;
  } else {
    const answers = el('piece-comfortable').parentElement!,
      choices = el('piece-choices');
    const target =
      choice !== undefined && !choices.hidden
        ? choices
        : card && !answers.hidden
          ? answers
          : el(active() ? 'piece-stop' : 'piece-start');
    below = Math.max(0, target.getBoundingClientRect().bottom - box.bottom);
  }
  const h = laneHeight({
    phone: small,
    vh: innerHeight,
    laneTop: box.top + scrollY,
    below,
    card: (card || (!small && choice !== undefined)) && (!small || !reveal),
    notice: !el('piece-notice').hidden,
    running: small && active(),
    // The Choir stacks its parts and controls under the lane, so on a desktop the lane may go shorter to keep Sing part in view.
    floor: isChoir() ? 220 : undefined,
  });
  if (h !== laneSet) {
    laneSet = h;
    wrap.style.height = `${h}px`;
    setLaneHeight(h);
  }
}
if (typeof ResizeObserver !== 'undefined') {
  const watch = new ResizeObserver(() => {
    layoutDirty = true;
  });
  watch.observe(document.querySelector('main.piece')!);
  watch.observe(document.querySelector('main.piece .dock')!);
}
window.addEventListener('resize', () => {
  layoutDirty = true;
});
el<HTMLInputElement>('piece-goal').onchange = () => {
  const value = Math.round(el<HTMLInputElement>('piece-goal').valueAsNumber);
  if (!Number.isFinite(value) || value < 30 || value > 200 || active()) {
    el<HTMLInputElement>('piece-goal').value = String(goal());
    return;
  }
  if (isBuiltIn()) {
    // A built-in course keeps each lesson's own goal tempo; this field only shows the course's top tempo.
    el<HTMLInputElement>('piece-goal').value = String(goal());
    return;
  }
  if (isChoir()) {
    // The Choir has one tempo per piece, not a ladder; keep the parts and move the written speed.
    progress.goals[pack.id] = value;
    sUnits = choralUnits(score, value);
    curriculum = { ...curriculum, units: sUnits, goalBpm: value };
    selectUnit(unit.id);
    return;
  }
  progress.goals[pack.id] = value;
  curriculum = buildCurriculum(score, value);
  gUnits = guitarUnits(score, arrangement, value);
  pUnits = guitarPieceUnits(score, pieceArr, value);
  sUnits = singingUnits(score, value);
  selectUnit(unit.id);
};
el<HTMLSelectElement>('voice-range').onchange = () => {
  if (active()) {
    paintVoiceDetails();
    return;
  }
  const picked = el<HTMLSelectElement>('voice-range').value as VoicePreset,
    preset = VOICE_PRESET_IDS.includes(picked) ? picked : 'baritone',
    fixed = VOICE_PRESETS[preset],
    current = voiceSettings();
  progress.voice = {
    preset,
    lowMidi: fixed ? fixed.lowMidi : current.lowMidi,
    highMidi: fixed ? fixed.highMidi : current.highMidi,
    toleranceCents: current.toleranceCents,
  };
  persist();
  if (instrument === 'voice') selectUnit(unit.id);
  else paintVoiceDetails();
};
el<HTMLSelectElement>('voice-tolerance').onchange = () => {
  const cents = Number(el<HTMLSelectElement>('voice-tolerance').value);
  if (!Object.values(VOICE_TOLERANCES).some((allowed) => allowed === cents)) {
    paintVoiceDetails();
    return;
  }
  // Singing only: the piano and guitar timing windows are not touched.
  progress.voice = { ...voiceSettings(), toleranceCents: cents };
  audio.voiceToleranceCents = cents;
  persist();
  paintVoiceDetails();
};
el<HTMLInputElement>('voice-ref-tone').onchange = () => {
  inputPrefs.refTone = el<HTMLInputElement>('voice-ref-tone').checked;
  audio.referenceTone = inputPrefs.refTone;
  saveInput();
};
el('voice-range-check').onclick = () => {
  if (active()) return;
  voiceRangeSaid = '';
  voiceCheck = {
    step: 'low',
    listening: false,
    samples: [],
    started: 0,
    message: 'Press Start to sing your lowest comfortable note.',
  };
  updateVoiceCheck();
};
el('voice-check-start').onclick = () => startVoiceCheck();
el('voice-check-stop').onclick = () => {
  const check = voiceCheck;
  if (!check) return;
  audio.stop();
  check.listening = false;
  check.samples = [];
  check.message = 'Stopped. Press Start when you are ready.';
  updateVoiceCheck();
};
el('voice-check-cancel').onclick = () => cancelVoiceCheck();
el<HTMLSelectElement>('piece-output').onchange = () => {
  audio.stop();
  audio.mode = el<HTMLSelectElement>('piece-output').value === 'speakers' ? 'speakers' : 'headphones';
  progress.calibrated = false;
  persist();
  if (!usingKeys()) say('output-changed');
};
el<HTMLInputElement>('piece-volume').oninput = () => {
  const v = el<HTMLInputElement>('piece-volume').valueAsNumber;
  audio.setVolume(v);
  player.volume = v;
  el('piece-volume-value').textContent = `${Math.round(v * 100)}%`;
};
player.volume = 0.5;
el<HTMLInputElement>('piece-click').onchange = () => {
  audio.click = el<HTMLInputElement>('piece-click').checked;
};
el<HTMLInputElement>('piece-check-pitch').checked = progress.checkPitch;
el<HTMLInputElement>('piece-check-pitch').onchange = () => {
  progress.checkPitch = audio.checkPitch = el<HTMLInputElement>('piece-check-pitch').checked;
  persist();
};
el<HTMLInputElement>('piece-offset').value = String(Math.round(progress.offset * 1000));
el('piece-use-offset').onclick = () => {
  if (active()) return;
  const v = el<HTMLInputElement>('piece-offset').valueAsNumber;
  if (!Number.isFinite(v) || v < -300 || v > 500) {
    el('piece-calibration-feedback').textContent = 'Enter an offset between -300 and 500 ms.';
    return;
  }
  progress.offset = v / 1000;
  progress.latency = undefined;
  progress.calibrated = true;
  progress.calibrationKey = audio.deviceKey;
  persist();
  el('piece-calibration-feedback').textContent = `Using your manual ${v} ms offset.`;
};
el('piece-calibrate').onclick = () => {
  if (active()) return;
  const dropped = Boolean(pending);
  closeOverlays();
  player.pause();
  endReveal();
  endMoment(false);
  pending = undefined;
  if (dropped) el('piece-result').hidden = true;
  progress.calibrated = false;
  persist();
  say('calibrating', { dropped });
  void audio.start(exercise, 'calibration', 60, 'calibration');
};
// Add your own piece (add-panel.ts): it stores his pieces itself and asks the page only to open, relabel or close one.
// The panel is fetched the first time it is opened, so its instructions, checker and account-free code are not parsed on
// boot. Its markup is inserted before the panel opens, so it is never shown half-built.
const addPanel = el<HTMLDetailsElement>('piece-add'),
  addPanelSummary = addPanel.querySelector('summary')!;
let addPanelMounted = false,
  addPanelLoading: Promise<void> | undefined;
function loadAddPanel(): Promise<void> {
  addPanelLoading ??= import('./add-panel')
    .then(({ addPanelMarkup, mountAddPanel }) => {
      if (addPanelMounted) return;
      const body = el('piece-add-body');
      body.innerHTML = addPanelMarkup(false);
      body.removeAttribute('aria-busy');
      mountAddPanel({
        open: (id) => {
          progress.selected.unit = '';
          loadPack(id);
        },
        current: () => pack,
        relabel: (id) => {
          const fresh = packs().find((p) => p.id === id);
          if (fresh && pack.id === id) {
            pack = fresh;
            const verified = pieceMeta(fresh.text).verified;
            if (verified) score.meta.verified = verified;
            paintVerified();
          }
          paintPicker();
        },
        removed: (id) => {
          clearPieceProgress(progress, id);
          visit.forget(id);
          persist();
          if (pack.id === id) loadPack(packs()[0].id);
          else paintPicker();
        },
      });
      addPanelMounted = true;
    })
    .catch(() => {
      // A failed fetch leaves the placeholder; a later open tries again.
      addPanelLoading = undefined;
      const body = el('piece-add-body');
      body.removeAttribute('aria-busy');
      body.textContent = 'This panel could not be loaded. Close and open it again to try once more.';
    });
  return addPanelLoading;
}
addPanelSummary.addEventListener('click', (event) => {
  if (addPanel.open || addPanelMounted) return;
  event.preventDefault();
  el('piece-add-body').setAttribute('aria-busy', 'true');
  void loadAddPanel().then(() => {
    addPanel.open = true;
  });
});
addPanel.addEventListener('toggle', () => {
  if (addPanel.open) void loadAddPanel();
});
/**
 * A course's title as the piece picker shows it. A built-in course is not a piece pack, so `titleIn` cannot find it; it
 * is named here instead of showing its raw id.
 */
function courseTitle(id: string): string | undefined {
  return id === FOUNDATIONS_ID
    ? FOUNDATIONS_TITLE
    : id === VOCAL_FOUNDATIONS_ID
      ? VOCAL_FOUNDATIONS_TITLE
      : titleIn(packs(), id);
}
el('piece-finish').onclick = () => {
  audio.stop();
  player.pause();
  // After a counted take in this visit, the summary card (summary.ts); otherwise the one sentence, as before.
  const piece = pieceCourses(pack.id, courseTag(), curriculum.units, pUnits, gUnits),
    plan = (time: number) => suggestToday(planCourse(), get, time, progress.weakSpots[courseKey()] ?? []),
    title = (id: string) => courseTitle(id),
    shown = finishView({ progress, visit, piece, title, notes: session.notes, plan, now: Date.now() });
  el('piece-session').hidden = false;
  if ('html' in shown) el('piece-session').innerHTML = shown.html;
  else el('piece-session').textContent = shown.text;
};
let resetArmed = false;
el('piece-reset').onclick = () => {
  if (!resetArmed) {
    resetArmed = true;
    el('piece-reset').textContent = 'Click again to clear this piece’s progress';
    return;
  }
  resetArmed = false;
  el('piece-reset').textContent = 'Reset progress for this piece';
  clearPieceProgress(progress, pack.id);
  visit.forget(pack.id);
  persist();
  selectUnit(unit.id);
  say('reset');
};
/**
 * Offline backup: one JSON file out, validated before anything is written on the way in. An import reloads the page,
 * because this page's in-memory progress would otherwise save over what was just restored.
 */
let pendingBackup: Backup | undefined;
const backupStatus = el('piece-backup-status'),
  backupPreview = el('piece-backup-preview'),
  backupNudge = el('piece-backup-nudge');
const backupSay = (text: string) => (backupStatus.textContent = text);
const backupImportFile = el<HTMLInputElement>('piece-import-file');
/** The reminder is a quiet strip in the menu, and it never sits in front of a take. */
function hideBackupNudge(): void {
  backupNudge.hidden = true;
}
const exportBackup = () => {
  const { backup, skipped } = createBackup();
  if (!Object.keys(backup.data).length) {
    backupSay('There is no saved progress to export yet.');
    return;
  }
  const url = URL.createObjectURL(new Blob([backupText(backup)], { type: 'application/json' })),
    link = document.createElement('a');
  link.href = url;
  link.download = backupFilename(new Date(backup.exportedAt));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  backupSay(
    `${summaryText(summaryOf(backup))} Saved as ${link.download}.${
      skipped.length ? ' One saved part could not be read and was left out.' : ''
    }`,
  );
  // A backup file exists now, so the weekly reminder starts again.
  inputPrefs.lastBackupExportAt = Date.now();
  saveInput();
  hideBackupNudge();
};
el('piece-export').onclick = exportBackup;
el('piece-nudge-export').onclick = exportBackup;
el('piece-nudge-later').onclick = () => {
  inputPrefs.lastBackupNudgeAt = Date.now();
  saveInput();
  hideBackupNudge();
};
/** Any saved work worth a backup copy: a pieces step or take, a guitar or vocal lesson, or an added piece. */
const hasSavedProgress = (): boolean => {
  if (progress.history.length || Object.keys(progress.units).length || progress.log.length) return true;
  if (readMine().length) return true;
  try {
    const guitar = JSON.parse(localStorage.getItem('guitar.trainer.v1') ?? '{}');
    return Object.keys(guitar.skills ?? {}).length > 0 || (Array.isArray(guitar.history) && guitar.history.length > 0);
  } catch {
    return false;
  }
};
/** One calm look on boot: at most one reminder a week, in the app only, never while something is playing. */
const maybeNudgeBackup = () => {
  backupNudge.hidden =
    active() ||
    !shouldNudgeBackup({
      now: Date.now(),
      hasProgress: hasSavedProgress(),
      lastExportAt: inputPrefs.lastBackupExportAt,
      lastDismissAt: inputPrefs.lastBackupNudgeAt,
    });
};
el('piece-import').onclick = () => backupImportFile.click();
backupImportFile.onchange = async () => {
  const file = backupImportFile.files?.[0];
  backupImportFile.value = '';
  pendingBackup = undefined;
  backupPreview.hidden = true;
  if (!file) return;
  let text = '';
  try {
    text = await file.text();
  } catch {
    backupSay('That file could not be read, so nothing was imported.');
    return;
  }
  const read = readBackup(text);
  if (!read.ok) {
    backupSay(read.reason);
    return;
  }
  pendingBackup = read.backup;
  el('piece-backup-summary').textContent = summaryText(read.summary);
  backupPreview.hidden = false;
  backupSay('Choose Merge or Replace. Nothing has been changed yet.');
};
const restoreFromBackup = (mode: RestoreMode) => {
  if (!pendingBackup) return;
  const result = restoreBackup(pendingBackup, mode);
  if (!result.ok) {
    backupSay(result.reason);
    return;
  }
  pendingBackup = undefined;
  backupPreview.hidden = true;
  backupSay('Backup imported. Reloading to use it…');
  restoring = true;
  setTimeout(() => location.reload(), 600);
};
el('piece-backup-merge').onclick = () => restoreFromBackup('merge');
el('piece-backup-replace').onclick = () => restoreFromBackup('replace');
el('piece-backup-cancel').onclick = () => {
  pendingBackup = undefined;
  backupPreview.hidden = true;
  backupSay('Nothing was changed.');
};
navigator.mediaDevices?.addEventListener('devicechange', () => {
  progress.calibrated = false;
  persist();
  el('piece-calibration-feedback').textContent = 'Audio devices changed. Recalibrate timing.';
  if (!usingKeys()) say('devices-changed');
});
/**
 * Before anything else sees a key: a reveal or a milestone moment is skipped by any key or click (the skipping key
 * does nothing more), and a waiting take is answered by ArrowUp (felt comfortable), ArrowDown (needs more room) or
 * Space (the highlighted answer). No piano key ever answers. While an answer waits, the arrows never scroll the page.
 */
const swallow = (event: Event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
};
const answerKeys = new Set(['Space', 'ArrowUp', 'ArrowDown']);
window.addEventListener(
  'pointerdown',
  (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!freePop.hidden && !target?.closest('#piece-free, #piece-free-open')) closeFree(false);
    if (!target?.closest('#piece-about-step')) el<HTMLDetailsElement>('piece-about-step').open = false;
    if (overlayNow()) return;
    endReveal();
    endMoment(!target?.closest('button, a, input, select, summary, label'));
  },
  true,
);
window.addEventListener(
  'keydown',
  (event) => {
    if (!keyAllowed(overlayNow(), event.code)) return;
    if (event.repeat && (reveal || after)) {
      swallow(event);
      return;
    }
    if (reveal) {
      endReveal();
      if (answerKeys.has(event.code)) swallow(event);
      return;
    }
    if (after) {
      endMoment(event.code !== 'Escape');
      if (event.code !== 'Escape') swallow(event);
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (
      choice &&
      !el('piece-choices').hidden &&
      !active() &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !target?.closest('input, select, textarea, [contenteditable=true]')
    ) {
      if (answerKeys.has(event.code) && (event.repeat || performance.now() - choiceAt < 350)) {
        swallow(event);
        return;
      }
      if (event.repeat) {
        if (event.code.startsWith('Arrow')) event.preventDefault();
        return;
      }
      if (event.code === 'Space' && target?.closest('button, a, summary, audio')) return;
      if (!answerKeys.has(event.code)) return;
      swallow(event);
      el('piece-choices-actions')
        .querySelector<HTMLButtonElement>(`button[data-key="${event.code}"]:not(:disabled)`)
        ?.click();
      return;
    }
    if (
      !pending ||
      el('piece-result').hidden ||
      active() ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      target?.closest('input, select, textarea, [contenteditable=true]')
    )
      return;
    if (event.repeat) {
      if (event.code.startsWith('Arrow')) event.preventDefault();
      return;
    }
    if (event.code === 'Space' && target?.closest('button, a, summary, audio')) return;
    if (!answerKeys.has(event.code)) return;
    swallow(event);
    answer(event.code === 'Space' ? defaultComfort() : event.code === 'ArrowUp');
  },
  true,
);
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape') {
    const free = !freePop.hidden;
    stopAll();
    if (drawer.open) drawer.close();
    closeFree(free);
    el<HTMLDetailsElement>('piece-about-step').open = false;
    return;
  }
  if (!keyAllowed(overlayNow(), event.code)) return;
  // Space starts a take from anywhere except a control that uses Space itself.
  const target = event.target instanceof Element ? event.target : null;
  if (
    event.code === 'Space' &&
    !event.repeat &&
    !target?.closest('button, input, select, textarea, a, summary, audio, [contenteditable=true]') &&
    !active() &&
    !choice
  ) {
    event.preventDefault();
    void start('practice');
    return;
  }
  // T taps the free tempo only while stopped; Space keeps its own Start practice contract.
  if (
    event.code === 'KeyT' &&
    // T is a note key in the Keyboard · MIDI rows, so tap tempo by key is for microphone input only.
    !usingKeys() &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !target?.closest('input, select, textarea, a, button, summary, audio, [contenteditable=true]') &&
    !active() &&
    !choice
  ) {
    event.preventDefault();
    tapTempo();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active()) stopEverything('hidden');
});
// The 10 ms frame timer. A page restored from the back/forward cache has no timer (pagehide cleared it), so
// pageshow starts it again; otherwise playback would silently never finish.
let tickTimer: number | undefined;
function startTick(): void {
  if (tickTimer === undefined) tickTimer = window.setInterval(() => audio.tick(), 10);
}
function stopTick(): void {
  if (tickTimer !== undefined) {
    clearInterval(tickTimer);
    tickTimer = undefined;
  }
}
startTick();
window.addEventListener('pagehide', () => {
  stopTick();
  audio.dispose();
  player.pause();
  URL.revokeObjectURL(wavUrl);
  URL.revokeObjectURL(traceUrl);
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) startTick();
});

// The frame loop writes text and states only when they change, and finds each element once.
const elements = new Map<string, HTMLElement>(),
  shown = new Map<string, string>();
const node = (id: string) => {
  let e = elements.get(id);
  if (!e) {
    e = el(id);
    elements.set(id, e);
  }
  return e;
};
const text = (id: string, value: string) => {
  if (shown.get(id) !== value) {
    shown.set(id, value);
    node(id).textContent = value;
  }
};
const disable = (id: string, value: boolean) => {
  const key = `${id}:disabled`;
  if (shown.get(key) !== String(value)) {
    shown.set(key, String(value));
    (node(id) as HTMLButtonElement).disabled = value;
  }
};
const setHidden = (id: string, hidden: boolean) => {
  const key = `${id}:hidden`;
  if (shown.get(key) !== String(hidden)) {
    shown.set(key, String(hidden));
    node(id).hidden = hidden;
  }
};
let frameNow = 0,
  laneSignature = '',
  laneExercise: Exercise | undefined,
  // Buttons whose disabled state follows the take only change on these transitions, not on every frame.
  lastRunning: boolean | undefined,
  statusKey = '',
  status: ReturnType<typeof statusChip> | undefined;
function paint(): void {
  requestAnimationFrame(paint);
  rangeCheckFrame();
  paintNotice();
  if (!exercise) return;
  const plan = audio.plan,
    now = audio.now,
    running = active(),
    p = spot ? { ...current(), support: 0 as const } : current();
  frameNow = audio.laneNow;
  // Singing's live pitch guide reads the same microphone stream as the take. It is a guide only: never a grade,
  // a star or a tempo-ladder step. The recorded take is read by CREPE when it ends.
  if (instrument === 'voice') {
    audio.sampleLivePitch();
    // A range check records its own samples in rangeCheckFrame; here the unscored warm-ups feed the same window.
    if (!voiceCheck?.listening) rememberSteadyVoice();
    const singing = audio.plan?.kind === 'practice' ? audio.plan : undefined;
    if (singing && frameNow >= singing.playAt && frameNow <= singing.end) {
      voiceTrace.push({
        beat: (frameNow - singing.playAt) / singing.period,
        midi: audio.liveMidi,
        confidence: audio.liveConfidence,
      });
      if (voiceTrace.length > 6000) voiceTrace.shift();
    }
    // A calm presence cue on the unscored warm-up only: no target note, no score, no pass or fail.
    setHidden('stage-voice-steady', !(singing && unit.unscored && hearsSteadyVoice()));
  } else setHidden('stage-voice-steady', true);
  if (instrument === 'guitar' && isFoundations()) audio.sampleGuitarGuide();
  paintGuitarWizard();
  // These buttons follow only whether a take runs; updating them on every frame would repeat 26 lookups for nothing.
  if (lastRunning !== running) {
    lastRunning = running;
    document
      .querySelector('main.piece')
      ?.classList.toggle(
        'foundations-running',
        foundationsRunningClass(isFoundations(), running) === 'foundations-running',
      );
    disable('piece-stop', !running);
    for (const id of [
      'piece-start',
      'piece-demo',
      'piece-calibrate',
      'piece-output',
      'piece-use-offset',
      'piece-next',
      'piece-next-stage',
      'piece-listen',
      'piece-select',
      'inst-piano',
      'inst-guitar',
      'inst-voice',
      'inst-accompany',
      'stage-inst-guitar',
      'stage-inst-piano',
      'stage-inst-voice',
      'stage-inst-choir',
      'syl-la',
      'syl-solfege',
      'syl-notes',
      'syl-lyrics',
      'piece-goal',
      'input-mic',
      'input-keys',
      'piece-wait',
      'piece-bpm',
      'piece-menu',
      'piece-create',
      'piece-tap',
      'piece-today-chip',
      'piece-status-chip',
      'piece-free-open',
      'piece-card-review',
      'piece-card-demo',
      'piece-card-wait',
      'piece-bpm-down',
      'piece-bpm-up',
      'voice-range',
      'voice-range-check',
      'voice-tolerance',
      'voice-ref-tone',
      'voice-check-start',
      'voice-check-stop',
      'choir-hear',
      'choir-shift',
      'choir-song',
    ])
      // A built-in course keeps each lesson's own goal tempo, so its goal field stays disabled even while nothing runs.
      disable(id, id === 'piece-goal' ? running || isBuiltIn() : running);
  }
  disable('piece-card-hear', !audio.take || running);
  if (!el('piece-result').hidden && !pending && choice === undefined && !running && !reveal)
    el('piece-result').hidden = true;
  const card = !el('piece-result').hidden,
    slot = ((Boolean(pending) && card) || choice !== undefined) && !running;
  const stageKey = `${running}|${slot}|${card}|${lively()}`;
  if (shown.get('stage') !== stageKey) {
    shown.set('stage', stageKey);
    const focus = document.activeElement,
      swap = running ? ['piece-start', 'piece-stop'] : ['piece-stop', 'piece-start'];
    el('piece-start').hidden = running;
    el('piece-stop').hidden = !running;
    if (focus === el(swap[0])) el(swap[1]).focus();
    const main = document.querySelector('main.piece')!;
    main.classList.toggle('slot-taken', slot);
    main.classList.toggle('card-open', card);
    main.classList.toggle('calm', !lively());
    main.classList.toggle('running', running);
    layoutNow = true;
    layoutDirty = true;
  }
  // The lane is sized while nothing plays, and once when something starts or stops (a phone folds the HUD away then).
  if (layoutDirty && (!running || layoutNow)) {
    layoutDirty = false;
    layoutNow = false;
    layoutLane();
  }
  const chip = { keys: usingKeys(), midi: keyInput.midiDevices > 0, tooLoud, calibrated: progress.calibrated },
    chipKey = `${chip.keys}|${chip.midi}|${chip.tooLoud}|${chip.calibrated}`;
  if (!status || chipKey !== statusKey) {
    statusKey = chipKey;
    status = statusChip(chip);
    text('piece-status-long', status.long);
    text('piece-status-short', status.short);
    if (shown.get('status:warn') !== String(status.warn)) {
      shown.set('status:warn', String(status.warn));
      el('piece-status-chip').classList.toggle('warn', status.warn);
    }
  }
  const finished =
    !running &&
    !pending &&
    !choice &&
    !spot &&
    unit.kind !== 'listen' &&
    stepFinished(unitState(unit, get(unit.id), Date.now()), placedNow);
  if (shown.get('next:stage') !== String(finished)) {
    shown.set('next:stage', String(finished));
    el('piece-next-stage').hidden = !finished;
  }
  const choiceKey = `${choice !== undefined}${running}`;
  if (shown.get('choices:disabled') !== choiceKey) {
    shown.set('choices:disabled', choiceKey);
    {
      const was = el('piece-choices').hidden;
      el('piece-choices').hidden = choice === undefined;
      if (was && !el('piece-choices').hidden) choiceAt = performance.now();
    }
    for (const b of el('piece-choices').querySelectorAll<HTMLButtonElement>('button'))
      b.disabled = running || b.dataset.off === '1';
  }
  disable('piece-spot-back', running);
  if (spot) {
    const lead = spot.lead ? barNumber(spot.parent, spot.from) : 0,
      only =
        spot.hands.length === 1
          ? pieceCourse()
            ? spot.hands[0] === 'R'
              ? ' · melody only'
              : ' · bass and chords only'
            : spot.hands[0] === 'R'
              ? ' · right hand only'
              : ' · left hand only'
          : '';
    text(
      'piece-spot-text',
      `Practising ${barsText(problemNumbers(spot.parent, spot))}${spot.lead ? `, with bar ${lead} to lead in` : ''}, at ${spot.bpm} BPM${only}. Spot practice does not count for tempo steps.`,
    );
  }
  if (shown.get('spot:banner') !== String(Boolean(spot))) {
    shown.set('spot:banner', String(Boolean(spot)));
    el('piece-spot-banner').hidden = !spot;
  }
  paintRange(running);
  disable('piece-comfortable', !pending || running);
  disable('piece-struggling', !pending || running);
  // A finished take asks for focus here, once its answer buttons are enabled (they are enabled by this frame, not by the take handler).
  if (focusAnswer) {
    focusAnswer = false;
    if (pending && !running && !overlayNow()) focusStage();
  }
  for (const id of ['piece-latest', 'piece-loop']) disable(id, !audio.take || Boolean(plan || audio.busy));
  disable('piece-previous', !audio.previous || Boolean(plan || audio.busy));
  text(
    'piece-piano-status',
    { '': '', loading: 'Loading piano…', failed: 'Grand piano could not load; using the simple piano.' }[
      audio.pianoStatus
    ],
  );
  text(
    'piece-mic',
    usingKeys()
      ? `Keys${keyInput.midiDevices ? ' · MIDI' : ''} · mic off`
      : audio.busy
        ? audio.analysis
          ? 'Mic off · listening back'
          : 'Preparing audio'
        : audio.micActive
          ? `Mic listening${audio.level > 0.9 ? ' · too loud' : ''}`
          : 'Mic off',
  );
  text(
    'piece-model',
    instrument === 'piano'
      ? 'Piano listening: on this device'
      : exercise.events.some((e) => e.grade === 'pitch')
        ? earText(audio.model)
        : 'Timing only: no pitch model needed',
  );
  text(
    'piece-calibration',
    usingKeys()
      ? 'Key timing needs no calibration'
      : progress.calibrated
        ? `Timing offset ${Math.round(progress.offset * 1000)} ms${progress.latency !== undefined ? ` · output delay ${Math.round(progress.latency * 1000)} ms when measured${audio.latencyNow ? `, ${Math.round(audio.latencyNow * 1000)} ms now` : ''}` : ''}`
        : 'Timing not calibrated',
  );
  const attention = !usingKeys() && !progress.calibrated;
  if (shown.get('attention') !== String(attention)) {
    shown.set('attention', String(attention));
    el('piece-calibration').classList.toggle('needs-attention', attention);
  }
  text('piece-setup-hint', progress.calibrated ? '· calibrated' : '· start here for tempo steps');
  const rung = rungBpm(unit, p);
  const offered = placeable() && !running;
  if (shown.get('place:hidden') !== String(!offered)) {
    shown.set('place:hidden', String(!offered));
    el('piece-place').hidden = !offered;
  }
  if (offered) text('piece-place', `Already know this? Try it at ${placeBpm()} BPM`);
  const topBpm = rungBpm(unit, { ...p, rung: unit.rungs.length - 1 }),
    oneHand = unit.rungs[unit.rungs.length - 1] < 1 - 1e-9;
  const placingNow = running && audio.plan?.kind === 'practice' && placing !== undefined;
  text(
    'piece-tempo-help',
    spot
      ? 'Spot practice tempo'
      : placingNow
        ? 'Placement take'
        : running
          ? 'Fixed for this take'
          : manualBpm
            ? `Free tempo · step is ${rung}`
            : unit.kind === 'listen'
              ? 'Goal tempo'
              : oneHand
                ? `top ${topBpm} · one hand`
                : `goal ${unit.goalBpm}`,
  );
  text(
    'piece-goal-sub',
    !spot && !running && !manualBpm && unit.kind !== 'listen' && oneHand ? `piece goal ${unit.goalBpm}` : '',
  );
  const shownBpm = String(placingNow ? rungBpm(unit, { ...p, rung: placing! }) : bpmNow());
  text('piece-bpm-num', shownBpm);

  const free = manualBpm !== undefined && !spot;
  if (shown.get('free') !== String(free)) {
    shown.set('free', String(free));
    el('piece-tempo').classList.toggle('free', free);
    el('piece-free-tag').hidden = !free;
    el('piece-free-back').hidden = !free;
  }
  if (free) text('piece-free-back', `Back to ${rung} BPM`);
  disable('piece-free-back', running);
  paintLoop(p, running);
  if (audio.micActive && audio.level > 0.9) tooLoud = true;
  else if (!running) tooLoud = false;
  const digits = String(Math.min(3, Math.max(2, shownBpm.length)));
  if (shown.get('bpm:digits') !== digits) {
    shown.set('bpm:digits', digits);
    node('piece-bpm-num').style.setProperty('--digits', digits);
  }
  const worst = usingKeys()
    ? ''
    : tooLoud
      ? 'Mic too loud'
      : progress.calibrated
        ? 'Timing calibrated'
        : 'Timing not calibrated';
  text(
    'piece-setup-summary',
    `${instrument === 'piano' ? 'Piano' : instrument === 'voice' ? 'Singing' : pieceCourse() ? 'Guitar' : 'Guitar chords'} · ${usingKeys() ? `Keyboard${keyInput.midiDevices ? ' · MIDI' : ''}` : 'Microphone'}${worst ? ` · ${worst}` : ''}`,
  );
  let phase = audio.busy
      ? audio.analysis || 'Preparing audio…'
      : audio.playing || !player.paused
        ? 'Listen or play along'
        : 'Ready when you are',
    breathe = false;
  if (plan) {
    const countAt = plan.playAt - plan.beatsPerBar * plan.period;
    if (plan.kind === 'calibration') phase = 'Measuring sound delay…';
    else if (plan.kind === 'demo' || now < countAt) phase = 'Listen';
    else if (now < plan.playAt) {
      const cue = countInPhaseText(plan.beatsPerBar, (plan.playAt - now) / plan.period, instrument);
      phase = cue.text;
      breathe = cue.breathe;
    } else
      phase =
        now < plan.end
          ? `${plan.kind === 'creative' ? 'Make it yours' : 'Play'} · bar ${barAt(exercise, (now - plan.playAt) / plan.period).number}`
          : 'Listening to the ending…';
  }
  const clock = performance.now(),
    dt = lastFrame ? Math.min(0.25, (clock - lastFrame) / 1000) : 0;
  lastFrame = clock;
  if (wait) {
    wait.step(dt);
    while (autoQueue.length && autoQueue[0].beat <= wait.beat + 1e-6) {
      const e = autoQueue.shift()!;
      for (const n of e.notes) audio.playNote(n.midi, (n.dur * 60) / wait.bpm);
    }
    phase = `Wait for me · bar ${barAt(exercise, Math.max(0, wait.beat)).number}`;
    if (wait.done) finishWait(wait);
  }
  text('piece-phase', phase);
  if (shown.get('phase:breathe') !== String(breathe)) {
    shown.set('phase:breathe', String(breathe));
    el('piece-phase').classList.toggle('breathe', breathe);
  }
  // While the microphone listens, a small meter shows what it hears.
  const hearing = running && audio.micActive;
  if (shown.get('meter') !== String(hearing)) {
    shown.set('meter', String(hearing));
    el('piece-meter').hidden = !hearing;
  }
  if (hearing) node('piece-meter').style.setProperty('--level', Math.min(1, Math.sqrt(audio.level) * 1.5).toFixed(2));
  const guidance =
    unit.kind === 'listen'
      ? ''
      : exercise.byEar
        ? 'From memory'
        : (['Notes shown', 'From memory', 'Click on each bar'][p.support] ?? '');
  text('piece-guidance', guidance);
  text('piece-lane-line', (p.support > 0 || exercise.byEar) && guidance ? guidance : laneLine);
  // A by-ear lesson hides its notes as they play even with all the help still on. Its phrase chips go with them.
  const playing = Boolean(
      plan && plan.kind !== 'demo' && plan.kind !== 'calibration' && now >= plan.playAt && now < plan.end,
    ),
    previewHidden = playing && (p.support > 0 || Boolean(exercise.byEar));
  if (shown.get('phrase:vis') !== String(previewHidden)) {
    shown.set('phrase:vis', String(previewHidden));
    el('unit-phrase').style.visibility = previewHidden ? 'hidden' : 'visible';
  }
  const guided = !spot && !pending && p.support > 0;
  if (shown.get('guided') !== String(guided)) {
    shown.set('guided', String(guided));
    el('piece-guided').hidden = !guided;
  }
  disable('piece-guided', running);
  if (reveal) stepReveal();
  if (after && performance.now() >= after.until) endMoment(true);
  paintPips(p);
  const result = !plan && !wait && audio.take?.unit === (spot ? spot.id : unit.id) ? audio.take.result : undefined,
    hide = (p.support > 0 || Boolean(exercise.byEar)) && unit.kind !== 'listen';
  const sweep = reveal && result ? revealBeat : undefined;
  // A lane where nothing moves is drawn again only when something it shows has changed.
  const clockMs = performance.now(),
    moving = Boolean(
      plan ||
      wait ||
      sweep !== undefined ||
      laneAnimating() ||
      laneResized() ||
      [...wrong.values()].some((t) => clockMs - t < 600),
    );
  const look = {
    lively: lively(),
    level: plan?.kind === 'practice' && audio.micActive ? audio.level : undefined,
    quiet: Boolean(plan) && (plan!.kind !== 'practice' || audio.input !== 'keys'),
  };
  const signature = `${spot ? spot.id : unit.id}|${instrument}|${p.support}|${hide}|${result ? audio.take?.id : ''}|${[...audio.held].join()}|${keyInput.layout.lower},${keyInput.layout.upper}|${usingKeys()}|${reduced.matches}|${look.lively}|${instrument === 'voice' ? `${voiceTrace.length}:${syllableMode}` : 0}${isFoundations() ? `|${audio.guitarGuide?.midi ?? ''}` : ''}`;
  if (!moving && laneExercise === exercise && signature === laneSignature) return;
  laneExercise = exercise;
  laneSignature = signature;
  const lane = el<HTMLCanvasElement>('piece-lane'),
    shownPlan = plan?.kind === 'calibration' ? undefined : plan;
  if (instrument === 'piano')
    drawKeys(
      lane,
      exercise,
      shownPlan,
      frameNow,
      p.support,
      result,
      reduced.matches,
      hide,
      usingKeys() ? live() : undefined,
      look,
      sweep,
    );
  else if (instrument === 'voice')
    drawVoiceLane(
      lane,
      exercise,
      shownPlan,
      frameNow,
      p.support,
      voiceTrace,
      result,
      reduced.matches,
      syllableMode,
      breathe,
    );
  else if (isFoundations() && plan && (plan.kind === 'practice' || plan.kind === 'creative')) {
    const playBeat = (frameNow - plan.playAt) / plan.period;
    const stepped = guitarLaneView(guitarLane, audio.guitarGuide, cueAt(exercise.events, playBeat), performance.now());
    guitarLane = stepped.state;
    drawGuitarLane(lane, stepped.view, reduced.matches);
  } else {
    delete lane.dataset.guitarLane;
    delete lane.dataset.guitarBloom;
    delete lane.dataset.guitarDrift;
    drawStrings(
      lane,
      exercise,
      shownPlan,
      frameNow,
      p.support,
      result,
      reduced.matches,
      hide,
      sweep,
      look.lively,
      look.quiet === true,
    );
  }
}
/**
 * NOTICE: an audio error first, then the last message, then a grand piano that could not load. The visible line has no
 * role; an always-present live region speaks it, and a copy shows in the menu while the menu covers the stage.
 * While an answer is owed no action is offered that would drop it.
 */
function paintNotice(): void {
  const running = active();
  const said = audio.error
    ? audioNotice(audio.error, instrument === 'piano')
    : (notice ?? (audio.pianoStatus === 'failed' && !running ? noticeFor('piano-failed') : undefined));
  noticeAction = pending && said?.action?.kind === 'calibrate' ? undefined : said?.action;
  text('piece-feedback', said?.text ?? '');
  text('piece-notice-action', noticeAction?.label ?? '');
  text('piece-notice-live', said?.text ?? '');
  text('piece-drawer-status', drawer.open ? (said?.text ?? '') : '');
  // A blocking problem is announced as an alert; every other message stays a polite status.
  const liveRole = said?.tone === 'error' ? 'alert' : 'status';
  if (el('piece-notice-live').getAttribute('role') !== liveRole) el('piece-notice-live').setAttribute('role', liveRole);
  const noticeKey = `${Boolean(said)}${said?.warn}${said?.tone ?? ''}${Boolean(noticeAction)}`;
  if (shown.get('notice') !== noticeKey) {
    shown.set('notice', noticeKey);
    el('piece-notice').hidden = !said;
    el('piece-notice').classList.toggle('warn', Boolean(said?.warn));
    el('piece-notice').classList.toggle('error', said?.tone === 'error');
    el('piece-notice-action').hidden = !noticeAction;
    const stage = document.querySelector('main.piece')!;
    stage.classList.toggle('notice-on', Boolean(said));
    stage.classList.toggle('notice-act', Boolean(noticeAction));
  }
  disable('piece-notice-action', running);
}
const html = (id: string, value: string) => {
  const k = `${id}:html`;
  if (shown.get(k) !== value) {
    shown.set(k, value);
    node(id).innerHTML = value;
  }
};
/**
 * The tempo ladder beside the BPM readout: one segment per rung (ahead ones pick a placement target), and pips for clean
 * takes at this tempo toward the next step (two, not necessarily in a row) or, on a certification step, for the fading help (three). Both counts are
 * saved with progress. Free tempo and spot practice dim the ladder and hide the pips.
 */
function paintPips(p: UnitProgress): void {
  if (unit.kind === 'listen' || unit.sameAs || isChoir()) {
    html('piece-pips', '');
    return;
  }
  const rungs = unit.rungs,
    at = Math.min(p.rung, rungs.length - 1),
    fraction = rungs[at],
    top = p.rung >= rungs.length - 1,
    same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const certify = unit.certify.some((c) => same(c, fraction)),
    done = p.certified.some((c) => same(c, fraction)) && top,
    away = manualBpm !== undefined || Boolean(spot);
  const pips =
    away || (done && p.learned)
      ? undefined
      : certify
        ? { kind: 'cert' as const, support: p.support }
        : top
          ? undefined
          : { kind: 'plain' as const, clean: Math.min(2, p.clean) };
  const focused = (document.activeElement as HTMLElement | null)
    ?.closest?.('#piece-pips [data-rung]')
    ?.getAttribute('data-rung');
  html(
    'piece-pips',
    ladderHtml({
      rungs: rungs.map((r, i) => ({
        bpm: rungBpm(unit, { ...p, rung: i }),
        pct: Math.round(r * 100),
        certify: unit.certify.some((c) => same(c, r)),
        certified: p.certified.some((c) => same(c, r)),
      })),
      at,
      pick: !active() && !spot && canPlace(unit, p, rungs.length - 1),
      target: placeTarget(),
      pips,
      dim: away,
      pop: pop && performance.now() < pop.until ? pop.kind : undefined,
    }),
  );
  if (focused != null && !el('piece-pips').contains(document.activeElement))
    el('piece-pips').querySelector<HTMLElement>(`[data-rung="${focused}"]`)?.focus();
}
/** NEXT TAKE and LAST TAKE. Written through text(), so a frame that changes nothing writes nothing and the status region stays quiet. */
function paintLoop(p: UnitProgress, running: boolean): void {
  if (isChoir()) {
    const card = !el('piece-result').hidden,
      waiting = Boolean(pending) && !running,
      saying = running
        ? audio.plan?.kind === 'practice'
          ? `Singing ${unit.title}.`
          : 'Listening to every part together.'
        : unit.kind === 'listen'
          ? 'Hear every part together, then sing one part.'
          : `Sing ${unit.title}. ${choirGainText()}: 80% or better, felt comfortable, adds this part to your choir.`;
    nextAction = undefined;
    text(
      'piece-next-text',
      waiting ? 'Answer first: how did that take feel? ↑ comfortable · ↓ needs more room.' : saying,
    );
    text('piece-next-muted', 'A part is sung or open. There is no tempo ladder in the Choir.');
    text('piece-about-muted', 'A part is sung or open. There is no tempo ladder in the Choir.');
    text('piece-next-action', '');
    if (shown.get('next:action') !== 'false') {
      shown.set('next:action', 'false');
      el('piece-next-action').hidden = true;
    }
    disable('piece-next-action', true);
    text('piece-last-text', lastTake);
    const lastKey = `${Boolean(lastTake)}${card}${running}`;
    if (shown.get('last') !== lastKey) {
      shown.set('last', lastKey);
      el('piece-last-take').hidden = !lastTake || running || card;
    }
    return;
  }
  const step = spot ? current() : p,
    card = !el('piece-result').hidden;
  const next = nextLine(
    nextState({
      unit,
      p: step,
      now: Date.now(),
      sameAsTitle: unit.sameAs ? title(unit.sameAs) : undefined,
      pending: Boolean(pending),
      running,
      practice: audio.plan?.kind === 'practice',
      wait: Boolean(wait),
      keys: usingKeys(),
      calibrated: progress.calibrated,
      placing: placing !== undefined ? rungBpm(unit, { ...step, rung: placing }) : undefined,
      free: manualBpm,
      offer:
        choice === 'offer' && offer
          ? offer.pick === 'choose'
            ? 'choose'
            : { bars: barsText(problemNumbers(unit, offer.pick)), bpm: slowerBpm(unit, offer.bpm) }
          : undefined,
      pass: choice === 'pass' && spot ? spot.clean : undefined,
      spot: spot ? { bars: barsText(problemNumbers(spot.parent, spot)), bpm: spot.bpm } : undefined,
    }),
  );
  nextAction = next.action;
  text('piece-next-text', next.text);
  text('piece-next-muted', next.muted);
  text('piece-about-muted', next.muted);
  text('piece-next-action', next.action?.label ?? '');
  // One button per action on screen: the open free-tempo box has its own Back button, and a NOTICE may already offer Calibrate.
  const noticeCalibrates = noticeAction?.kind === 'calibrate' && !el('piece-notice').hidden;
  const actionOn =
    Boolean(next.action) &&
    !(next.action?.kind === 'free-back' && !freePop.hidden) &&
    !(next.action?.kind === 'calibrate' && noticeCalibrates);
  if (shown.get('next:action') !== String(actionOn)) {
    shown.set('next:action', String(actionOn));
    el('piece-next-action').hidden = !actionOn;
  }
  disable('piece-next-action', running);
  text('piece-last-text', lastTake);
  // One coaching strip: the last take is a quiet line inside NEXT TAKE, and only when idle (no take, no result card).
  const lastKey = `${Boolean(lastTake)}${card}${running}`;
  if (shown.get('last') !== lastKey) {
    shown.set('last', lastKey);
    el('piece-last-take').hidden = !lastTake || running || card;
  }
}
function live(): Parameters<typeof drawKeys>[8] {
  if (wait)
    return {
      held: audio.held,
      labels,
      hits: wait.hits,
      auto: autoKeys,
      wrong,
      beat: wait.beat,
      expect: wait.current && wait.current.beat - wait.beat <= 0.5 ? wait.needed : [],
      message: wait.waiting ? 'Waiting for you: play the glowing keys' : '',
    };
  // Replaying a keys take: light the keys that were pressed, and fade the notes that were not played right.
  const replay = audio.replaying;
  if (replay?.presses && audio.plan) {
    const t = frameNow - audio.plan.playAt,
      presses = replay.presses;
    const heldNow = new Set(presses.filter((x) => t >= x.t && t < x.t + (x.dur ?? 0.6)).map((x) => x.midi));
    const right = new Set(
      replay.result?.events.flatMap((e) =>
        e.notes.filter((n) => n.verdict === 'heard').map((n) => noteKey(e.beat, n.midi)),
      ) ?? [],
    );
    for (const k of autoKeys) right.add(k);
    return { held: heldNow, labels, hits: right, auto: autoKeys, wrong };
  }
  const plan = audio.plan,
    scoring =
      plan?.kind === 'practice' && audio.input === 'keys' && audio.now >= plan.playAt - plan.beatsPerBar * plan.period;
  return {
    held: audio.held,
    labels,
    tiers: scoring ? tiers : undefined,
    auto: scoring ? autoKeys : undefined,
    wrong,
    streak: scoring ? streak : 0,
    run: scoring && runFrom && plan ? runFrom.now(audio.now - plan.playAt).run : 0,
  };
}
interface BootCourse {
  course: string;
  step?: string;
}
/**
 * The course and step an address asks for. The old /piece.html address keeps its query and hash (?course=…#step), so
 * `?course=foundations` opens the built-in guitar course and `?course=<piece id>` opens that piece. With no course
 * asked, the saved piece is kept, and with neither, Guitar Foundations. The caller uses `step` only when the opened
 * course holds it.
 */
function resolveBootCourse(search: string, hash: string, saved: string): BootCourse {
  const course = (new URLSearchParams(search).get('course') ?? '').trim() || saved || FOUNDATIONS_ID;
  let step = hash.startsWith('#') ? hash.slice(1).trim() : hash.trim();
  try {
    step = decodeURIComponent(step);
  } catch {
    // A malformed hash names no step; the course opens its saved or first step instead.
    step = '';
  }
  return step ? { course, step } : { course };
}
const boot = resolveBootCourse(location.search, location.hash, progress.selected.piece);
loadPack(boot.course);
if (boot.step && progress.selected.piece && units().some((u) => u.id === boot.step)) selectUnit(boot.step);
booting = false;
if (pieceLoad.warning) {
  el('piece-storage').textContent = pieceLoad.warning;
  say('storage-readonly', pieceLoad.warning);
}
pressCourse();
paint();
maybeNudgeBackup();
// The opening step's pitch ear, if it needs one, loads once the page has painted and gone idle, and not while
// something plays (the model's warm-up can hold the main thread for a moment). Steps opened after the first paint
// load it at once (prepareEar).
const whenIdle = (run: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 500);
function prefetchEar(): void {
  if (active()) setTimeout(() => whenIdle(prefetchEar), 2000);
  else audio.prepareFor(exercise);
}
const afterPaint = () => {
  if (!painted) whenIdle(prefetchEar);
  painted = true;
};
try {
  // A paint entry arrives only after the first contentful frame is on screen.
  new PerformanceObserver((list, observer) => {
    if (list.getEntriesByName('first-contentful-paint').length) {
      observer.disconnect();
      afterPaint();
    }
  }).observe({ type: 'paint', buffered: true });
} catch {
  /* No paint timing: the timer below starts it. */
}
setTimeout(afterPaint, 4000);
