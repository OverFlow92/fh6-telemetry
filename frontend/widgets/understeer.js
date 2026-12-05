/**
 * Understeer — indicateur sous/survirage en temps réel.
 *
 * Source : tire_slip_angle (rad) par roue.
 *   front_avg = (|FL| + |FR|) / 2
 *   rear_avg  = (|RL| + |RR|) / 2
 *   index     = front_avg − rear_avg
 *     > 0  → avant glisse plus → SOUS-VIRAGE  (barre droite)
 *     < 0  → arrière glisse plus → SURVIRAGE   (barre gauche)
 *     ≈ 0  → neutre
 */
import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

const SCALE   = 0.25;   // rad ≈ 14° — valeur max indicateur
const HISTORY = 120;

export class Understeer extends Widget {
  static id          = 'understeer';
  static title       = 'Sous / Sur-virage';
  static defaultSize = { w: 4, h: 3 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `<canvas></canvas>`;
    this.canvas   = body.querySelector('canvas');
    this._index   = 0;
    this._front   = 0;
    this._rear    = 0;
    this._angles  = [0, 0, 0, 0];
    this._history = [];
    this._cv = setupCanvas(this.canvas, (ctx, w, h) => this._draw(ctx, w, h));
  }

  update(data) {
    const sa = data.slip_angle || [0, 0, 0, 0];
    const fl = Math.abs(sa[0]);
    const fr = Math.abs(sa[1]);
    const rl = Math.abs(sa[2]);
    const rr = Math.abs(sa[3]);

    this._front  = (fl + fr) / 2;
    this._rear   = (rl + rr) / 2;
    // index > 0 = sous-virage (avant > arrière), index < 0 = survirage
    this._index  = this._front - this._rear;
    this._angles = sa.map(a => a * 180 / Math.PI);

    this._history.push(this._index);
    if (this._history.length > HISTORY) this._history.shift();

    const rect = this.canvas.getBoundingClientRect();
    this._draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  _draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);

    const idx   = this._index;
    const pct   = Math.max(-1, Math.min(1, idx / SCALE));
    const isUS  = idx > 0;   // sous-virage si vrai

    const color =
      Math.abs(idx) < SCALE * 0.2 ? themeVar('--accent',  '#00d4ff') :
      Math.abs(idx) < SCALE * 0.6 ? themeVar('--warn',    '#ffa040') :
                                     themeVar('--danger',  '#ff4040');

    const font    = themeVar('--font-mono', 'monospace');
    const histH   = Math.min(H * 0.25, 44);
    const tiresH  = Math.min(H * 0.22, 42);
    const barZoneH = H - histH - tiresH - 16;
    const barY    = barZoneH * 0.42;
    const barH    = Math.max(8, Math.min(20, barZoneH * 0.22));
    const barW    = W * 0.78;
    const barX    = (W - barW) / 2;
    const midX    = W / 2;

    // ── Labels SURV. / SOUS-V. ────────────────────────────────────────────
    const lblSz = Math.max(9, W * 0.032);
    ctx.font         = `bold ${lblSz}px ${font}`;
    ctx.textBaseline = 'middle';

    // SURV. à gauche, s'allume quand survirage (idx < 0)
    ctx.textAlign = 'left';
    ctx.fillStyle = !isUS && Math.abs(pct) > 0.15
      ? themeVar('--danger', '#ff4040') : themeVar('--text-dim', '#8080a0');
    ctx.fillText('◄ SURV.', barX, barY);

    // SOUS-V. à droite, s'allume quand sous-virage (idx > 0)
    ctx.textAlign = 'right';
    ctx.fillStyle = isUS && Math.abs(pct) > 0.15
      ? themeVar('--warn', '#ffa040') : themeVar('--text-dim', '#8080a0');
    ctx.fillText('SOUS-V. ►', barX + barW, barY);

    // ── Piste de fond ──────────────────────────────────────────────────────
    const bTop = barY + lblSz * 0.7;
    ctx.fillStyle = themeVar('--bg-elev-2', '#1c1c2e');
    ctx.beginPath();
    ctx.roundRect(barX, bTop, barW, barH, barH / 2);
    ctx.fill();

    // ── Remplissage actif ──────────────────────────────────────────────────
    // pct > 0 = sous-virage → remplir vers la DROITE depuis le centre
    // pct < 0 = survirage   → remplir vers la GAUCHE depuis le centre
    if (Math.abs(pct) > 0.01) {
      const fillW = (barW / 2) * Math.abs(pct);
      const fillX = pct > 0 ? midX : midX - fillW;
      ctx.fillStyle   = color;
      ctx.shadowColor = color;
      ctx.shadowBlur  = 8;
      ctx.beginPath();
      ctx.roundRect(fillX, bTop, fillW, barH, barH / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Trait centre
    ctx.strokeStyle = themeVar('--text-muted', '#666');
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.moveTo(midX, bTop - 3); ctx.lineTo(midX, bTop + barH + 3);
    ctx.stroke();

    // ── Valeurs AV / AR ──────────────────────────────────────────────────
    const valSz = Math.max(11, W * 0.042);
    ctx.font         = `700 ${valSz}px ${font}`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle    = color;
    ctx.shadowColor  = color;
    ctx.shadowBlur   = 6;
    const degFront = (this._front * 180 / Math.PI).toFixed(1);
    const degRear  = (this._rear  * 180 / Math.PI).toFixed(1);
    ctx.fillText(`AV ${degFront}°  AR ${degRear}°`, midX, bTop + barH + 6);
    ctx.shadowBlur = 0;

    // ── Mini-barres par pneu ──────────────────────────────────────────────
    const tiresTop = barZoneH + 8;
    const cellW    = W / 4;
    const labels   = ['FL', 'FR', 'RL', 'RR'];
    const cellSz   = Math.max(8, W * 0.030);
    ctx.font         = `${cellSz}px ${font}`;
    ctx.textBaseline = 'middle';

    const maxDeg = SCALE * 180 / Math.PI;
    for (let i = 0; i < 4; i++) {
      const deg  = this._angles[i];
      const cx   = cellW * i + cellW / 2;
      const cy   = tiresTop + tiresH / 2;
      const p    = Math.min(1, Math.abs(deg) / maxDeg);
      const col  = p < 0.2 ? themeVar('--accent', '#00d4ff')
                 : p < 0.6 ? themeVar('--warn',   '#ffa040')
                 :            themeVar('--danger', '#ff4040');

      const miniH = tiresH * 0.55;
      const miniW = Math.max(4, cellW * 0.22);
      const miniX = cx - miniW / 2;
      const miniY = cy - miniH / 2;

      ctx.fillStyle = themeVar('--bg-elev-2', '#1c1c2e');
      ctx.beginPath();
      ctx.roundRect(miniX, miniY, miniW, miniH, 2);
      ctx.fill();
      if (p > 0.01) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(miniX, miniY + miniH * (1 - p), miniW, miniH * p, 2);
        ctx.fill();
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = themeVar('--text-dim', '#8080a0');
      ctx.fillText(labels[i], cx, tiresTop + 5);
      ctx.fillStyle = col;
      ctx.fillText(deg.toFixed(1) + '°', cx, tiresTop + tiresH - 5);
    }

    // ── Historique ────────────────────────────────────────────────────────
    if (this._history.length > 1) {
      const top    = H - histH;
      const mid    = top + histH / 2;
      const hScale = (histH * 0.42) / SCALE;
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
        const y = mid - Math.max(-SCALE, Math.min(SCALE, v)) * hScale;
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
