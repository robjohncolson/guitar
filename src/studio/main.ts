import '../styles.css';
import './styles.css';
import { enableContext, outputDelay } from '../audio/context';
import { DroneEngine, type DroneConfig } from '../audio/drone';
import { RhythmTransport, type AccentMode, type Polyrhythm, type RhythmConfig } from '../audio/rhythm';
import { TapTempo } from '../audio/tap-tempo';
import { AudioClock } from '../piece/clock';
import type { Ear } from '../audio/ear';
import type { Microphone } from '../audio/worklet-grabber';
import { noteNames } from '../music/notes';
import {
  checkIntervalLock,
  intervalsByCategory,
  intervalTarget,
  pickInterval,
  type IntervalCategory,
  type IntervalSpec,
  type IntervalTarget,
} from '../music/intervals';
import {
  formatCents,
  nearestTunedString,
  presetById,
  tunePreset,
  type GuitarPresetId,
  type Temperament,
} from '../music/tuning';
import { drawSomaticPulse } from './canvas';
import { studioShell } from './view';

interface StudioPrefs {
  temperament: Temperament;
  preset: GuitarPresetId;
  tonicPc: number;
  a4Hz: number;
  fifth: boolean;
  sub: boolean;
  third: boolean;
  warmth: number;
  body: number;
  shimmer: number;
  droneVolume: number;
  bpm: number;
  beatsPerBar: number;
  accentMode: AccentMode;
  polyrhythm: Polyrhythm;
  polyVolume: number;
  rhythmVolume: number;
  dropChance: number;
  dropDownbeat: boolean;
  barsOn: number;
  barsOff: number;
  hideSilent: boolean;
}

const PREFS_KEY = 'studio.prefs.v1';

const DEFAULT_PREFS: StudioPrefs = {
  temperament: 'pythagorean',
  preset: 'dadgad',
  tonicPc: 2,
  a4Hz: 440,
  fifth: true,
  sub: false,
  third: false,
  warmth: 0.45,
  body: 0.25,
  shimmer: 0,
  droneVolume: 0.38,
  bpm: 76,
  beatsPerBar: 4,
  accentMode: 'downbeat',
  polyrhythm: 'off',
  polyVolume: 0.6,
  rhythmVolume: 0.7,
  dropChance: 0,
  dropDownbeat: false,
  barsOn: 3,
  barsOff: 0,
  hideSilent: false,
};

function loadPrefs(): StudioPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<StudioPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      a4Hz: typeof parsed.a4Hz === 'number' && parsed.a4Hz >= 415 && parsed.a4Hz <= 466 ? parsed.a4Hz : 440,
      bpm: typeof parsed.bpm === 'number' && parsed.bpm >= 30 && parsed.bpm <= 240 ? Math.round(parsed.bpm) : 76,
      beatsPerBar:
        typeof parsed.beatsPerBar === 'number' && parsed.beatsPerBar >= 2 && parsed.beatsPerBar <= 12
          ? Math.round(parsed.beatsPerBar)
          : 4,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs: StudioPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage unavailability */
  }
}

studioShell();
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const prefs = loadPrefs();
const taps = new TapTempo();
const clock = new AudioClock();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let context: AudioContext | undefined;
let drone: DroneEngine | undefined;
let rhythm: RhythmTransport | undefined;
let ear: Ear | undefined;
let earLoading: Promise<Ear | undefined> | undefined;
let mic: Microphone | undefined;

let micActive = false;
let micBusy = false;
let micStatusText = 'Mic off';
let micTrouble = false;
let micGeneration = 0;

let heardHz = 0;
let heardConfidence = 0;
let heardAt = 0;
let holdingString: number | null = null;

let intervalMode: 'explore' | 'drill' = 'explore';
let intervalFilter: IntervalCategory | 'all' = 'all';
let activeInterval: IntervalSpec | undefined;
let drillTarget: IntervalTarget | undefined;
let drillRevealed = false;

let somaticOpen = false;

