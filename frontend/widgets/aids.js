import { Widget } from '../shared/widget-base.js';

// Durée pendant laquelle le témoin reste allumé après la dernière détection (ms)
const HOLD_MS = 400;

// Couleurs et labels pour chaque aide
const AID_CFG = {
  abs: { label: 'ABS',  color: '#ffcc00', glow: 'rgba(255,204,0,0.55)' },
  tc:  { label: 'TC',   color: '#ff8c00', glow: 'rgba(255,140,0,0.55)' },
  esp: { label: 'ESP',  color: '#ffcc00', glow: 'rgba(255,204,0,0.55)' },
  lc:  { label: 'LC',   color: '#00ff88', glow: 'rgba(0,255,136,0.55)' },
};

export class AidIndicators extends Widget {
  static id = 'aids';
  static title = 'Aides actives';
  static defaultSize = { w: 3, h: 2 };

  render() {
    const body = this.setupShell('col');
    body.style.width  = '100%';
    body.style.height = '100%';

    // Timestamps de la dernière activation (performance.now())
    this._lastFired = { abs: 0, tc: 0, esp: 0, lc: 0 };

    body.innerHTML = `
      <div style="
        display: grid;
        grid-template-columns: 1fr 1fr;
        grid-template-rows: 1fr 1fr;
        gap: 8px;
        width: 100%; height: 100%;
      ">
        ${Object.entries(AID_CFG).map(([key, cfg]) => `
          <div data-aid="${key}" style="
            display: flex; align-items: center; gap: 8px;
            padding: 4px 6px;
            border: 1px solid var(--border);
            border-radius: 6px;
            background: var(--bg-elev-2);
            transition: border-color 0.1s;
          ">
            <div data-dot="${key}" style="
              width: 12px; height: 12px; border-radius: 50%;
              background: #2a2a3a; flex-shrink: 0;
              transition: background 0.06s, box-shadow 0.06s;
            "></div>
            <span data-lbl="${key}" style="
              font-size: 0.72rem; letter-spacing: 2px;
              color: var(--text-muted);
              font-family: var(--font-mono);
              transition: color 0.1s;
            ">${cfg.label}</span>
          </div>
        `).join('')}
      </div>
    `;

    // Caches des éléments DOM
    this._dots  = {};
    this._lbls  = {};
    this._cards = {};
    for (const key of Object.keys(AID_CFG)) {
      this._dots[key]  = body.querySelector(`[data-dot="${key}"]`);
      this._lbls[key]  = body.querySelector(`[data-lbl="${key}"]`);
      this._cards[key] = body.querySelector(`[data-aid="${key}"]`);
    }
  }

  // ── Marque une aide comme active maintenant ────────────────────────
  _fire(key) {
    this._lastFired[key] = performance.now();
  }

  // ── Met à jour l'affichage selon les timestamps ────────────────────
  _refresh(now) {
    for (const [key, cfg] of Object.entries(AID_CFG)) {
      const active = (now - this._lastFired[key]) < HOLD_MS;
      const dot    = this._dots[key];
      const lbl    = this._lbls[key];
      const card   = this._cards[key];
      if (active) {
        dot.style.background  = cfg.color;
        dot.style.boxShadow   = `0 0 10px ${cfg.glow}`;
        lbl.style.color       = cfg.color;
        card.style.borderColor = cfg.color;
      } else {
        dot.style.background  = '#2a2a3a';
        dot.style.boxShadow   = 'none';
        lbl.style.color       = 'var(--text-muted)';
        card.style.borderColor = 'var(--border)';
      }
    }
  }

  // ── Logique de détection ──────────────────────────────────────────
  update(data) {
    const now  = performance.now();

    const slip  = data.slip_ratio ?? [0, 0, 0, 0];   // tire_slip_ratio par roue
    const tire  = data.tire_slip  ?? [0, 0, 0, 0];   // tire_combined_slip par roue
    const spd   = data.speed_kmh  ?? 0;
    const rpm   = data.rpm        ?? 0;
    const rmax  = data.rpm_max    ?? 8000;
    const thr   = data.throttle   ?? 0;
    const brk   = data.brake      ?? 0;
    const gear  = data.gear       ?? 0;
    const angY  = data.ang_vel_y  ?? 0;
    const aiBrk = data.ai_brake   ?? 0;

    // ── ABS : freinage + correction ABS non nulle ──────────────────
    // norm_ai_brake_diff est non-nul quand l'ABS intervient
    if (brk > 20 && Math.abs(aiBrk) > 2) this._fire('abs');

    // ── TC : roues arrière qui patinent à l'accélération ──────────
    const rearSpin = Math.max(slip[2] ?? 0, slip[3] ?? 0);
    if (thr > 80 && rearSpin > 0.05) this._fire('tc');

    // ── ESP : survitesse en lacet + glissement arrière > avant ────
    const slipFront = ((tire[0] ?? 0) + (tire[1] ?? 0)) / 2;
    const slipRear  = ((tire[2] ?? 0) + (tire[3] ?? 0)) / 2;
    if (spd > 20 && Math.abs(angY) > 0.4
        && slipRear > slipFront * 1.4 && slipRear > 0.1) {
      this._fire('esp');
    }

    // ── LC : vitesse quasi nulle + régime élevé + plein gaz ───────
    if (spd < 8 && thr > 180 && rpm > rmax * 0.5 && gear <= 1) this._fire('lc');

    this._refresh(now);
  }
}
