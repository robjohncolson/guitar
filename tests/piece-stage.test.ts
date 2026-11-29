import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  keyAllowed,
  laneHeight,
  overlayOpen,
  STAGE_INST_BAR,
  statusChip,
  stepFinished,
  todayChip,
} from '../src/piece/stage';
import { contrastRatio, pieceMarkup, settingVisible, VERDICT } from '../src/piece/view';

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The drawer's details sections with their enclosing sections, outermost first. */
function drawerSections(markup: string): Map<string, string[]> {
  const body = markup.slice(markup.indexOf('<div class="drawer-body trainer-secondary">')),
    stack: string[] = [],
    parents = new Map<string, string[]>();
  for (const tag of body.match(/<details\b[^>]*>|<\/details>/g) ?? []) {
    if (tag === '</details>') stack.pop();
    else {
      const id = tag.match(/id="([^"]+)"/)?.[1] ?? '';
      parents.set(id, [...stack]);
      stack.push(id);
    }
  }
  return parents;
}

/** One details element's own markup, nested sections included. */
function drawerBlock(markup: string, id: string): string {
  const start = markup.indexOf(`<details id="${id}"`),
    re = /<details\b[^>]*>|<\/details>/g;
  let depth = 0;
  re.lastIndex = start;
  for (let m = re.exec(markup); m; m = re.exec(markup)) {
    depth += m[0] === '</details>' ? -1 : 1;
    if (depth === 0) return markup.slice(start, m.index + m[0].length);
  }
  return '';
}

/** The opening tag of the label row that holds one settings control. */
function settingRow(markup: string, id: string): string {
  const at = markup.indexOf(`id="${id}"`);
  return markup.slice(markup.lastIndexOf('<label', at), at);
}

describe('status chip', () => {
  it.each([
    [{ keys: true, midi: true, tooLoud: false, calibrated: false }, 'Keys · MIDI', 'Keys', false],
    [{ keys: true, midi: false, tooLoud: true, calibrated: false }, 'Keys', 'Keys', false],
    [{ keys: false, midi: false, tooLoud: true, calibrated: true }, 'Mic too loud', 'Too loud', true],
    [{ keys: false, midi: false, tooLoud: false, calibrated: false }, 'Calibrate', 'Calibrate', true],
    [{ keys: false, midi: true, tooLoud: false, calibrated: true }, 'Mic · calibrated', 'Mic', false],
  ])('%j', (input, long, short, warn) => {
    expect(statusChip(input)).toEqual({ long, short, warn });
  });
});

describe('Today chip', () => {
  it.each([
    [1, 4, 'Today 1 of 4', '1/4', "Today 1 of 4: steps of today's practice done"],
    [0, 4, 'Today 0 of 4', '0/4', "Today 0 of 4: steps of today's practice done"],
    [4, 4, 'Today 4 of 4', '4/4', "Today 4 of 4: steps of today's practice done"],
    [6, 4, 'Today 4 of 4', '4/4', "Today 4 of 4: steps of today's practice done"],
    [0, 0, 'Today', 'Today', "Today's practice"],
  ])('%i of %i', (done, total, long, short, label) => {
    expect(todayChip(done, total)).toEqual({ long, short, warn: false, label });
  });
});

describe('overlay guard', () => {
  it.each([
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [true, true, true],
  ])('drawer %s, popover %s -> open %s', (drawer, popover, open) => expect(overlayOpen(drawer, popover)).toBe(open));
  it.each([
    [true, 'Space', false],
    [true, 'ArrowUp', false],
    [true, 'ArrowDown', false],
    [true, 'ArrowLeft', false],
    [true, 'ArrowRight', false],
    [true, 'KeyZ', false],
    [true, 'KeyQ', false],
    [true, 'Digit2', false],
    [true, 'Escape', true],
    [false, 'Space', true],
    [false, 'ArrowUp', true],
    [false, 'KeyZ', true],
    [false, 'Escape', true],
  ])('open %s, %s -> allowed %s', (open, code, allowed) => expect(keyAllowed(open, code)).toBe(allowed));
});

