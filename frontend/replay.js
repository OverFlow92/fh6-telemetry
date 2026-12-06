import { LAYOUTS, THEMES, THEME_LABELS, DEFAULT_THEME } from './layouts.js';
import { placeStyle } from './shared/grid.js';
import { presetsApi, fillLayoutSelect, resolveLayout, upgradeLayoutKey } from './shared/presets.js';
import { Speedometer } from './widgets/speedometer.js';
import { Tachometer } from './widgets/tachometer.js';
import { GearIndicator } from './widgets/gear.js';
import { InputBars } from './widgets/inputs.js';
import { LapTimer } from './widgets/lap-timer.js';
import { GMeter } from './widgets/gmeter.js';
import { TireTemps } from './widgets/tire-temps.js';
import { Suspension } from './widgets/suspension.js';
import { Engine } from './widgets/engine.js';
import { MiniMap } from './widgets/minimap.js';
import { Traces } from './widgets/traces.js';
import { AidIndicators } from './widgets/aids.js';
import { DamageTracker } from './widgets/damage.js';
import { MechStress }    from './widgets/mech-stress.js';
import { ShiftLights }   from './widgets/shift-lights.js';
import { SpeedDigital }  from './widgets/speed-digital.js';
import { DriftAngle }   from './widgets/drift.js';
import { Understeer }   from './widgets/understeer.js';
import { SectorTimes }  from './widgets/sectors.js';
import { AlertsWidget } from './widgets/alerts.js';
import { CarInfo }      from './widgets/car-info.js';

const WIDGETS = {
  [Speedometer.id]:   Speedometer,
  [Tachometer.id]:    Tachometer,
  [GearIndicator.id]: GearIndicator,
  [InputBars.id]:     InputBars,
  [LapTimer.id]:      LapTimer,
  [GMeter.id]:        GMeter,
  [TireTemps.id]:     TireTemps,
  [Suspension.id]:    Suspension,
  [Engine.id]:        Engine,
  [MiniMap.id]:       MiniMap,
  [Traces.id]:        Traces,
  [AidIndicators.id]: AidIndicators,
  [DamageTracker.id]: DamageTracker,
  [MechStress.id]:    MechStress,
  [ShiftLights.id]:   ShiftLights,
  [SpeedDigital.id]:  SpeedDigital,
  [DriftAngle.id]:    DriftAngle,
  [Understeer.id]:    Understeer,
  [SectorTimes.id]:   SectorTimes,
  [AlertsWidget.id]:  AlertsWidget,
  [CarInfo.id]:       CarInfo,
};

const STORAGE_KEY = 'fh6.dashboard';
const params = new URLSearchParams(location.search);
const SESSION_ID = parseInt(params.get('id'), 10);

if (!SESSION_ID) {
  document.getElementById('meta-bar').innerHTML =
    'Aucune session sélectionnée. <a href="/sessions.html" style="color: var(--accent)">Choisir une session →</a>';
  throw new Error('no session id');
}

