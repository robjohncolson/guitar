/**
 * Small bounds shared by the saved progress readers. Keeping one clamp and one review spacing in a single place means
 * the guitar course and Pieces cannot drift apart in how an old save is read or when a mastered step comes due.
 */
/** A finite number clamped to [min, max]; anything else becomes `fallback`. */
export const bounded = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
/** Review spacing in days; the last value is the longest wait. */
export const REVIEW_DAYS = [1, 2, 4, 8, 16, 32];