describe('accessibility invariants', () => {
  it('gives every button in the page shell an explicit type', () => {
    const buttons = pieceMarkup().match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(20);
    for (const button of buttons) expect(button, button).toContain('type="button"');
  });

  it('points the three header buttons at the one menu dialog and starts it closed', () => {
    const markup = pieceMarkup();
    for (const id of ['piece-menu', 'piece-today-chip', 'piece-status-chip']) {
      const tag = markup.match(new RegExp(`<button id="${id}"[^>]*>`))?.[0] ?? '';
      expect(tag, id).toContain('aria-controls="piece-drawer"');
      expect(tag, id).toContain('aria-expanded="false"');
    }
  });

  it('keeps the muted verdict colours at WCAG AA on the stage and result backgrounds', () => {
    for (const background of ['#171f1b', '#202a22'])
      for (const verdict of ['cannot-check', 'unchecked'])
        expect(contrastRatio(VERDICT[verdict], background), `${verdict} on ${background}`).toBeGreaterThanOrEqual(4.5);
  });

  it('ships the raised muted colours through the design tokens and no lower-contrast leftover', () => {
    expect(source('src/piece/view.ts')).not.toContain('#6f7d72');
    expect(source('src/styles.css')).not.toContain('#80927f');
    expect(source('src/styles.css')).toContain('--muted: #9a98a8');
    expect(source('src/piece/styles.css')).not.toContain('#7f8f78');
    expect(source('src/piece/styles.css')).toContain('var(--muted)');
  });

  it('keeps the legacy green-on-black palette out of the core stylesheets', () => {
    for (const file of ['src/styles.css', 'src/piece/hud.css', 'src/piece/stage.css', 'src/piece/styles.css']) {
      const css = source(file).toLowerCase();
      for (const hex of ['#131715', '#19211c', '#212823', '#c8d8a7'])
        expect(css, `${hex} in ${file}`).not.toContain(hex);
    }
  });

  it('shows a focus ring on links, text areas and the add panel cards', () => {
    expect(source('src/styles.css')).toMatch(/a:focus-visible,\s*textarea:focus-visible/);
    for (const file of ['src/piece/add-panel.css', 'src/piece/reader.css'])
      expect(source(file), file).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/);
    expect(source('src/piece/add-panel.css')).not.toMatch(/\.add-report:focus\s*\{\s*outline:\s*none/);
    expect(source('src/piece/reader.css')).not.toMatch(/\.add-reader-card:focus\s*\{\s*outline:\s*none/);
  });
});

describe('streamlined stage and top bar', () => {
  it('starts the site bar inside the menu drawer, never above the stage top bar', () => {
    const page = pieceMarkup();
    const nav = page.indexOf('class="app-nav"');
    const tools = page.indexOf('id="piece-drawer-tools"');
    const topbar = page.indexOf('class="trainer-header topbar"');
    expect(nav).toBeGreaterThan(tools);
    expect(nav).toBeGreaterThan(topbar);
    expect(page.slice(0, topbar)).not.toContain('app-nav');
  });

  it('keeps one coaching strip above Start practice: last take lives inside next take', () => {
    const page = pieceMarkup();
    const next = page.indexOf('id="piece-next-take"');
    const last = page.indexOf('id="piece-last-take"');
    const actions = page.indexOf('class="trainer-actions"');
    const head = page.indexOf('class="practice-state"');
    expect(last).toBeGreaterThan(next);
    expect(last).toBeLessThan(actions);
    expect(page.slice(0, head)).not.toContain('id="piece-last-take"');
  });

  it('moves Loop bars out of the stage dock and into Practice tools in the menu', () => {
    const page = pieceMarkup();
    const tools = page.indexOf('id="piece-practice-tools"');
    const loop = page.indexOf('id="piece-loop-bars"');
    const dock = page.indexOf('<div class="dock">');
    const drawer = page.indexOf('id="piece-drawer"');
    expect(tools).toBeGreaterThan(drawer);
    expect(loop).toBeGreaterThan(tools);
    expect(page.slice(dock, drawer)).not.toContain('id="piece-loop-bars"');
    expect(page.slice(tools, page.indexOf('</details>', tools))).toContain('id="piece-loop-bars"');
  });

  it('leaves Start practice as the one visually prominent primary action', () => {
    const page = pieceMarkup();
    expect(page.match(/class="[^"]*\bprimary\b[^"]*"/g) ?? []).toHaveLength(1);
    expect(page).toMatch(/id="piece-start"[^>]*class="primary"/);
  });

  it('hides the keyboard hint on phones and on touch screens', () => {
    const css = source('src/piece/stage.css');
    expect(css).toMatch(/@media \(max-width: 700px\)[\s\S]*?main\.piece \.act-keys\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(hover: none\)[\s\S]*?main\.piece \.act-keys\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 700px\)[\s\S]*?main\.piece > \.app-nav\s*\{[^}]*display:\s*none/);
  });
});

