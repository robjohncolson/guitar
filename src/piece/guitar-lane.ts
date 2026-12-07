// Visual guide only; grading stays on recorded-take CREPE.
import { noteLabel } from '../music/tuning';
import { DARK_THEME } from './theme';
import { laneContext, laneSize } from './view';
import './guitar-lane.css';

export type GuitarLaneMode = 'idle' | 'listening' | 'flat' | 'sharp' | 'locked';

export interface GuitarCue {
  string: number; // 1 is the thin E, 6 is the thick E, already numbered that way on the exercise
  fret: number;
  midi: number;
}

export interface GuitarLaneReading {
  hz: number | null;
  midi: number | null;
  rms: number;
}

export interface GuitarLaneState {
  lockedSince: number | null;
}

export interface GuitarLaneView {
  mode: GuitarLaneMode;
  bloom: boolean;
  drift: 'up' | 'down' | 'none';
  cents: number;
  badge: string;
  lockedForMs: number;
}

export interface GuitarLaneOptions {
  /** How far from the target still reads as locked, in cents. */
  windowCents?: number;
  /** How long a locked reading must hold before the bloom appears, in milliseconds. */
  bloomMs?: number;
}

export interface GuitarLaneNote {
  midi: number;
  string?: number;
  fret?: number;
}

export interface GuitarLaneEvent {
  beat: number;
  notes: readonly GuitarLaneNote[];
}

/** A cue's badge, the only words this lane ever shows: which string, which fret, which note. */
export function guitarBadge(cue: GuitarCue): string {
  return `String ${cue.string} · Fret ${cue.fret} · ${noteLabel(cue.midi)}`;
}

/**
 * The note the exercise is asking for at `beat`: the last event at or before the playhead whose first note has a string
 * and a fret. Before the first such note, the first one is the cue, so a take is never without a target.
 */
export function cueAt(events: readonly GuitarLaneEvent[], beat: number): GuitarCue | undefined {
  let chosen: GuitarLaneEvent | undefined;
  for (const event of events) {
    const note = event.notes[0];
    if (!note || typeof note.string !== 'number' || typeof note.fret !== 'number') continue;
    if (!Number.isFinite(note.string) || !Number.isFinite(note.fret)) continue;
    if (!chosen) chosen = event;
    if (event.beat <= beat + 1e-6) chosen = event;
  }
  const note = chosen?.notes[0];
  if (!note || typeof note.string !== 'number' || typeof note.fret !== 'number') return undefined;
  return { string: note.string, fret: note.fret, midi: note.midi };
}

const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * What the guitar lane shows this frame, from the target cue and the live reading. Pure and never mutating `previous`,
 * so the same inputs can be checked without a canvas. This is a visual guide: its mode never reaches a grade, a star or
 * a tempo-ladder step.
 */
export function guitarLaneView(
  previous: GuitarLaneState,
  reading: GuitarLaneReading | undefined,
  cue: GuitarCue | undefined,
  nowMs: number,
  options: GuitarLaneOptions = {},
): { state: GuitarLaneState; view: GuitarLaneView } {
  const windowCents = finite(options.windowCents) ? Math.abs(options.windowCents) : 20;
  const bloomMs = finite(options.bloomMs) ? Math.max(0, options.bloomMs) : 120;
  const now = finite(nowMs) ? nowMs : 0;
  const badge = cue ? guitarBadge(cue) : '';
  const hz = reading?.hz ?? null;
  const rms = finite(reading?.rms) ? reading!.rms : 0;
  const hasPitch = finite(hz);
  const idle: GuitarLaneView = { mode: 'idle', bloom: false, drift: 'none', cents: 0, badge, lockedForMs: 0 };
  const listening: GuitarLaneView = {
    mode: 'listening',
    bloom: false,
    drift: 'none',
    cents: 0,
    badge,
    lockedForMs: 0,
  };

  if (!cue || !reading || (rms < 0.008 && !hasPitch)) return { state: { lockedSince: null }, view: idle };
  if (!hasPitch || !finite(reading.midi)) return { state: { lockedSince: null }, view: listening };

  const cents = finite(cue.midi) ? (reading.midi - cue.midi) * 100 : 0;
  if (Math.abs(cents) <= windowCents) {
    const lockedSince = finite(previous.lockedSince) ? previous.lockedSince : now;
    const lockedForMs = Math.max(0, now - lockedSince);
    return {
      state: { lockedSince },
      view: {
        mode: 'locked',
        bloom: lockedForMs >= bloomMs,
        drift: 'none',
        cents,
        badge,
        lockedForMs,
      },
    };
  }
  const flat = cents < 0;
  return {
    state: { lockedSince: null },
    view: {
      mode: flat ? 'flat' : 'sharp',
      bloom: false,
      drift: flat ? 'up' : 'down',
      cents,
      badge,
      lockedForMs: 0,
    },
  };
}

