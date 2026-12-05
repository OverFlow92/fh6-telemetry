import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

export class Speedometer extends Widget {
  static id = 'speedometer';
  static title = 'Vitesse';
  static defaultSize = { w: 3, h: 3 };

  static MAX_OPTIONS = [200, 250, 300, 320, 400, 450];
  static STORAGE_KEY = 'fh6.speedo.max';

  render() {
    const body = this.setupShell('col');
    body.style.position = 'relative';
    body.innerHTML = `
      <canvas></canvas>
      <div class="big-value" style="position:absolute; bottom:18%; font-size:2rem; width:100%; text-align:center;">
        <span class="speedo-val">0</span><span class="unit">km/h</span>
      </div>
      <select class="speedo-max-sel" title="Vitesse max de l'échelle" style="
        position:absolute; bottom:4px; right:6px;
        background:transparent; border:none;
        color:var(--text-muted); font-family:var(--font-mono);
        font-size:0.62rem; cursor:pointer; outline:none;
        appearance:none; -webkit-appearance:none;
        padding:2px 4px;
      ">
        ${Speedometer.MAX_OPTIONS.map(v =>
          `<option value="${v}">${v}</option>`
        ).join('')}
      </select>
    `;
    this.canvas  = body.querySelector('canvas');
    this.valueEl = body.querySelector('.speedo-val');
    this.selEl   = body.querySelector('.speedo-max-sel');

    // Restore saved max or use opts/default
    const saved = parseInt(localStorage.getItem(Speedometer.STORAGE_KEY), 10);
    this.maxSpeed = (saved && Speedometer.MAX_OPTIONS.includes(saved))
      ? saved
      : (this.opts.max || 320);
    this.selEl.value = this.maxSpeed;

    this.speed = 0;

    this.selEl.addEventListener('change', () => {
      this.maxSpeed = parseInt(this.selEl.value, 10);
      localStorage.setItem(Speedometer.STORAGE_KEY, this.maxSpeed);
      const rect = this.canvas.getBoundingClientRect();
      this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
    });

    // Synchro temps réel avec les autres widgets vitesse
    this._onStorage = e => {
      if (e.key !== Speedometer.STORAGE_KEY) return;
      const v = parseInt(e.newValue, 10);
      if (!v || !Speedometer.MAX_OPTIONS.includes(v)) return;
      this.maxSpeed = v;
      this.selEl.value = v;
      const rect = this.canvas.getBoundingClientRect();
      this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
    };
    window.addEventListener('storage', this._onStorage);

    setupCanvas(this.canvas, (ctx, w, h) => this.draw(ctx, w, h));
  }

  update(data) {
    this.speed = data.speed_kmh || 0;
    this.valueEl.textContent = Math.round(this.speed);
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
    const pct = Math.max(0, Math.min(1, this.speed / this.maxSpeed));

    // Track
    ctx.lineWidth = Math.max(6, r * 0.1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = themeVar('--bg-elev-2', '#1c1c2e');
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, end);
    ctx.stroke();

    // Progress
    if (pct > 0.001) {
      ctx.strokeStyle = themeVar('--accent', '#00d4ff');
      ctx.shadowColor = themeVar('--accent', '#00d4ff');
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + sweep * pct);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Tick marks (every 40 km/h)
    const ticks = Math.round(this.maxSpeed / 40);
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
      ctx.fillText(String(Math.round((i / ticks) * this.maxSpeed)), tx, ty);
    }
  }

  dispose() {
    if (this._onStorage) window.removeEventListener('storage', this._onStorage);
    super.dispose();
  }
}
