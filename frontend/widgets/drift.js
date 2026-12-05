/**
 * Drift — angle de dérive en temps réel.
 *
 * Source : tire_slip_angle (rad) des roues ARRIÈRE.
 *   drift_angle = moyenne signée (RL + RR) / 2 → degrés
 *
 * Avantages vs calcul vel/yaw :
 *   • Indépendant de la convention de signe du yaw FH6
 *   • Physiquement exact : le slip angle arrière EST l'angle de dérive
 *   • Le signe donne directement gauche/droite
 */
import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

const MAX_DEG  = 25;   // degrés max sur la jauge
const HISTORY  = 120;

export class DriftAngle extends Widget {
  static id          = 'drift';
  static title       = 'Dérive';
  static defaultSize = { w: 3, h: 3 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `<canvas></canvas>`;
    this.canvas   = body.querySelector('canvas');
    this._angle   = 0;
    this._history = [];
    this._cv = setupCanvas(this.canvas, (ctx, w, h) => this._draw(ctx, w, h));
  }

  update(data) {
    const sa = data.slip_angle || [0, 0, 0, 0];
    // Moyenne signée des roues arrière → angle de dérive de l'essieu AR
    const rearAvg = (sa[2] + sa[3]) / 2;
    const deg     = rearAvg * 180 / Math.PI;
    // Zone morte 1.2° : élimine le bruit résiduel FH6 au repos
    this._angle   = Math.abs(deg) < 1.2 ? 0 : deg;

    this._history.push(this._angle);
    if (this._history.length > HISTORY) this._history.shift();

    const rect = this.canvas.getBoundingClientRect();
    this._draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  _draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);

    const angle  = this._angle;
    const absDeg = Math.abs(angle);
    const histH  = Math.min(H * 0.22, 40);

    const color =
      absDeg < 5  ? themeVar('--accent',  '#00d4ff') :
      absDeg < 15 ? themeVar('--warn',    '#ffa040') :
                    themeVar('--danger',  '#ff4040');

    const gaugeH   = H - histH - 8;
    const cx       = W / 2;
    const cy       = gaugeH * 0.72;
    const r        = Math.min(cx * 0.85, gaugeH * 0.70);
    const arcStart = Math.PI * (1 + 1/6);
    const arcEnd   = Math.PI * (2 - 1/6);
    const arcRange = arcEnd - arcStart;

    // ── Zones colorées ──────────────────────────────────────────────────
    const zones = [
      { from: -MAX_DEG, to: -15, col: 'rgba(255,64,64,.22)'  },
      { from: -15,      to:  -5, col: 'rgba(255,160,64,.18)' },
      { from:  -5,      to:   5, col: 'rgba(0,212,255,.10)'  },
      { from:   5,      to:  15, col: 'rgba(255,160,64,.18)' },
      { from:  15,      to: MAX_DEG, col: 'rgba(255,64,64,.22)' },
    ];
    for (const z of zones) {
      const a1 = arcStart + (z.from + MAX_DEG) / (MAX_DEG * 2) * arcRange;
      const a2 = arcStart + (z.to   + MAX_DEG) / (MAX_DEG * 2) * arcRange;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.92, a1, a2);
      ctx.closePath();
      ctx.fillStyle = z.col;
      ctx.fill();
    }

    // ── Piste de fond ────────────────────────────────────────────────────
    ctx.lineWidth   = Math.max(4, r * 0.08);
    ctx.lineCap     = 'round';
    ctx.strokeStyle = themeVar('--bg-elev-2', '#1c1c2e');
    ctx.beginPath();
    ctx.arc(cx, cy, r, arcStart, arcEnd);
    ctx.stroke();

    // ── Arc actif ────────────────────────────────────────────────────────
    if (absDeg > 0.3) {
      const neutral = arcStart + arcRange / 2;
      const active  = arcStart + (angle + MAX_DEG) / (MAX_DEG * 2) * arcRange;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur  = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, r,
        angle < 0 ? active : neutral,
        angle < 0 ? neutral : active,
      );
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // ── Graduations ──────────────────────────────────────────────────────
    const ticks = [-25, -15, -10, -5, 0, 5, 10, 15, 25];
    ctx.font        = `${Math.max(7, r * 0.11)}px ${themeVar('--font-mono', 'monospace')}`;
    ctx.textAlign   = 'center';
    ctx.textBaseline = 'middle';
    for (const deg of ticks) {
      const a  = arcStart + (deg + MAX_DEG) / (MAX_DEG * 2) * arcRange;
      const r1 = r + r * 0.05;
      const r2 = r + r * 0.14;
      ctx.lineWidth   = deg === 0 ? 2 : 1;
      ctx.strokeStyle = themeVar('--text-dim', '#8080a0');
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
      if (deg % 5 === 0) {
        ctx.fillStyle = themeVar('--text-dim', '#8080a0');
        ctx.fillText(
          deg === 0 ? '0' : (deg > 0 ? '+' : '') + deg,
          cx + Math.cos(a) * (r + r * 0.26),
          cy + Math.sin(a) * (r + r * 0.26),
        );
      }
    }

    // ── Aiguille ─────────────────────────────────────────────────────────
    const needleA = arcStart + (angle + MAX_DEG) / (MAX_DEG * 2) * arcRange;
    ctx.save();
    ctx.translate(cx, cy);
    // L'aiguille est dessinée pointant vers le haut (0,-r) ; l'arc/graduations
    // utilisent la forme paramétrique cos/sin → décalage de +90° à compenser.
    ctx.rotate(needleA + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.lineTo(-r * 0.09, 0);
    ctx.lineTo( r * 0.09, 0);
    ctx.closePath();
    ctx.fillStyle   = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();

    // Pivot
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = themeVar('--text', '#fff');
    ctx.fill();

    // ── Valeur numérique ─────────────────────────────────────────────────
    const numSz = Math.max(14, r * 0.30);
    ctx.font         = `700 ${numSz}px ${themeVar('--font-mono', 'monospace')}`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle    = color;
    ctx.shadowColor  = color;
    ctx.shadowBlur   = 8;
    ctx.fillText((angle >= 0 ? '+' : '') + angle.toFixed(1) + '°', cx, cy + r * 0.52);
    ctx.shadowBlur = 0;

    // Labels G / D
    const lblSz = Math.max(8, r * 0.11);
    ctx.font      = `${lblSz}px ${themeVar('--font-mono', 'monospace')}`;
    ctx.fillStyle = themeVar('--text-dim', '#8080a0');
    ctx.textAlign = 'right';
    ctx.fillText('◄ G', cx - r * 0.78, cy + r * 0.15);
    ctx.textAlign = 'left';
    ctx.fillText('D ►', cx + r * 0.78, cy + r * 0.15);

    // ── Historique ────────────────────────────────────────────────────────
    if (this._history.length > 1) {
      const top    = gaugeH + 6;
      const mid    = top + histH / 2;
      const hScale = (histH * 0.42) / MAX_DEG;
      const step   = W / (HISTORY - 1);

      ctx.strokeStyle = themeVar('--text-dim', '#444');
      ctx.lineWidth   = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(0, mid); ctx.lineTo(W, mid);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = color;
      ctx.lineWidth   = 1.5;
      ctx.beginPath();
      this._history.forEach((v, i) => {
        const x = i * step;
        const y = mid - Math.max(-MAX_DEG, Math.min(MAX_DEG, v)) * hScale;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  dispose() {
    if (this._cv) this._cv.dispose();
    super.dispose();
  }
}
