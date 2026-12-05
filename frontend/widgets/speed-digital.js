/**
 * SpeedDigital — compteur de vitesse numérique.
 *
 * Affiche la vitesse en grands chiffres monoespace avec :
 *  - rapport engagé en indication secondaire
 *  - barre de progression colorée (accent → warn → danger)
 *  - sélecteur de vitesse max (partagé avec le compteur analogique)
 *
 * Le ResizeObserver recalcule la taille de fonte à chaque redimensionnement
 * du container, exactement comme setupCanvas() le fait pour les widgets canvas.
 */
import { Widget } from '../shared/widget-base.js';

const STORAGE_KEY = 'fh6.speedo.max';           // même clé que l'analogique
const MAX_OPTIONS = [200, 250, 300, 320, 400, 450];

export class SpeedDigital extends Widget {
  static id          = 'speed-digital';
  static title       = 'Vitesse num.';
  static defaultSize = { w: 2, h: 2 };

  render() {
    const saved = parseInt(localStorage.getItem(STORAGE_KEY), 10);
    this._max        = (saved && MAX_OPTIONS.includes(saved)) ? saved : (this.opts.max || 320);
    this._lastSpeed  = -1;
    this._lastGear   = null;

    // ── Shell ──────────────────────────────────────────────────────────────
    const body = this.setupShell('col');
    body.style.cssText += `
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      gap: 0;
    `;

    body.innerHTML = `
      <div class="sdd-val" style="
        font-family: var(--font-mono, monospace);
        font-weight: 700;
        letter-spacing: -0.04em;
        line-height: 1;
        color: var(--accent);
        text-shadow: 0 0 20px var(--accent);
        transition: color .12s, text-shadow .12s;
        white-space: nowrap;
      ">0</div>

      <div class="sdd-sub" style="
        display: flex; align-items: center; gap: .5em;
        white-space: nowrap;
      ">
        <span class="sdd-unit" style="
          font-family: var(--font-mono, monospace);
          letter-spacing: .18em;
          color: var(--text-muted, #666);
        ">KM/H</span>
        <span class="sdd-gear" style="
          font-family: var(--font-mono, monospace);
          color: var(--text-dim, #8080a0);
          opacity: .6;
          min-width: 2em; text-align: center;
        "></span>
      </div>

      <!-- Barre de progression -->
      <div style="
        position: absolute; bottom: 0; left: 0; right: 0;
        height: 3px; background: var(--bg-elev-2, #1c1c2e);
      ">
        <div class="sdd-bar" style="
          height: 100%; width: 0%;
          background: var(--accent);
          box-shadow: 0 0 6px var(--accent);
          transition: width .08s linear, background .12s, box-shadow .12s;
        "></div>
      </div>

      <!-- Sélecteur vitesse max -->
      <select class="sdd-sel" title="Vitesse max de l'échelle" style="
        position: absolute; bottom: 5px; right: 4px;
        background: transparent; border: none;
        color: var(--text-muted, #666);
        font-family: var(--font-mono, monospace);
        cursor: pointer; outline: none;
        appearance: none; -webkit-appearance: none;
        padding: 2px 4px;
      ">
        ${MAX_OPTIONS.map(v =>
          `<option value="${v}"${v === this._max ? ' selected' : ''}>${v}</option>`
        ).join('')}
      </select>
    `;

    this._valEl  = body.querySelector('.sdd-val');
    this._subEl  = body.querySelector('.sdd-sub');
    this._unitEl = body.querySelector('.sdd-unit');
    this._gearEl = body.querySelector('.sdd-gear');
    this._barEl  = body.querySelector('.sdd-bar');
    this._selEl  = body.querySelector('.sdd-sel');

    this._selEl.addEventListener('change', e => {
      this._max = parseInt(e.target.value, 10);
      localStorage.setItem(STORAGE_KEY, this._max);
      this._applyColor(this._lastSpeed);
    });

    // Synchro temps réel avec les autres widgets vitesse
    this._onStorage = e => {
      if (e.key !== STORAGE_KEY) return;
      const v = parseInt(e.newValue, 10);
      if (!v || !MAX_OPTIONS.includes(v)) return;
      this._max = v;
      this._selEl.value = v;
      this._applyColor(this._lastSpeed < 0 ? 0 : this._lastSpeed);
    };
    window.addEventListener('storage', this._onStorage);

    // ── ResizeObserver : recalcule la taille de fonte quand le container change ──
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(body);
    this._resize();   // premier passage
  }

  // ── Calcul de taille de fonte proportionnel au container ──────────────────
  _resize() {
    const body = this.body;
    const W = body.clientWidth;
    const H = body.clientHeight;
    if (!W || !H) return;

    // La valeur occupe ~55 % de la hauteur, au maximum ~40 % de la largeur
    const byH    = H * 0.52;
    const byW    = W * 0.42;
    const valPx  = Math.floor(Math.min(byH, byW));
    const subPx  = Math.max(9, Math.floor(valPx * 0.18));

    this._valEl.style.fontSize  = valPx + 'px';
    this._subEl.style.fontSize  = subPx + 'px';
  }

  // ── Helpers couleur / barre ────────────────────────────────────────────────
  _applyColor(spd) {
    const pct   = Math.min(100, (spd / this._max) * 100).toFixed(1);
    const color = spd > this._max * 0.90 ? 'var(--danger, #ff4040)'
                : spd > this._max * 0.70 ? 'var(--warn,   #ffa040)'
                :                           'var(--accent, #00d4ff)';

    this._barEl.style.width      = pct + '%';
    this._barEl.style.background = color;
    this._barEl.style.boxShadow  = `0 0 6px ${color}`;
    this._valEl.style.color      = color;
    this._valEl.style.textShadow = `0 0 20px ${color}`;
  }

  // ── Mise à jour 30 Hz ──────────────────────────────────────────────────────
  update(data) {
    const spd  = Math.round(data.speed_kmh || 0);
    const gear = data.gear;

    if (spd !== this._lastSpeed) {
      this._lastSpeed = spd;
      this._valEl.textContent = spd;
      this._applyColor(spd);
    }

    if (gear !== this._lastGear) {
      this._lastGear = gear;
      this._gearEl.textContent =
        gear === 0  ? 'N'
      : gear === 10 ? 'R'
      : gear != null ? `[${gear}]`
      : '';
    }
  }

  dispose() {
    if (this._ro) this._ro.disconnect();
    if (this._onStorage) window.removeEventListener('storage', this._onStorage);
    super.dispose();
  }
}
