import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

export class Tachometer extends Widget {
  static id = 'tachometer';
  static title = 'Régime';
  static defaultSize = { w: 3, h: 3 };

  render() {
    const body = this.setupShell('col');
    body.innerHTML = `
      <canvas></canvas>
      <div class="big-value" style="position:absolute; bottom:18%; font-size:1.8rem;">
        <span class="tach-val">0</span><span class="unit">rpm</span>
      </div>
    `;
    this.canvas = body.querySelector('canvas');
    this.valueEl = body.querySelector('.tach-val');
    this.rpm = 0;
    this.maxRpm = 8000;
    this.redline = 0.85;
    setupCanvas(this.canvas, (ctx, w, h) => this.draw(ctx, w, h));
  }

  update(data) {
    this.rpm = data.rpm || 0;
    this.maxRpm = data.rpm_max || 8000;
    this.valueEl.textContent = Math.round(this.rpm);
    const rect = this.canvas.getBoundingClientRect();
    this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.6;
    const r = Math.min(W, H * 1.4) * 0.42;

    const start = Math.PI * 0.75;
    const end = Math.PI * 2.25;
    const sweep = end - start;
    const pct = Math.max(0, Math.min(1, this.rpm / Math.max(this.maxRpm, 1)));
    const redlineStart = this.redline;

    // Track
    ctx.lineWidth = Math.max(6, r * 0.1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = themeVar('--bg-elev-2', '#1c1c2e');
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, end);
    ctx.stroke();

    // Redline zone (always shown)
    ctx.strokeStyle = themeVar('--danger', '#ff3344');
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start + sweep * redlineStart, end);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Progress
    if (pct > 0.001) {
      const isRedline = pct >= redlineStart;
      const color = isRedline ? themeVar('--danger', '#ff3344')
                              : pct >= redlineStart * 0.85 ? themeVar('--warn', '#ffaa00')
                              : themeVar('--accent', '#00d4ff');
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = isRedline ? 14 : 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + sweep * pct);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Tick marks (every 1000 rpm)
    const ticks = Math.max(2, Math.round(this.maxRpm / 1000));
    ctx.strokeStyle = themeVar('--text-dim', '#8080a0');
    ctx.fillStyle = themeVar('--text-dim', '#8080a0');
    ctx.font = `${Math.max(9, r * 0.13)}px ${themeVar('--font-mono', 'monospace')}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= ticks; i++) {
      const a = start + sweep * (i / ticks);
      const r1 = r - r * 0.22;
      const r2 = r - r * 0.12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();

      const tx = cx + Math.cos(a) * (r - r * 0.35);
      const ty = cy + Math.sin(a) * (r - r * 0.35);
      ctx.fillText(String(i), tx, ty);
    }
  }
}
