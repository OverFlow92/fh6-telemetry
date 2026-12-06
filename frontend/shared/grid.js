// Logique de grille du dashboard — fonctions pures (aucun accès au DOM), testées avec Node.
// Grille de 12 colonnes ; un module = { id, x, y, w, h } (x/y = position, w/h = taille, en cases).

export const COLS = 12;
export const MAX_ROWS = 200;
export const MAX_H = 20;

const num = (v, d) => (Number.isFinite(v) ? Math.trunc(v) : d);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Styles CSS de placement : position explicite si x/y existent, sinon « span » (placement dans l'ordre). */
export function placeStyle(item) {
  if (Number.isInteger(item.x) && Number.isInteger(item.y)) {
    return { gridColumn: `${item.x + 1} / span ${item.w}`, gridRow: `${item.y + 1} / span ${item.h}` };
  }
  return { gridColumn: `span ${item.w || 3}`, gridRow: `span ${item.h || 2}` };
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Vrai si `item` chevauche un autre module (celui d'indice `ignoreIndex` est ignoré). */
export function collides(item, items, ignoreIndex = -1) {
  return items.some((o, i) => i !== ignoreIndex && overlaps(item, o));
}

export function fits(item, cols = COLS) {
  return item.x >= 0 && item.y >= 0 && item.w >= 1 && item.h >= 1 && item.x + item.w <= cols;
}

/** Première place libre (de haut en bas, de gauche à droite) pour un module w × h. */
export function findFreeSpot(w, h, items, cols = COLS) {
  const ww = clamp(num(w, 3), 1, cols);
  for (let y = 0; y <= MAX_ROWS; y++) {
    for (let x = 0; x + ww <= cols; x++) {
      if (!collides({ x, y, w: ww, h }, items)) return { x, y };
    }
  }
  return { x: 0, y: 0 };
}

/** Dernière ligne occupée + 1 (0 si vide). */
export function bottomRow(items) {
  return items.reduce((m, i) => Math.max(m, i.y + i.h), 0);
}

/**
 * Convertit une liste « dans l'ordre » ({id, w, h}) en positions explicites, comme le ferait la grille CSS
 * (placement automatique « sparse » : chaque module est posé après le précédent, sur la même ligne si
 * ça rentre, sinon sur la ligne suivante). Sert à reprendre les anciens presets et à copier un preset prédéfini.
 */
export function packFlow(items, cols = COLS) {
  const taken = new Set();
  const isFree = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (taken.has(`${xx},${yy}`)) return false;
    return true;
  };
  const out = [];
  let cx = 0, cy = 0;
  for (const it of items) {
    const w = clamp(num(it.w, 3), 1, cols);
    const h = clamp(num(it.h, 2), 1, MAX_H);
    let x = cx, y = cy;
    for (;;) {
      if (x + w > cols) { x = 0; y++; continue; }
      if (isFree(x, y, w, h)) break;
      x++;
    }
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) taken.add(`${xx},${yy}`);
    out.push({ id: it.id, x, y, w, h });
    cx = x + w; cy = y;
  }
  return out;
}

/** Garde uniquement les champs attendus par le serveur, bornés à la grille. */
export function normalizeItems(items, cols = COLS) {
  const out = [];
  for (const it of items || []) {
    if (!it || typeof it.id !== 'string' || !/^[a-z0-9-]{1,32}$/.test(it.id)) continue;
    const w = clamp(num(it.w, 3), 1, cols);
    const h = clamp(num(it.h, 2), 1, MAX_H);
    out.push({
      id: it.id,
      w, h,
      x: clamp(num(it.x, 0), 0, cols - w),
      y: clamp(num(it.y, 0), 0, MAX_ROWS - 1),
    });
  }
  return out;
}