const droneConfig = (): DroneConfig => ({
  tonicPc: prefs.tonicPc,
  temperament: prefs.temperament,
  a4Hz: prefs.a4Hz,
  fifth: prefs.fifth,
  sub: prefs.sub,
  third: prefs.third,
  warmth: prefs.warmth,
  body: prefs.body,
  shimmer: prefs.shimmer,
  volume: prefs.droneVolume,
});

const rhythmConfig = (): RhythmConfig => ({
  bpm: prefs.bpm,
  beatsPerBar: prefs.beatsPerBar,
  accentMode: prefs.accentMode,
  polyrhythm: prefs.polyrhythm,
  polyVolume: prefs.polyVolume,
  dropChance: prefs.dropChance / 100,
  dropDownbeat: prefs.dropDownbeat,
  barsOn: prefs.barsOn,
  barsOff: prefs.barsOff,
  volume: prefs.rhythmVolume,
});

async function ensureAudio(): Promise<AudioContext> {
  context = await enableContext(context);
  drone ??= new DroneEngine(context);
  rhythm ??= new RhythmTransport(context);
  return context;
}

function syncDroneIfRunning(): void {
  if (drone?.active) drone.update(droneConfig());
  renderPartials();
}

function syncRhythmIfRunning(): void {
  rhythm?.update(rhythmConfig());
}

function renderTuning(): void {
  const preset = presetById(prefs.preset);
  const strings = tunePreset(preset, prefs.temperament, prefs.tonicPc, prefs.a4Hz);

  document.querySelectorAll<HTMLButtonElement>('.temp-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.temp === prefs.temperament));
  });
  document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === prefs.preset));
  });

  el<HTMLSelectElement>('studio-tonic').value = String(prefs.tonicPc);
  el<HTMLInputElement>('studio-a4').value = String(prefs.a4Hz);
  el('studio-preset-desc').textContent = preset.description;

  const tempLabel =
    prefs.temperament === '12-tet' ? '12-TET' : prefs.temperament === 'pythagorean' ? 'Pythagorean' : '5-Limit Just';
  el('studio-tuning-status').textContent = `${tempLabel} · ${noteNames[prefs.tonicPc]} · A4 ${prefs.a4Hz} Hz`;

  el('studio-strings').innerHTML = strings
    .map((s) => {
      const shifted = Math.abs(s.centsFromTet) >= 0.5;
      const holding = holdingString === s.stringNumber;
      return `<tr data-string="${s.stringNumber}">
        <td>${s.stringNumber}</td>
        <td><strong>${s.note}</strong></td>
        <td>${s.ratioLabel}</td>
        <td>${s.hz.toFixed(2)} Hz</td>
        <td><span class="cent-badge${shifted ? ' is-shifted' : ''}">${formatCents(s.centsFromTet)}</span></td>
        <td class="ref-actions">
          <button type="button" data-ref="pluck" data-hz="${s.hz}" data-str="${s.stringNumber}">Pluck</button>
          <button type="button" data-ref="hold" data-hz="${s.hz}" data-str="${s.stringNumber}" aria-pressed="${holding}">${holding ? 'Release' : 'Hold'}</button>
        </td>
      </tr>`;
    })
    .join('');

  renderPartials();
  renderIntervals();
}

function renderPartials(): void {
  const temp = new DroneEngine(context ?? ({} as AudioContext));
  const partials = (drone ?? temp).currentPartials(droneConfig());
  el('drone-partials').textContent = partials.map((p) => `${p.label} (${p.hz.toFixed(1)} Hz)`).join(' · ');
}

