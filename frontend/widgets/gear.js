import { Widget } from '../shared/widget-base.js';

export class GearIndicator extends Widget {
  static id = 'gear';
  static title = 'Rapport';
  static defaultSize = { w: 2, h: 3 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `<div class="gear-display" style="
      font-size: clamp(3rem, 14vw, 8rem);
      font-weight: 800;
      color: var(--accent-2);
      font-family: var(--font-mono);
      line-height: 1;
      text-shadow: 0 0 18px currentColor;
    ">—</div>`;
    this.display = body.querySelector('.gear-display');
  }

  update(data) {
    const g = data.gear;
    // FH6 encoding: 0 = Neutral, 1 = 1st, 2 = 2nd … 9 = 9th, ≥10 = Reverse
    let label = '—';
    if      (g === 0) label = 'N';
    else if (g <= 9)  label = String(g);
    else              label = 'R';
    this.display.textContent = label;
  }
}
