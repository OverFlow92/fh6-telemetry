import { Widget } from '../shared/widget-base.js';

// Seuil minimum d'impact à enregistrer (m/s)
const IMPACT_THRESHOLD = 3.0;
// Anti-rebond : ignorer les nouveaux pics pendant N ms après un impact
const DEBOUNCE_MS = 800;
// Nombre d'impacts conservés en historique
const MAX_HISTORY = 8;
// Score "100%" — à partir de ce nombre de points on considère la voiture fortement endommagée
const MAX_SCORE = 100;
// Durée du flash visuel lors d'un impact (ms)
const FLASH_MS = 1000;

// Calcule les points d'un impact selon sa vélocité
function impactPoints(vel) {
  if (vel >= 50) return 20;
  if (vel >= 30) return 10;
  if (vel >= 15) return 5;
  if (vel >= 8)  return 2;
  return 1;
}

// Retourne couleur + label selon sévérité
function severity(vel) {
  if (vel >= 30) return { color: 'var(--danger)',  label: 'LOURD',  dot: '⬤' };
  if (vel >= 10) return { color: 'var(--warn)',    label: 'MODÉRÉ', dot: '⬤' };
  return          { color: 'var(--text-dim)',      label: 'LÉGER',  dot: '●' };
}

export class DamageTracker extends Widget {
  static id = 'damage';
  static title = 'Dégradation';
  static defaultSize = { w: 3, h: 2 };

  render() {
    const body = this.setupShell('col');
    body.style.justifyContent = 'space-between';
    body.style.width  = '100%';
    body.style.height = '100%';
    body.style.gap    = '6px';

    this._impacts    = [];    // [{vel, pts}, ...]
    this._score      = 0;     // points cumulés
    this._lastImpact = 0;     // timestamp (ms) dernier impact pour debounce
    this._flashUntil = 0;     // timestamp fin de flash

    body.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
        <span style="font-size:0.65rem; color:var(--text-dim); letter-spacing:2px;">IMPACTS</span>
        <span id="dm-count" style="font-size:1rem; font-variant-numeric:tabular-nums;
              color:var(--text); font-family:var(--font-mono);">0</span>
      </div>

      <div style="width:100%;">
        <div style="display:flex; justify-content:space-between; font-size:0.6rem;
                    color:var(--text-muted); letter-spacing:1px; margin-bottom:3px;">
          <span>SCORE</span>
          <span id="dm-score">0 pts</span>
        </div>
        <div class="bar" style="height:12px; border-radius:4px;">
          <div id="dm-bar" class="fill" style="width:0%; background:var(--good);
               border-radius:4px; transition:width 0.3s, background 0.3s;"></div>
        </div>
      </div>

      <div id="dm-history" style="display:flex; gap:5px; align-items:center;
           flex-wrap:wrap; min-height:18px; width:100%;"></div>

      <div id="dm-last" style="font-size:0.65rem; color:var(--text-muted);
           letter-spacing:1px; min-height:14px;"></div>
    `;

    this._countEl   = body.querySelector('#dm-count');
    this._scoreEl   = body.querySelector('#dm-score');
    this._barEl     = body.querySelector('#dm-bar');
    this._histEl    = body.querySelector('#dm-history');
    this._lastEl    = body.querySelector('#dm-last');
    this._bodyEl    = body;
  }

  _registerImpact(vel) {
    const pts = impactPoints(vel);
    this._score = Math.min(MAX_SCORE, this._score + pts);
    this._impacts.push({ vel, pts });
    if (this._impacts.length > MAX_HISTORY) this._impacts.shift();
    this._lastImpact = performance.now();
    this._flashUntil = performance.now() + FLASH_MS;
    this._redraw();
  }

  _redraw() {
    const count = this._impacts.length;
    const pct   = Math.min(100, (this._score / MAX_SCORE) * 100);

    // Compteur + score
    this._countEl.textContent = count;
    this._scoreEl.textContent = `${this._score} pts`;

    // Barre de dégradation (couleur progressive)
    this._barEl.style.width = pct.toFixed(1) + '%';
    if (pct >= 60)      this._barEl.style.background = 'var(--danger)';
    else if (pct >= 30) this._barEl.style.background = 'var(--warn)';
    else                this._barEl.style.background = 'var(--good)';

    // Historique sous forme de dots colorés
    this._histEl.innerHTML = this._impacts.map(({ vel }) => {
      const s = severity(vel);
      return `<span title="${vel.toFixed(1)} m/s" style="
        font-size:0.75rem; color:${s.color};
        cursor:default; line-height:1;
        text-shadow:0 0 6px ${s.color};
      ">${s.dot}</span>`;
    }).join('');

    // Dernier impact
    if (count > 0) {
      const last = this._impacts[this._impacts.length - 1];
      const s = severity(last.vel);
      this._lastEl.innerHTML =
        `DERNIER : <span style="color:${s.color}">${last.vel.toFixed(1)} m/s — ${s.label}</span>`;
    }
  }

  update(data) {
    const vel = data.smash_vel ?? 0;
    const now = performance.now();

    // Détection d'impact avec debounce
    if (vel >= IMPACT_THRESHOLD && (now - this._lastImpact) > DEBOUNCE_MS) {
      this._registerImpact(vel);
    }

    // Flash visuel : border rouge pendant FLASH_MS après chaque impact
    const flashing = now < this._flashUntil;
    this._bodyEl.style.boxShadow = flashing
      ? `inset 0 0 0 2px var(--danger), 0 0 14px rgba(255,51,68,0.4)`
      : 'none';
  }
}
