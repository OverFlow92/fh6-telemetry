import { Widget } from '../shared/widget-base.js';
import { lapState } from '../shared/lap-state.js';

// ── GPS-based lap detection parameters ────────────────────────────────
const TRIGGER_DIST  = 20;   // metres — car must be within this radius to trigger
const HYSTERESIS    = 1.6;  // must travel TRIGGER_DIST × HYSTERESIS away before re-trigger

function fmt(t) {
  if (!t || t <= 0) return '—:——.———';
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

function fmtMs(ms) {
  if (!ms || ms <= 0) return '—:——.———';
  return fmt(ms / 1000);
}

export class LapTimer extends Widget {
  static id = 'lap-timer';
  static title = 'Chrono';
  static defaultSize = { w: 3, h: 2 };

  render() {
    const body = this.setupShell('col');
    body.style.alignItems = 'flex-start';
    body.style.width = '100%';
    body.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; margin-bottom:2px;">
        <div style="font-size: 0.65rem; color: var(--text-dim); letter-spacing:2px;" id="lt-mode">EN COURS</div>
        <button id="lt-sf-btn" style="
          background:transparent; border:1px solid var(--border); border-radius:3px;
          color:var(--text-muted); font-family:var(--font-mono); font-size:0.62rem;
          padding:2px 7px; cursor:pointer; transition:color .15s,border-color .15s;
          white-space:nowrap; line-height:1.6;
        ">⊙ SF</button>
      </div>
      <div style="font-size:2rem; color:var(--good); font-variant-numeric:tabular-nums; line-height:1;" id="lt-cur">—:——.———</div>
      <div style="display:flex; gap:14px; margin-top:8px; width:100%; font-size:0.85rem;">
        <div>
          <div style="font-size:0.6rem; color:var(--text-dim); letter-spacing:2px;">MEILLEUR</div>
          <div style="color:var(--accent-2); font-variant-numeric:tabular-nums;" id="lt-best">—:——.———</div>
        </div>
        <div>
          <div style="font-size:0.6rem; color:var(--text-dim); letter-spacing:2px;">DERNIER</div>
          <div style="font-variant-numeric:tabular-nums;" id="lt-last">—:——.———</div>
        </div>
        <div style="margin-left:auto; text-align:right;">
          <div style="font-size:0.6rem; color:var(--text-dim); letter-spacing:2px;">TOUR</div>
          <div style="font-size:1.4rem; color:var(--text); font-variant-numeric:tabular-nums;" id="lt-no">—</div>
        </div>
      </div>
    `;

    this._curEl  = body.querySelector('#lt-cur');
    this._bestEl = body.querySelector('#lt-best');
    this._lastEl = body.querySelector('#lt-last');
    this._noEl   = body.querySelector('#lt-no');
    this._modeEl = body.querySelector('#lt-mode');
    this._sfBtn  = body.querySelector('#lt-sf-btn');

    // Custom (GPS) lap state
    this._sfStart  = 0;   // game timestamp_ms when current lap started
    this._sfBest   = 0;   // best lap in ms
    this._sfLast   = 0;   // last completed lap in ms
    this._sfCount  = 0;   // laps completed
    this._inZone   = false;
    this._lastPos  = null;

    // Event wiring
    this._onSFChangeHandler = () => this._onSFChange();
    lapState.addEventListener('change', this._onSFChangeHandler);
    this._sfBtn.addEventListener('click', () => this._toggleSF());
    this._onSFChange();   // init button appearance
  }

  _toggleSF() {
    if (lapState.sfLine) {
      lapState.set(null);       // clear
    } else if (this._lastPos) {
      // Set SF at current car position
      lapState.set({ x: this._lastPos[0], z: this._lastPos[2] });
      this._sfStart = 0;
      this._sfBest  = 0;
      this._sfLast  = 0;
      this._sfCount = 0;
      this._inZone  = false;
    }
  }

  _onSFChange() {
    const active = !!lapState.sfLine;
    this._sfBtn.textContent  = active ? '⊙ SF ✓' : '⊙ SF';
    this._sfBtn.title        = active
      ? 'Point SF actif — cliquer pour effacer'
      : 'Cliquer pour définir le point SF à la position actuelle';
    this._sfBtn.style.color        = active ? 'var(--good)' : 'var(--text-muted)';
    this._sfBtn.style.borderColor  = active ? 'var(--good)' : 'var(--border)';
    this._modeEl.textContent = active ? 'EN COURS  •  GPS' : 'EN COURS';

    if (!active) {
      // Reset display so game timing shows cleanly on next update()
      this._curEl.textContent  = '—:——.———';
      this._bestEl.textContent = '—:——.———';
      this._lastEl.textContent = '—:——.———';
      this._noEl.textContent   = '—';
    }
  }

  // ── GPS crossing detection ──────────────────────────────────────────
  _checkCrossing(pos, ts) {
    const sf = lapState.sfLine;
    if (!sf || !ts) return;
    const dx   = pos[0] - sf.x;
    const dz   = pos[2] - sf.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist < TRIGGER_DIST && !this._inZone) {
      this._inZone = true;
      if (this._sfStart > 0) {
        // ── Lap completed ──────────────────────────────────
        const lapMs = ts - this._sfStart;
        this._sfLast = lapMs;
        if (!this._sfBest || lapMs < this._sfBest) this._sfBest = lapMs;
        this._sfCount++;
      }
      this._sfStart = ts;   // start of the next lap
    } else if (dist > TRIGGER_DIST * HYSTERESIS) {
      this._inZone = false;
    }
  }

  // ── Packet update ───────────────────────────────────────────────────
  update(data) {
    this._lastPos = data.pos || this._lastPos;

    if (lapState.sfLine) {
      // GPS timing mode
      if (data.pos && data.ts) this._checkCrossing(data.pos, data.ts);

      const curMs = this._sfStart > 0 ? Math.max(0, data.ts - this._sfStart) : 0;
      this._curEl.textContent  = curMs > 0 ? fmtMs(curMs) : '—:——.———';
      this._bestEl.textContent = fmtMs(this._sfBest);
      this._lastEl.textContent = fmtMs(this._sfLast);
      this._noEl.textContent   = this._sfCount || '—';
    } else {
      // Game timing mode (default)
      this._curEl.textContent  = fmt(data.lap_cur);
      this._bestEl.textContent = fmt(data.lap_best);
      this._lastEl.textContent = fmt(data.lap_last);
      this._noEl.textContent   = data.lap ?? '—';
    }
  }

  dispose() {
    lapState.removeEventListener('change', this._onSFChangeHandler);
    super.dispose();
  }
}