function renderIntervals(): void {
  const pool = intervalsByCategory(intervalFilter);
  document.querySelectorAll<HTMLButtonElement>('.imode-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.imode === intervalMode));
  });
  document.querySelectorAll<HTMLButtonElement>('.icat-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.icat === intervalFilter));
  });
  el('interval-explore-panel').hidden = intervalMode !== 'explore';
  el('interval-drill-panel').hidden = intervalMode !== 'drill';

  el('interval-grid').innerHTML = pool
    .map((spec) => {
      const target = intervalTarget(spec, prefs.tonicPc, prefs.temperament, prefs.a4Hz);
      const active = activeInterval?.semitones === spec.semitones;
      return `<button type="button" class="interval-btn" data-semi="${spec.semitones}" aria-pressed="${active}">
        <strong>${spec.short} · ${spec.name}</strong>
        <span>${target.note} · ${target.ratioLabel} (${formatCents(target.centsFromTet)})</span>
      </button>`;
    })
    .join('');

  if (activeInterval) {
    const target = intervalTarget(activeInterval, prefs.tonicPc, prefs.temperament, prefs.a4Hz);
    const pyth = intervalTarget(activeInterval, prefs.tonicPc, 'pythagorean', prefs.a4Hz);
    const just = intervalTarget(activeInterval, prefs.tonicPc, 'just-5', prefs.a4Hz);
    el('interval-insight').textContent =
      `${target.name} (${target.note}, ${target.hz.toFixed(2)} Hz · ${target.ratioLabel}): ${activeInterval.feel} ` +
      `[Pythagorean ${formatCents(pyth.centsFromTet)} vs Just ${formatCents(just.centsFromTet)} from 12-TET]`;
  }

  el('drill-choices').innerHTML = pool
    .map(
      (spec) =>
        `<button type="button" class="interval-btn" data-guess="${spec.semitones}"><strong>${spec.short}</strong><span>${spec.name}</span></button>`,
    )
    .join('');
}

function renderRhythmControls(): void {
  el<HTMLInputElement>('rhythm-bpm').value = String(prefs.bpm);
  el<HTMLInputElement>('rhythm-beats').value = String(prefs.beatsPerBar);
  el<HTMLSelectElement>('rhythm-accent').value = prefs.accentMode;
  el<HTMLSelectElement>('rhythm-poly').value = prefs.polyrhythm;
  el<HTMLInputElement>('rhythm-poly-vol').value = String(prefs.polyVolume);
  el('rhythm-poly-vol-val').textContent = `${Math.round(prefs.polyVolume * 100)}%`;
  el<HTMLInputElement>('rhythm-vol').value = String(prefs.rhythmVolume);
  el('rhythm-vol-val').textContent = `${Math.round(prefs.rhythmVolume * 100)}%`;
  el<HTMLInputElement>('rhythm-drop').value = String(prefs.dropChance);
  el('rhythm-drop-val').textContent = `${prefs.dropChance}%`;
  el<HTMLInputElement>('rhythm-drop-downbeat').checked = prefs.dropDownbeat;
  el<HTMLInputElement>('rhythm-bars-on').value = String(prefs.barsOn);
  el<HTMLInputElement>('rhythm-bars-off').value = String(prefs.barsOff);
  el<HTMLInputElement>('rhythm-hide-silent').checked = prefs.hideSilent;
}

function renderDroneControls(): void {
  el<HTMLInputElement>('drone-fifth').checked = prefs.fifth;
  el<HTMLInputElement>('drone-sub').checked = prefs.sub;
  el<HTMLInputElement>('drone-third').checked = prefs.third;
  el<HTMLInputElement>('drone-warmth').value = String(prefs.warmth);
  el('drone-warmth-val').textContent = `${Math.round(prefs.warmth * 100)}%`;
  el<HTMLInputElement>('drone-body').value = String(prefs.body);
  el('drone-body-val').textContent = `${Math.round(prefs.body * 100)}%`;
  el<HTMLInputElement>('drone-shimmer').value = String(prefs.shimmer);
  el('drone-shimmer-val').textContent = `${Math.round(prefs.shimmer * 100)}%`;
  el<HTMLInputElement>('drone-volume').value = String(prefs.droneVolume);
  el('drone-volume-val').textContent = `${Math.round(prefs.droneVolume * 100)}%`;
}

