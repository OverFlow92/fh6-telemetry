// Tests de la logique de grille : node --test tests/js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, placeStyle, overlaps, collides, fits, findFreeSpot, bottomRow, packFlow, normalizeItems,
} from '../../frontend/shared/grid.js';

test('placeStyle : position explicite ou placement dans l\'ordre', () => {
  assert.deepEqual(placeStyle({ x: 2, y: 1, w: 4, h: 3 }), { gridColumn: '3 / span 4', gridRow: '2 / span 3' });
  assert.deepEqual(placeStyle({ w: 4, h: 3 }), { gridColumn: 'span 4', gridRow: 'span 3' });
});

test('overlaps / collides : chevauchement strict, bords qui se touchent autorisés', () => {
  const a = { x: 0, y: 0, w: 4, h: 4 };
  assert.equal(overlaps(a, { x: 3, y: 3, w: 2, h: 2 }), true);
  assert.equal(overlaps(a, { x: 4, y: 0, w: 2, h: 2 }), false);   // collé à droite
  assert.equal(overlaps(a, { x: 0, y: 4, w: 2, h: 2 }), false);   // collé en dessous
  const items = [a, { x: 6, y: 0, w: 2, h: 2 }];
  assert.equal(collides({ x: 3, y: 1, w: 2, h: 2 }, items), true);
  assert.equal(collides({ x: 3, y: 1, w: 2, h: 2 }, items, 0), false);   // en ignorant le module 0
});

test('fits : reste dans la grille de 12 colonnes', () => {
  assert.equal(fits({ x: 10, y: 0, w: 2, h: 1 }), true);
  assert.equal(fits({ x: 11, y: 0, w: 2, h: 1 }), false);
  assert.equal(fits({ x: -1, y: 0, w: 2, h: 1 }), false);
});

test('findFreeSpot : première place libre, de haut en bas puis de gauche à droite', () => {
  assert.deepEqual(findFreeSpot(4, 2, []), { x: 0, y: 0 });
  const items = [{ x: 0, y: 0, w: 6, h: 2 }];
  assert.deepEqual(findFreeSpot(4, 2, items), { x: 6, y: 0 });
  const full = [{ x: 0, y: 0, w: 12, h: 3 }];
  assert.deepEqual(findFreeSpot(4, 2, full), { x: 0, y: 3 });
  const hole = [{ x: 0, y: 0, w: 4, h: 4 }, { x: 8, y: 0, w: 4, h: 4 }];
  assert.deepEqual(findFreeSpot(4, 4, hole), { x: 4, y: 0 });   // le trou du milieu
});

test('packFlow : reproduit le placement automatique de la grille CSS', () => {
  const flow = [
    { id: 'a', w: 4, h: 4 }, { id: 'b', w: 4, h: 4 }, { id: 'c', w: 2, h: 4 }, { id: 'd', w: 2, h: 4 },
    { id: 'e', w: 4, h: 2 },   // ligne pleine (12) : e passe en dessous
  ];
  const p = packFlow(flow);
  assert.deepEqual(p.map(i => [i.id, i.x, i.y]), [['a', 0, 0], ['b', 4, 0], ['c', 8, 0], ['d', 10, 0], ['e', 0, 4]]);
  // aucun chevauchement, tout dans la grille
  for (let i = 0; i < p.length; i++) { assert.ok(fits(p[i])); assert.equal(collides(p[i], p, i), false); }
  assert.equal(bottomRow(p), 6);
});

test('packFlow : un module qui ne rentre pas va à la ligne suivante, le suivant reprend après lui', () => {
  const p = packFlow([{ id: 'a', w: 8, h: 2 }, { id: 'b', w: 6, h: 2 }, { id: 'c', w: 2, h: 2 }]);
  assert.deepEqual(p.map(i => [i.id, i.x, i.y]), [['a', 0, 0], ['b', 0, 2], ['c', 6, 2]]);
});

test('packFlow : valeurs manquantes ou hors limites bornées', () => {
  const p = packFlow([{ id: 'a' }, { id: 'b', w: 99, h: 99 }]);
  assert.equal(p[0].w, 3); assert.equal(p[0].h, 2);
  assert.equal(p[1].w, COLS); assert.equal(p[1].h, 20);
});

test('normalizeItems : ne garde que ce que le serveur accepte', () => {
  const out = normalizeItems([
    { id: 'gear', x: 11, y: 0, w: 4, h: 2, opts: { z: 1 }, extra: 'x' },   // w ramené, x recalé dans la grille
    { id: 'Bad Id!', x: 0, y: 0, w: 1, h: 1 },                              // identifiant refusé
    null,
    { id: 'inputs', x: 'a', y: -5, w: 0, h: 2.7 },
  ]);
  assert.deepEqual(out, [
    { id: 'gear', w: 4, h: 2, x: 8, y: 0 },
    { id: 'inputs', w: 1, h: 2, x: 0, y: 0 },
  ]);
});
