/**
 * Sectors — temps de secteurs S1 / S2 / S3 en temps réel.
 *
 * Découpage : basé sur dist_traveled (odométrie cumulative).
 * Dès qu'un premier tour complet est effectué, le tour précédent
 * sert de référence pour les bornes S1/S2 (à 1/3 et 2/3 de la distance).
 *
 * Codes couleur F1 :
 *   violet  → meilleur secteur personnel (PB)
 *   vert    → plus rapide que le PB
 *   jaune   → similaire (Δ < 0.3 s)
 *   rouge   → plus lent que le PB
 */
import { Widget, themeVar } from '../shared/widget-base.js';

const PB_COLOR   = '#bf00ff';
const FAST_COLOR = '#00cc44';
const OK_COLOR   = '#ffd700';
const SLOW_COLOR = '#ff4040';
const DIM_COLOR  = 'var(--text-dim, #8080a0)';

function fmtSec(sec) {
  if (sec === null || sec === undefined) return '—:——.———';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

function fmtDelta(delta) {
  if (delta === null || delta === undefined) return '';
  const sign = delta >= 0 ? '+' : '';
  return `${sign}${delta.toFixed(3)}`;
}

function sectorColor(cur, best) {
  if (cur === null || best === null) return 'var(--accent, #00d4ff)';
  const d = cur - best;
  if (Math.abs(d) < 0.01)  return PB_COLOR;
  if (d < 0)               return FAST_COLOR;
  if (d < 0.3)             return OK_COLOR;
  return SLOW_COLOR;
}

export class SectorTimes extends Widget {
  static id          = 'sectors';
  static title       = 'Secteurs';
  static defaultSize = { w: 3, h: 3 };

  render() {
    const body = this.setupShell();
    body.style.cssText = 'padding:8px 10px; display:flex; flex-direction:column; gap:5px; justify-content:center;';

    // Reset state
    this._lastLap      = 0;
    this._lapStartDist = null;
    this._prevLapDist  = null;   // distance du tour précédent → sert de référence pour les bornes
    this._s1Crossed    = false;
    this._s2Crossed    = false;
    this._sectors      = [null, null, null];   // [s1_dur, s2_dur, s3_dur] du tour en cours
    this._best         = [null, null, null];   // meilleurs secteurs de la session
    this._lapCurAtS1   = null;                 // lap_cur quand S1 a été franchi
    this._lapCurAtS2   = null;                 // lap_cur quand S2 a été franchi

    // Construire les 3 lignes de secteur
    this._rows = [];
    for (let i = 0; i < 3; i++) {
      const row = document.createElement('div');
      row.style.cssText = `
        display:flex; align-items:center; gap:8px;
        padding: 6px 10px; border-radius: 5px;
        background: var(--bg-elev-2, #1c1c2e);
        flex: 1;
      `;

      const label = document.createElement('span');
      label.style.cssText = `
        font-family: monospace; font-size: 0.65rem; letter-spacing: 2px;
        color: var(--text-dim, #8080a0); min-width: 22px;
      `;
      label.textContent = `S${i + 1}`;

      const time = document.createElement('span');
      time.style.cssText = `
        font-family: monospace; font-size: 0.95rem; font-weight: 700;
        color: var(--text-dim, #8080a0); flex: 1;
      `;
      time.textContent = '—:——.———';

      const delta = document.createElement('span');
      delta.style.cssText = `
        font-family: monospace; font-size: 0.72rem;
        min-width: 60px; text-align: right;
        color: var(--text-dim, #8080a0);
      `;

      const best = document.createElement('span');
      best.style.cssText = `
        font-family: monospace; font-size: 0.68rem;
        color: var(--text-muted, #555); min-width: 65px; text-align: right;
      `;

      row.appendChild(label);
      row.appendChild(time);
      row.appendChild(delta);
      row.appendChild(best);
      this._rows.push({ row, label, time, delta, best });
      body.appendChild(row);
    }

    // Ligne de statut en bas
    this._status = document.createElement('div');
    this._status.style.cssText = `
      font-family: monospace; font-size: 0.68rem;
      color: var(--text-muted, #555); text-align: center;
      padding-top: 2px;
    `;
    this._status.textContent = 'En attente du 1er tour…';
    body.appendChild(this._status);

    this._render();
  }

  update(data) {
    const lapNo  = data.lap     || 0;
    const dist   = data.dist    || 0;
    const lapCur = data.lap_cur || 0;

    // ── Premier paquet : initialiser le point de départ ──────────────
    if (this._lapStartDist === null) {
      this._lapStartDist = dist;
      this._lastLap = lapNo;
      return;
    }

    // ── Changement de tour ────────────────────────────────────────────
    if (lapNo !== this._lastLap && lapNo > 0) {
      // Clore le S3 si S2 a été franchi
      if (this._s2Crossed && this._lapCurAtS2 !== null) {
        const s3 = lapCur - this._lapCurAtS2;
        this._sectors[2] = s3;
        if (this._best[2] === null || s3 < this._best[2]) this._best[2] = s3;
      }

      // Calculer la distance totale du tour écoulé
      const lapDist = dist - this._lapStartDist;
      if (lapDist > 50) this._prevLapDist = lapDist;

      // Nouveau tour → reset
      this._lapStartDist = dist;
      this._lastLap      = lapNo;
      this._s1Crossed    = false;
      this._s2Crossed    = false;
      this._sectors      = [null, null, null];
      this._lapCurAtS1  = null;
      this._lapCurAtS2  = null;
    }

    // ── Détection des passages de secteurs ───────────────────────────
    if (this._prevLapDist && this._prevLapDist > 50) {
      const lapDist = dist - this._lapStartDist;
      const s1Dist  = this._prevLapDist * 0.3333;
      const s2Dist  = this._prevLapDist * 0.6667;

      if (!this._s1Crossed && lapDist >= s1Dist) {
        this._s1Crossed  = true;
        this._lapCurAtS1 = lapCur;
        this._sectors[0] = lapCur;                         // S1 = temps depuis début du tour
        if (this._best[0] === null || lapCur < this._best[0]) this._best[0] = lapCur;
        this._status.textContent = 'S2 en cours…';
      }

      if (this._s1Crossed && !this._s2Crossed && lapDist >= s2Dist) {
        this._s2Crossed  = true;
        this._lapCurAtS2 = lapCur;
        const s2 = lapCur - this._lapCurAtS1;
        this._sectors[1] = s2;
        if (this._best[1] === null || s2 < this._best[1]) this._best[1] = s2;
        this._status.textContent = 'S3 en cours…';
      }

      // Statut affiché pendant S1
      if (!this._s1Crossed) {
        this._status.textContent = `S1 en cours… (${(lapDist / s1Dist * 100).toFixed(0)}%)`;
      }
    } else {
      // Pas encore de tour de référence
      this._status.textContent = 'En attente du 1er tour complet…';
    }

    this._render();
  }

  _render() {
    const labels = ['S1', 'S2', 'S3'];
    for (let i = 0; i < 3; i++) {
      const { row, time, delta, best } = this._rows[i];
      const cur  = this._sectors[i];
      const bst  = this._best[i];

      // Temps du secteur courant
      time.textContent = fmtSec(cur);

      if (cur !== null && bst !== null) {
        const d   = cur - bst;
        const col = sectorColor(cur, bst);
        time.style.color  = col;
        delta.textContent = fmtDelta(d);
        delta.style.color = col;
      } else if (cur !== null) {
        time.style.color  = 'var(--accent, #00d4ff)';
        delta.textContent = '';
      } else {
        time.style.color  = 'var(--text-dim, #8080a0)';
        delta.textContent = '';
      }

      // Meilleur affiché en gris
      best.textContent = bst !== null ? `↳ ${fmtSec(bst)}` : '';

      // Fond de la ligne active
      const isActive = (
        (i === 0 && !this._s1Crossed) ||
        (i === 1 && this._s1Crossed && !this._s2Crossed) ||
        (i === 2 && this._s2Crossed)
      );
      row.style.background = isActive
        ? 'rgba(0,212,255,.08)'
        : 'var(--bg-elev-2, #1c1c2e)';
    }
  }

  dispose() { super.dispose(); }
}