async function loadEar(): Promise<Ear | undefined> {
  if (ear) return ear;
  earLoading ??= Promise.all([import('../audio/ear'), import('../audio/crepe')]).then(
    async ([{ Ear }]) => {
      const instance = new Ear(
        (text) => {
          if (text === 'CREPE loading') {
            micStatusText = 'Loading CREPE pitch ear…';
            micTrouble = false;
          } else if (text.startsWith('CREPE ready')) {
            micStatusText = micActive ? 'Mic listening · CREPE' : 'CREPE ready';
            micTrouble = false;
          } else {
            micStatusText = text;
            micTrouble = true;
          }
        },
        (pitch) => {
          if (pitch.hz > 0 && pitch.confidence >= 0.45) {
            heardHz = pitch.hz;
            heardConfidence = pitch.confidence;
            heardAt = performance.now();
          }
        },
        () => {},
      );
      await instance.load();
      return (ear = instance);
    },
    (err: unknown) => {
      earLoading = undefined;
      micStatusText = 'Pitch ear failed to load';
      micTrouble = true;
      console.error('Studio CREPE load failed:', err);
      return undefined;
    },
  );
  return earLoading;
}

async function toggleMic(): Promise<void> {
  if (micActive || micBusy) {
    stopMic();
    return;
  }
  const gen = ++micGeneration;
  micBusy = true;
  micStatusText = 'Starting mic & CREPE…';
  micTrouble = false;
  try {
    const c = await ensureAudio();
    if (gen !== micGeneration) return;
    const loadedEar = await loadEar();
    if (gen !== micGeneration) return;
    if (!loadedEar || micTrouble) {
      micStatusText = 'CREPE pitch ear unavailable';
      micTrouble = true;
      return;
    }
    const { Microphone } = await import('../audio/worklet-grabber');
    if (gen !== micGeneration) return;
    const nextMic = new Microphone(c, (msg) => loadedEar.receive(msg));
    await nextMic.start('headphones');
    if (gen !== micGeneration) {
      nextMic.stop();
      return;
    }
    mic = nextMic;
    micActive = true;
    micStatusText = 'Mic listening · CREPE';
    heardHz = 0;
    heardConfidence = 0;
  } catch (err) {
    if (gen === micGeneration) {
      micStatusText = err instanceof Error ? err.message : 'Microphone unavailable';
      micTrouble = true;
    }
  } finally {
    if (gen === micGeneration) micBusy = false;
  }
}

function stopMic(): void {
  micGeneration++;
  micBusy = false;
  micActive = false;
  mic?.stop();
  mic = undefined;
  ear?.resetCapture(context?.currentTime);
  heardHz = 0;
  heardConfidence = 0;
  if (!micTrouble) micStatusText = 'Mic off';
}

async function toggleDrone(): Promise<void> {
  const c = await ensureAudio();
  if (drone!.active) {
    drone!.stop();
  } else {
    if (c.state !== 'running') await c.resume();
    drone!.start(droneConfig());
  }
}

async function toggleRhythm(): Promise<void> {
  const c = await ensureAudio();
  if (rhythm!.running) {
    rhythm!.stop();
  } else {
    if (c.state !== 'running') await c.resume();
    rhythm!.start(rhythmConfig());
  }
}

function stopAll(): void {
  stopMic();
  holdingString = null;
  drone?.stopAll();
  rhythm?.stop();
  if (somaticOpen) closeSomatic();
  renderTuning();
}

function openSomatic(): void {
  somaticOpen = true;
  const overlay = el('somatic-overlay');
  overlay.hidden = false;
  overlay.requestFullscreen?.().catch(() => {
    /* overlay still covers viewport cleanly if fullscreen API is blocked */
  });
}

function closeSomatic(): void {
  somaticOpen = false;
  el('somatic-overlay').hidden = true;
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
}

