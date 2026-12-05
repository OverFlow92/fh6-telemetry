import { Widget } from '../shared/widget-base.js';

// ── Couleur selon température ──────────────────────────────────────────────
function tempColor(t) {
  if (t < 50)  return '#3366cc';
  if (t < 70)  return '#33aaff';
  if (t < 95)  return '#00ff88';
  if (t < 110) return '#ffdd00';
  if (t < 125) return '#ff8800';
  return '#ff3344';
}

// ── Détection de surface ───────────────────────────────────────────────────
// Retourne { label, color, glow } selon les données de surface pour une roue.
function surfaceInfo(rumble, onRumble, inPuddle) {
  if (inPuddle  > 0.15) return { label: 'WET',  color: '#33aaff', glow: '#33aaff66' };
  if (onRumble  > 0.25) return { label: 'CURB', color: '#ffdd00', glow: '#ffdd0066' };
  if (rumble    > 0.55) return { label: 'OFF',  color: '#cc8844', glow: '#cc884466' };
  return null;
}

export class TireTemps extends Widget {
  static id = 'tire-temps';
  static title = 'Pneus (°C)';
  static defaultSize = { w: 2, h: 3 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `
      <div style="
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        width: 100%;
        height: 100%;
      ">
        ${this._cell('FL')}
        ${this._cell('FR')}
        ${this._cell('RL')}
        ${this._cell('RR')}
      </div>
    `;
    this.cells = {};
    for (const w of ['fl', 'fr', 'rl', 'rr']) {
      this.cells[w] = {
        bg:      body.querySelector(`#tt-${w}`),
        val:     body.querySelector(`#tt-${w}-val`),
        slip:    body.querySelector(`#tt-${w}-slip`),
        surface: body.querySelector(`#tt-${w}-surf`),
      };
    }
  }

  _cell(corner) {
    const id = corner.toLowerCase();
    return `
      <div id="tt-${id}" style="
        background: var(--bg-elev-2);
        border-radius: 6px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        transition: background 0.3s, border-color 0.3s;
        position: relative;
        padding: 4px;
        min-height: 40px;
        overflow: hidden;
      ">
        <div style="font-size: 0.6rem; color: var(--text-dim); letter-spacing:2px;
             position:absolute; top:4px; left:6px;">${corner}</div>

        <!-- Badge surface (WET / CURB / OFF) -->
        <div id="tt-${id}-surf" style="
          position: absolute; top: 3px; right: 5px;
          font-size: 0.52rem; font-weight: 700; letter-spacing: .08em;
          padding: 1px 4px; border-radius: 3px;
          display: none;
        "></div>

        <div id="tt-${id}-val"  style="font-size: 1.4rem; font-weight: bold; color: white;
             font-variant-numeric: tabular-nums;">—</div>
        <div id="tt-${id}-slip" style="font-size: 0.65rem; color: rgba(255,255,255,0.7);
             font-variant-numeric: tabular-nums;">slip —</div>
      </div>
    `;
  }

  update(data) {
    const temps   = data.tire_temp     || [0, 0, 0, 0];
    const slips   = data.tire_slip     || [0, 0, 0, 0];
    const rumble  = data.surface_rumble|| [0, 0, 0, 0];
    const onRumble= data.on_rumble     || [0, 0, 0, 0];
    const inPuddle= data.in_puddle     || [0, 0, 0, 0];

    const corners = ['fl', 'fr', 'rl', 'rr'];
    for (let i = 0; i < 4; i++) {
      const c    = this.cells[corners[i]];
      const t    = temps[i];
      const s    = slips[i];
      const surf = surfaceInfo(rumble[i], onRumble[i], inPuddle[i]);

      c.val.textContent  = t.toFixed(0);
      c.slip.textContent = `slip ${s.toFixed(2)}`;

      const col = tempColor(t);
      c.bg.style.background = `linear-gradient(135deg, ${col}33, ${col}11)`;
      c.bg.style.borderLeft = `3px solid ${col}`;

      // Badge surface
      if (surf) {
        c.surface.style.display     = 'block';
        c.surface.textContent       = surf.label;
        c.surface.style.background  = surf.glow;
        c.surface.style.color       = surf.color;
        c.surface.style.boxShadow   = `0 0 6px ${surf.color}`;
        // Légère surbrillance de la carte
        c.bg.style.outline = `1px solid ${surf.color}66`;
      } else {
        c.surface.style.display = 'none';
        c.bg.style.outline = 'none';
      }
    }
  }
}
