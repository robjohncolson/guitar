import { PRODUCT, TAGLINE } from '../brand';

/**
 * The one site bar for the single-page app: the product name and its line. It holds no links, so it is a plain `div`
 * rather than a `<nav>` landmark; the course picker inside Pieces switches between Pieces and Guitar Foundations.
 */
export function siteNav(): string {
  return `<div class="app-nav"><strong class="app-brand">${PRODUCT}</strong><span class="app-tagline">${TAGLINE}</span></div>`;
}
