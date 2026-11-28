import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

// One app page: `/` is Clean Take (Pieces + Guitar Foundations); `/piece.html` is only a static redirect.
const text = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path: string) => existsSync(new URL(`../${path}`, import.meta.url));

describe('one Clean Take page', () => {
  it('loads the unified app from index.html and never the retired Trainer entry', () => {
    const html = text('index.html');
    expect(html).toContain('src="/src/entries/piece.ts"');
    expect(html).not.toContain('entries/trainer');
  });

  it('replaces the old pieces page with a relative redirect that keeps the query and hash', () => {
    const html = text('public/piece.html');
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=./" />');
    expect(html).toMatch(/location\.replace\('\.\/' \+ location\.search \+ location\.hash\)/);
    // The fallback link is relative, so it works at a domain root and under a subpath.
    expect(html).toContain('<a href="./">');
    expect(html).not.toMatch(/(?:href|url)=["']?\/(?!\/)/);
    expect(exists('piece.html')).toBe(false);
  });

  it('keeps the play notice pointing at the one page', () => {
    const html = text('public/play.html');
    expect(html).toContain('<a href="./">Clean Take</a>');
    expect(html).not.toContain('piece.html');
  });

  it('builds a single HTML entry and ships no trainer page or shared trainer stylesheet', () => {
    expect(text('vite.config.ts')).not.toMatch(/piece\.html|trainer:\s*'index\.html'/);
    expect(exists('src/entries/trainer.ts')).toBe(false);
    expect(exists('src/trainer/main.ts')).toBe(false);
    expect(exists('src/trainer/view.ts')).toBe(false);
    expect(exists('src/trainer/styles.css')).toBe(false);
    expect(text('src/piece/main.ts')).not.toContain("import '../trainer/styles.css'");
  });
});
