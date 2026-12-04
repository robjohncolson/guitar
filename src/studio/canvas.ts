import type { RhythmConfig, RhythmState } from '../audio/rhythm';

export function drawSomaticPulse(
  canvas: HTMLCanvasElement,
  state: RhythmState,
  config: RhythmConfig,
  droneActive: boolean,
  hideOnSilent: boolean,
  reducedMotion: boolean,
): void {
  const w = Math.max(240, Math.round(canvas.clientWidth || canvas.width));
  const h = Math.max(200, Math.round(canvas.clientHeight || canvas.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const p = canvas.getContext('2d');
  if (!p) return;
  p.setTransform(dpr, 0, 0, dpr, 0, 0);
  p.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.max(48, Math.min(w, h) * 0.34);

  // Subtle ambient drone aura at center
  if (droneActive) {
    const auraRadius = radius * 0.56;
    const grad = p.createRadialGradient(cx, cy, 4, cx, cy, auraRadius);
    grad.addColorStop(0, 'rgba(200, 216, 167, 0.16)');
    grad.addColorStop(0.65, 'rgba(155, 180, 140, 0.06)');
    grad.addColorStop(1, 'rgba(20, 27, 23, 0)');
    p.fillStyle = grad;
    p.beginPath();
    p.arc(cx, cy, auraRadius, 0, Math.PI * 2);
    p.fill();
  }

  // Outer cycle track
  p.strokeStyle = state.running && state.barSilent ? '#28322b' : '#354436';
  p.lineWidth = 2;
  p.beginPath();
  p.arc(cx, cy, radius, 0, Math.PI * 2);
  p.stroke();

  if (state.running && state.barSilent && hideOnSilent) {
    p.fillStyle = '#8fa189';
    p.font = '14px Segoe UI';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillText('Internal time · silent bar', cx, cy);
    return;
  }

  const beats = Math.max(1, config.beatsPerBar);
  const beatDecay = state.running && !reducedMotion ? Math.exp(-state.beatProgress * 4.5) : 0;

  // Breathing concentric pulse ring
  if (state.running) {
    const breathe = reducedMotion ? 1 : 1 + beatDecay * (state.beat === 0 ? 0.075 : 0.04);
    p.strokeStyle = state.barSilent
      ? 'rgba(143, 161, 137, 0.22)'
      : state.lastPrimaryMuted
        ? 'rgba(200, 216, 167, 0.2)'
        : 'rgba(200, 216, 167, 0.45)';
    p.lineWidth = 2;
    p.beginPath();
    p.arc(cx, cy, radius * 0.86 * breathe, 0, Math.PI * 2);
    p.stroke();
  }

  // Primary beat orbit markers
  for (let i = 0; i < beats; i++) {
    const angle = -Math.PI / 2 + (i / beats) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    const isCurrent = state.running && state.beat === i;
    const isDownbeat = i === 0;
    const r = isCurrent ? (isDownbeat ? 9 : 7) : isDownbeat ? 5.5 : 4;
    p.beginPath();
    p.arc(x, y, r, 0, Math.PI * 2);
    p.fillStyle = isCurrent ? (state.barSilent ? '#6f7e6c' : '#c8d8a7') : isDownbeat ? '#7b8f71' : '#465646';
    p.fill();
  }

  // Smooth orbital sweep hand (primary cycle)
  if (state.running && !reducedMotion) {
    const sweepAngle = -Math.PI / 2 + state.barProgress * Math.PI * 2;
    p.strokeStyle = state.barSilent ? 'rgba(130, 150, 125, 0.35)' : 'rgba(200, 216, 167, 0.55)';
    p.lineWidth = 2;
    p.beginPath();
    p.moveTo(cx + Math.cos(sweepAngle) * (radius * 0.62), cy + Math.sin(sweepAngle) * (radius * 0.62));
    p.lineTo(cx + Math.cos(sweepAngle) * (radius * 0.94), cy + Math.sin(sweepAngle) * (radius * 0.94));
    p.stroke();
  }

  // Inner polyrhythm orbit
  if (state.polyCount > 0) {
    const innerRadius = radius * 0.54;
    p.strokeStyle = 'rgba(225, 173, 136, 0.28)';
    p.lineWidth = 1.5;
    p.beginPath();
    p.arc(cx, cy, innerRadius, 0, Math.PI * 2);
    p.stroke();

    const activePoly = state.running ? Math.floor(state.polyPhase) % state.polyCount : -1;
    for (let i = 0; i < state.polyCount; i++) {
      const angle = -Math.PI / 2 + (i / state.polyCount) * Math.PI * 2;
      const x = cx + Math.cos(angle) * innerRadius;
      const y = cy + Math.sin(angle) * innerRadius;
      p.beginPath();
      p.arc(x, y, i === activePoly ? 5.5 : 3, 0, Math.PI * 2);
      p.fillStyle = i === activePoly && !state.barSilent ? '#e1ad88' : '#735a49';
      p.fill();
    }

    if (state.running && !reducedMotion) {
      const polyAngle = -Math.PI / 2 + (state.polyPhase / state.polyCount) * Math.PI * 2;
      p.fillStyle = '#e1ad88';
      p.beginPath();
      p.arc(cx + Math.cos(polyAngle) * innerRadius, cy + Math.sin(polyAngle) * innerRadius, 4, 0, Math.PI * 2);
      p.fill();
    }
  }

  // Center readout
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillStyle = state.running ? (state.barSilent ? '#95a68f' : '#e5eddc') : '#a7b6a5';
  p.font = `${Math.round(Math.max(20, radius * 0.28))}px Segoe UI`;
  p.fillText(state.running ? String(state.beat + 1) : String(config.bpm), cx, cy - 6);
  p.fillStyle = '#8e9e89';
  p.font = '11px Segoe UI';
  p.fillText(state.running ? (state.barSilent ? 'SILENT BAR' : `BAR ${state.bar + 1}`) : 'BPM · READY', cx, cy + 16);
}