function startNewDrill(): void {
  const pool = intervalsByCategory(intervalFilter);
  const spec = pickInterval(pool, drillTarget?.semitones);
  drillTarget = intervalTarget(spec, prefs.tonicPc, prefs.temperament, prefs.a4Hz);
  drillRevealed = false;
  el<HTMLButtonElement>('drill-replay').disabled = false;
  el<HTMLButtonElement>('drill-reveal').disabled = false;
  el('drill-prompt').textContent =
    `Listen to the interval over the ${noteNames[prefs.tonicPc]} pedal, then name it or lock the pitch on your guitar.`;
  void playOverDrone(drillTarget.hz);
}

async function playOverDrone(hz: number): Promise<void> {
  const c = await ensureAudio();
  if (c.state !== 'running') await c.resume();
  if (!drone!.active) drone!.start(droneConfig());
  drone!.playInterval(hz, 2.2, Math.max(0.28, prefs.droneVolume));
}

// Event wiring
document.querySelectorAll<HTMLButtonElement>('.temp-btn').forEach((btn) => {
  btn.onclick = () => {
    prefs.temperament = btn.dataset.temp as Temperament;
    savePrefs(prefs);
    renderTuning();
    syncDroneIfRunning();
  };
});

document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
  btn.onclick = () => {
    const preset = presetById(btn.dataset.preset!);
    prefs.preset = preset.id;
    prefs.tonicPc = preset.defaultTonic;
    holdingString = null;
    drone?.stopReference();
    savePrefs(prefs);
    renderTuning();
    syncDroneIfRunning();
  };
});

el<HTMLSelectElement>('studio-tonic').onchange = () => {
  prefs.tonicPc = Number(el<HTMLSelectElement>('studio-tonic').value);
  savePrefs(prefs);
  renderTuning();
  syncDroneIfRunning();
};

el<HTMLInputElement>('studio-a4').oninput = () => {
  const v = el<HTMLInputElement>('studio-a4').valueAsNumber;
  if (!Number.isFinite(v) || v < 415 || v > 466) return;
  prefs.a4Hz = v;
  savePrefs(prefs);
  renderTuning();
  syncDroneIfRunning();
};

document.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((btn) => {
  btn.onclick = () => {
    prefs.a4Hz = Number(btn.dataset.a4);
    savePrefs(prefs);
    renderTuning();
    syncDroneIfRunning();
  };
});

el('studio-strings').onclick = async (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-ref]');
  if (!btn) return;
  await ensureAudio();
  const hz = Number(btn.dataset.hz);
  const str = Number(btn.dataset.str);
  if (btn.dataset.ref === 'pluck') {
    holdingString = null;
    drone!.playReference(hz, 'pluck', Math.max(0.35, prefs.droneVolume));
  } else {
    if (holdingString === str) {
      holdingString = null;
      drone!.stopReference();
    } else {
      holdingString = str;
      drone!.playReference(hz, 'hold', Math.max(0.32, prefs.droneVolume));
    }
  }
  renderTuning();
};

el('studio-drone-toggle').onclick = () => void toggleDrone();
el('somatic-drone-btn').onclick = () => void toggleDrone();
el('studio-mic-toggle').onclick = () => void toggleMic();
el('studio-stop').onclick = stopAll;

for (const key of ['fifth', 'sub', 'third'] as const) {
  el<HTMLInputElement>(`drone-${key}`).onchange = () => {
    prefs[key] = el<HTMLInputElement>(`drone-${key}`).checked;
    savePrefs(prefs);
    renderPartials();
    syncDroneIfRunning();
  };
}

for (const [id, field] of [
  ['drone-warmth', 'warmth'],
  ['drone-body', 'body'],
  ['drone-shimmer', 'shimmer'],
  ['drone-volume', 'droneVolume'],
] as const) {
  el<HTMLInputElement>(id).oninput = () => {
    prefs[field] = el<HTMLInputElement>(id).valueAsNumber;
    el(`${id}-val`).textContent = `${Math.round(prefs[field] * 100)}%`;
    savePrefs(prefs);
    syncDroneIfRunning();
  };
}

document.querySelectorAll<HTMLButtonElement>('.imode-btn').forEach((btn) => {
  btn.onclick = () => {
    intervalMode = btn.dataset.imode as 'explore' | 'drill';
    renderIntervals();
  };
});

