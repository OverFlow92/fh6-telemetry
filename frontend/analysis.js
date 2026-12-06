/**
 * Page d'analyse — comparaison de deux tours de deux sessions.
 *
 * Flux :
 * 1. Charger la liste des sessions → peupler les sélecteurs A et B.
 * 2. Quand une session est choisie, charger ses tours → peupler le sélecteur tour.
 * 3. "Comparer" → fetcher les paquets des deux tours, tracer les graphiques.
 *
 * Les graphiques (vitesse, gaz/frein) sont tracés sur canvas avec l'axe X
 * normalisé sur le temps de tour (0 → 1).
 */
import { THEMES, THEME_LABELS, DEFAULT_THEME } from './layouts.js';

// ─── Constantes ───────────────────────────────────────────────────────────────
const COLOR_A  = '#00d4ff';
const COLOR_B  = '#ff4040';
const GRID_CLR = '#1c1c2e';

// ─── Utilitaires ─────────────────────────────────────────────────────────────
function fmtLap(ms) {
  if (!ms || ms <= 0) return '—:——.———';
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  const ss = (s % 60).toFixed(3).padStart(6, '0');
  return `${m}:${ss}`;
}
function fmtDate(ms) {
  return new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}
function fmtSpd(kmh) { return `${Math.round(kmh)} km/h`; }

// ─── Thème ────────────────────────────────────────────────────────────────────
const themeSel = document.getElementById('theme-select');
const saved = (() => {
  try { return JSON.parse(localStorage.getItem('fh6.dashboard') || '{}'); } catch { return {}; }
})();
let currentTheme = saved.theme || DEFAULT_THEME;

for (const t of THEMES) {
  const o = document.createElement('option');
  o.value = t; o.textContent = THEME_LABELS[t] ?? t;
  if (t === currentTheme) o.selected = true;
  themeSel.appendChild(o);
}
document.getElementById('theme-stylesheet').href = `/themes/${currentTheme}.css`;
document.body.dataset.theme = currentTheme;
themeSel.addEventListener('change', e => {
  currentTheme = e.target.value;
  document.getElementById('theme-stylesheet').href = `/themes/${currentTheme}.css`;
  document.body.dataset.theme = currentTheme;
  saved.theme = currentTheme;
  localStorage.setItem('fh6.dashboard', JSON.stringify(saved));
});

// ─── Sélecteurs ───────────────────────────────────────────────────────────────
const selSessA = document.getElementById('sel-sess-a');
const selSessB = document.getElementById('sel-sess-b');
const selLapA  = document.getElementById('sel-lap-a');
const selLapB  = document.getElementById('sel-lap-b');
const btnCmp   = document.getElementById('btn-compare');
const content  = document.getElementById('content');
const emptyEl  = document.getElementById('empty-state');

let sessions = [];
let lapsA = [], lapsB = [];

async function loadSessions() {
  const j = await fetch('/api/sessions').then(r => r.json());
  sessions = j.sessions || [];
  populateSessionSel(selSessA, sessions);
  populateSessionSel(selSessB, sessions);
}

function populateSessionSel(sel, list) {
  sel.innerHTML = '<option value="">— choisir —</option>';
  for (const s of list) {
    const o = document.createElement('option');
    o.value = s.id;
    const label = s.label ? ` — ${s.label}` : '';
    o.textContent = `#${s.id} ${fmtDate(s.started_at)}${label}`;
    sel.appendChild(o);
  }
}

async function loadLaps(sessionId, lapSel, lapsRef) {
  lapSel.innerHTML = '<option value="">Chargement…</option>';
  lapsRef.length = 0;
  if (!sessionId) {
    lapSel.innerHTML = '<option value="">—</option>';
    checkReady();
    return;
  }
  const j = await fetch(`/api/sessions/${sessionId}`).then(r => r.json());
  const laps = j.laps || [];
  lapsRef.push(...laps);
  lapSel.innerHTML = '<option value="">— tour —</option>';
  for (const lap of laps) {
    const o = document.createElement('option');
    o.value = lap.lap_number;
    const best = lap.is_best ? ' ★' : '';
    o.textContent = `Tour ${lap.lap_number} — ${fmtLap(lap.lap_time_ms)}${best}`;
    lapSel.appendChild(o);
  }
  checkReady();
}

