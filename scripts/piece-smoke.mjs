// Real Chrome, native worklets, the analysis worker and (for guitar) actual CREPE. Input is recorded piano and guitar notes
// scheduled where an exactly timed player would sound them; the expected scores here are written independently of the app.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromeSession, pause } from './chrome-session.mjs';
const origin = process.env.SMOKE_ORIGIN || 'http://127.0.0.1:4173';
const piano = JSON.parse(await readFile(new URL('../tests/fixtures/piano-notes.json', import.meta.url), 'utf8'));
const pianoWav = (await readFile(new URL('../tests/fixtures/piano-notes.wav', import.meta.url))).toString('base64');
const guitar = JSON.parse(await readFile(new URL('../tests/fixtures/guitar-plucks.json', import.meta.url), 'utf8'));
const guitarWav = (await readFile(new URL('../tests/fixtures/guitar-plucks.wav', import.meta.url))).toString('base64');
await mkdir(new URL('../smoke-artifacts/', import.meta.url), { recursive: true });
const browser = await chromeSession(),
  { send, evaluate, until } = browser,
  results = [];
try {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    window.__piece = { contexts: [], records: [], tracks: [], errors: [], calibration: false, delay: 0.12, scenario: 'clean', score: [] };
    const Context = AudioContext, Worklet = AudioWorkletNode, connect = AudioNode.prototype.connect;
    window.AudioContext = class extends Context { constructor(...a) { super(...a); __piece.contexts.push(this); } };
    const decode = (b64, rate, each, list) => { const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), view = new DataView(bytes.buffer); return { rate, each, list, sample: (n, i) => view.getInt16(44 + 2 * (n * each + i), true) / 32768 }; };
    const pianoData = decode(${JSON.stringify(pianoWav)}, ${piano.rate}, ${Math.round(piano.rate * piano.secondsPerNote)}, ${JSON.stringify(piano.midis)});
    const guitarData = decode(${JSON.stringify(guitarWav)}, ${guitar.rate}, ${Math.round(guitar.rate * guitar.secondsPerPluck)}, ${JSON.stringify(guitar.midis)});
    navigator.mediaDevices.getUserMedia = async () => {
      const context = __piece.contexts[0], destination = context.createMediaStreamDestination();
      __piece.mic = destination; __piece.tracks.push(...destination.stream.getTracks());
      destination.stream.getAudioTracks().forEach(track => { const s = track.getSettings.bind(track); track.getSettings = () => ({ ...s(), deviceId: 'recorded-test-input' }); });
      return destination.stream;
    };
    AudioNode.prototype.connect = function (destination, ...args) {
      const result = connect.call(this, destination, ...args);
      if (destination === this.context.destination && __piece.calibration && __piece.mic) { const d = this.context.createDelay(); d.delayTime.value = __piece.delay; connect.call(this, d); connect.call(d, __piece.mic); }
      return result;
    };
    __piece.play = (data, midi, at, length, noise) => {
      const context = __piece.contexts[0], base = data.list.includes(midi) ? midi : data.list.reduce((a, b) => Math.abs(a - midi) < Math.abs(b - midi) ? a : b), n = data.list.indexOf(base);
      const buffer = context.createBuffer(1, data.each, data.rate), out = buffer.getChannelData(0); let seed = 5;
      for (let i = 0; i < data.each; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; out[i] = noise ? ((seed >>> 0) / 4294967296 - 0.5) * 0.4 * Math.exp(-i / (data.rate * 0.03)) : data.sample(n, i); }
      const source = context.createBufferSource(), gain = context.createGain(); source.buffer = buffer; source.playbackRate.value = noise ? 1 : 2 ** ((midi - base) / 12);
      gain.gain.setValueAtTime(1, at); gain.gain.setValueAtTime(1, at + length); gain.gain.linearRampToValueAtTime(0, at + length + 0.08);
      source.connect(gain).connect(__piece.mic); source.start(at); source.stop(at + length + 0.1);
    };
    __piece.feed = command => {
      if (__piece.calibration || __piece.scenario === 'silence') return;
      const context = __piece.contexts[0], playAt = command.startFrame / context.sampleRate + 0.5, offset = __piece.delay - (context.outputLatency || context.baseLatency || 0);
      for (const [beat, midis, length, kind] of __piece.score) for (const midi of midis) {
        const sounding = __piece.scenario === 'wrong' && beat === 10 && midi === 61 ? 60 : midi;
        __piece.play(kind === 'guitar' || kind === 'strum' ? guitarData : pianoData, sounding, playAt + beat * __piece.period + offset + (kind === 'piano' ? (midi % 3) * 0.006 : 0), length * __piece.period, kind === 'strum');
      }
    };
    window.AudioWorkletNode = class extends Worklet {
      constructor(context, name, ...args) {
        super(context, name, ...args); this.addEventListener('processorerror', () => __piece.errors.push(name));
        if (name === 'guitar-looper') { const post = this.port.postMessage.bind(this.port); this.port.postMessage = message => { if (message.type === 'record') { __piece.records.push(message); __piece.feed(message); } post(message); }; }
      }
    };
  `,
  });
  await send('Page.navigate', { url: `${origin}/piece.html` });
  await until("document.readyState === 'complete' && location.pathname.endsWith('/piece.html')", 30000);
  // Step 9a: an old-format guitar-course record and a version 1 Pieces save are copied once by the real boot path.
  await evaluate(`
    localStorage.setItem('guitar.trainer.v1', JSON.stringify({ version: 1, selected: 'pulse', skills: {
      pulse: { bpm: 70, best: 60, support: 1, clean: 2, hard: 0, attempts: 5, mastered: false, due: 0, last: 1000, interval: 0 }
    }, history: [] }));
    localStorage.setItem('piece.trainer.v1', JSON.stringify({ version: 1, units: {} }));
  `);
  await send('Page.reload');
  await until("JSON.parse(localStorage.getItem('piece.trainer.v1') || '{}').version === 2", 30000);
  assert.equal(
    await evaluate("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['foundations|pulse']?.rung"),
    2,
    'the old guitar-course record was copied into a Foundations step',
  );
  assert.ok(await evaluate("localStorage.getItem('guitar.trainer.v1')"), 'the old guitar-course record is kept');
  assert.ok(await evaluate("localStorage.getItem('piece.trainer.v1.backup.v1')"), 'the version 1 copy is kept');
  // Since Foundations became the top built-in course, a fresh browser opens it. Choose it through the picker explicitly.
  await until("document.getElementById('piece-title')?.textContent === 'Guitar Foundations'", 30000);
  const migratedRow = await evaluate("document.querySelector('#course-list [data-unit=\"pulse\"]')?.textContent ?? ''");
  assert.match(migratedRow, /70 BPM/, 'the Foundations lesson shows the migrated tempo');
  // Back to a clean browser for the rest of the run.
  await evaluate('localStorage.clear()');
  await send('Page.reload');
  await until("document.getElementById('piece-title')?.textContent === 'Guitar Foundations'", 30000);
  await evaluate(
    "{ const s = document.getElementById('piece-select'); s.value = 'foundations'; s.dispatchEvent(new Event('change')); }",
  );
  await until("document.getElementById('piece-title')?.textContent === 'Guitar Foundations'");
  assert.equal(
    await evaluate("document.querySelectorAll('#course-list [data-unit]').length"),
    13,
    'Foundations has 13 lessons',
  );
  assert.equal(
    await evaluate("document.querySelectorAll('#course-list .course-stage').length"),
    6,
    'Foundations has 6 stages',
  );
  assert.match(await evaluate("document.getElementById('piece-verified').textContent"), /6 stages/);
  await evaluate(
    "document.getElementById('piece-settings').open = true; __piece.calibration = true; document.getElementById('piece-calibrate').click()",
  );
  await until("document.getElementById('piece-calibration-feedback').textContent.startsWith('Timing measured')", 20000);
  await evaluate('__piece.calibration = false');
  const stored = await evaluate("JSON.parse(localStorage.getItem('piece.trainer.v1'))");
  assert.equal(stored.calibrated, true);
  console.log(JSON.stringify({ phase: 'calibrated on Foundations', offset: stored.offset }));
  // Independent score of bars 1-4, left hand: [beat, midis, beats held].
  const intro = [
    [0, [43], 3],
    [1, [59, 62, 66], 2],
    [3, [38], 3],
    [4, [57, 61, 66], 2],
    [6, [43], 3],
    [7, [59, 62, 66], 2],
    [9, [38], 3],
    [10, [57, 61, 66], 2],
  ].map((x) => [...x, 'piano']);
  const take = async (scenario, setup, during, button = 'piece-start') => {
    const before = await evaluate("document.getElementById('piece-trace').href");
    await evaluate(
      `__piece.scenario = ${JSON.stringify(scenario)}; ${setup ?? ''}; document.getElementById('${button}').click()`,
    );
    if (during) await during();
    await until(
      `document.getElementById('piece-trace').href.startsWith('blob:') && document.getElementById('piece-trace').href !== ${JSON.stringify(before)}`,
      120000,
    );
    const trace = await evaluate("fetch(document.getElementById('piece-trace').href).then(r => r.json())");
    assert.equal(
      await evaluate("__piece.tracks.every(t => t.readyState === 'ended')"),
      true,
      'Mic stayed open after a take',
    );
    results.push({ scenario, ...trace });
    return trace;
  };
  // An answer starts the next take by itself, and Start will not drop an unanswered take: stop the automatic take so each scenario starts its own.
  // A struggling answer may instead offer trouble-spot choices; "Next take as usual" is the old flow.
  const halt = async () => {
    await until(
      "(!document.getElementById('piece-choices')?.hidden && !!document.querySelector('#piece-choices button[data-choice=next]')) || !document.getElementById('piece-stop').disabled",
    );
    if (
      await evaluate(
        "!document.getElementById('piece-choices')?.hidden && !!document.querySelector('#piece-choices button[data-choice=next]')",
      )
    )
      await evaluate("document.querySelector('#piece-choices button[data-choice=next]').click()");
    await until("!document.getElementById('piece-stop').disabled");
    await evaluate("document.getElementById('piece-stop').click()");
    await until("document.getElementById('piece-stop').disabled && !document.getElementById('piece-start').disabled");
  };
  const answer = async (id) => {
    await evaluate(`document.getElementById('${id}').click()`);
    await halt();
  };
  const select = async (id, bpm) => {
    await evaluate(`document.querySelector('[data-unit="${id}"]').click()`);
    if (bpm)
      await evaluate(
        `{ const b = document.getElementById('piece-bpm'); b.value = '${bpm}'; b.dispatchEvent(new Event('input')); }`,
      );
    // Hear it once (then stop) so the next take starts with the count-in, not a demonstration. The first Hear it can leave the page
    // unpainted for a moment (the piano recordings decode and the lane draws its first frames), so wait until the page shows it is
    // playing before pressing Stop, then until it is idle again.
    await evaluate("document.getElementById('piece-demo').click()");
    await until("!document.getElementById('piece-stop').disabled");
    await evaluate("document.getElementById('piece-stop').click()");
    await until("document.getElementById('piece-stop').disabled && !document.getElementById('piece-start').disabled");
    await pause(1000);
  };
  const openPiece = async (id, title) => {
    await evaluate(
      `{ const s = document.getElementById('piece-select'); s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event('change')); }`,
    );
    await until(`document.getElementById('piece-title')?.textContent === ${JSON.stringify(title)}`, 30000);
  };
  // Foundations, the 13-lesson guitar course inside Pieces: real CREPE, the guitar course's own articulation rule, a
  // rhythm-only strum, a by-ear lesson, the fading cues and an unscored "Make it yours" take.
  await select('pulse', 100);
  await until("document.getElementById('unit-title').textContent === 'Leave some space'");
  await until("document.getElementById('piece-model').textContent === 'Pitch ear ready'", 60000);
  assert.equal(
    await evaluate("document.getElementById('piece-create').hidden"),
    false,
    'Foundations has Make it yours',
  );
  assert.match(await evaluate("document.getElementById('unit-create').textContent"), /^Make it yours: /);
  await until("!document.getElementById('piece-place').hidden", 15000);
  const pulseScore = [0, 2, 4, 6].map((beat) => [beat, [45], 0.75, 'guitar']);
  const placed = await take(
    'clean',
    `__piece.score = ${JSON.stringify(pulseScore)}; __piece.period = 0.6`,
    undefined,
    'piece-place',
  );
  const placedVerdicts = placed.result.events.flatMap((e) => e.notes.map((n) => n.verdict));
  console.log(
    JSON.stringify({
      phase: 'Foundations placement with CREPE',
      bpm: placed.bpm,
      model: await evaluate("document.getElementById('piece-model').textContent"),
      trusted: placed.result.trusted,
      score: placed.result.score,
      timing: placed.result.timing,
      marks: placed.result.events.map((e) => e.mark),
      verdicts: placedVerdicts,
    }),
  );
  assert.equal(placed.result.trusted, true);
  assert.equal(placed.result.score, 1);
  assert.equal(placed.result.timing, 1);
  assert.ok(
    placedVerdicts.every((v) => v === 'heard'),
    'CREPE heard every single-note lesson pluck',
  );
  await evaluate("document.getElementById('piece-comfortable').click()");
  await until("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['foundations|pulse']?.rung === 6", 15000);
  // That clean placement take was the first at the certification step, so the moving cues fade straight away.
  await until("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['foundations|pulse']?.support === 1", 15000);
  await until("document.getElementById('piece-guidance').textContent === 'From memory'");
  await until("!document.getElementById('piece-guided').hidden", 10000);
  await evaluate("document.getElementById('piece-guided').click()");
  await until("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['foundations|pulse']?.support === 0", 10000);
  await until("document.getElementById('piece-feedback').textContent.includes('Moving cues are back')");
  await select('rests', 60);
  await until("document.getElementById('unit-title').textContent === 'Make the silence'");
  const restsScore = [
    [0, [45], 0.75, 'guitar'],
    [1, [48], 0.75, 'guitar'],
    [4, [45], 0.75, 'guitar'],
    [5, [48], 0.75, 'guitar'],
  ];
  const rests = await take('clean', `__piece.score = ${JSON.stringify(restsScore)}; __piece.period = 1`);
  console.log(
    JSON.stringify({
      phase: 'Foundations rests',
      trusted: rests.result.trusted,
      score: rests.result.score,
      articulation: rests.result.articulation,
      marks: rests.result.events.map((e) => e.mark),
    }),
  );
  assert.equal(rests.result.trusted, true);
  assert.equal(rests.result.articulation, 1);
  assert.equal(rests.result.score, 1);
  await answer('piece-comfortable');
  await select('strum', 60);
  await until("document.getElementById('unit-title').textContent === 'A quiet strumming groove'");
  const strumScore = [0, 1, 1.5, 2.5, 3, 4, 5, 5.5, 6.5, 7].map((beat) => [beat, [45], 0.15, 'strum']);
  const strummed = await take('clean', `__piece.score = ${JSON.stringify(strumScore)}; __piece.period = 1`);
  console.log(
    JSON.stringify({
      phase: 'Foundations strum (rhythm only)',
      trusted: strummed.result.trusted,
      score: strummed.result.score,
      timing: strummed.result.timing,
      pitch: strummed.result.pitch,
      marks: strummed.result.events.map((e) => e.mark),
    }),
  );
  assert.equal(strummed.result.trusted, true);
  assert.equal(strummed.result.pitch, null, 'A strum is graded on timing only');
  assert.ok(strummed.result.timing >= 0.9);
  await answer('piece-comfortable');
  await select('ear', 60);
  await until("document.getElementById('unit-title').textContent === 'Listen, remember, answer'");
  assert.equal(await evaluate("document.getElementById('piece-guidance').textContent"), 'From memory');
  const earScore = [
    [0, [55], 0.75, 'guitar'],
    [2, [57], 0.75, 'guitar'],
    [4, [59], 0.75, 'guitar'],
    [6, [57], 0.75, 'guitar'],
  ];
  const ear = await take('clean', `__piece.score = ${JSON.stringify(earScore)}; __piece.period = 1`, () =>
    until("document.getElementById('unit-phrase').style.visibility === 'hidden'", 40000),
  );
  console.log(
    JSON.stringify({
      phase: 'Foundations by-ear lesson',
      trusted: ear.result.trusted,
      score: ear.result.score,
      timing: ear.result.timing,
      guidance: await evaluate("document.getElementById('piece-guidance').textContent"),
      marks: ear.result.events.map((e) => e.mark),
    }),
  );
  assert.equal(ear.result.trusted, true);
  assert.equal(ear.result.score, 1);
  await answer('piece-comfortable');
  const historyBefore = await evaluate("JSON.parse(localStorage.getItem('piece.trainer.v1')).history.length");
  const creative = await take(
    'clean',
    `__piece.score = ${JSON.stringify(earScore)}; __piece.period = 1`,
    undefined,
    'piece-create',
  );
  const creativeWav = await evaluate(
    "fetch(document.getElementById('piece-download').href).then(r=>r.arrayBuffer()).then(b=>({length:b.byteLength,rate:new DataView(b).getUint32(24,true)}))",
  );
  console.log(
    JSON.stringify({
      phase: 'Foundations Make it yours',
      result: creative.result,
      review: await evaluate("!document.getElementById('piece-review').hidden"),
      note: await evaluate("document.getElementById('piece-review-note').textContent"),
      wav: creativeWav,
    }),
  );
  assert.equal(creative.result, undefined, 'A creative take is not scored');
  assert.equal(creative.piece, 'foundations');
  assert.equal(await evaluate("document.getElementById('piece-result').hidden"), true);
  assert.equal(await evaluate("document.getElementById('piece-review').hidden"), false);
  assert.match(await evaluate("document.getElementById('piece-review-note').textContent"), /Free play/);
  assert.ok(creativeWav.length > 44 && creativeWav.rate > 0, 'Creative take has a WAV download');
  assert.equal(
    await evaluate("JSON.parse(localStorage.getItem('piece.trainer.v1')).history.length"),
    historyBefore,
    'A creative take changed progress',
  );
  // The piano and guitar sections below are the Gymnopédie piece: choose it through the picker, as a player would.
  await openPiece('gymnopedie-1', 'Gymnopédie No. 1');
  const counts = await evaluate(
    "({ units: document.querySelectorAll('#course-list [data-unit]').length, today: document.querySelectorAll('#today-list [data-unit]').length })",
  );
  assert.ok(counts.units > 80, `course has ${counts.units} units`);
  assert.ok(counts.today >= 3);
  await select('L:1-4', 66);
  await evaluate(`__piece.score = ${JSON.stringify(intro)}; __piece.period = 60 / 66`);
  const clean = await take('clean');
  const verdicts = clean.result.events.flatMap((e) => e.notes.map((n) => n.verdict));
  console.log(
    JSON.stringify({
      phase: 'clean piano take',
      timing: clean.result.timing,
      pitch: clean.result.pitch,
      trusted: clean.result.trusted,
      marks: clean.result.events.map((e) => e.mark),
      verdicts,
      tuning: clean.result.tuning,
    }),
  );
  assert.equal(clean.result.trusted, true);
  assert.equal(clean.result.timing, 1);
  assert.equal(verdicts.filter((v) => v === 'wrong' || v === 'not-heard').length, 0, 'A played note was accused');
  assert.ok(verdicts.filter((v) => v === 'heard').length >= 10);
  await evaluate("document.getElementById('piece-comfortable').click()");
  // A take at a free tempo is answered but never moves the ladder: LAST TAKE says it was not counted.
  await until("/Not counted · free tempo/.test(document.getElementById('piece-last-text').textContent)");
  await halt();
  const wrong = await take('wrong');
  const target = wrong.result.events.find((e) => e.beat === 10).notes.find((n) => n.midi === 61);
  await pause(150);
  console.log(
    JSON.stringify({
      phase: 'wrong chord tone',
      verdict: target.verdict,
      heardAs: target.heardAs,
      feedback: await evaluate("document.getElementById('piece-feedback').textContent"),
    }),
  );
  assert.notEqual(target.verdict, 'heard', 'A wrong note was confirmed');
  await answer('piece-struggling');
  const silent = await take('silence');
  console.log(
    JSON.stringify({ phase: 'silence', marks: silent.result.events.map((e) => e.mark), score: silent.result.score }),
  );
  assert.ok(silent.result.events.every((e) => e.mark === 'missed'));
  assert.equal(silent.result.score, 0);
  await answer('piece-struggling');
  // At the tempo step itself (50% of 66 = 33 BPM) a clean, comfortable take counts toward the ladder.
  await evaluate(
    `{ const b = document.getElementById('piece-bpm'); b.value = '33'; b.dispatchEvent(new Event('input')); __piece.period = 60 / 33; }`,
  );
  const step = await take('clean');
  assert.equal(step.bpm, 33);
  assert.equal(step.result.timing, 1);
  await evaluate("document.getElementById('piece-comfortable').click()");
  await until("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['gymnopedie-1|L:1-4']?.attempts === 1");
  await pause(100);
  const p1 = await evaluate("JSON.parse(localStorage.getItem('piece.trainer.v1')).units['gymnopedie-1|L:1-4']");
  console.log(
    JSON.stringify({
      phase: 'ladder',
      progress: p1,
      feedback: await evaluate("document.getElementById('piece-feedback').textContent"),
    }),
  );
  await halt();
  assert.equal(p1.attempts, 1);
  assert.equal(p1.best, 0.5);
  await browser.screenshot('smoke-artifacts/piece-piano.png');
  // Guitar: the same piece, chosen again through the picker so this section never depends on what the piano section left selected.
  await openPiece('gymnopedie-1', 'Gymnopédie No. 1');
  // A muted strum pattern graded by timing only, then a shape with each string's pitch checked by real CREPE.
  await evaluate("document.getElementById('inst-accompany').click()");
  await until("document.getElementById('inst-accompany').getAttribute('aria-pressed') === 'true'");
  await select('g-pattern:muted', 66);
  const strums = Array.from({ length: 12 }, (_, i) => [i, [55], 0.15, 'strum']);
  await evaluate(`__piece.score = ${JSON.stringify(strums)}; __piece.period = 60 / 66`);
  const muted = await take('clean');
  console.log(
    JSON.stringify({
      phase: 'guitar strums',
      timing: muted.result.timing,
      marks: muted.result.events.map((e) => e.mark),
      trusted: muted.result.trusted,
    }),
  );
  assert.equal(muted.result.trusted, true);
  assert.ok(muted.result.timing >= 0.9);
  await select('g-shape:Em', 60);
  const em = [
    [0, [40], 0.7, 'guitar'],
    [1, [47], 0.7, 'guitar'],
    [2, [52], 0.7, 'guitar'],
    [3, [55], 0.7, 'guitar'],
    [4, [59], 0.7, 'guitar'],
    [5, [64], 0.7, 'guitar'],
    [7, [64], 1.5, 'strum'],
  ];
  await evaluate(`__piece.score = ${JSON.stringify(em)}; __piece.period = 1`);
  const shape = await take('clean');
  const plucks = shape.result.events.flatMap((e) => e.notes).filter((n) => n.verdict !== 'unchecked');
  console.log(
    JSON.stringify({
      phase: 'guitar shape with CREPE',
      model: await evaluate("document.getElementById('piece-model').textContent"),
      plucks: plucks.map((n) => [n.midi, n.verdict, n.heardAs ?? '']),
      timing: shape.result.timing,
      trusted: shape.result.trusted,
    }),
  );
  assert.ok(plucks.filter((n) => n.verdict === 'heard').length >= 4, 'CREPE heard too few of the shape strings');
  assert.equal(plucks.filter((n) => n.verdict === 'wrong').length, 0);
  await browser.screenshot('smoke-artifacts/piece-guitar.png');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // The panels live in the menu dialog: open it, open every section, and check nothing in it scrolls sideways.
  await evaluate("document.getElementById('piece-menu').click()");
  assert.equal(await evaluate("document.getElementById('piece-drawer').open"), true, 'Menu did not open');
  for (const panel of [
    'piece-today',
    'piece-map',
    'piece-course',
    'piece-setup',
    'piece-settings',
    'piece-about',
    'piece-add',
    'piece-last',
    'piece-journal',
    'piece-backup',
    'piece-keys',
  ])
    await evaluate(`document.getElementById('${panel}').open = true`);
  await pause(300);
  assert.equal(
    await evaluate("[...document.querySelectorAll('#piece-drawer details')].every(d => d.open)"),
    true,
    'A menu section stayed closed',
  );
  assert.equal(
    await evaluate(
      "(() => { const d = document.getElementById('piece-drawer'), b = d.querySelector('.drawer-body'); return d.scrollWidth <= d.clientWidth && b.scrollWidth <= b.clientWidth; })()",
    ),
    true,
    'Menu overflow',
  );
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'Mobile overflow');
  await browser.screenshot('smoke-artifacts/piece-mobile.png');
  assert.equal(await evaluate('__piece.contexts.length'), 1);
  assert.deepEqual(await evaluate('__piece.errors'), []);
  assert.deepEqual(browser.errors, []);
  assert.ok(
    browser.requests.filter((u) => /^https?:/.test(u)).every((u) => u.startsWith(origin)),
    'External runtime request',
  );
  await writeFile('smoke-artifacts/piece-results.json', JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ phase: 'complete', takes: results.length, errors: browser.errors.length }));
} catch (error) {
  await browser.screenshot('smoke-artifacts/piece-failed.png').catch(() => {});
  await writeFile('smoke-artifacts/piece-failed.json', JSON.stringify({ error: String(error), results }, null, 2));
  throw error;
} finally {
  await browser.close();
}
