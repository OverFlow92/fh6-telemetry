import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

const TRAIL_LEN = 60;

export class GMeter extends Widget {
  static id = 'gmeter';
  static title = 'G-mètre';
  static defaultSize = { w: 2, h: 2 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `<canvas></canvas>`;
    this.canvas = body.querySelector('canvas');
    this.trail = [];   // [{lat, lon}, ...]
    this.lat = 0;
    this.lon = 0;
    setupCanvas(this.canvas, (ctx, w, h) => this.draw(ctx, w, h));
  }

  update(data) {
    this.lat = data.g_lat || 0;
    this.lon = data.g_lon || 0;
    this.trail.push({ lat: this.lat, lon: this.lon });
    if (this.trail.length > TRAIL_LEN) this.trail.shift();
    const rect = this.canvas.getBoundingClientRect();
    this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const r  = Math.min(W, H) * 0.40;
    const maxG = 3.5;

    const border  = themeVar('--border',   '#232340');
    const textDim = themeVar('--text-dim', '#8080a0');
    const accent  = themeVar('--accent',   '#00d4ff');
    const mono    = themeVar('--font-mono','monospace');

    // ── Rings + labels ──────────────────────────────────────────
    ctx.lineWidth = 1;
    for (const [f, label] of [[0.33, '1G'], [0.66, '2G'], [1, '3G']]) {
      ctx.strokeStyle = f === 1 ? themeVar('--border', '#353560') : border;
      ctx.beginPath();
      ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle  = textDim;
      ctx.font       = `${Math.max(7, r * 0.11)}px ${mono}`;
      ctx.textAlign  = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx + r * f + 2, cy);
    }

    // ── Crosshair ────────────────────────────────────────────────
    ctx.strokeStyle = border;
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // ── Axis labels (F = avant = haut, B = arrière = bas) ────────
    ctx.fillStyle    = textDim;
    ctx.font         = `${Math.max(7, r * 0.13)}px ${mono}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign    = 'center';
    ctx.fillText('F', cx,       cy - r - 10);
    ctx.fillText('B', cx,       cy + r + 10);
    ctx.textAlign = 'right';
    ctx.fillText('G', cx - r - 6, cy);
    ctx.textAlign = 'left';
    ctx.fillText('D', cx + r + 6, cy);

    // ── Trail ─────────────────────────────────────────────────────
    // Convention G-mètre (vecteur d'accélération) :
    //   accélère → point vers le HAUT (F) ; freine → BAS (B)
    //   virage → point du côté du virage (G/D)
    // Les signes FH6 sont inversés par rapport à cette convention → on négocie.
    for (let i = 0; i < this.trail.length; i++) {
      const p     = this.trail[i];
      const dx    = -Math.max(-1, Math.min(1,  p.lat / maxG)) * r;
      const dy    = -Math.max(-1, Math.min(1,  p.lon / maxG)) * r;
      const alpha = (i / this.trail.length) * 0.55;
      ctx.fillStyle   = accent;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── Current dot ───────────────────────────────────────────────
    const dx = -Math.max(-1, Math.min(1,  this.lat / maxG)) * r;
    const dy = -Math.max(-1, Math.min(1,  this.lon / maxG)) * r;
    ctx.fillStyle   = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur  = 10;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // ── Magnitude ─────────────────────────────────────────────────
    const mag = Math.sqrt(this.lat * this.lat + this.lon * this.lon);
    ctx.fillStyle    = textDim;
    ctx.font         = `${Math.max(9, r * 0.16)}px ${mono}`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${mag.toFixed(2)} G`, cx, cy + r + 22);
  }
}
