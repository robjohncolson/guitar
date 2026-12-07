/**
 * Guitar Foundations setup wizard: preferences and markup only. It never opens the microphone and never grades.
 */

export type WizardPace = 'wait' | 'flow';

export interface FoundationsWizard {
  done: boolean;
  pace: WizardPace;
  /** 0 headphones, 1 tune, 2 pace, 3 ready. */
  step: number;
}

export interface TunerPitch {
  midi: number | null;
  cents: number;
  confidence: number;
}

export type WizardAction =
  { type: 'next' } | { type: 'back' } | { type: 'skip' } | { type: 'pace'; pace: WizardPace } | { type: 'begin' };

const DEFAULTS: FoundationsWizard = { done: false, pace: 'wait', step: 0 };
/** Thick E through thin E. */
const TUNER_TARGETS = [40, 45, 50, 55, 59, 64] as const;
const STRING_LABELS = ['Low E', 'A', 'D', 'G', 'B', 'High E'] as const;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Read a saved or imported wizard. Anything missing or malformed falls back to the calm defaults. */
export function readFoundationsWizard(raw: unknown): FoundationsWizard {
  if (!isPlainObject(raw)) return { ...DEFAULTS };
  const step = raw.step;
  return {
    done: raw.done === true,
    pace: raw.pace === 'flow' ? 'flow' : 'wait',
    step: step === 0 || step === 1 || step === 2 || step === 3 ? step : 0,
  };
}

/** Copy the preferences with a cleaned wizard, so a bad value can never be saved. */
export function withFoundationsWizard(
  prefs: Record<string, unknown>,
  wizard: FoundationsWizard,
): Record<string, unknown> {
  const clean = readFoundationsWizard(wizard);
  return { ...prefs, foundations: { done: clean.done, pace: clean.pace, step: clean.step } };
}

/** Move the wizard on from one action. Data only: no action ever starts audio. */
export function applyWizard(state: FoundationsWizard, action: WizardAction): FoundationsWizard {
  switch (action.type) {
    case 'next':
      return { ...state, step: Math.min(3, state.step + 1) };
    case 'back':
      return { ...state, step: Math.max(0, state.step - 1) };
    case 'skip':
      return state.step === 1 ? { ...state, step: 2 } : { ...state };
    case 'pace':
      return { ...state, pace: action.pace === 'flow' ? 'flow' : 'wait', step: 3 };
    case 'begin':
      return { ...state, done: true, step: 3 };
    default:
      return { ...state };
  }
}

/** Which open strings a confident, steady reading locks. A guide for the eye, never a grade. */
export function tunerMarks(pitch: TunerPitch | undefined): boolean[] {
  const marks = TUNER_TARGETS.map(() => false);
  if (!pitch || pitch.midi === null || pitch.confidence < 0.5 || Math.abs(pitch.cents) > 20) return marks;
  const at = TUNER_TARGETS.findIndex((target) => Math.abs(target - pitch.midi!) <= 0.5);
  if (at >= 0) marks[at] = true;
  return marks;
}

const NEXT = '<button type="button" class="wizard-next" data-wizard="next">Next</button>';
const BACK = '<button type="button" class="wizard-back" data-wizard="back">Back</button>';

/**
 * The wizard's markup for one step. Every interpolated value is a number or a boolean, so there is no text to escape.
 * The marks array is booleans only.
 */
export function wizardHtml(state: FoundationsWizard, marks: readonly boolean[]): string {
  const step = state.step,
    strings = `<ul class="wizard-strings">${STRING_LABELS.map(
      (label, i) => `<li class="wizard-string${marks[i] ? ' locked' : ''}">${label}</li>`,
    ).join('')}</ul>`,
    body =
      step === 0
        ? '<h2>Headphones</h2><p>Wear headphones if you can.</p>' + NEXT
        : step === 1
          ? '<h2>Quick tune</h2><p>Strings bloom when they lock.</p>' +
            strings +
            '<button type="button" class="wizard-skip" data-wizard="skip">Skip, I\'m in tune</button>' +
            NEXT
          : step === 2
            ? '<h2>Practice style</h2>' +
              `<button type="button" class="wizard-pace" data-wizard="pace" data-pace="wait" aria-pressed="${state.pace === 'wait'}">At my own pace</button>` +
              `<button type="button" class="wizard-pace" data-wizard="pace" data-pace="flow" aria-pressed="${state.pace === 'flow'}">In the groove</button>`
            : '<h2>Ready</h2><p>Your current lesson is waiting.</p>' +
              '<button type="button" class="wizard-begin" data-wizard="begin">Begin</button>',
    dots = `<div class="wizard-dots" role="group" aria-label="Setup steps">${[0, 1, 2, 3]
      .map(
        (i) => `<span class="wizard-dot${i === step ? ' on' : ''}"${i === step ? ' aria-current="step"' : ''}></span>`,
      )
      .join('')}</div>`,
    back = step > 0 ? BACK : '';
  return `<section class="guitar-wizard" data-step="${step}" aria-label="Setup">${dots}${body}<div class="wizard-actions">${back}</div></section>`;
}

/** The class the page puts on its main element while a Foundations take runs. */
export function foundationsRunningClass(foundations: boolean, running: boolean): string {
  return foundations && running ? 'foundations-running' : '';
}
