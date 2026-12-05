/**
 * MiniMap — trace GPS colorée par vitesse + flèche de cap.
 *
 * La trace est colorée selon la vitesse :
 *   bleu (0 km/h) → cyan → vert → jaune → rouge (≥200 km/h)
 * Les segments sont groupés par palier de couleur pour minimiser les
 * changements d'état canvas (max 10 paths par frame au lieu de 2000).
 *
 * La flèche est calculée depuis le vecteur vélocité (vel_x, vel_z) :
 *   θ = atan2(vel_x, -vel_z) — indépendant de la convention du yaw FH6.
 */
import { Widget, themeVar, setupCanvas } from '../shared/widget-base.js';
import { lapState } from '../shared/lap-state.js';

const MAX_TRAIL   = 2000;
const MIN_SPEED   = 1.5;    // m/s — en dessous la flèche ne tourne pas
const N_BUCKETS   = 10;     // paliers de couleur pour la trace
const MAX_SPD_CLR = 200;    // km/h → rouge

// Pre-compute palette : blue → cyan → green → yellow → red
const BUCKET_COLORS = Array.from({ length: N_BUCKETS }, (_, b) => {
  const t = b / (N_BUCKETS - 1);
  let r, g, bl;
  if (t < 0.25)      { r = 0;   g = Math.round(t * 4 * 255);       bl = 255; }
  else if (t < 0.5)  { r = 0;   g = 255; bl = Math.round((0.5 - t) * 4 * 255); }
  else if (t < 0.75) { r = Math.round((t - 0.5) * 4 * 255); g = 255; bl = 0; }
  else               { r = 255; g = Math.round((1 - t) * 4 * 255); bl = 0; }
  return `rgb(${r},${g},${bl})`;
});

function spdBucket(spd) {
  return Math.min(N_BUCKETS - 1, Math.floor(Math.min(1, spd / MAX_SPD_CLR) * N_BUCKETS));
}

export class MiniMap extends Widget {
  static id = 'minimap';
  static title = 'Trace';
  static defaultSize = { w: 3, h: 3 };