function fmtTime(ms) {
  if (ms == null || isNaN(ms)) return '—:——';
  const total = Math.max(0, ms) / 1000;
  const m = Math.floor(total / 60);
  const s = (total - m * 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}
function fmtDate(ms) {
  return new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
}

// ───────── State ─────────
const state = (() => {
  try { return { layout: 'gt', theme: DEFAULT_THEME, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; }
  catch (_) { return { layout: 'gt', theme: DEFAULT_THEME }; }
})();

let widgets = [];
let presets = [];   // presets perso (serveur), partagés entre appareils
let session = null;
let packets = [];    // [{t_ms, ...dashboard data}, ...]
let t0 = 0;          // first t_ms of session
let tEnd = 0;        // last t_ms of session
let playing = false;
let speed = 1;
let posMs = 0;       // current play position, in ms from t0
let lastTickRT = 0;  // last requestAnimationFrame timestamp
let cursorIndex = 0; // packets[cursorIndex] is at or just before posMs

// ───────── Topbar selectors ─────────
function applyTheme(name) {
  const link = document.getElementById('theme-stylesheet');
  link.href = `/themes/${name}.css`;
  document.body.dataset.theme = name;
}

function buildSelectors() {
  const layoutSel = document.getElementById('layout-select');
  fillLayoutSelect(layoutSel, LAYOUTS, presets, state.layout);
  layoutSel.addEventListener('change', e => {
    state.layout = e.target.value;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    rebuildWidgets();
    if (packets.length) renderAt(posMs);
  });

  const themeSel = document.getElementById('theme-select');
  for (const t of THEMES) {
    const opt = document.createElement('option');
    opt.value = t; opt.textContent = THEME_LABELS[t] ?? t;
    if (t === state.theme) opt.selected = true;
    themeSel.appendChild(opt);
  }
  themeSel.addEventListener('change', e => {
    state.theme = e.target.value;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    applyTheme(state.theme);
  });
}

function rebuildWidgets() {
  const grid = document.getElementById('grid');
  for (const w of widgets) w.dispose();
  widgets = [];
  grid.innerHTML = '';
  // Prédéfini, ou preset perso (placement libre) enregistré par le serveur
  const layout = resolveLayout(state.layout, LAYOUTS, presets);
  grid.classList.toggle('free', layout.custom);
  for (const item of layout.items) {
    const W = WIDGETS[item.id];
    if (!W) continue;
    const el = document.createElement('div');
    Object.assign(el.style, placeStyle(item));
    grid.appendChild(el);
    widgets.push(new W(el, item.opts || {}));
  }
}

// ───────── Loading ─────────
async function loadSession() {
  const meta = await fetch(`/api/sessions/${SESSION_ID}`).then(r => {
    if (!r.ok) throw new Error('session not found');
    return r.json();
  });
  session = meta;

  // Pull all packets (limit safety: 360 000 ≈ 100 min @ 60 Hz). Adjust if needed.
  const j = await fetch(`/api/sessions/${SESSION_ID}/packets?limit=360000`).then(r => r.json());
  packets = j.packets;

  if (packets.length === 0) {
    document.getElementById('meta-bar').textContent = 'Session vide — aucun paquet enregistré.';
    return;
  }

  t0 = packets[0].t_ms;
  tEnd = packets[packets.length - 1].t_ms;
  posMs = 0;
  cursorIndex = 0;

  // Meta bar
  const startedAt = fmtDate(session.started_at);
  const durTotal = fmtTime(tEnd - t0);
  const laps = session.laps || [];
  const bestLap = session.best_lap_ms ? fmtTime(session.best_lap_ms) : '—';
  document.getElementById('meta-bar').innerHTML = `
    <span>Session <strong>#${session.id}${session.label ? ' — ' + session.label : ''}</strong></span>
    <span>Début <strong>${startedAt}</strong></span>
    <span>Durée <strong>${durTotal}</strong></span>
    <span>${packets.length.toLocaleString()} paquets</span>
    <span>${laps.length} tour(s)</span>
    <span>Meilleur <strong>${bestLap}</strong></span>
  `;

  document.getElementById('time-total').textContent = fmtTime(tEnd - t0);
  const scrub = document.getElementById('scrubber');
  scrub.max = String(tEnd - t0);
  scrub.value = '0';

  renderAt(0);
}

// ───────── Playback engine ─────────
function findCursor(targetMs) {
  // Binary-search for the rightmost packet with (t_ms - t0) <= targetMs
  let lo = 0, hi = packets.length - 1;
  const t = t0 + targetMs;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (packets[mid].t_ms <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function renderAt(targetMs) {
  posMs = Math.max(0, Math.min(targetMs, tEnd - t0));
  cursorIndex = findCursor(posMs);
  const p = packets[cursorIndex];
  if (!p) return;
  for (const w of widgets) {
    try { w.update(p); } catch (e) { console.error(e); }
  }
  document.getElementById('time-now').textContent = fmtTime(posMs);
  const scrub = document.getElementById('scrubber');
  if (document.activeElement !== scrub) scrub.value = String(Math.round(posMs));
}

function tick(rt) {
  if (!playing) return;
  if (!lastTickRT) lastTickRT = rt;
  const dt = (rt - lastTickRT) * speed;
  lastTickRT = rt;
  let next = posMs + dt;
  if (next >= tEnd - t0) {
    next = tEnd - t0;
    playing = false;
    updatePlayBtn();
  }
  renderAt(next);
  if (playing) requestAnimationFrame(tick);
}

function play() {
  if (playing || packets.length === 0) return;
  if (posMs >= tEnd - t0) posMs = 0;   // restart from beginning if at end
  playing = true;
  lastTickRT = 0;
  updatePlayBtn();
  requestAnimationFrame(tick);
}
function pause() {
  playing = false;
  updatePlayBtn();
}
function togglePlay() { playing ? pause() : play(); }

function updatePlayBtn() {
  document.getElementById('btn-play').textContent = playing ? '❚❚' : '▶';
}

// ───────── Controls wiring ─────────
function wireControls() {
  document.getElementById('btn-play').addEventListener('click', togglePlay);
  document.getElementById('btn-back').addEventListener('click', () => renderAt(posMs - 5000));
  document.getElementById('btn-forward').addEventListener('click', () => renderAt(posMs + 5000));

  const scrub = document.getElementById('scrubber');
  scrub.addEventListener('input', e => renderAt(parseInt(e.target.value, 10)));

  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      speed = parseFloat(btn.dataset.speed);
      document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('on', b === btn));
    });
  });

  document.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'ArrowLeft')  renderAt(posMs - (e.shiftKey ? 30000 : 5000));
    else if (e.code === 'ArrowRight') renderAt(posMs + (e.shiftKey ? 30000 : 5000));
  });
}

// ───────── Fullscreen ─────────
function initFullscreen() {
  const btn = document.getElementById('btn-fullscreen');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {});
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch(() => {});
    }
  });
  const onChange = () => {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    btn.textContent = isFs ? '⊠' : '⛶';
    btn.title = isFs ? 'Quitter le plein écran' : 'Plein écran';
  };
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
}

// ───────── Boot ─────────
applyTheme(state.theme);
try { presets = await presetsApi.list(); } catch (_) { presets = []; }
state.layout = upgradeLayoutKey(state.layout);
buildSelectors();
rebuildWidgets();
wireControls();
initFullscreen();
try { await loadSession(); }
catch (e) {
  document.getElementById('meta-bar').textContent = `Erreur: ${e.message}`;
}
