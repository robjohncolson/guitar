import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteNav } from '../src/ui/nav';

// One app page: `/` is Clean Take (Pieces + Guitar Foundations); `/piece.html` is only a static redirect.
const text = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path: string) => existsSync(new URL(`../${path}`, import.meta.url));

const root = fileURLToPath(new URL('..', import.meta.url));

/** Every module specifier a TypeScript source names: static imports/re-exports, side-effect and dynamic imports. */
const importedSpecifiers = (code: string): string[] => {
  const found: string[] = [];
  for (const pattern of [
    /\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ])
    for (const match of code.matchAll(pattern)) found.push(match[1]!);
  return found;
};

const resolveLocal = (from: string, specifier: string): string | undefined => {
  if (!specifier.startsWith('.')) return undefined;
  const base = resolve(dirname(from), specifier.replace(/[?#].*$/, ''));
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, resolve(base, 'index.ts')])
    if (existsSync(candidate)) return candidate;
  return undefined;
};

/** Walk relative imports from an entry file, the way the bundler follows them, and return every file reached. */
const reachableFrom = (entry: string): Set<string> => {
  const seen = new Set<string>();
  const pending = [entry];
  while (pending.length) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    for (const specifier of importedSpecifiers(readFileSync(file, 'utf8'))) {
      const next = resolveLocal(file, specifier);
      if (next) pending.push(next);
    }
  }
  return seen;
};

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

  it('loads its favicon relatively so it works under a GitHub Pages subpath', () => {
    const html = text('index.html');
    expect(html).toContain('href="favicon.svg"');
    expect(html).not.toContain('/favicon.svg');
  });

  it('describes the unified guitar and piano trainer in its page metadata', () => {
    const html = text('index.html');
    expect(html).toContain('<title>Clean Take · Guitar and piano practice that listens</title>');
    for (const tag of ['name="description"', 'property="og:title"', 'name="twitter:title"'])
      expect(html, tag).toContain(tag);
    expect(html.toLowerCase()).not.toContain('a guitar course that listens');
    expect(html.toLowerCase()).toContain('guitar and piano');
  });

  it('keeps the site bar out of the navigation landmark because it holds no links', () => {
    const nav = siteNav();
    expect(nav).toContain('class="app-nav"');
    expect(nav).not.toContain('<nav');
    expect(nav).not.toContain('<a ');
  });

  it('keeps the legacy test-only modules out of the shipped import graph', () => {
    const shipped = reachableFrom(resolve(root, 'src/entries/piece.ts'));
    // Sanity check: the walk really reaches the app, so a broken resolver cannot pass by finding nothing.
    for (const file of ['src/piece/main.ts', 'src/piece/audio.ts', 'src/trainer/curriculum.ts'])
      expect(shipped.has(resolve(root, file)), file).toBe(true);
    // These modules stay only for the legacy tests; none may enter `dist/`.
    for (const file of [
      'src/audio/synth.ts',
      'src/trainer/audio.ts',
      'src/trainer/evidence.ts',
      'src/trainer/session.ts',
      'src/trainer/result.ts',
      'src/piece/midi.ts',
    ])
      expect(shipped.has(resolve(root, file)), file).toBe(false);
  });
});
