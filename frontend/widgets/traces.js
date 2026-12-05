import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';

const HISTORY_SEC = 30;
const SAMPLE_HZ   = 30;
const MAX_POINTS  = HISTORY_SEC * SAMPLE_HZ;
const STORAGE_KEY = 'fh6.speedo.max';
const MAX_OPTIONS = [200, 250, 300, 320, 400, 450];

export class Traces extends Widget {
  static id = 'traces';
  static title = 'Traces (30 s)';
  static defaultSize = { w: 6, h: 3 };

  render() {
    // Lire vmax depuis localStorage (même clé que speedometer/speed-digital)
    const saved = parseInt(localStorage.getItem(STORAGE_KEY), 10);
    this._maxSpeed = (saved && MAX_OPTIONS.includes(saved)) ? saved : 320;

    const body = this.setupShell('col');
    body.style.width = '100%';
    body.innerHTML = `
      <canvas></canvas>
      <div style="display:flex; gap:14px; margin-top:6px; font-size: 0.7rem; align-items:center; flex-wrap:wrap;">
        <span style="color: var(--accent);">— Vitesse</span>
        <span style="color: var(--accent-2);">— RPM</span>
        <span style="color: var(--good);">— Gaz</span>
        <span style="color: var(--danger);">— Frein</span>
        <span style="margin-left:auto; display:flex; align-items:center; gap:4px;">
          <span style="color:var(--text-muted,#666); font-size:0.62rem;">vmax:</span>
          <select class="traces-max-sel" title="Vitesse max de l'échelle" style="
            background:transparent; border:none;
            color:var(--text-muted,#666); font-family:var(--font-mono,monospace);
            font-size:0.62rem; cursor:pointer; outline:none;
            appearance:none; -webkit-appearance:none;
            padding:2px 4px;
          ">
            ${MAX_OPTIONS.map(v =>
              `<option value="${v}"${v === this._maxSpeed ? ' selected' : ''}>${v}</option>`
            ).join('')}
          </select>
        </span>
      </div>
    `;

    this.canvas  = body.querySelector('canvas');
    this._selEl  = body.querySelector('.traces-max-sel');
    this.history = [];   // [{speed, rpm, rpm_max, throttle, brake}]

    this._selEl.addEventListener('change', () => {
      this._maxSpeed = parseInt(this._selEl.value, 10);
      localStorage.setItem(STORAGE_KEY, this._maxSpeed);
      const rect = this.canvas.getBoundingClientRect();
      this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
    });

    // Synchro temps réel avec speedometer et speed-digital
    this._onStorage = e => {
      if (e.key !== STORAGE_KEY) return;
      const v = parseInt(e.newValue, 10);
      if (!v || !MAX_OPTIONS.includes(v)) return;
      this._maxSpeed = v;
      this._selEl.value = v;
      const rect = this.canvas.getBoundingClientRect();
      this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
    };
    window.addEventListener('storage', this._onStorage);

    setupCanvas(this.canvas, (ctx, w, h) => this.draw(ctx, w, h));
  }

  update(data) {
    this.history.push({
      speed: data.speed_kmh || 0,
      rpm: data.rpm || 0,
      rpm_max: data.rpm_max || 8000,
      throttle: data.throttle || 0,
      brake: data.brake || 0,
    });
    if (this.history.length > MAX_POINTS) this.history.shift();
    const rect = this.canvas.getBoundingClientRect();
    this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  _drawLine(ctx, W, H, key, color, maxVal) {
    if (this.history.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const n = this.history.length;
    for (let i = 0; i < n; i++) {
      const v = this.history[i][key];
      const max = key === 'rpm' ? this.history[i].rpm_max : maxVal;
      const x = (i / (MAX_POINTS - 1)) * W;
      const y = H - (v / max) * H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);

    // Grid
    ctx.strokeStyle = themeVar('--border', '#232340');
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (i / 4) * H;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const x = (i / 6) * W;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    this._drawLine(ctx, W, H, 'speed',    themeVar('--accent', '#00d4ff'), this._maxSpeed);
    this._drawLine(ctx, W, H, 'rpm',      themeVar('--accent-2', '#ffdd00'), null);
    this._drawLine(ctx, W, H, 'throttle', themeVar('--good', '#00ff88'), 255);
    this._drawLine(ctx, W, H, 'brake',    themeVar('--danger', '#ff3344'), 255);
  }

  dispose() {
    if (this._onStorage) window.removeEventListener('storage', this._onStorage);
    super.dispose();
  }
}