describe('five-group menu drawer', () => {
  const page = pieceMarkup(),
    sections = drawerSections(page),
    top = [...sections].filter(([, parents]) => parents.length === 0).map(([id]) => id);

  it('keeps five focused top-level groups', () => {
    expect(top).toEqual(['piece-today', 'piece-course', 'piece-setup', 'piece-settings', 'piece-add']);
  });

  it('folds the practice log, the finish summary and last take into Today, and Reset into Backup', () => {
    expect(page).not.toContain('id="piece-journal"');
    const today = drawerBlock(page, 'piece-today');
    expect(today).toContain('id="piece-session-history"');
    expect(today).toContain('id="piece-journal-list"');
    expect(today).toContain('id="piece-finish"');
    expect(today).toContain('id="piece-session"');
    expect(today).toContain('id="piece-last"');
    expect(drawerBlock(page, 'piece-backup')).toContain('id="piece-reset"');
    expect(sections.get('piece-session-history')).toEqual(['piece-today']);
  });

  it('nests map, practice tools, about, shortcuts and backup under their group', () => {
    const course = drawerBlock(page, 'piece-course');
    expect(course).toContain('id="piece-map"');
    expect(course).toContain('id="piece-practice-tools"');
    expect(drawerBlock(page, 'piece-setup')).toContain('id="piece-about"');
    expect(drawerBlock(page, 'piece-settings')).toContain('id="piece-keys"');
    expect(drawerBlock(page, 'piece-add')).toContain('id="piece-backup"');
    expect(drawerBlock(page, 'piece-add')).toContain('id="piece-add-body"');
  });

  it('drops the redundant Foundations button since the picker already lists the course', () => {
    expect(page).not.toContain('id="piece-foundations"');
    expect(source('src/piece/main.ts')).not.toContain("el('piece-foundations')");
    expect(source('src/piece/main.ts')).toContain('(13 lessons)');
  });

  it('opens a nested section’s ancestors so review and finish never open out of sight', () => {
    expect(source('src/piece/main.ts')).toMatch(
      /function openSection\(id: string\): void \{[\s\S]*?node instanceof HTMLDetailsElement[\s\S]*?\.open = true/,
    );
    expect(source('src/piece/main.ts')).toContain('if (section) openSection(section);');
  });
});

describe('sound & timing by instrument', () => {
  const page = pieceMarkup();

  it.each([
    [undefined, 'piano', true],
    [undefined, 'guitar', true],
    ['piano', 'piano', true],
    ['piano', 'guitar', false],
    ['guitar', 'guitar', true],
    ['guitar', 'piano', false],
  ] as const)('settingVisible(%s, %s) -> %s', (inst, instrument, visible) =>
    expect(settingVisible(inst, instrument)).toBe(visible),
  );

  it('marks the piano-only and guitar-only rows', () => {
    for (const id of ['piece-piano', 'piece-effects', 'piece-midi-sound', 'piece-check-pitch'])
      expect(settingRow(page, id), id).toContain('data-inst="piano"');
    expect(page.match(/<div id="piece-tuner"[^>]*>/)?.[0] ?? '').toContain('data-inst="guitar"');
  });

  it('leaves shared rows and the visible calibrate button without an instrument', () => {
    for (const id of ['piece-goal', 'piece-volume', 'piece-click', 'piece-first-demo'])
      expect(settingRow(page, id), id).not.toContain('data-inst');
    const calibration = page.slice(page.indexOf('class="calibration"'), page.indexOf('id="piece-settings-advanced"'));
    expect(calibration).toContain('id="piece-calibrate"');
    expect(calibration).not.toContain('data-inst');
  });

  it('tucks input processing, timing leniency, manual offset and the honesty prose into a closed disclosure', () => {
    const advanced = drawerBlock(page, 'piece-settings-advanced');
    expect(advanced).toBeTruthy();
    expect(page.match(/<details id="piece-settings-advanced"[^>]*>/)?.[0] ?? '').not.toContain('open');
    for (const id of ['piece-offset', 'piece-use-offset', 'piece-output', 'piece-leniency'])
      expect(advanced, id).toContain(`id="${id}"`);
    expect(advanced).toContain('class="honesty"');
    const plain = drawerBlock(page, 'piece-settings').replace(advanced, '');
    for (const id of ['piece-offset', 'piece-use-offset', 'piece-output', 'piece-leniency'])
      expect(plain, id).not.toContain(`id="${id}"`);
  });

  it('repaints the split in both applyInput and pressCourse', () => {
    const main = source('src/piece/main.ts');
    expect(main).toContain("querySelectorAll<HTMLElement>('#piece-settings [data-inst]')");
    expect(main).toMatch(/function applyInput\(\): void \{[\s\S]*?paintSettings\(\);/);
    expect(main).toMatch(/const pressCourse = \(\) => \{[\s\S]*?paintSettings\(\);/);
  });

  it('stacks settings rows with 44 px controls at phone widths', () => {
    const css = source('src/piece/styles.css');
    expect(css).toMatch(
      /@media \(max-width: 430px\)[\s\S]*?main\.piece #piece-settings > label[\s\S]*?\{[^}]*flex-direction:\s*column/,
    );
    expect(css).toMatch(
      /@media \(max-width: 430px\)[\s\S]*?main\.piece #piece-settings button\s*\{[^}]*min-height:\s*44px/,
    );
  });
});

describe('slimmer phone stage', () => {
  it.each([
    [360, 640, 236, 196, 180],
    [390, 844, 236, 196, 300],
    [430, 932, 236, 196, 300],
  ])('%i×%i leaves the lane room under the folded header', (w, vh, laneTop, below, h) => {
    expect(w).toBeGreaterThanOrEqual(360);
    expect(laneHeight({ phone: true, vh, laneTop, below, card: false, notice: false })).toBe(h);
  });
});

describe('lane height', () => {
  const phone = (vh: number, laneTop: number, below: number, card = false) =>
    laneHeight({ phone: true, vh, laneTop, below, card, notice: false });
  const desk = (vh: number, laneTop: number, below: number, card = false, notice = false) =>
    laneHeight({ phone: false, vh, laneTop, below, card, notice });
  it.each([
    // vh, lane top, sticky block -> height
    [844, 301, 205, 300], // clamp(180, 344, 300) = 300 and 844 - 301 - 205 - 8 = 330
    [844, 301, 255, 280], // the sticky block is taller: fit wins
    [844, 405, 205, 226], // welcome card above
    [664, 301, 205, 180], // clamp(180, 164, 300) = 180
    [700, 250, 200, 200], // 100dvh - 500
    [844, 600, 205, 180], // never under 180
  ])('phone %i tall, lane at %i, block %i -> %i', (vh, top, below, h) => expect(phone(vh, top, below)).toBe(h));
  it('takes all the room on a phone while something plays', () => {
    expect(
      laneHeight({ phone: true, vh: 664, laneTop: 60, below: 80, card: false, notice: false, running: true }),
    ).toBe(516);
    expect(
      laneHeight({ phone: true, vh: 400, laneTop: 60, below: 200, card: false, notice: false, running: true }),
    ).toBe(180);
  });
  it('collapses to 160 while a result card is open on a phone', () => {
    expect(phone(844, 301, 205, true)).toBe(160);
    expect(phone(664, 301, 400, true)).toBe(160);
  });
  it.each([
    // vh, lane top, Start below the lane, card, notice -> height
    [800, 366, 72, false, false, 354],
    [800, 286, 72, false, false, 434],
    [1000, 286, 72, false, false, 440], // min(440, 640, 634)
    [800, 366, 134, false, true, 292],
    [800, 366, 300, true, false, 250], // floor 250 with a card
    [800, 500, 72, false, false, 300], // floor 300
    [600, 200, 72, false, false, 300], // 100vh - 360 = 240, floored at 300
  ])('desktop %i tall, lane at %i, %i below -> %i', (vh, top, below, card, notice, h) =>
    expect(desk(vh, top, below, card, notice)).toBe(h),
  );
});

describe('layout at phone and laptop viewports', () => {
  /** The phone's measured lane top: top bar, the compact instrument bar, and the idle HUD. */
  const phoneTop = 52 + STAGE_INST_BAR + 160,
    phoneBelow = 177,
    phone = (vh: number, extra: { card?: boolean; running?: boolean; laneTop?: number; below?: number } = {}) =>
      laneHeight({
        phone: true,
        vh,
        laneTop: extra.laneTop ?? phoneTop,
        below: extra.below ?? phoneBelow,
        card: extra.card ?? false,
        notice: false,
        running: extra.running,
      });

  it('budgets the compact instrument bar inside the measured lane top', () => {
    expect(STAGE_INST_BAR).toBe(48);
    // Three 44 px pills and 2 px above and below: the bar the CSS renders.
    expect(44 + 2 + 2).toBe(STAGE_INST_BAR);
  });

  it.each([
    [360, 640],
    [390, 844],
    [430, 932],
  ])('%i×%i keeps the idle lane on the screen', (w, vh) => {
    const h = phone(vh);
    expect(w).toBeGreaterThanOrEqual(360);
    expect(h).toBeGreaterThanOrEqual(180);
    expect(h).toBeLessThanOrEqual(300);
    expect(phoneTop + h + phoneBelow).toBeLessThanOrEqual(vh);
  });

  it.each([
    [360, 640],
    [390, 844],
    [430, 932],
  ])('%i×%i lets the lane take the room while something plays', (w, vh) => {
    // While running the HUD folds away: only the top bar and the instrument bar stay above the lane.
    const top = 52 + STAGE_INST_BAR,
      below = 78,
      h = phone(vh, { running: true, laneTop: top, below });
    expect(w).toBeGreaterThanOrEqual(360);
    expect(h).toBeGreaterThanOrEqual(180);
    expect(top + h + below).toBeLessThanOrEqual(vh);
  });

  it.each([
    [360, 640],
    [390, 844],
    [430, 932],
  ])('%i×%i collapses to 160 behind a result card without overflow', (w, vh) => {
    const h = phone(vh, { card: true });
    expect(w).toBeGreaterThanOrEqual(360);
    expect(h).toBe(160);
    expect(phoneTop + h + phoneBelow).toBeLessThanOrEqual(vh);
  });

  it('keeps a laptop lane inside 1280×800 idle, open card and notice', () => {
    const laneTop = 52 + STAGE_INST_BAR + 190,
      desk = (below: number, card: boolean, notice: boolean) =>
        laneHeight({ phone: false, vh: 800, laneTop, below, card, notice });
    for (const [h, below] of [
      [desk(72, false, false), 72],
      [desk(134, true, false), 134],
      [desk(134, false, true), 134],
    ]) {
      expect(h).toBeGreaterThanOrEqual(250);
      expect(h).toBeLessThanOrEqual(440);
      expect(laneTop + h + below).toBeLessThanOrEqual(800);
    }
    expect(desk(72, false, false)).toBe(430);
  });
});

describe('type and spacing scale', () => {
  it('defines one scale in hud.css and applies it across the stage chrome', () => {
    const hud = source('src/piece/hud.css'),
      stage = source('src/piece/stage.css');
    for (const token of [
      '--fs-xs:',
      '--fs-sm:',
      '--fs-base:',
      '--fs-lg:',
      '--fs-xl:',
      '--sp-1:',
      '--sp-2:',
      '--sp-3:',
      '--sp-4:',
      '--sp-5:',
      '--tap:',
    ])
      expect(hud, token).toContain(`${token} `);
    for (const selector of ['topbar', 'stage-inst', 'hud', 'next-take', 'result-card', 'drawer'])
      expect(stage, selector).toMatch(new RegExp(`main\\.piece \\.?${selector}\\b`));
    expect(stage).toMatch(/main\.piece \.stage-inst\s*\{[^}]*padding:\s*2px var\(--sp-4\)/);
    expect(stage).toMatch(/main\.piece \.hud\s*\{[^}]*padding:\s*var\(--sp-1\) var\(--sp-4\)/);
    expect(hud).toMatch(/main\.piece \.eyebrow\s*\{[^}]*font-size:\s*var\(--fs-xs\)/);
    expect(hud).toMatch(/main\.piece \.next-text\s*\{[^}]*font-size:\s*var\(--fs-lg\)/);
  });

  it('guards 360–430 px widths and keeps 44 px tap targets', () => {
    const stage = source('src/piece/stage.css'),
      hud = source('src/piece/hud.css');
    expect(stage).toMatch(/@media \(max-width: 430px\)[\s\S]*?\{[^}]*min-width:\s*0/);
    expect(stage).toMatch(/@media \(max-width: 430px\)[\s\S]*?overflow-wrap:\s*anywhere/);
    expect(stage).toMatch(/main\.piece \.stage-inst button\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(stage).toMatch(
      /main\.piece \.drawer :is\(button, a, select, input\[type='number'\]\)\s*\{[^}]*min-height:\s*var\(--tap\)/,
    );
    expect(stage).toMatch(/main\.piece \.drawer \.course-lesson\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(hud).toMatch(/main\.piece \.result-details > summary\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(hud).toMatch(/main\.piece \.result-card > \*,[\s\S]*?min-width:\s*0/);
  });
});

describe('calm result card', () => {
  it('wraps the timing and note details in a disclosure that starts closed', () => {
    const page = pieceMarkup(),
      tag = page.match(/<details id="piece-details-disclosure"[^>]*>/)?.[0] ?? '',
      start = page.indexOf('<details id="piece-details-disclosure"'),
      block = page.slice(start, page.indexOf('</details>', start));
    expect(tag).toContain('class="result-details"');
    expect(tag).not.toContain('open');
    expect(block).toContain('<summary>See timing &amp; note details</summary>');
    expect(block).toContain('id="piece-take-details"');
    for (const id of ['piece-metrics', 'piece-wins', 'piece-strip', 'piece-verdicts', 'piece-details'])
      expect(block, id).toContain(`id="${id}"`);
  });

  it('puts the score and the comfort answer before the collapsed details', () => {
    const page = pieceMarkup(),
      score = page.indexOf('id="piece-score"'),
      answer = page.indexOf('<div class="answer">'),
      second = page.indexOf('class="card-secondary"'),
      details = page.indexOf('id="piece-details-disclosure"');
    expect(score).toBeGreaterThan(-1);
    expect(answer).toBeGreaterThan(score);
    expect(second).toBeGreaterThan(answer);
    expect(details).toBeGreaterThan(second);
    expect(page.slice(details, page.indexOf('</details>', details))).not.toContain('class="answer"');
  });

  it('keeps the details on the card on phones and closes them for every new take', () => {
    const main = source('src/piece/main.ts'),
      css = source('src/piece/hud.css');
    expect(main).toContain("el<HTMLDetailsElement>('piece-details-disclosure').open = false");
    expect(main).not.toContain('piece-last-slot');
    expect(main).not.toContain('function placeDetails');
    expect(css).toMatch(/\.result-details > summary\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/@media \(min-width: 701px\)[\s\S]*?\.result-details\s*\{[^}]*grid-area:\s*details/);
  });
});

describe("Next in today's plan on stage", () => {
  it.each([
    ['done', false, true],
    ['learned', false, true],
    ['practising', true, true],
    ['practising', false, false],
    ['new', false, false],
    ['due', false, false],
    ['covered', false, false],
  ] as const)('%s, placed %s -> %s', (state, placed, show) => expect(stepFinished(state, placed)).toBe(show));
});

describe('timing leniency', () => {
  it('scales the on-time window and never reaches the pairing reach', async () => {
    const { setLeniency, timingWindow } = await import('../src/piece/grade');
    setLeniency('standard');
    expect(timingWindow(60 / 33)).toBeCloseTo(0.13);
    setLeniency('relaxed');
    expect(timingWindow(60 / 33)).toBeCloseTo(0.208);
    setLeniency('loose');
    expect(timingWindow(60 / 33)).toBeCloseTo(0.286);
    setLeniency('loose');
    expect(timingWindow(0.25)).toBeLessThan(0.25 * 0.45);
    setLeniency('relaxed');
  });
});

describe('the desktop lane floor', () => {
  const view = { phone: false, vh: 800, laneTop: 370, below: 160, card: false, notice: false };
  it('keeps the usual 300 minimum unless a stage asks for a lower floor', () => {
    expect(laneHeight(view)).toBe(300);
    expect(laneHeight({ ...view, floor: 220 })).toBe(262);
  });
  it('lets the Choir shorten the lane to fit Start, but never under its floor', () => {
    expect(laneHeight({ ...view, floor: 220, below: 400 })).toBe(220);
    expect(laneHeight({ ...view, floor: 220, vh: 1400, laneTop: 100, below: 100 })).toBe(440);
  });
  it('ignores the floor on a phone', () => {
    expect(laneHeight({ ...view, phone: true, floor: 100 })).toBe(laneHeight({ ...view, phone: true }));
  });
});
