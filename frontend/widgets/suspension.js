import { Widget } from '../shared/widget-base.js';

function suspColor(pct) {
  // Center is good (50%), extremes (0 or 100%) are bad
  const d = Math.abs(pct - 0.5);  // 0 .. 0.5
  if (d < 0.2) return '#00ff88';
  if (d < 0.35) return '#ffdd00';
  return '#ff3344';
}

export class Suspension extends Widget {
  static id = 'suspension';
  static title = 'Suspension';
  static defaultSize = { w: 2, h: 2 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `
      <div style="
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        width: 100%;
        height: 100%;
        padding: 4px 12px;
      ">
        ${this._bar('FL')}
        ${this._bar('FR')}
        ${this._bar('RL')}
        ${this._bar('RR')}
      </div>
    `;
    this.fills = {};
    for (const w of ['fl', 'fr', 'rl', 'rr']) {
      this.fills[w] = body.querySelector(`#susp-${w}`);
    }
  }

  _bar(corner) {
    const id = corner.toLowerCase();
    return `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap: 4px; min-height: 0;">
        <div style="
          width: 18px;
          flex: 1;
          min-height: 12px;
          background: var(--bg-elev-2);
          border-radius: 9px;
          position: relative;
          overflow: hidden;
        ">
          <div style="position:absolute; left:0; right:0; top: 50%; height: 1px; background: var(--border);"></div>
          <div id="susp-${id}" style="
            position: absolute;
            left: 0; right: 0;
            bottom: 50%;
            background: var(--accent);
            border-radius: 9px;
            height: 0%;
            transition: height 0.08s, bottom 0.08s, background 0.2s;
          "></div>
        </div>
        <div style="font-size: 0.6rem; color: var(--text-dim); letter-spacing: 1px;">${corner}</div>
      </div>
    `;
  }

  update(data) {
    const susp = data.susp || [0.5, 0.5, 0.5, 0.5];
    const corners = ['fl', 'fr', 'rl', 'rr'];
    for (let i = 0; i < 4; i++) {
      const v = Math.max(0, Math.min(1, susp[i]));
      const fill = this.fills[corners[i]];
      // Bar grows from the center: if v > 0.5 grows up, if v < 0.5 grows down
      const fromCenter = v - 0.5;
      const height = Math.abs(fromCenter) * 200; // % of the half
      if (fromCenter >= 0) {
        fill.style.bottom = '50%';
        fill.style.top = 'auto';
        fill.style.height = `${height}%`;
      } else {
        fill.style.top = '50%';
        fill.style.bottom = 'auto';
        fill.style.height = `${height}%`;
      }
      fill.style.background = suspColor(v);
    }
  }
}
