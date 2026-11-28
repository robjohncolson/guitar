import { PRODUCT, TAGLINE } from '../brand';

/**
 * The one site navigation for the single-page app: the product name and its line. Nothing here leaves the page — the
 * course picker inside Pieces switches between Pieces and the built-in Guitar Foundations course.
 */
export function siteNav(): string {
  return `<nav class="app-nav" aria-label="Site"><strong class="app-brand">${PRODUCT}</strong><span class="app-tagline">${TAGLINE}</span></nav>`;
}
