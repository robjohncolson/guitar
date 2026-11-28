/** The dark theme's one set of colours, shared by the stylesheets' tokens and every canvas/SVG renderer. */
export type Instrument = 'guitar' | 'piano' | 'voice';

/**
 * The exact semantic tokens from `:root` in `src/styles.css`. Colours are typed here once, so a canvas, an SVG and a
 * stylesheet cannot drift apart.
 */
export const DARK_THEME = {
  bg: '#121216',
  surface: '#1C1C22',
  raised: '#24242C',
  line: '#343442',
  outline: '#6B6A7E',
  text: '#E8E6F0',
  muted: '#9A98A8',
  onFill: '#121216',
  accentGuitar: '#F4B393',
  accentPiano: '#A5B4FC',
  accentSinging: '#C4A7E7',
  clean: '#9EE6B8',
  close: '#F6E3A1',
  missed: '#F2A7A7',
} as const;

export type Theme = typeof DARK_THEME;

/** The pastel accent of one instrument: guitar peach, piano periwinkle, singing lavender. */
export function accentFor(instrument: Instrument): string {
  return instrument === 'piano'
    ? DARK_THEME.accentPiano
    : instrument === 'voice'
      ? DARK_THEME.accentSinging
      : DARK_THEME.accentGuitar;
}

/** What a lane canvas or a chord/fret SVG draws with: neutral surfaces, its instrument's accent and the shared feedback. */
export interface CanvasPalette {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  clean: string;
  close: string;
  missed: string;
  handL: string;
  handR: string;
  grid: string;
  playhead: string;
  onFill: string;
}

/** The canvas/SVG palette for one instrument. Hands and feedback stay the same across instruments. */
export function canvasPalette(instrument: Instrument): CanvasPalette {
  return {
    bg: DARK_THEME.bg,
    surface: DARK_THEME.surface,
    text: DARK_THEME.text,
    muted: DARK_THEME.muted,
    accent: accentFor(instrument),
    clean: DARK_THEME.clean,
    close: DARK_THEME.close,
    missed: DARK_THEME.missed,
    handL: DARK_THEME.accentPiano,
    handR: DARK_THEME.clean,
    grid: DARK_THEME.line,
    playhead: DARK_THEME.outline,
    onFill: DARK_THEME.onFill,
  };
}
