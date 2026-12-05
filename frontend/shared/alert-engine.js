/**
 * AlertEngine — évalue des règles sur chaque paquet de télémétrie
 * et affiche des toasts sur le coin inférieur droit.
 *
 * Singleton : importé par dashboard.js, qui appelle alertEngine.process(data).
 * Le widget Alerts peut s'y abonner pour afficher l'historique.
 */

const RULES = [
  {
    id:       'tire_critical',
    label:    '🔥 Pneus critiques',
    level:    'danger',
    cooldown: 10_000,
    check:    d => d.tire_temp && Math.max(...d.tire_temp) > 130,
    detail:   d => `Max ${Math.max(...(d.tire_temp || [0])).toFixed(0)} °C`,
  },
  {
    id:       'tire_hot',
    label:    '🌡 Pneus chauds',
    level:    'warn',
    cooldown: 20_000,
    check:    d => d.tire_temp && Math.max(...d.tire_temp) > 110 && Math.max(...d.tire_temp) <= 130,
    detail:   d => `Max ${Math.max(...(d.tire_temp || [0])).toFixed(0)} °C`,
  },
  {
    id:       'fuel_low',
    label:    '⛽ Carburant faible',
    level:    'warn',
    cooldown: 30_000,
    check:    d => d.fuel !== undefined && d.fuel < 0.15 && d.fuel > 0,
    detail:   d => `${((d.fuel || 0) * 100).toFixed(0)} %`,
  },
  {
    id:       'fuel_critical',
    label:    '⛽ Carburant critique',
    level:    'danger',
    cooldown: 15_000,
    check:    d => d.fuel !== undefined && d.fuel < 0.05 && d.fuel > 0,
    detail:   d => `${((d.fuel || 0) * 100).toFixed(1)} %`,
  },
  {
    id:       'impact_heavy',
    label:    '💥 Impact violent',
    level:    'danger',
    cooldown: 2_000,
    check:    d => d.smash_vel > 15,
    detail:   d => `${(d.smash_vel || 0).toFixed(1)} m/s`,
  },
  {
    id:       'impact_light',
    label:    '💥 Impact',
    level:    'warn',
    cooldown: 3_000,
    check:    d => d.smash_vel > 4 && d.smash_vel <= 15,
    detail:   d => `${(d.smash_vel || 0).toFixed(1)} m/s`,
  },
  {
    id:       'drift_high',
    label:    '🔄 Dérive excessive',
    level:    'warn',
    cooldown: 6_000,
    check:    d => {
      if (!d.slip_angle) return false;
      const rear = (Math.abs(d.slip_angle[2]) + Math.abs(d.slip_angle[3])) / 2;
      return rear * 180 / Math.PI > 20;
    },
    detail:   d => {
      const sa = d.slip_angle || [0, 0, 0, 0];
      const rear = (Math.abs(sa[2]) + Math.abs(sa[3])) / 2;
      return `${(rear * 180 / Math.PI).toFixed(1)}°`;
    },
  },
];

const COLORS = {
  danger: { bg: 'rgba(255,64,64,.92)',  fg: '#fff' },
  warn:   { bg: 'rgba(255,160,64,.92)', fg: '#000' },
  info:   { bg: 'rgba(0,212,255,.85)',  fg: '#000' },
};

// Inject toast keyframe once
if (!document.getElementById('fh6-toast-kf')) {
  const s = document.createElement('style');
  s.id = 'fh6-toast-kf';
  s.textContent = `
    @keyframes fh6-toast-in {
      from { transform: translateX(72px); opacity: 0; }
      to   { transform: translateX(0);    opacity: 1; }
    }
  `;
  document.head.appendChild(s);
}

class AlertEngine extends EventTarget {
  constructor() {
    super();
    this._lastFired = {};  // rule.id → epoch ms
    this._container = null;
    this._history   = [];  // [{ts, rule, detail}] — kept for the Alerts widget
    this._maxHistory = 50;
    this._ensureContainer();
  }

  _ensureContainer() {
    if (document.getElementById('fh6-toasts')) {
      this._container = document.getElementById('fh6-toasts');
      return;
    }
    const el = document.createElement('div');
    el.id = 'fh6-toasts';
    Object.assign(el.style, {
      position:      'fixed',
      bottom:        '16px',
      right:         '16px',
      zIndex:        '9999',
      display:       'flex',
      flexDirection: 'column-reverse',
      gap:           '6px',
      pointerEvents: 'none',
      maxWidth:      '280px',
    });
    document.body.appendChild(el);
    this._container = el;
  }

  /** Call on every live packet (not during replay). */
  process(data) {
    if (!data.race) return;
    const now = Date.now();

    for (const rule of RULES) {
      const last = this._lastFired[rule.id] || 0;
      if (now - last < rule.cooldown) continue;
      if (!rule.check(data)) continue;

      this._lastFired[rule.id] = now;
      const detail = rule.detail(data);
      this._fire(rule, detail, now);
    }
  }

  _fire(rule, detail, ts) {
    // Log in history
    this._history.unshift({ ts, rule, detail });
    if (this._history.length > this._maxHistory) this._history.pop();

    // Toast
    this._showToast(rule, detail);

    // Notify subscribers (Alerts widget)
    this.dispatchEvent(new CustomEvent('alert', {
      detail: { ts, rule, detail },
    }));
  }

  _showToast(rule, detail) {
    if (!this._container) return;
    const { bg, fg } = COLORS[rule.level] || COLORS.info;
    const t = document.createElement('div');
    Object.assign(t.style, {
      background:   bg,
      color:        fg,
      padding:      '7px 13px',
      borderRadius: '6px',
      fontFamily:   'monospace',
      fontSize:     '0.78rem',
      fontWeight:   '700',
      lineHeight:   '1.4',
      boxShadow:    '0 2px 12px rgba(0,0,0,.55)',
      pointerEvents:'auto',
      animation:    'fh6-toast-in .2s ease',
      transition:   'opacity .35s ease',
      cursor:       'pointer',
    });
    t.textContent = `${rule.label}  ${detail}`;
    t.title = 'Fermer';
    t.addEventListener('click', () => t.remove());
    this._container.appendChild(t);

    // Auto-dismiss after 4 s
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 360);
    }, 4000);
  }

  /** Latest N history entries — used by the Alerts widget. */
  getHistory(n = 10) {
    return this._history.slice(0, n);
  }
}

export const alertEngine = new AlertEngine();