document.querySelectorAll<HTMLButtonElement>('.icat-btn').forEach((btn) => {
  btn.onclick = () => {
    intervalFilter = btn.dataset.icat as IntervalCategory | 'all';
    renderIntervals();
  };
});

el('interval-grid').onclick = (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-semi]');
  if (!btn) return;
  const semi = Number(btn.dataset.semi);
  const spec = intervalsByCategory('all').find((i) => i.semitones === semi);
  if (!spec) return;
  activeInterval = spec;
  const target = intervalTarget(spec, prefs.tonicPc, prefs.temperament, prefs.a4Hz);
  renderIntervals();
  void playOverDrone(target.hz);
};

el('drill-new').onclick = startNewDrill;
el('drill-replay').onclick = () => {
  if (drillTarget) void playOverDrone(drillTarget.hz);
};
el('drill-reveal').onclick = () => {
  if (!drillTarget) return;
  drillRevealed = true;
  el('drill-prompt').textContent =
    `It is ${drillTarget.name} (${drillTarget.note}, ${drillTarget.ratioLabel}, ${formatCents(drillTarget.centsFromTet)} vs 12-TET). ${drillTarget.feel}`;
};

el('drill-choices').onclick = (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-guess]');
  if (!btn || !drillTarget) return;
  const guess = Number(btn.dataset.guess);
  if (guess === drillTarget.semitones) {
    drillRevealed = true;
    el('drill-prompt').textContent =
      `Yes — ${drillTarget.name} (${drillTarget.note} · ${drillTarget.ratioLabel}). ${drillTarget.feel}`;
  } else {
    const guessed = intervalsByCategory('all').find((i) => i.semitones === guess);
    el('drill-prompt').textContent =
      `Not ${guessed?.name ?? 'that interval'} — listen again to how it rubs or settles into the pedal.`;
  }
};

el('rhythm-toggle').onclick = () => void toggleRhythm();
el('somatic-rhythm-btn').onclick = () => void toggleRhythm();
el('rhythm-fullscreen').onclick = () => (somaticOpen ? closeSomatic() : openSomatic());
el('somatic-exit-btn').onclick = closeSomatic;

function applyTapTempo(): void {
  const bpm = taps.tap(performance.now() / 1000);
  if (bpm === null) return;
  prefs.bpm = Math.max(30, Math.min(240, Math.round(bpm)));
  savePrefs(prefs);
  renderRhythmControls();
  syncRhythmIfRunning();
}
el('rhythm-tap').onclick = applyTapTempo;

