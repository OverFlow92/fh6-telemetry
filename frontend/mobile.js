/**
 * Mobile dashboard — vue simplifiée pour smartphone.
 * Mise à jour directe du DOM (pas de système de widgets).
 */
import { TelemetryClient } from './shared/ws-client.js';

function fmtLap(sec) {
  if (!sec || sec <= 0) return '—:——.———';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

// DOM refs
const dot          = document.getElementById('dot');
const statusText   = document.getElementById('status-text');
const fsDot        = document.getElementById('fs-dot');
const fsStatusTxt  = document.getElementById('fs-status-txt');
const speedEl      = document.getElementById('speed');
const gearEl       = document.getElementById('gear');
const rpmFill      = document.getElementById('rpm-fill');
const throttleFill = document.getElementById('throttle-fill');
const brakeFill    = document.getElementById('brake-fill');
const hbFill       = document.getElementById('hb-fill');
const throttlePct  = document.getElementById('throttle-pct');
const brakePct     = document.getElementById('brake-pct');
const hbPct        = document.getElementById('hb-pct');
const lapNo        = document.getElementById('lap-no');
const lapCurEl     = document.getElementById('lap-cur');
const lapBestEl    = document.getElementById('lap-best');
const lapLastEl    = document.getElementById('lap-last');

function gearLabel(g) {
  if (g === 0) return 'N';
  if (g === 10 || g === 11) return 'R';
  return String(g);
}

function update(d) {
  // Speed
  const spd = Math.round(d.speed_kmh || 0);
  speedEl.textContent = spd;

  // Speed color
  const maxSpd = 300;
  const spdRatio = spd / maxSpd;
  speedEl.style.color =
    spdRatio < 0.5 ? 'var(--text)' :
    spdRatio < 0.8 ? 'var(--warn)' : 'var(--danger)';

  // Gear
  const g = d.gear ?? 0;
  gearEl.textContent = gearLabel(g);
  gearEl.className = `gear-block${g === 0 ? ' neutral' : g >= 10 ? ' reverse' : ''}`;

  // RPM bar
  const rpmPct = d.rpm && d.rpm_max
    ? Math.min(100, (d.rpm / d.rpm_max) * 100)
    : 0;
  rpmFill.style.width = rpmPct + '%';
  rpmFill.className = 'rpm-fill' +
    (rpmPct > 95 ? ' danger' : rpmPct > 80 ? ' warn' : '');

  // Inputs
  const tPct = Math.round((d.throttle || 0) / 255 * 100);
  const bPct = Math.round((d.brake    || 0) / 255 * 100);
  const hPct = Math.round((d.handbrake || 0) / 255 * 100);
  throttleFill.style.width = tPct + '%';
  brakeFill.style.width    = bPct + '%';
  hbFill.style.width       = hPct + '%';
  throttlePct.textContent  = tPct + '%';
  brakePct.textContent     = bPct + '%';
  hbPct.textContent        = hPct + '%';

  // Lap times
  lapNo.textContent     = d.lap || '—';
  lapCurEl.textContent  = fmtLap(d.lap_cur);
  lapBestEl.textContent = fmtLap(d.lap_best);
  lapLastEl.textContent = fmtLap(d.lap_last);
}

function onStatus({ connected, demo }) {
  const label = connected ? (demo ? 'DÉMO' : 'En direct') : 'En attente…';
  const dotClass = connected ? (demo ? 'dot demo' : 'dot live') : 'dot';

  dot.className         = dotClass;
  statusText.textContent = label;
  fsDot.className       = connected ? (demo ? 'fs-dot demo' : 'fs-dot live') : 'fs-dot';
  fsStatusTxt.textContent = label;

  if (!connected) {
    speedEl.textContent = '0';
    speedEl.style.color = '';
    rpmFill.style.width = '0%';
  }
}

const ws = new TelemetryClient(`ws://${location.host}/ws`);
ws.onPacket(update);
ws.onStatus(onStatus);

// ── Plein écran ──────────────────────────────────────────────────────────────
const btnFs    = document.getElementById('btn-fs');
const btnExit  = document.getElementById('btn-exit-fs');
const fsBar    = document.getElementById('fs-bar');

let _fadeTimer = null;

/** Affiche la barre flottante 3 s puis la fait disparaître. */
function showFsBar() {
  fsBar.classList.remove('faded');
  clearTimeout(_fadeTimer);
  _fadeTimer = setTimeout(() => fsBar.classList.add('faded'), 3000);
}

async function enterFullscreen() {
  try {
    const el = document.documentElement;
    if (el.requestFullscreen)             await el.requestFullscreen({ navigationUI: 'hide' });
    else if (el.webkitRequestFullscreen)  await el.webkitRequestFullscreen();
  } catch (_) { /* ignoré — iOS Safari ne supporte pas l'API */ }
}

function exitFullscreen() {
  if (document.exitFullscreen)            document.exitFullscreen();
  else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
}

function onFsChange() {
  const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
  document.body.classList.toggle('fs', isFs);

  if (isFs) {
    showFsBar();
    document.addEventListener('touchstart', showFsBar, { passive: true });
    document.addEventListener('click', showFsBar);
    // Essayer de verrouiller l'orientation en paysage
    try { screen.orientation?.lock?.('landscape'); } catch (_) {}
  } else {
    clearTimeout(_fadeTimer);
    fsBar.classList.remove('faded');
    document.removeEventListener('touchstart', showFsBar);
    document.removeEventListener('click', showFsBar);
    try { screen.orientation?.unlock?.(); } catch (_) {}
  }
}

btnFs.addEventListener('click', enterFullscreen);
btnExit.addEventListener('click', exitFullscreen);
document.addEventListener('fullscreenchange', onFsChange);
document.addEventListener('webkitfullscreenchange', onFsChange);
