import { PRODUCT, TAGLINE } from '../brand';
import { noteNames } from '../music/notes';
import { GUITAR_PRESETS } from '../music/tuning';

export function studioShell(): void {
  const tonicOptions = noteNames.map((name, i) => `<option value="${i}">${name}</option>`).join('');
  const presetButtons = GUITAR_PRESETS.map(
    (p) => `<button type="button" class="preset-btn" data-preset="${p.id}" title="${p.name}">${p.short}</button>`,
  ).join('');

  document.querySelector('#app')!.innerHTML = `<main class="studio">
    <nav class="studio-nav" aria-label="Site"><strong class="app-brand">${PRODUCT}</strong><a href="./">Practice</a><a href="./studio.html" aria-current="page">Resonance &amp; Rhythm</a><span>${TAGLINE}</span></nav>
    <header class="studio-header">
      <div>
        <span class="eyebrow">ACOUSTIC LABORATORY · PURE RATIOS &amp; SOMATIC TIME</span>
        <h1>Resonance &amp; Rhythm.</h1>
        <p class="intro">Tune by pure fifths and overtones, lock melodies to a warm pedal drone, and build internal time.</p>
      </div>
      <button id="studio-stop" type="button" disabled>Stop · Esc</button>
    </header>

    <div class="studio-status">
      <span id="studio-mic-status">Mic off</span>
      <span id="studio-tuning-status">Pythagorean · D</span>
      <span id="studio-latency-status">Audio idle</span>
    </div>

    <section class="studio-card" aria-labelledby="tuning-heading">
      <div class="card-head">
        <div>
          <span class="eyebrow">01 · INTONATION &amp; DRONE</span>
          <h2 id="tuning-heading">Pure-Interval Tuning &amp; Reference Drone</h2>
        </div>
        <button id="studio-drone-toggle" type="button" class="primary">Start drone · D</button>
      </div>

      <div class="control-row">
        <div class="segmented" role="group" aria-label="Temperament">
          <button type="button" class="temp-btn" data-temp="12-tet">12-TET</button>
          <button type="button" class="temp-btn" data-temp="pythagorean" aria-pressed="true">Pythagorean (3:2)</button>
          <button type="button" class="temp-btn" data-temp="just-5">5-Limit Just (5:4)</button>
        </div>
        <label class="inline-field">
          Tonic
          <select id="studio-tonic">${tonicOptions}</select>
        </label>
        <label class="inline-field">
          A4 Hz
          <input id="studio-a4" type="number" min="415" max="466" step="0.5" value="440">
        </label>
        <div class="quick-a4">
          <button type="button" class="chip-btn" data-a4="432">432</button>
          <button type="button" class="chip-btn" data-a4="440">440</button>
        </div>
      </div>

      <div class="preset-bar" role="group" aria-label="Acoustic guitar tuning presets">
        ${presetButtons}
      </div>
      <p id="studio-preset-desc" class="muted"></p>

      <div class="table-wrap">
        <table class="tuning-table" aria-label="String target frequencies">
          <thead>
            <tr>
              <th>String</th>
              <th>Note</th>
              <th>Ratio</th>
              <th>Target Hz</th>
              <th>Δ 12-TET</th>
              <th>Reference</th>
            </tr>
          </thead>
          <tbody id="studio-strings"></tbody>
        </table>
      </div>

      <div class="tuner-bar">
        <div class="tuner-head">
          <button id="studio-mic-toggle" type="button">Listen with mic</button>
          <div class="tuner-readout">
            <strong id="studio-heard-note">—</strong>
            <span id="studio-heard-hz" class="muted">Play an open string or interval to measure cent lock</span>
          </div>
          <span id="studio-target-match" class="match-pill">Mic off</span>
        </div>
        <div class="cent-meter" aria-hidden="true">
          <div class="cent-center"></div>
          <div id="studio-cent-needle" class="cent-needle"></div>
        </div>
      </div>

      <div class="drone-controls">
        <div class="drone-voicings">
          <label><input id="drone-fifth" type="checkbox" checked> Pure fifth (3:2)</label>
          <label><input id="drone-sub" type="checkbox"> Sub-octave</label>
          <label><input id="drone-third" type="checkbox"> Major third</label>
          <span id="drone-partials" class="muted"></span>
        </div>
        <div class="slider-grid">
          <label>Warmth (lowpass) <input id="drone-warmth" type="range" min="0" max="1" step="0.01" value="0.45"><output id="drone-warmth-val">45%</output></label>
          <label>Body resonance <input id="drone-body" type="range" min="0" max="1" step="0.01" value="0.25"><output id="drone-body-val">25%</output></label>
          <label>Shimmer (0 = beatless) <input id="drone-shimmer" type="range" min="0" max="1" step="0.01" value="0"><output id="drone-shimmer-val">0%</output></label>
          <label>Drone volume <input id="drone-volume" type="range" min="0" max="1" step="0.01" value="0.38"><output id="drone-volume-val">38%</output></label>
        </div>
      </div>
    </section>

    <section class="studio-card" aria-labelledby="intervals-heading">
      <div class="card-head">
        <div>
          <span class="eyebrow">02 · SYMPATHETIC HARMONY</span>
          <h2 id="intervals-heading">Pedal-Tone Interval &amp; Resonance Lab</h2>
        </div>
        <div class="segmented" role="group" aria-label="Interval mode">
          <button type="button" class="imode-btn" data-imode="explore" aria-pressed="true">Explore</button>
          <button type="button" class="imode-btn" data-imode="drill">Ear drill</button>
        </div>
      </div>

      <div class="filter-row" role="group" aria-label="Interval character">
        <button type="button" class="icat-btn" data-icat="all" aria-pressed="true">All intervals</button>
        <button type="button" class="icat-btn" data-icat="consonant">Open consonances</button>
        <button type="button" class="icat-btn" data-icat="triadic">Triadic colour</button>
        <button type="button" class="icat-btn" data-icat="tension">Tension &amp; leading</button>
      </div>

      <div id="interval-explore-panel">
        <div id="interval-grid" class="interval-grid"></div>
        <p id="interval-insight" class="coach">Select any interval to sound it over the pedal tone and compare pure ratios against 12-TET.</p>
      </div>

      <div id="interval-drill-panel" hidden>
        <div class="drill-actions">
          <button id="drill-new" type="button" class="primary">New interval</button>
          <button id="drill-replay" type="button" disabled>Replay over drone</button>
          <button id="drill-reveal" type="button" disabled>Reveal</button>
        </div>
        <p id="drill-prompt" class="coach">Press New interval to hear a degree above the tonic pedal.</p>
        <div id="drill-choices" class="interval-choices"></div>
        <p id="drill-lock" class="muted"></p>
      </div>
    </section>

    <section class="studio-card" aria-labelledby="rhythm-heading">
      <div class="card-head">
        <div>
          <span class="eyebrow">03 · INTERNAL TIME</span>
          <h2 id="rhythm-heading">Organic Rhythm, Polyrhythms &amp; Beat Dropping</h2>
        </div>
        <div class="card-head-actions">
          <button id="rhythm-toggle" type="button" class="primary">Start pulse · Space</button>
          <button id="rhythm-fullscreen" type="button">Full-screen · F</button>
        </div>
      </div>

      <div class="rhythm-layout">
        <div class="rhythm-controls">
          <div class="control-row">
            <label class="inline-field">
              BPM
              <input id="rhythm-bpm" type="number" min="30" max="240" step="1" value="76">
            </label>
            <button id="rhythm-tap" type="button">Tap · T</button>
            <label class="inline-field">
              Beats / bar
              <input id="rhythm-beats" type="number" min="2" max="12" step="1" value="4">
            </label>
            <label class="inline-field">
              Accent
              <select id="rhythm-accent">
                <option value="downbeat">Beat 1</option>
                <option value="backbeat">Backbeat (2 &amp; 4)</option>
                <option value="none">Flat somatic pulse</option>
              </select>
            </label>
          </div>

          <div class="control-row">
            <label class="inline-field">
              Subdivision / Polyrhythm
              <select id="rhythm-poly">
                <option value="off">Off</option>
                <option value="2">2 · Eighths</option>
                <option value="3">3 · Triplets</option>
                <option value="4">4 · Sixteenths</option>
                <option value="3:2">3 : 2 cross-rhythm</option>
                <option value="4:3">4 : 3 cross-rhythm</option>
                <option value="5:4">5 : 4 quintuplet</option>
                <option value="7:4">7 : 4 septuplet</option>
              </select>
            </label>
            <label class="slider-inline">
              Poly mix <input id="rhythm-poly-vol" type="range" min="0" max="1" step="0.01" value="0.6"><output id="rhythm-poly-vol-val">60%</output>
            </label>
            <label class="slider-inline">
              Pulse volume <input id="rhythm-vol" type="range" min="0" max="1" step="0.01" value="0.7"><output id="rhythm-vol-val">70%</output>
            </label>
          </div>

          <div class="drop-box">
            <label class="slider-inline">
              Intermittent beat drop <input id="rhythm-drop" type="range" min="0" max="80" step="5" value="0"><output id="rhythm-drop-val">0%</output>
            </label>
            <label><input id="rhythm-drop-downbeat" type="checkbox"> Allow dropping beat 1</label>
            <div class="control-row">
              <label class="inline-field">
                Play bars <input id="rhythm-bars-on" type="number" min="1" max="8" step="1" value="3">
              </label>
              <label class="inline-field">
                Silent bars <input id="rhythm-bars-off" type="number" min="0" max="4" step="1" value="0">
              </label>
              <label><input id="rhythm-hide-silent" type="checkbox"> Hide visual pulse on silent bars</label>
            </div>
          </div>
        </div>

        <div class="pulse-wrap">
          <canvas id="studio-pulse" width="320" height="280" role="img" aria-label="Orbital rhythm pulse visualizer"></canvas>
          <div id="rhythm-readout" class="muted">Stopped · 76 BPM</div>
        </div>
      </div>
    </section>

    <footer>
      <span><kbd>Space</kbd> start/pause pulse</span>
      <span><kbd>D</kbd> toggle drone</span>
      <span><kbd>F</kbd> full-screen somatic view</span>
      <span><kbd>T</kbd> tap tempo</span>
      <span><kbd>Esc</kbd> silence &amp; exit</span>
    </footer>
  </main>

  <div id="somatic-overlay" class="somatic-overlay" hidden role="dialog" aria-modal="true" aria-label="Full-screen somatic pulse">
    <div class="somatic-top">
      <span id="somatic-meta" class="eyebrow"></span>
      <span id="somatic-drone-meta" class="muted"></span>
    </div>
    <canvas id="somatic-canvas" width="680" height="680"></canvas>
    <div class="somatic-bar">
      <button id="somatic-rhythm-btn" type="button" class="primary">Start pulse · Space</button>
      <button id="somatic-drone-btn" type="button">Drone · D</button>
      <button id="somatic-exit-btn" type="button">Exit · Esc</button>
    </div>
  </div>`;
}