el<HTMLInputElement>('rhythm-bpm').oninput = () => {
  const v = el<HTMLInputElement>('rhythm-bpm').valueAsNumber;
  if (!Number.isFinite(v) || v < 30 || v > 240) return;
  prefs.bpm = Math.round(v);
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-beats').oninput = () => {
  const v = el<HTMLInputElement>('rhythm-beats').valueAsNumber;
  if (!Number.isFinite(v) || v < 2 || v > 12) return;
  prefs.beatsPerBar = Math.round(v);
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLSelectElement>('rhythm-accent').onchange = () => {
  prefs.accentMode = el<HTMLSelectElement>('rhythm-accent').value as AccentMode;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLSelectElement>('rhythm-poly').onchange = () => {
  prefs.polyrhythm = el<HTMLSelectElement>('rhythm-poly').value as Polyrhythm;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-poly-vol').oninput = () => {
  prefs.polyVolume = el<HTMLInputElement>('rhythm-poly-vol').valueAsNumber;
  el('rhythm-poly-vol-val').textContent = `${Math.round(prefs.polyVolume * 100)}%`;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-vol').oninput = () => {
  prefs.rhythmVolume = el<HTMLInputElement>('rhythm-vol').valueAsNumber;
  el('rhythm-vol-val').textContent = `${Math.round(prefs.rhythmVolume * 100)}%`;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-drop').oninput = () => {
  prefs.dropChance = el<HTMLInputElement>('rhythm-drop').valueAsNumber;
  el('rhythm-drop-val').textContent = `${prefs.dropChance}%`;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-drop-downbeat').onchange = () => {
  prefs.dropDownbeat = el<HTMLInputElement>('rhythm-drop-downbeat').checked;
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-bars-on').oninput = () => {
  const v = el<HTMLInputElement>('rhythm-bars-on').valueAsNumber;
  if (!Number.isFinite(v) || v < 1 || v > 8) return;
  prefs.barsOn = Math.round(v);
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-bars-off').oninput = () => {
  const v = el<HTMLInputElement>('rhythm-bars-off').valueAsNumber;
  if (!Number.isFinite(v) || v < 0 || v > 4) return;
  prefs.barsOff = Math.round(v);
  savePrefs(prefs);
  syncRhythmIfRunning();
};

el<HTMLInputElement>('rhythm-hide-silent').onchange = () => {
  prefs.hideSilent = el<HTMLInputElement>('rhythm-hide-silent').checked;
  savePrefs(prefs);
};

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && somaticOpen) {
    somaticOpen = false;
    el('somatic-overlay').hidden = true;
  }
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape') {
    if (somaticOpen) closeSomatic();
    else stopAll();
    return;
  }
  if ((event.target as HTMLElement).closest('input,button,select,textarea,a,summary,[contenteditable]')) return;
  if (event.repeat) return;
  if (event.code === 'Space') {
    event.preventDefault();
    void toggleRhythm();
  } else if (event.code === 'KeyD') {
    void toggleDrone();
  } else if (event.code === 'KeyF') {
    if (somaticOpen) closeSomatic();
    else openSomatic();
  } else if (event.code === 'KeyT') {
    applyTapTempo();
  }
});

window.addEventListener('pagehide', stopAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && micActive) stopMic();
});

