/** The semantic colours shared by the stylesheets' custom properties and every canvas/SVG renderer. */
export type Instrument = 'guitar' | 'piano' | 'voice';

/** One theme's semantic tokens. Both themes have exactly the same names, so a stylesheet and a canvas cannot drift apart. */
export interface Theme {
  bg: string;
  surface: string;
  raised: string;
  line: string;
  outline: string;
  text: string;
  muted: string;
  onFill: string;
  accentGuitar: string;
  accentPiano: string;
  accentSinging: string;
  clean: string;
  close: string;
  missed: string;
}

/**
 * The exact semantic tokens from `:root` in `src/styles.css`: neutral charcoal surfaces with the shared pastel accents.
 */
export const DARK_THEME: Theme = {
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
};

/**
 * The exact semantic tokens from `[data-theme='light']` in `src/styles.css`: warm off-white surfaces and dark ink.
 * Accents and feedback keep their hue but deepen enough to pass WCAG AA as text on the light surfaces; each also works
 * as a fill with white text, and the stylesheets derive their pastel surface tints from it with `color-mix()`.
 */
export const LIGHT_THEME: Theme = {
  bg: '#F7F6FA',
  surface: '#FFFFFF',
  raised: '#ECEAF2',
  line: '#D7D4E2',
  outline: '#6E6A80',
  text: '#1A1922',
  muted: '#565466',
  onFill: '#FFFFFF',
  accentGuitar: '#8A4B2A',
  accentPiano: '#4B57C7',
  accentSinging: '#6E3FA3',
  clean: '#1F7A4D',
  close: '#7A5A00',
  missed: '#B23A48',
};

/** Both themes by the name the page's `data-theme` attribute uses. */
export const THEMES = { dark: DARK_THEME, light: LIGHT_THEME } as const;

export type ThemeName = keyof typeof THEMES;

/** The accent of one instrument: guitar peach, piano periwinkle, singing lavender, in the requested theme. */
export function accentFor(instrument: Instrument, theme: Theme = DARK_THEME): string {
  return instrument === 'piano' ? theme.accentPiano : instrument === 'voice' ? theme.accentSinging : theme.accentGuitar;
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
export function canvasPalette(instrument: Instrument, theme: Theme = DARK_THEME): CanvasPalette {
  return {
    bg: theme.bg,
    surface: theme.surface,
    text: theme.text,
    muted: theme.muted,
    accent: accentFor(instrument, theme),
    clean: theme.clean,
    close: theme.close,
    missed: theme.missed,
    handL: theme.accentPiano,
    handR: theme.clean,
    grid: theme.line,
    playhead: theme.outline,
    onFill: theme.onFill,
  };
}
