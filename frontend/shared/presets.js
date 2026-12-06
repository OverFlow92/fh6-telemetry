// Presets de disposition : accès à l'API du serveur (partagés entre tous les appareils),
// liste déroulante, reprise des anciens presets « Perso 1/2/3 » du navigateur.
import { normalizeItems, packFlow } from './grid.js';

export const CUSTOM_PREFIX = 'p:';
export const isCustomKey = k => typeof k === 'string' && k.startsWith(CUSTOM_PREFIX);
export const customKey = id => CUSTOM_PREFIX + id;
export const presetIdOf = k => k.slice(CUSTOM_PREFIX.length);

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch (_) { /* corps vide ou non JSON */ }
  if (!res.ok) {
    let msg = res.statusText || `Erreur ${res.status}`;
    if (res.status === 422) msg = 'Preset invalide ou fichier non reconnu.';
    else if (data && typeof data.detail === 'string') msg = data.detail;
    throw new Error(msg);
  }
  return data;
}

export const presetsApi = {
  list: async () => (await api('/api/presets')).presets,
  create: (name, items) => api('/api/presets', { method: 'POST', body: JSON.stringify({ name, items: normalizeItems(items) }) }),
  update: (id, patch) => {
    const body = { ...patch };
    if (body.items) body.items = normalizeItems(body.items);
    return api(`/api/presets/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
  },
  remove: id => api(`/api/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  importFile: obj => api('/api/presets/import', { method: 'POST', body: JSON.stringify(obj) }),
  exportUrl: id => `/api/presets/${encodeURIComponent(id)}/export`,
};

/** Anciennes clés (« custom1 »…) → clé du preset repris ; sans correspondance : disposition « gt ». */
export function upgradeLayoutKey(key) {
  if (!/^custom\d+$/.test(key || '')) return key;
  try {
    const id = (JSON.parse(localStorage.getItem('fh6.legacyPresetMap') || '{}') || {})[key];
    return id ? customKey(id) : 'gt';
  } catch (_) { return 'gt'; }
}

/** Tri par nom, chiffres compris (« Tablette 2 » avant « Tablette 10 »), pour regrouper par appareil. */
export function sortPresets(list) {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' }));
}

/** Remplit un <select> : presets prédéfinis puis « Mes presets ». */
export function fillLayoutSelect(select, builtins, presets, currentKey) {
  select.innerHTML = '';
  const group = (label, entries) => {
    if (!entries.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const [value, text] of entries) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = text;
      o.selected = value === currentKey;
      g.appendChild(o);
    }
    select.appendChild(g);
  };
  group('Prédéfinis', Object.entries(builtins).map(([k, v]) => [k, v.label]));
  group('Mes presets', sortPresets(presets).map(p => [customKey(p.id), p.name]));
}

/** Retrouve la disposition correspondant à une clé (« gt » ou « p:<id> ») ; retombe sur « gt ». */
export function resolveLayout(key, builtins, presets) {
  if (isCustomKey(key)) {
    const p = presets.find(x => x.id === presetIdOf(key));
    if (p) return { key, id: p.id, label: p.name, custom: true, items: p.items.map(i => ({ ...i })) };
  } else if (builtins[key]) {
    return { key, label: builtins[key].label, custom: false, items: builtins[key].items.map(i => ({ ...i })) };
  }
  return { key: 'gt', label: builtins.gt.label, custom: false, items: builtins.gt.items.map(i => ({ ...i })) };
}

/**
 * Reprise des anciens presets « Perso 1/2/3 » (stockés dans le navigateur de CET appareil) :
 * ils deviennent des presets du serveur, une seule fois par appareil. Retourne la correspondance
 * { custom1: '<id>', … } pour retrouver le preset qui était sélectionné.
 */
export async function migrateLegacyPresets() {
  const FLAG = 'fh6.presetsMigrated', MAP = 'fh6.legacyPresetMap';
  let map = {};
  try { map = JSON.parse(localStorage.getItem(MAP) || '{}') || {}; } catch (_) { map = {}; }
  if (localStorage.getItem(FLAG)) return map;
  try {
    for (const n of [1, 2, 3]) {
      const key = `custom${n}`;
      if (map[key]) continue;                // déjà repris lors d'une tentative interrompue
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(`fh6.custom.${key}`) || 'null'); } catch (_) { raw = null; }
      if (!Array.isArray(raw) || raw.length === 0) continue;
      const created = await presetsApi.create(`Perso ${n}`, packFlow(raw));
      map[key] = created.id;
      localStorage.setItem(MAP, JSON.stringify(map));
    }
    localStorage.setItem(MAP, JSON.stringify(map));
    localStorage.setItem(FLAG, '1');   // seulement si tout s'est bien passé : sinon on réessaie au prochain chargement
  } catch (e) {
    console.warn('Reprise des anciens presets reportée :', e);
  }
  return map;
}
