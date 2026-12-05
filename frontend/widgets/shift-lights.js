import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

// ── Configuration ──────────────────────────────────────────────────────────
const N     = 12;        // nombre de LEDs
const START = 0.70;      // % RPM pour la 1ère LED
const FULL  = 0.97;      // % RPM pour la dernière LED
const FLASH = 0.985;     // % RPM : toutes clignotent (SHIFT NOW)
const FLASH_INTERVAL = 120; // ms entre chaque clignotement

// Couleur de chaque LED (0-indexé)
function ledColor(i) {
  if (i <= 3) return { on: '#00dd44', glow: 'rgba(0,220,68,0.7)'  };  // vert
  if (i <= 6) return { on: '#ffcc00', glow: 'rgba(255,204,0,0.7)' };  // jaune
  if (i <= 9) return { on: '#ff6600', glow: 'rgba(255,102,0,0.7)' };  // orange
  return       { on: '#ff1122', glow: 'rgba(255,17,34,0.7)'  };        // rouge
}

// Seuil de RPM% pour la LED i
function ledThresh(i) {
  return START + (i / (N - 1)) * (FULL - START);
}

export class ShiftLights extends Widget {
  static id = 'shift-lights';
  static title = 'Shift Lights';
  static defaultSize = { w: 12, h: 1 };

  render() {
    const body = this.setupShell();
    // On supprime le titre pour gagner de la place (widget purement visuel)
    this.el.querySelector('.widget-title').style.display = 'none';
    body.style.padding = '0';
    body.innerHTML = `<canvas></canvas>`;
    this.canvas = body.querySelector('canvas');

    this._rpmPct = 0;
    this._cv = setupCanvas(this.canvas, (ctx, w, h) => this._draw(ctx, w, h));
  }

  update(data) {
    const rpm    = data.rpm     ?? 0;
    const rpmMax = data.rpm_max ?? 8000;
    this._rpmPct = rpmMax > 0 ? rpm / rpmMax : 0;
    const rect   = this.canvas.getBoundingClientRect();
    this._draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  _draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);

    const flashing = this._rpmPct >= FLASH;
    const flashOn  = flashing && (Date.now() % (FLASH_INTERVAL * 2) < FLASH_INTERVAL);

    const pad   = Math.max(4, W * 0.01);
    const total = W - pad * 2;
    const step  = total / N;
    const diam  = Math.min(step * 0.72, H * 0.70);
    const rx    = step / 2;
    const cy    = H / 2;

    for (let i = 0; i < N; i++) {
      const cx  = pad + i * step + rx;
      const lit = flashing ? flashOn : (this._rpmPct >= ledThresh(i));
      const c   = ledColor(i);

      if (lit) {
        ctx.shadowColor = c.glow;
        ctx.shadowBlur  = diam * 0.8;
        ctx.fillStyle   = c.on;
      } else {
        ctx.shadowBlur  = 0;
        ctx.fillStyle   = '#1e1e2e';
      }

      ctx.beginPath();
      ctx.arc(cx, cy, diam / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Bord subtil sur les LEDs éteintes
      if (!lit) {
        ctx.strokeStyle = '#2a2a40';
        ctx.lineWidth   = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, diam / 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Si flash actif, planifier un re-draw pour l'animation
    if (flashing) {
      const timeToNext = FLASH_INTERVAL - (Date.now() % FLASH_INTERVAL);
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        const r2 = this.canvas.getBoundingClientRect();
        this._draw(this.canvas.getContext('2d'), r2.width, r2.height);
      }, timeToNext);
    }
  }

  dispose() {
    clearTimeout(this._flashTimer);
    if (this._cv) this._cv.dispose();
    super.dispose();
  }
}
