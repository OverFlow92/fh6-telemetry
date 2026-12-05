import { Widget } from '../shared/widget-base.js';

export class InputBars extends Widget {
  static id = 'inputs';
  static title = 'Inputs';
  static defaultSize = { w: 3, h: 2 };

  render() {
    const body = this.setupShell('col start');
    body.style.gap = '6px';
    body.style.width = '100%';
    body.innerHTML = `
      ${this._row('throttle', 'Gaz',    'var(--good)')}
      ${this._row('brake',    'Frein',  'var(--danger)')}
      ${this._row('clutch',   'Embray.','var(--warn)')}
      ${this._row('handbrake','Main',   'var(--accent-2, #ffdd00)')}
      ${this._steerRow()}
    `;
    this.fills  = {};
    this.values = {};
    for (const k of ['throttle', 'brake', 'clutch', 'handbrake']) {
      this.fills[k]  = body.querySelector(`#fill-${k}`);
      this.values[k] = body.querySelector(`#val-${k}`);
    }
    this.steerIndicator = body.querySelector('#steer-indicator');
    this.steerValue     = body.querySelector('#val-steer');
  }

  _row(id, label, color) {
    return `
      <div class="bar-row">
        <span class="label">${label}</span>
        <div class="bar"><div id="fill-${id}" class="fill" style="background:${color}; width:0%"></div></div>
        <span class="value" id="val-${id}">0</span>
      </div>
    `;
  }

  _steerRow() {
    return `
      <div class="bar-row" style="margin-top: 2px;">
        <span class="label">Volant</span>
        <div class="bar" style="position:relative;">
          <div style="position:absolute; left:50%; top:-2px; width:1px; height:12px; background: var(--text-dim);"></div>
          <div id="steer-indicator" style="
            position:absolute;
            top:0; bottom:0;
            width: 4px;
            background: var(--accent);
            border-radius: 2px;
            left: calc(50% - 2px);
            transition: left 0.08s linear;
          "></div>
        </div>
        <span class="value" id="val-steer">0</span>
      </div>
    `;
  }

  update(data) {
    const tPct  = (data.throttle   || 0) / 255 * 100;
    const bPct  = (data.brake      || 0) / 255 * 100;
    const cPct  = (data.clutch     || 0) / 255 * 100;
    const hPct  = (data.handbrake  || 0) / 255 * 100;

    this.fills.throttle.style.width   = tPct.toFixed(1) + '%';
    this.fills.brake.style.width      = bPct.toFixed(1) + '%';
    this.fills.clutch.style.width     = cPct.toFixed(1) + '%';
    this.fills.handbrake.style.width  = hPct.toFixed(1) + '%';

    this.values.throttle.textContent  = data.throttle  ?? 0;
    this.values.brake.textContent     = data.brake     ?? 0;
    this.values.clutch.textContent    = data.clutch    ?? 0;
    this.values.handbrake.textContent = data.handbrake ?? 0;

    // Flash rouge si frein à main actif
    this.fills.handbrake.style.boxShadow =
      hPct > 20 ? '0 0 6px var(--accent-2, #ffdd00)' : 'none';

    const steer = data.steer || 0;
    const offsetPct = (steer / 127) * 50;
    this.steerIndicator.style.left = `calc(${50 + offsetPct}% - 2px)`;
    this.steerValue.textContent    = steer;
  }
}