function checkReady() {
  btnCmp.disabled = !(selSessA.value && selLapA.value && selSessB.value && selLapB.value);
}

selSessA.addEventListener('change', () => loadLaps(selSessA.value, selLapA, lapsA));
selSessB.addEventListener('change', () => loadLaps(selSessB.value, selLapB, lapsB));
selLapA.addEventListener('change', checkReady);
selLapB.addEventListener('change', checkReady);

// ─── Fetch packets pour un tour spécifique ────────────────────────────────────
async function fetchLapPackets(sessionId, lapNumber, laps) {
  const meta = laps.find(l => l.lap_number === parseInt(lapNumber, 10));
  if (!meta) throw new Error(`Lap ${lapNumber} not found in session ${sessionId}`);
  const url = `/api/sessions/${sessionId}/packets?start_t_ms=${meta.start_t_ms}&end_t_ms=${meta.end_t_ms}&limit=36000`;
  const j = await fetch(url).then(r => r.json());
  // Filtrer strict sur le tour, garder uniquement les paquets avec lap_cur ≥ 0
  return (j.packets || []).filter(p => p.lap === parseInt(lapNumber, 10) && p.lap_cur >= 0);
}

// ─── Rendu canvas ──────────────────────────────────────────────────────────────
function createCanvas(height = 160) {
  const c = document.createElement('canvas');
  c.style.width  = '100%';
  c.style.height = height + 'px';
  return c;
}

