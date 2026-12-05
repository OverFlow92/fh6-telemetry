import { Widget } from '../shared/widget-base.js';

// ── Seuils température pneus (°C) ─────────────────────────────────────────
const T_COLD =  55;   // en dessous = trop froid (bleu)
const T_OPT  =  95;   // optimal jusqu'ici (vert)
const T_WARM = 115;   // chaud (orange)
// > T_WARM = surchauffe (rouge)

// ── Seuils RPM moteur (fraction du max) ───────────────────────────────────
const RPM_WARN     = 0.88;
const RPM_REDLINE  = 0.95;

// ── Seuils asymétrie suspension ──────────────────────────────────────────
const SUSP_WARN = 0.18;
const SUSP_CRIT = 0.32;

// ── Seuils slip combiné (transmission) ────────────────────────────────────
const SLIP_WARN = 0.20;
const SLIP_CRIT = 0.45;

function tempColor(t) {
  if (t <= 0)      return 'var(--text-muted)';
  if (t < T_COLD)  return '#4499ff';          // trop froid
  if (t < T_OPT)   return 'var(--good)';      // optimal
  if (t < T_WARM)  return 'var(--warn)';      // chaud
  return 'var(--danger)';                      // surchauffe
}

function levelColor(v, warn, crit) {
  if (v >= crit) return 'var(--danger)';
  if (v >= warn) return 'var(--warn)';
  return 'var(--good)';
}

export class MechStress extends Widget {
  static id = 'mech-stress';
  static title = 'Stress Mécanique';
  static defaultSize = { w: 4, h: 3 };

  render() {
    const body = this.setupShell('col start');
    body.style.gap   = '7px';
    body.style.width = '100%';

    body.innerHTML = `
      <!-- ── Moteur ──────────────────────────────────────────────── -->
      <div style="width:100%;">
        <div style="display:flex; justify-content:space-between; align-items:center;
                    font-size:0.62rem; color:var(--text-dim); letter-spacing:2px; margin-bottom:3px;">
          <span>MOTEUR</span>
          <span id="ms-rpm-val" style="font-family:var(--font-mono);
                font-variant-numeric:tabular-nums; color:var(--text);">—</span>
        </div>
        <div class="bar" style="height:8px;">
          <div id="ms-rpm-bar" class="fill" style="width:0%; background:var(--good);
               transition:width .12s linear, background .2s;"></div>
        </div>
      </div>

      <!-- ── Pneus ───────────────────────────────────────────────── -->
      <div style="width:100%;">
        <div style="font-size:0.62rem; color:var(--text-dim); letter-spacing:2px;
                    margin-bottom:4px;">PNEUS (°C)</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
          <div id="ms-tfl" class="ms-tire">FL —</div>
          <div id="ms-tfr" class="ms-tire">FR —</div>
          <div id="ms-trl" class="ms-tire">RL —</div>
          <div id="ms-trr" class="ms-tire">RR —</div>
        </div>
      </div>

      <!-- ── Suspensions ─────────────────────────────────────────── -->
      <div style="display:flex; gap:12px; width:100%; align-items:center;">
        <span style="font-size:0.62rem; color:var(--text-dim); letter-spacing:2px;
                     white-space:nowrap; flex-shrink:0;">SUSP Δ</span>
        <div style="display:flex; gap:10px; flex:1;">
          <div style="flex:1;">
            <div style="font-size:0.58rem; color:var(--text-muted); letter-spacing:1px;
                        margin-bottom:2px;">AV</div>
            <div class="bar" style="height:6px;">
              <div id="ms-susp-av-bar" class="fill" style="width:0%; background:var(--good);
                   transition:width .15s, background .2s;"></div>
            </div>
          </div>
          <div style="flex:1;">
            <div style="font-size:0.58rem; color:var(--text-muted); letter-spacing:1px;
                        margin-bottom:2px;">AR</div>
            <div class="bar" style="height:6px;">
              <div id="ms-susp-ar-bar" class="fill" style="width:0%; background:var(--good);
                   transition:width .15s, background .2s;"></div>
            </div>
          </div>
          <span id="ms-susp-label" style="font-size:0.65rem; color:var(--good);
                font-family:var(--font-mono); white-space:nowrap; align-self:center;">OK</span>
        </div>
      </div>

      <!-- ── Transmission ────────────────────────────────────────── -->
      <div style="width:100%;">
        <div style="display:flex; justify-content:space-between; align-items:center;
                    font-size:0.62rem; color:var(--text-dim); letter-spacing:2px; margin-bottom:3px;">
          <span>TRANSMISSION</span>
          <span id="ms-slip-val" style="font-family:var(--font-mono);
                font-variant-numeric:tabular-nums; color:var(--text);">—</span>
        </div>
        <div class="bar" style="height:8px;">
          <div id="ms-slip-bar" class="fill" style="width:0%; background:var(--good);
               transition:width .12s linear, background .2s;"></div>
        </div>
      </div>
    `;

    // Cache éléments DOM
    this._rpmBar   = body.querySelector('#ms-rpm-bar');
    this._rpmVal   = body.querySelector('#ms-rpm-val');
    this._tfl      = body.querySelector('#ms-tfl');
    this._tfr      = body.querySelector('#ms-tfr');
    this._trl      = body.querySelector('#ms-trl');
    this._trr      = body.querySelector('#ms-trr');
    this._suspAvBar = body.querySelector('#ms-susp-av-bar');
    this._suspArBar = body.querySelector('#ms-susp-ar-bar');
    this._suspLbl  = body.querySelector('#ms-susp-label');
    this._slipBar  = body.querySelector('#ms-slip-bar');
    this._slipVal  = body.querySelector('#ms-slip-val');

    // Style commun des cases pneu
    body.querySelectorAll('.ms-tire').forEach(el => {
      el.style.cssText += `
        font-size:0.72rem; font-family:var(--font-mono);
        font-variant-numeric:tabular-nums;
        padding:3px 6px; border-radius:4px;
        background:var(--bg-elev-2);
        border:1px solid var(--border);
        text-align:center;
        transition:color .2s, border-color .2s;
      `;
    });
  }

