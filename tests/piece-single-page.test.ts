import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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

/**
 * The files the page loads before it can do anything: static imports and re-exports only. A dynamic import is its own
 * chunk, fetched when the feature that owns it asks; type-only imports vanish in the build.
 */
const staticallyReachableFrom = (entry: string): Set<string> => {
  const seen = new Set<string>();
  const pending = [entry];
  while (pending.length) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const code = readFileSync(file, 'utf8')
      .replace(/import\s+type\s+[^;]*?;/gs, '')
      .replace(/\bimport\s*\(\s*['"][^'"]+['"]\s*\)/g, '');
    for (const specifier of importedSpecifiers(code)) {
      const next = resolveLocal(file, specifier);
      if (next) pending.push(next);
    }
  }
  return seen;
};
const shippedPath = (file: string) => file.replace(/\\/g, '/');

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

  it('ships a relative PWA manifest and an offline worker that precaches the local CREPE model', () => {
    const manifest = JSON.parse(text('public/manifest.webmanifest'));
    expect(manifest.name).toBe('Clean Take');
    expect(manifest.short_name).toBe('Clean Take');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.background_color).toBe('#121216');
    expect(manifest.theme_color).toBe('#121216');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
      // Relative, so the icon resolves under a GitHub Pages subpath as well as at a domain root.
      expect(icon.src.startsWith('/')).toBe(false);
      expect(exists(`public/${icon.src.replace(/^\.\//, '')}`), icon.src).toBe(true);
    }

    const html = text('index.html');
    expect(html).toContain('<link rel="manifest" href="manifest.webmanifest">');
    expect(html).toContain('<meta name="theme-color" content="#121216">');

    // The worker precaches the pitch ear's whole model, matched against the manifest the build already verifies.
    const sums = JSON.parse(text('public/models/crepe-tiny/SHA256SUMS.json')) as Record<string, string>;
    const worker = text('public/sw.js');
    for (const file of Object.keys(sums)) expect(worker, file).toContain(`./models/crepe-tiny/${file}`);

    // Registration is production-only and waits for load: it never sits on the path that asks for the microphone.
    const entry = text('src/entries/piece.ts');
    expect(entry).toMatch(/import\.meta\.env\.PROD && 'serviceWorker' in navigator/);
    expect(entry).toContain("register('./sw.js'");
  });

  it('describes the unified guitar, piano and singing trainer in its page metadata', () => {
    const html = text('index.html');
    expect(html).toContain('<title>Clean Take · Guitar, piano, and singing practice that listens</title>');
    for (const tag of ['name="description"', 'property="og:title"', 'name="twitter:title"'])
      expect(html, tag).toContain(tag);
    expect(html.toLowerCase()).not.toContain('a guitar course that listens');
    expect(html.toLowerCase()).toContain('guitar, piano, and singing');
  });

  it('keeps the site bar out of the navigation landmark because it holds no links', () => {
    const nav = siteNav();
    expect(nav).toContain('class="app-nav"');
    expect(nav).not.toContain('<nav');
    expect(nav).not.toContain('<a ');
  });

  it('retires the legacy trainer modules and keeps the remaining test-only helper out of the shipped graph', () => {
    const shipped = reachableFrom(resolve(root, 'src/entries/piece.ts'));
    // Sanity check: the walk really reaches the app, so a broken resolver cannot pass by finding nothing.
    for (const file of ['src/piece/main.ts', 'src/piece/audio.ts', 'src/trainer/curriculum.ts'])
      expect(shipped.has(resolve(root, file)), file).toBe(true);
    // The unshipped legacy trainer modules are gone for good.
    for (const file of [
      'src/audio/synth.ts',
      'src/trainer/audio.ts',
      'src/trainer/evidence.ts',
      'src/trainer/session.ts',
      'src/trainer/result.ts',
    ])
      expect(exists(file), file).toBe(false);
    // `src/piece/midi.ts` stays for the notation test but must never enter `dist/`.
    expect(shipped.has(resolve(root, 'src/piece/midi.ts'))).toBe(false);
  });

  it('loads TensorFlow.js only when a take asks for the pitch ear, so a piano boot downloads none of it', () => {
    const boot = staticallyReachableFrom(resolve(root, 'src/entries/piece.ts')),
      page = staticallyReachableFrom(resolve(root, 'src/piece/main.ts'));
    // Sanity checks: the boot graph and the page it loads on demand are both really walked.
    expect(boot.has(resolve(root, 'src/account/boot.ts'))).toBe(true);
    expect(page.has(resolve(root, 'src/piece/audio.ts'))).toBe(true);
    for (const graph of [boot, page])
      expect([...graph].map(shippedPath).some((file) => file.includes('node_modules/@tensorflow/'))).toBe(false);
    // The ear (and the CREPE model behind it) is reached only through audio.ts's dynamic import, never loaded at boot.
    expect(boot.has(resolve(root, 'src/audio/ear.ts'))).toBe(false);
    expect(page.has(resolve(root, 'src/audio/ear.ts'))).toBe(false);
    expect(text('src/piece/audio.ts')).toMatch(/import\(['"]\.\.\/audio\/ear['"]\)/);
  });

  it('ships only redistributable bundled pieces and keeps the private-pack build guard', () => {
    const dir = resolve(root, 'src/piece/packs'),
      packs = readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .map(shippedPath)
        .filter((file) => file.endsWith('.piece.txt') && !file.startsWith('local/'));
    expect(packs.length).toBeGreaterThan(0);
    for (const file of packs)
      // A piece marked "redistributable: no" belongs in the git-ignored local folder, never in the shipped build.
      expect(readFileSync(resolve(dir, file), 'utf8'), file).toMatch(/^redistributable:\s*yes\s*$/m);
    expect(text('vite.config.ts')).toContain("name: 'keep-private-packs-out'");
  });
});