/** The lane's state as the page marks the canvas, so the stylesheet can echo it. */
export function guitarLaneDataset(view: GuitarLaneView): {
  guitarLane: GuitarLaneMode;
  guitarBloom: 'true' | 'false';
  guitarDrift: 'up' | 'down' | 'none';
} {
  return {
    guitarLane: view.mode,
    guitarBloom: view.bloom ? 'true' : 'false',
    guitarDrift: view.drift,
  };
}

const rgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

/**
 * Draws the guitar pitch lane: a steady rail, the target at its centre, the live orb displaced by the reading's cents
 * (clamped to a full semitone) and the cue badge. Flat and sharp drift in a soft amber; a held lock blooms green. It
 * shows a position, never a verdict, and `reduced` drops only the decorative glow.
 */
export function drawGuitarLane(canvas: HTMLCanvasElement, view: GuitarLaneView, reduced: boolean): void {
  const data = guitarLaneDataset(view);
  canvas.dataset.guitarLane = data.guitarLane;
  canvas.dataset.guitarBloom = data.guitarBloom;
  canvas.dataset.guitarDrift = data.guitarDrift;

  const { w, h } = laneSize(canvas),
    p = laneContext(canvas, h),
    small = w < 600,
    y = Math.round(h / 2) + 0.5,
    left = Math.max(16, w * 0.08),
    right = w - left,
    centre = w / 2;

  // The stage: the same quiet gradient the other lanes use, over the dark ground laneContext already painted.
  const ground = p.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, rgba(DARK_THEME.bg, 0.72));
  ground.addColorStop(1, rgba(DARK_THEME.surface, 0));
  p.fillStyle = ground;
  p.fillRect(0, 0, w, h);

  p.font = `${small ? 12 : 13}px Segoe UI`;
  p.textAlign = 'left';
  p.textBaseline = 'alphabetic';
  p.fillStyle = DARK_THEME.text;
  if (view.badge) p.fillText(view.badge, 12, small ? 22 : 26);

  // The rail, with the target at its centre. It is a place, not a judgement.
  p.lineCap = 'round';
  p.strokeStyle = rgba(DARK_THEME.outline, 0.45);
  p.lineWidth = small ? 3 : 4;
  p.beginPath();
  p.moveTo(left, y);
  p.lineTo(right, y);
  p.stroke();
  if (view.mode !== 'idle') {
    p.strokeStyle = rgba(DARK_THEME.muted, 0.8);
    p.lineWidth = 1.5;
    p.beginPath();
    p.moveTo(centre, y - (small ? 12 : 15));
    p.lineTo(centre, y + (small ? 12 : 15));
    p.stroke();
  }

  const radius = small ? 9 : 11;
  if (view.mode === 'idle') return;

  if (view.mode === 'listening') {
    p.fillStyle = rgba(DARK_THEME.muted, 0.45);
    p.beginPath();
    p.arc(centre, y, radius * 0.8, 0, Math.PI * 2);
    p.fill();
    return;
  }

  const shift = Math.max(-100, Math.min(100, view.cents)),
    reach = Math.max(24, Math.min(w * 0.4, 160)),
    x = centre + (shift / 100) * reach;

  if (view.mode === 'locked') {
    if (view.bloom && !reduced) {
      const glow = p.createRadialGradient(x, y, radius * 0.5, x, y, radius * 3.4);
      glow.addColorStop(0, rgba(DARK_THEME.clean, 0.42));
      glow.addColorStop(1, rgba(DARK_THEME.clean, 0));
      p.fillStyle = glow;
      p.beginPath();
      p.arc(x, y, radius * 3.4, 0, Math.PI * 2);
      p.fill();
      p.strokeStyle = rgba(DARK_THEME.accentGuitar, 0.7);
      p.lineWidth = 2;
      p.beginPath();
      p.arc(x, y, radius * 1.7, 0, Math.PI * 2);
      p.stroke();
    }
    p.fillStyle = DARK_THEME.clean;
    p.beginPath();
    p.arc(x, y, radius, 0, Math.PI * 2);
    p.fill();
    return;
  }

  // Flat or sharp: the orb sits off the target and a short amber wash shows how it leans. No red, ever.
  const washLeft = Math.min(centre, x),
    washWidth = Math.max(radius, Math.abs(x - centre));
  p.fillStyle = rgba(DARK_THEME.close, 0.2);
  p.beginPath();
  p.roundRect(washLeft, y - radius * 0.9, washWidth, radius * 1.8, radius);
  p.fill();
  p.fillStyle = DARK_THEME.close;
  p.beginPath();
  p.arc(x, y, radius, 0, Math.PI * 2);
  p.fill();
}
