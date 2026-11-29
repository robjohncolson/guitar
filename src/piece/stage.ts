import type { UnitState } from './progress';

/** The top bar's status chip: the input, and its worst state. A phone shows the one-word form. */
export interface Chip {
  long: string;
  short: string;
  warn: boolean;
}
export function statusChip(s: { keys: boolean; midi: boolean; tooLoud: boolean; calibrated: boolean }): Chip {
  if (s.keys) return { long: s.midi ? 'Keys · MIDI' : 'Keys', short: 'Keys', warn: false };
  if (s.tooLoud) return { long: 'Mic too loud', short: 'Too loud', warn: true };
  if (!s.calibrated) return { long: 'Calibrate', short: 'Calibrate', warn: true };
  return { long: 'Mic · calibrated', short: 'Mic', warn: false };
}

/** The Today chip: steps of today's plan done, of all of them. */
export function todayChip(done: number, total: number): Chip & { label: string } {
  if (total <= 0) return { long: 'Today', short: 'Today', warn: false, label: "Today's practice" };
  const d = Math.max(0, Math.min(done, total));
  return {
    long: `Today ${d} of ${total}`,
    short: `${d}/${total}`,
    warn: false,
    label: `Today ${d} of ${total}: steps of today's practice done`,
  };
}

/** True while the menu or the free-tempo box is open. */
export const overlayOpen = (drawer: boolean, popover: boolean) => drawer || popover;
/** Whether a key may act on the page: while an overlay is open only Escape does (it stops everything and closes it). */
export const keyAllowed = (open: boolean, code: string) => !open || code === 'Escape';

/** The compact one-tap instrument bar above the HUD: three 44 px pills with 2 px above and below. */
export const STAGE_INST_BAR = 48;
/** Phone chrome above and below the lane: top bar, instrument bar, HUD and the sticky block. */
const PHONE_CHROME = 500;
/** Laptop chrome above and below the lane: top bar, instrument bar, HUD and the actions. */
const DESKTOP_CHROME = 360;

/**
 * The lane's height. Phones: clamp(180, 100dvh − 500, 300), and no taller than the room above the sticky block; after a
 * take, while its card is open, 160. Desktop: min(440, 100vh − 360), no taller than the room above Start, never under
 * 300 (250 while a result card or NOTICE shows; floor, when given, replaces that minimum). laneTop: the lane's top on the page (it includes STAGE_INST_BAR, the
 * top bar and the HUD), so the bar is budgeted once; below: on phones the sticky block's height, on desktop the
 * distance from the lane's bottom to the bottom of Start (or the answer buttons). running: on a phone, while
 * something plays the HUD folds away and the lane takes all the room there is.
 */
export function laneHeight(v: {
  phone: boolean;
  vh: number;
  laneTop: number;
  below: number;
  card: boolean;
  notice: boolean;
  running?: boolean;
  /** Desktop only: a lower minimum than 300 (250), for a stage that stacks more controls under the lane, e.g. the Choir. */
  floor?: number;
}): number {
  const fit = Math.floor(v.vh - v.laneTop - v.below - 8);
  if (v.phone) {
    if (v.running) return Math.max(180, fit);
    if (v.card) return 160;
    return Math.max(180, Math.min(300, v.vh - PHONE_CHROME, fit));
  }
  return Math.max(v.floor ?? (v.card || v.notice ? 250 : 300), Math.min(440, v.vh - DESKTOP_CHROME, fit));
}

/** "Next in today's plan" shows on stage once the step is finished: certified at its top, learned, or just placed. */
export const stepFinished = (state: UnitState, placed: boolean) => placed || state === 'done' || state === 'learned';
