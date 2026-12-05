/**
 * Engine — module moteur unifié : chevaux, couple, boost, carburant.
 * Remplace les anciens widgets power-torque et boost-fuel.
 *
 *  - CHEVAUX  : power_cv (W/735.5), barre relative au max de session
 *  - COUPLE   : torque (N·m), barre relative au max de session
 *  - BOOST    : boost (psi), échelle 0–25
 *  - CARBURANT: fuel (0–1), passe orange puis rouge quand bas
 */
import { Widget } from '../shared/widget-base.js';

export class Engine extends Widget {
  static id          = 'engine';
  static title       = 'Moteur';
  static defaultSize = { w: 3, h: 3 };

  render() {
    const body = this.setupShell('col');
    body.style.justifyContent = 'space-around';
    body.style.gap = '8px';
    body.style.width = '100%';

    // Max de session pour les barres relatives (puissance / couple)
    this._maxPower  = 10;
    this._maxTorque = 10;
    this._hasData   = false;

    body.innerHTML = `
      ${this._row('power',  'CHEVAUX',   'var(--accent)',   'ch')}
      ${this._row('torque', 'COUPLE',    'var(--accent-2)', 'N·m')}
      ${this._row('boost',  'BOOST',     'var(--warn)',     'psi')}
      ${this._row('fuel',   'CARBURANT', 'var(--good)',     '%')}
    `;

    this._powerVal  = body.querySelector('#eng-power-val');
    this._powerBar  = body.querySelector('#eng-power-bar');
    this._torqueVal = body.querySelector('#eng-torque-val');
    this._torqueBar = body.querySelector('#eng-torque-bar');
    this._boostVal  = body.querySelector('#eng-boost-val');
    this._boostBar  = body.querySelector('#eng-boost-bar');
    this._fuelVal   = body.querySelector('#eng-fuel-val');
    this._fuelBar   = body.querySelector('#eng-fuel-bar');

    // Le boost utilise un dégradé warn→danger
    this._boostBar.style.background = 'linear-gradient(90deg, var(--warn), var(--danger))';
    // Lueur sur puissance / couple
    this._powerBar.style.boxShadow  = '0 0 6px var(--accent)';
    this._torqueBar.style.boxShadow = '0 0 6px var(--accent-2)';
  }

  _row(id, label, color, unit) {
    return `
      <div style="width:100%;">
        <div style="display:flex; justify-content:space-between; align-items:baseline;
                    font-size:0.62rem; color:var(--text-dim); letter-spacing:2px; margin-bottom:3px;">
          <span>${label}</span>
          <span>
            <span id="eng-${id}-val" style="color:${color}; font-size:0.95rem;
                  font-variant-numeric:tabular-nums; font-family:var(--font-mono);">—</span>
            <span style="font-size:0.66rem; margin-left:2px;">${unit}</span>
          </span>
        </div>
        <div class="bar" style="height:9px;">
          <div id="eng-${id}-bar" class="fill" style="background:${color}; width:0%;"></div>
        </div>
      </div>
    `;
  }

  update(data) {
    const cv = Math.max(0, data.power_cv ?? 0);
    const nm = Math.max(0, data.torque   ?? 0);
    const boost = Math.max(0, data.boost ?? 0);
    const fuel  = Math.max(0, Math.min(1, data.fuel ?? 0));

    if (cv > this._maxPower)  this._maxPower  = cv;
    if (nm > this._maxTorque) this._maxTorque = nm;
    if (!this._hasData && (cv > 0 || nm > 0)) this._hasData = true;

    // Puissance / couple — relatifs au max de session
    this._powerVal.textContent  = this._hasData ? Math.round(cv) : '—';
    this._torqueVal.textContent = this._hasData ? Math.round(nm) : '—';
    this._powerBar.style.width  = this._maxPower  > 0 ? (cv / this._maxPower  * 100).toFixed(1) + '%' : '0%';
    this._torqueBar.style.width = this._maxTorque > 0 ? (nm / this._maxTorque * 100).toFixed(1) + '%' : '0%';

    // Boost — échelle fixe 0–25 psi
    this._boostVal.textContent = boost.toFixed(2);
    this._boostBar.style.width = Math.min(100, boost / 25 * 100).toFixed(1) + '%';

    // Carburant — % + couleur selon niveau
    this._fuelVal.textContent = (fuel * 100).toFixed(1);
    this._fuelBar.style.width = (fuel * 100).toFixed(1) + '%';
    this._fuelBar.style.background =
      fuel < 0.15 ? 'var(--danger)' :
      fuel < 0.30 ? 'var(--warn)'   : 'var(--good)';
  }
}
