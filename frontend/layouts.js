// Each layout is an array of { id, x, y, w, h } in 12-column grid units.
// y is auto-computed if omitted (just append in order).
//
// Available widget IDs:
//   speedometer, speed-digital, tachometer, gear, inputs, lap-timer,
//   gmeter, tire-temps, suspension, engine,
//   minimap, traces, aids, damage, mech-stress, shift-lights,
//   drift, understeer, sectors, alerts, car-info

export const LAYOUTS = {
  gt: {
    label: 'GT (route)',
    items: [
      { id: 'speedometer', w: 4, h: 4 },
      { id: 'tachometer',  w: 4, h: 4 },
      { id: 'gear',        w: 2, h: 4 },
      { id: 'inputs',      w: 2, h: 4 },
      { id: 'lap-timer',   w: 4, h: 2 },
      { id: 'gmeter',      w: 2, h: 3 },
      { id: 'tire-temps',  w: 3, h: 3 },
      { id: 'engine',      w: 3, h: 3 },
      { id: 'car-info',    w: 3, h: 3 },
      { id: 'traces',      w: 9, h: 3 },
      { id: 'minimap',     w: 3, h: 4 },
    ],
  },

  f1: {
    label: 'F1 (piste)',
    items: [
      { id: 'tachometer',  w: 6, h: 4 },
      { id: 'gear',        w: 3, h: 4 },
      { id: 'speedometer', w: 3, h: 4 },
      { id: 'lap-timer',   w: 5, h: 2 },
      { id: 'inputs',      w: 4, h: 2 },
      { id: 'gmeter',      w: 3, h: 4 },
      { id: 'tire-temps',  w: 3, h: 4 },
      { id: 'traces',      w: 6, h: 4 },
    ],
  },

  rally: {
    label: 'Rally',
    items: [
      { id: 'speedometer', w: 4, h: 4 },
      { id: 'gear',        w: 2, h: 4 },
      { id: 'tachometer',  w: 4, h: 4 },
      { id: 'gmeter',      w: 2, h: 4 },
      { id: 'suspension',  w: 3, h: 3 },
      { id: 'tire-temps',  w: 3, h: 3 },
      { id: 'inputs',      w: 3, h: 3 },
      { id: 'minimap',     w: 3, h: 3 },
    ],
  },

  drag: {
    label: 'Drag',
    items: [
      { id: 'tachometer',    w: 8, h: 5 },
      { id: 'gear',          w: 4, h: 5 },
      { id: 'speed-digital', w: 4, h: 3 },   // numérique — plus lisible à haute vitesse
      { id: 'inputs',        w: 5, h: 3 },
      { id: 'engine',        w: 4, h: 3 },
      { id: 'lap-timer',     w: 6, h: 2 },
    ],
  },

  diagnostic: {
    label: 'Diagnostic (tout)',
    items: [
      { id: 'speedometer',   w: 3, h: 3 },
      { id: 'speed-digital', w: 2, h: 3 },
      { id: 'tachometer',    w: 3, h: 3 },
      { id: 'gear',        w: 2, h: 3 },
      { id: 'inputs',      w: 4, h: 3 },
      { id: 'gmeter',      w: 3, h: 3 },
      { id: 'tire-temps',  w: 3, h: 3 },
      { id: 'suspension',  w: 3, h: 3 },
      { id: 'engine',      w: 3, h: 3 },
      { id: 'lap-timer',    w: 6, h: 2 },
      { id: 'aids',         w: 3, h: 2 },
      { id: 'damage',       w: 3, h: 2 },
      { id: 'drift',         w: 3, h: 3 },
      { id: 'understeer',    w: 4, h: 3 },
      { id: 'mech-stress',   w: 5, h: 3 },
      { id: 'sectors',       w: 3, h: 3 },
      { id: 'alerts',        w: 4, h: 3 },
      { id: 'car-info',      w: 3, h: 3 },
      { id: 'minimap',       w: 5, h: 4 },
      { id: 'traces',        w: 12, h: 3 },
    ],
  },

  // ── Racing presets ─────────────────────────────────────────────────

  // Proposition 1 : "MOD7CE" — compact, LEDs en haut, tout sur 3 lignes
  racing_sprint: {
    label: '🏁 Sprint (MOD7CE)',
    items: [
      // Ligne 1 — shift lights pleine largeur
      { id: 'shift-lights',  w: 12, h: 1 },
      // Ligne 2-5 — tachymètre large + rapport + vitesse
      { id: 'tachometer',    w:  6, h: 4 },
      { id: 'gear',          w:  2, h: 4 },
      { id: 'speedometer',   w:  4, h: 4 },
      // Ligne 6-7 — chrono + entrées + aides
      { id: 'lap-timer',     w:  4, h: 2 },
      { id: 'inputs',        w:  4, h: 2 },
      { id: 'aids',          w:  4, h: 2 },
      // Ligne 8-10 — pneus + secteurs + dérive + sous/sur-virage
      { id: 'tire-temps',    w:  3, h: 3 },
      { id: 'sectors',       w:  3, h: 3 },
      { id: 'drift',         w:  3, h: 3 },
      { id: 'understeer',    w:  3, h: 3 },
    ],
  },

  // Proposition 2 : "Endurance" — focus gestion pneus, carburant, dégâts
  racing_endurance: {
    label: '⏱ Endurance',
    items: [
      // Ligne 1 — shift lights
      { id: 'shift-lights',  w: 12, h: 1 },
      // Ligne 2-5 — tachy + chrono + vitesse
      { id: 'tachometer',    w:  5, h: 4 },
      { id: 'lap-timer',     w:  4, h: 4 },
      { id: 'speedometer',   w:  3, h: 4 },
      // Ligne 6-8 — G-mètre + pneus + suspension
      { id: 'gmeter',        w:  3, h: 3 },
      { id: 'tire-temps',    w:  5, h: 3 },
      { id: 'suspension',    w:  4, h: 3 },
      // Ligne 9-10 — entrées + moteur + dégâts + rapport
      { id: 'inputs',        w:  3, h: 3 },
      { id: 'engine',        w:  3, h: 3 },
      { id: 'damage',        w:  3, h: 2 },
      { id: 'gear',          w:  3, h: 2 },
    ],
  },

  // Proposition 3 : "Cockpit F1" — style volant MFD, shift lights + stress mécanique
  racing_cockpit: {
    label: '🎮 Cockpit F1',
    items: [
      // Ligne 1 — shift lights
      { id: 'shift-lights',  w: 12, h: 1 },
      // Ligne 2-4 — vitesse + tachy + rapport
      { id: 'speedometer',   w:  3, h: 3 },
      { id: 'tachometer',    w:  6, h: 3 },
      { id: 'gear',          w:  3, h: 3 },
      // Ligne 5-7 — chrono + G-mètre + entrées
      { id: 'lap-timer',     w:  5, h: 3 },
      { id: 'gmeter',        w:  3, h: 3 },
      { id: 'inputs',        w:  4, h: 3 },
      // Ligne 8-10 — dérive + sous/sur-virage + aides
      { id: 'drift',         w:  3, h: 3 },
      { id: 'understeer',    w:  5, h: 3 },
      { id: 'aids',          w:  4, h: 3 },
    ],
  },

  // ── Custom presets (items stored in localStorage) ──────────────────
  custom1: { label: 'Perso 1', custom: true, items: [] },
  custom2: { label: 'Perso 2', custom: true, items: [] },
  custom3: { label: 'Perso 3', custom: true, items: [] },
};

export const THEMES = ['overflow92', 'sober', 'neon', 'retro', 'f1'];
export const THEME_LABELS = { overflow92: 'OverFlow92', sober: 'Sober', neon: 'Neon', retro: 'Retro', f1: 'F1' };
// Thème des nouveaux utilisateurs ; ceux qui ont déjà choisi un thème (localStorage) gardent le leur.
export const DEFAULT_THEME = 'overflow92';