function drawChart(canvas, traceA, traceB, options) {
  const { title, getY, yMax, yMin = 0, yLabel, yStep, colors = [COLOR_A, COLOR_B] } = options;
  const dpr = window.devicePixelRatio || 1;
  const W   = canvas.offsetWidth  || canvas.parentElement?.offsetWidth  || 800;
  const H   = canvas.offsetHeight || 160;
  canvas.width  = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pad = { t: 24, r: 12, b: 28, l: 42 };
  const cw  = W - pad.l - pad.r;
  const ch  = H - pad.t - pad.b;
  const range = yMax - yMin;

  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim() || '#16162a';
  ctx.fillRect(0, 0, W, H);

  // Titre
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-dim').trim() || '#8080a0';
  ctx.font      = `11px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title, pad.l + 4, 6);

  // Grille horizontale
  const steps = Math.ceil(range / yStep);
  ctx.strokeStyle = GRID_CLR;
  ctx.lineWidth   = 1;
  ctx.fillStyle   = getComputedStyle(document.documentElement).getPropertyValue('--text-dim').trim() || '#8080a0';
  ctx.font        = '9px monospace';
  ctx.textAlign   = 'right';
  for (let i = 0; i <= steps; i++) {
    const v = yMin + i * yStep;
    if (v > yMax) break;
    const y = pad.t + ch - ((v - yMin) / range) * ch;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + cw, y); ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillText(yLabel ? yLabel(v) : v, pad.l - 3, y);
  }

  // Axe X
  ctx.strokeStyle = '#333';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t + ch); ctx.lineTo(pad.l + cw, pad.t + ch); ctx.stroke();

  // Traces
  function drawTrace(trace, color) {
    if (!trace || trace.length < 2) return;
    const tMax = trace[trace.length - 1].lap_cur;
    if (tMax <= 0) return;
    ctx.strokeStyle = color;
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';
    ctx.beginPath();
    let first = true;
    for (const p of trace) {
      const x = pad.l + (p.lap_cur / tMax) * cw;
      const y = pad.t + ch - (Math.max(yMin, Math.min(yMax, getY(p))) - yMin) / range * ch;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawTrace(traceA, colors[0]);
  drawTrace(traceB, colors[1]);

  // Labels temps X
  ctx.fillStyle    = getComputedStyle(document.documentElement).getPropertyValue('--text-dim').trim() || '#8080a0';
  ctx.font         = '9px monospace';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'top';
  const tMaxA = traceA.length ? traceA[traceA.length - 1].lap_cur : 0;
  const tMaxB = traceB.length ? traceB[traceB.length - 1].lap_cur : 0;
  const tMax  = Math.max(tMaxA, tMaxB);
  if (tMax > 0) {
    const xStep = Math.max(1, Math.ceil(tMax / 6));
    for (let t = 0; t <= tMax; t += xStep) {
      const x = pad.l + (t / tMax) * cw;
      ctx.fillText(`${Math.round(t)}s`, x, pad.t + ch + 4);
    }
  }
}

// ─── Statistiques récapitulatives ─────────────────────────────────────────────
function computeStats(trace) {
  if (!trace.length) return {};
  const speeds = trace.map(p => p.speed_kmh || 0);
  const thr    = trace.map(p => (p.throttle || 0) / 255 * 100);
  const brk    = trace.map(p => (p.brake    || 0) / 255 * 100);
  const lapTime = trace[trace.length - 1].lap_cur;
  return {
    lapTime,
    vMax:  Math.max(...speeds),
    vAvg:  speeds.reduce((a, b) => a + b, 0) / speeds.length,
    thrAvg: thr.reduce((a, b) => a + b, 0) / thr.length,
    brkAvg: brk.reduce((a, b) => a + b, 0) / brk.length,
  };
}

function renderSummary(statsA, statsB) {
  const rows = [
    { label: 'Temps de tour', fmtA: fmtLap(statsA.lapTime * 1000), fmtB: fmtLap(statsB.lapTime * 1000),
      delta: statsA.lapTime - statsB.lapTime, fmt: d => `${d >= 0 ? '+' : ''}${d.toFixed(3)} s`, invert: true },
    { label: 'Vitesse max',   fmtA: fmtSpd(statsA.vMax), fmtB: fmtSpd(statsB.vMax),
      delta: statsA.vMax - statsB.vMax, fmt: d => `${d >= 0 ? '+' : ''}${Math.round(d)} km/h`, invert: false },
    { label: 'Vitesse moy.',  fmtA: fmtSpd(statsA.vAvg), fmtB: fmtSpd(statsB.vAvg),
      delta: statsA.vAvg - statsB.vAvg, fmt: d => `${d >= 0 ? '+' : ''}${Math.round(d)} km/h`, invert: false },
    { label: 'Gaz moyen',     fmtA: `${statsA.thrAvg.toFixed(1)} %`, fmtB: `${statsB.thrAvg.toFixed(1)} %`,
      delta: null },
    { label: 'Frein moyen',   fmtA: `${statsA.brkAvg.toFixed(1)} %`, fmtB: `${statsB.brkAvg.toFixed(1)} %`,
      delta: null },
  ];

  return `
    <table class="summary-table">
      <thead>
        <tr>
          <th></th>
          <th style="color:${COLOR_A}">A — Tour ${selLapA.value}</th>
          <th style="color:${COLOR_B}">B — Tour ${selLapB.value}</th>
          <th>Δ (A − B)</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => {
          let deltaCell = '<td>—</td>';
          if (r.delta !== null) {
            // invert=true → delta négatif = A plus rapide = vert
            const cls = r.delta === 0 ? '' :
              ((r.invert ? r.delta < 0 : r.delta > 0) ? 'faster' : 'slower');
            deltaCell = `<td class="${cls}">${r.fmt(r.delta)}</td>`;
          }
          return `<tr><td>${r.label}</td><td>${r.fmtA}</td><td>${r.fmtB}</td>${deltaCell}</tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

// ─── Bouton Comparer ───────────────────────────────────────────────────────────
btnCmp.addEventListener('click', async () => {
  btnCmp.disabled  = true;
  btnCmp.textContent = 'Chargement…';
  content.innerHTML  = '<div class="empty">Chargement des données…</div>';

  try {
    const [traceA, traceB] = await Promise.all([
      fetchLapPackets(selSessA.value, selLapA.value, lapsA),
      fetchLapPackets(selSessB.value, selLapB.value, lapsB),
    ]);

    if (!traceA.length || !traceB.length) {
      content.innerHTML = '<div class="empty">Aucun paquet trouvé pour un ou les deux tours.<br>Essaie de sélectionner une session avec des données enregistrées.</div>';
      return;
    }

    content.innerHTML = '';

    // ── Légende ────────────────────────────────────────────────
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.innerHTML = `
      <span><span class="legend-dot" style="background:${COLOR_A}"></span>
        A — Session #${selSessA.value}, Tour ${selLapA.value}</span>
      <span><span class="legend-dot" style="background:${COLOR_B}"></span>
        B — Session #${selSessB.value}, Tour ${selLapB.value}</span>
    `;
    content.appendChild(legend);

    // ── Graphique Vitesse ──────────────────────────────────────
    const speedCard = document.createElement('div');
    speedCard.className = 'chart-card';
    speedCard.innerHTML = '<div class="chart-title">Vitesse (km/h)</div>';
    const speedCanvas = createCanvas(160);
    speedCard.appendChild(speedCanvas);
    content.appendChild(speedCard);

    // ── Graphique Gaz ──────────────────────────────────────────
    const thrCard = document.createElement('div');
    thrCard.className = 'chart-card';
    thrCard.innerHTML = '<div class="chart-title">Gaz (%)</div>';
    const thrCanvas = createCanvas(110);
    thrCard.appendChild(thrCanvas);
    content.appendChild(thrCard);

    // ── Graphique Frein ────────────────────────────────────────
    const brkCard = document.createElement('div');
    brkCard.className = 'chart-card';
    brkCard.innerHTML = '<div class="chart-title">Frein (%)</div>';
    const brkCanvas = createCanvas(110);
    brkCard.appendChild(brkCanvas);
    content.appendChild(brkCard);

    // ── Tableau récap ──────────────────────────────────────────
    const sumCard = document.createElement('div');
    sumCard.className = 'summary-card';
    sumCard.innerHTML = `<div class="summary-title">Récapitulatif</div>`;
    const statsA = computeStats(traceA);
    const statsB = computeStats(traceB);
    sumCard.innerHTML += renderSummary(statsA, statsB);
    content.appendChild(sumCard);

    // Attendre que le DOM soit rendu avant de dessiner les canvas
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        drawChart(speedCanvas, traceA, traceB, {
          title: 'Vitesse (km/h)', getY: p => p.speed_kmh || 0,
          yMax: Math.ceil(Math.max(...traceA.concat(traceB).map(p => p.speed_kmh || 0)) / 50) * 50,
          yMin: 0, yStep: 50, yLabel: v => v,
        });
        drawChart(thrCanvas, traceA, traceB, {
          title: 'Gaz (%)', getY: p => (p.throttle || 0) / 255 * 100,
          yMax: 100, yMin: 0, yStep: 25, yLabel: v => v + '%',
        });
        drawChart(brkCanvas, traceA, traceB, {
          title: 'Frein (%)', getY: p => (p.brake || 0) / 255 * 100,
          yMax: 100, yMin: 0, yStep: 25, yLabel: v => v + '%',
        });
      });
    });

  } catch (e) {
    content.innerHTML = `<div class="empty">Erreur : ${e.message}</div>`;
    console.error(e);
  } finally {
    btnCmp.disabled   = false;
    btnCmp.textContent = 'Comparer';
    checkReady();
  }
});

// ─── Init ──────────────────────────────────────────────────────────────────────
await loadSessions();