function paint(): void {
  requestAnimationFrame(paint);
  const droneOn = Boolean(drone?.active);
  const rhythmOn = Boolean(rhythm?.running);
  const somethingRunning = droneOn || rhythmOn || micActive || holdingString !== null;

  el<HTMLButtonElement>('studio-stop').disabled = !somethingRunning;
  el('studio-drone-toggle').textContent = droneOn ? 'Stop drone · D' : 'Start drone · D';
  el('studio-drone-toggle').setAttribute('aria-pressed', String(droneOn));
  el('somatic-drone-btn').textContent = droneOn ? 'Drone on · D' : 'Drone off · D';
  el('somatic-drone-btn').setAttribute('aria-pressed', String(droneOn));

  el('rhythm-toggle').textContent = rhythmOn ? 'Pause pulse · Space' : 'Start pulse · Space';
  el('somatic-rhythm-btn').textContent = rhythmOn ? 'Pause · Space' : 'Start · Space';

  el('studio-mic-toggle').textContent = micActive ? 'Stop mic' : micBusy ? 'Starting mic…' : 'Listen with mic';
  el('studio-mic-toggle').setAttribute('aria-pressed', String(micActive));
  el('studio-mic-status').textContent = micStatusText;
  el('studio-mic-status').classList.toggle('needs-attention', micTrouble);
  el('studio-latency-status').textContent = context
    ? `Audio active · ${Math.round(outputDelay(context) * 1000)} ms delay`
    : 'Audio idle';

  // Live CREPE tuner & drill lock readout
  const strings = tunePreset(presetById(prefs.preset), prefs.temperament, prefs.tonicPc, prefs.a4Hz);
  const fresh = micActive && heardHz > 0 && performance.now() - heardAt < 650;
  const needle = el('studio-cent-needle');
  const matchPill = el('studio-target-match');
  const rows = el('studio-strings').querySelectorAll('tr');
  rows.forEach((r) => r.classList.remove('is-match'));

  if (!micActive) {
    el('studio-heard-note').textContent = '—';
    el('studio-heard-hz').textContent = 'Enable mic to check pure-interval intonation with local CREPE';
    matchPill.textContent = 'Mic off';
    matchPill.classList.remove('is-locked');
    needle.style.left = '50%';
    needle.classList.remove('is-active', 'is-locked');
  } else if (!fresh) {
    el('studio-heard-note').textContent = '…';
    el('studio-heard-hz').textContent = 'Listening for a clear string pluck';
    matchPill.textContent = 'Waiting';
    matchPill.classList.remove('is-locked');
    needle.style.left = '50%';
    needle.classList.remove('is-active', 'is-locked');
  } else {
    const nearest = nearestTunedString(heardHz, strings);
    el('studio-heard-note').textContent = nearest ? nearest.string.note : '—';
    el('studio-heard-hz').textContent = `${heardHz.toFixed(2)} Hz · ${Math.round(heardConfidence * 100)}% confidence`;
    if (nearest) {
      const clamped = Math.max(-50, Math.min(50, nearest.cents));
      const locked = Math.abs(nearest.cents) <= 4;
      needle.style.left = `${50 + clamped}%`;
      needle.classList.add('is-active');
      needle.classList.toggle('is-locked', locked);
      matchPill.textContent = `String ${nearest.string.stringNumber} (${nearest.string.note}) · ${formatCents(nearest.cents)}`;
      matchPill.classList.toggle('is-locked', locked);
      el('studio-strings').querySelector(`tr[data-string="${nearest.string.stringNumber}"]`)?.classList.add('is-match');
    }
  }

  if (intervalMode === 'drill' && drillTarget) {
    if (!micActive) {
      el('drill-lock').textContent = '';
    } else if (fresh) {
      const lock = checkIntervalLock(heardHz, drillTarget.hz, 12, true);
      if (drillRevealed) {
        el('drill-lock').textContent = lock.locked
          ? `Harmonic lock on ${drillTarget.note} (${formatCents(lock.cents)})`
          : `${formatCents(lock.cents)} (${lock.direction}) from ${drillTarget.note}`;
      } else {
        el('drill-lock').textContent = lock.locked
          ? 'Resonance locked against the target ratio.'
          : `Adjust pitch (${lock.direction === 'sharp' ? 'slightly lower' : 'slightly higher'})`;
      }
    } else {
      el('drill-lock').textContent = 'Listening for your guitar or voice…';
    }
  }

  // Pulse canvas
  const nowClock = context ? clock.at(context) : 0;
  const cfg = rhythmConfig();
  const state = rhythm
    ? rhythm.stateAt(nowClock)
    : {
        running: false,
        bar: 0,
        beat: 0,
        beatProgress: 0,
        barProgress: 0,
        barSilent: false,
        polyPhase: 0,
        polyCount: 0,
        lastPrimaryMuted: false,
      };
  el('rhythm-readout').textContent = state.running
    ? `${state.barSilent ? 'Silent bar' : `Bar ${state.bar + 1}`} · Beat ${state.beat + 1}/${cfg.beatsPerBar} · ${cfg.bpm} BPM`
    : `Stopped · ${cfg.bpm} BPM`;

  drawSomaticPulse(el<HTMLCanvasElement>('studio-pulse'), state, cfg, droneOn, prefs.hideSilent, reducedMotion.matches);
  if (somaticOpen) {
    el('somatic-meta').textContent =
      `${cfg.bpm} BPM · ${cfg.beatsPerBar}/4${cfg.polyrhythm === 'off' ? '' : ` · Poly ${cfg.polyrhythm}`}`;
    el('somatic-drone-meta').textContent = droneOn
      ? `Drone: ${noteNames[prefs.tonicPc]} (${prefs.temperament})`
      : 'Drone off';
    drawSomaticPulse(
      el<HTMLCanvasElement>('somatic-canvas'),
      state,
      cfg,
      droneOn,
      prefs.hideSilent,
      reducedMotion.matches,
    );
  }
}

renderTuning();
renderDroneControls();
renderRhythmControls();
paint();