  _setTire(el, label, temp) {
    const c = tempColor(temp);
    el.textContent       = `${label} ${temp > 0 ? Math.round(temp) + '°' : '—'}`;
    el.style.color       = c;
    el.style.borderColor = temp > T_OPT ? c : 'var(--border)';
  }

  update(data) {
    const rpm      = data.rpm     ?? 0;
    const rpmMax   = data.rpm_max ?? 8000;
    const temps    = data.tire_temp  ?? [0, 0, 0, 0];
    const susp     = data.susp       ?? [0.5, 0.5, 0.5, 0.5];
    const slip     = data.tire_slip  ?? [0, 0, 0, 0];

    // ── Moteur ────────────────────────────────────────────────────
    const rpmPct = rpmMax > 0 ? rpm / rpmMax : 0;
    this._rpmBar.style.width      = (rpmPct * 100).toFixed(1) + '%';
    this._rpmBar.style.background = levelColor(rpmPct, RPM_WARN, RPM_REDLINE);
    this._rpmVal.textContent      = rpm > 0 ? `${Math.round(rpm).toLocaleString('fr-FR')} tr/mn` : '—';
    this._rpmVal.style.color      = levelColor(rpmPct, RPM_WARN, RPM_REDLINE);

    // ── Pneus ─────────────────────────────────────────────────────
    this._setTire(this._tfl, 'FL', temps[0]);
    this._setTire(this._tfr, 'FR', temps[1]);
    this._setTire(this._trl, 'RL', temps[2]);
    this._setTire(this._trr, 'RR', temps[3]);

    // ── Suspensions : asymétrie gauche/droite ────────────────────
    const deltaAv = Math.abs((susp[0] ?? 0.5) - (susp[1] ?? 0.5));
    const deltaAr = Math.abs((susp[2] ?? 0.5) - (susp[3] ?? 0.5));
    const maxDelta = Math.max(deltaAv, deltaAr);

    this._suspAvBar.style.width      = Math.min(100, deltaAv / SUSP_CRIT * 100).toFixed(1) + '%';
    this._suspAvBar.style.background = levelColor(deltaAv, SUSP_WARN, SUSP_CRIT);
    this._suspArBar.style.width      = Math.min(100, deltaAr / SUSP_CRIT * 100).toFixed(1) + '%';
    this._suspArBar.style.background = levelColor(deltaAr, SUSP_WARN, SUSP_CRIT);

    if (maxDelta >= SUSP_CRIT) {
      this._suspLbl.textContent  = '⚠ CRIT';
      this._suspLbl.style.color  = 'var(--danger)';
    } else if (maxDelta >= SUSP_WARN) {
      this._suspLbl.textContent  = '⚠ SUSP';
      this._suspLbl.style.color  = 'var(--warn)';
    } else {
      this._suspLbl.textContent  = 'OK';
      this._suspLbl.style.color  = 'var(--good)';
    }

    // ── Transmission : slip combiné max ───────────────────────────
    const maxSlip = Math.max(slip[0] ?? 0, slip[1] ?? 0, slip[2] ?? 0, slip[3] ?? 0);
    this._slipBar.style.width      = Math.min(100, maxSlip / SLIP_CRIT * 100).toFixed(1) + '%';
    this._slipBar.style.background = levelColor(maxSlip, SLIP_WARN, SLIP_CRIT);
    this._slipVal.textContent      = maxSlip > 0 ? maxSlip.toFixed(3) : '—';
    this._slipVal.style.color      = levelColor(maxSlip, SLIP_WARN, SLIP_CRIT);
  }
}