  render() {
    const body = this.setupShell();
    body.innerHTML = `<canvas></canvas>`;
    this.canvas      = body.querySelector('canvas');
    this.trail       = [];   // [{x, z, spd}, …]
    this.lastLap     = 0;
    this.bbox        = null;
    this._arrowAngle = 0;    // rad, calculé depuis vel
    this._cv = setupCanvas(this.canvas, (ctx, w, h) => this.draw(ctx, w, h));

    this._sfHandler = () => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width && rect.height)
        this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
    };
    lapState.addEventListener('change', this._sfHandler);
  }

  update(data) {
    const [x, , z] = data.pos || [0, 0, 0];
    const vel       = data.vel || [0, 0];   // [vel_x, vel_z]
    const spd       = data.speed_kmh || 0;

    // Flèche depuis la vélocité (atan2(vel_x, -vel_z))
    const vMag = Math.hypot(vel[0], vel[1]);
    if (vMag >= MIN_SPEED) {
      this._arrowAngle = Math.atan2(vel[0], -vel[1]);
    }

    if (data.lap !== this.lastLap && this.lastLap !== 0) {
      this.trail = [];
      this.bbox  = null;
    }
    this.lastLap = data.lap;

    this.trail.push({ x, z, spd });
    if (this.trail.length > MAX_TRAIL) this.trail.shift();

    if (!this.bbox) {
      this.bbox = { minX: x, maxX: x, minZ: z, maxZ: z };
    } else {
      if (x < this.bbox.minX) this.bbox.minX = x;
      if (x > this.bbox.maxX) this.bbox.maxX = x;
      if (z < this.bbox.minZ) this.bbox.minZ = z;
      if (z > this.bbox.maxZ) this.bbox.maxZ = z;
    }

    const rect = this.canvas.getBoundingClientRect();
    this.draw(this.canvas.getContext('2d'), rect.width, rect.height);
  }

  draw(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);

    if (!this.bbox || this.trail.length < 2) {
      ctx.fillStyle    = themeVar('--text-muted', '#5050a0');
      ctx.font         = `${Math.max(10, W * 0.05)}px ${themeVar('--font-mono', 'monospace')}`;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('en attente…', W / 2, H / 2);
      return;
    }

    const { minX, maxX, minZ, maxZ } = this.bbox;
    const dx     = Math.max(1, maxX - minX);
    const dz     = Math.max(1, maxZ - minZ);
    const margin = 16;
    const sx     = (W - margin * 2) / dx;
    const sz     = (H - margin * 2 - 14) / dz;   // -14 pour la légende
    const s      = Math.min(sx, sz);
    const offX   = margin + (W - margin * 2 - dx * s) / 2;
    const offY   = margin + (H - margin * 2 - 14 - dz * s) / 2;
    const proj   = (px, pz) => [offX + (px - minX) * s, offY + (pz - minZ) * s];

    // ── Trace colorée par vitesse ────────────────────────────────────────
    ctx.lineWidth = Math.max(1.5, s * 0.006);
    ctx.lineJoin  = 'round';
    ctx.lineCap   = 'round';

    // Grouper les points par palier de couleur (réduit les changements d'état)
    const runs = [];
    let runBucket = -1;
    let runPts    = null;

    for (let i = 0; i < this.trail.length; i++) {
      const pt = this.trail[i];
      const b  = spdBucket(pt.spd);

      if (b !== runBucket) {
        runBucket = b;
        runPts    = [];
        runs.push({ bucket: b, pts: runPts });
        // Ajouter le point précédent pour assurer la continuité
        if (i > 0) {
          const prev = this.trail[i - 1];
          runPts.push(proj(prev.x, prev.z));
        }
      }
      runPts.push(proj(pt.x, pt.z));
    }

    for (const run of runs) {
      if (run.pts.length < 2) continue;
      ctx.strokeStyle = BUCKET_COLORS[run.bucket];
      ctx.beginPath();
      ctx.moveTo(run.pts[0][0], run.pts[0][1]);
      for (let i = 1; i < run.pts.length; i++) {
        ctx.lineTo(run.pts[i][0], run.pts[i][1]);
      }
      ctx.stroke();
    }

    // ── Ligne SF ─────────────────────────────────────────────────────
    if (lapState.sfLine) {
      const { x: sfX, z: sfZ } = lapState.sfLine;
      const [sfCx, sfCy] = proj(sfX, sfZ);
      const accent2 = themeVar('--accent-2', '#ffdd00');
      const arm     = Math.max(7, W * 0.04);

      ctx.shadowColor  = accent2;
      ctx.shadowBlur   = 10;
      ctx.strokeStyle  = accent2;
      ctx.lineWidth    = 2.5;
      ctx.beginPath();
      ctx.moveTo(sfCx - arm, sfCy); ctx.lineTo(sfCx + arm, sfCy);
      ctx.moveTo(sfCx, sfCy - arm); ctx.lineTo(sfCx, sfCy + arm);
      ctx.stroke();
      ctx.fillStyle = accent2;
      ctx.beginPath();
      ctx.arc(sfCx, sfCy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.font         = `bold ${Math.max(9, W * 0.045)}px ${themeVar('--font-mono', 'monospace')}`;
      ctx.fillStyle    = accent2;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('SF', sfCx, sfCy - arm - 3);
    }

    // ── Flèche de cap ────────────────────────────────────────────────
    const last     = this.trail[this.trail.length - 1];
    const [cx, cy] = proj(last.x, last.z);
    const accent2  = themeVar('--accent-2', '#ffdd00');
    const A        = Math.max(6, Math.min(W, H) * 0.045);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this._arrowAngle);

    ctx.shadowColor = accent2;
    ctx.shadowBlur  = 14;
    ctx.fillStyle   = accent2;

    // Triangle avec encoche arrière (style aile d'avion)
    ctx.beginPath();
    ctx.moveTo(0,        -A * 1.4);   // pointe avant
    ctx.lineTo(-A * 0.55, A * 0.6);  // coin AR gauche
    ctx.lineTo( A * 0.55, A * 0.6);  // coin AR droit
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = themeVar('--bg-card', '#16162a');
    ctx.beginPath();
    ctx.moveTo(-A * 0.35, A * 0.6);
    ctx.lineTo(0,          A * 0.1);
    ctx.lineTo( A * 0.35,  A * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.restore();

    // ── Légende vitesse ──────────────────────────────────────────────
    const legW = Math.min(W * 0.55, 110);
    const legH = 4;
    const legX = (W - legW) / 2;
    const legY = H - 8;

    const grad = ctx.createLinearGradient(legX, legY, legX + legW, legY);
    BUCKET_COLORS.forEach((c, i) => grad.addColorStop(i / (N_BUCKETS - 1), c));
    ctx.fillStyle = grad;
    ctx.fillRect(legX, legY, legW, legH);

    const font = themeVar('--font-mono', 'monospace');
    ctx.font         = `9px ${font}`;
    ctx.textBaseline = 'bottom';
    ctx.fillStyle    = themeVar('--text-dim', '#666');
    ctx.textAlign    = 'left';
    ctx.fillText('0', legX, legY - 1);
    ctx.textAlign = 'center';
    ctx.fillText('km/h', legX + legW / 2, legY - 1);
    ctx.textAlign = 'right';
    ctx.fillText('200+', legX + legW, legY - 1);
  }

  dispose() {
    lapState.removeEventListener('change', this._sfHandler);
    if (this._cv) this._cv.dispose();
    super.dispose();
  }
}
