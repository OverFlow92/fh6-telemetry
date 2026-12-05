/**
 * CarInfo — informations sur la voiture en cours.
 *
 * Nom du modèle :
 *  - Forza ne transmet qu'un numéro (car_ordinal), jamais le nom.
 *  - On charge une table /shared/car-names.json { "<ordinal>": "<modèle>" }.
 *  - Précédence : nom perso (localStorage, édité par l'utilisateur)
 *                 → nom auto (table JSON) → repli "#<ordinal>".
 *  - Le champ reste éditable : une saisie crée un override perso.
 *
 * Affiche aussi : badge classe coloré, PI, transmission, cylindres, ordinal.
 */
import { Widget } from '../shared/widget-base.js';

const CLASS_LABELS = ['D', 'C', 'B', 'A', 'S1', 'S2', 'X'];
const CLASS_COLORS = [
  '#888888',  // D
  '#c0c0c0',  // C
  '#00cc44',  // B
  '#00aaff',  // A
  '#ff8800',  // S1
  '#cc44ff',  // S2
  '#ff3333',  // X
];
const DRIVETRAIN_LABELS = ['FWD', 'RWD', 'AWD'];
const NAME_KEY_PREFIX   = 'fh6.car.name.';
const CAR_NAMES_URL     = '/shared/car-names.json';

function carNameKey(ordinal) {
  return NAME_KEY_PREFIX + ordinal;
}

export class CarInfo extends Widget {
  static id          = 'car-info';
  static title       = 'Voiture';
  static defaultSize = { w: 3, h: 3 };

  render() {
    this._lastOrdinal = null;
    this._autoNames   = {};   // rempli par le fetch ci-dessous

    const body = this.setupShell('col');
    body.style.cssText += `
      padding: 10px 12px;
      justify-content: space-between;
      gap: 8px;
    `;

    // ── Nom éditable (élément vedette) ────────────────────────────────────
    const nameRow = document.createElement('div');
    nameRow.style.cssText = `
      display: flex; align-items: center; justify-content: center; gap: 6px;
      flex: 1; min-height: 0;
    `;

    const nameEl = document.createElement('span');
    nameEl.contentEditable = 'true';
    nameEl.spellcheck = false;
    nameEl.style.cssText = `
      font-family: var(--font-mono, monospace);
      font-size: 1.15rem; font-weight: 700; line-height: 1.1;
      color: var(--accent, #00d4ff);
      outline: none; text-align: center;
      border-bottom: 1px solid transparent;
      transition: border-color .15s;
      max-width: 100%;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      cursor: text;
    `;
    nameEl.textContent = '—';

    const pencil = document.createElement('span');
    pencil.textContent = '✎';
    pencil.style.cssText = `
      color: var(--text-muted, #555); font-size: 0.72rem;
      cursor: pointer; user-select: none; flex-shrink: 0;
    `;
    pencil.title = 'Cliquer pour modifier le nom';
    pencil.addEventListener('click', () => nameEl.focus());

    nameEl.addEventListener('focus', () => {
      nameEl.style.borderBottomColor = 'var(--accent, #00d4ff)';
      const range = document.createRange();
      range.selectNodeContents(nameEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });
    nameEl.addEventListener('blur', () => {
      nameEl.style.borderBottomColor = 'transparent';
      this._commitName(nameEl.textContent.trim());
    });
    nameEl.addEventListener('keydown', e => {
      if (e.key === 'Enter')  { e.preventDefault(); nameEl.blur(); }
      if (e.key === 'Escape') {
        e.preventDefault();
        nameEl.textContent = this._resolveName(this._lastOrdinal).name;
        nameEl.blur();
      }
    });

    nameRow.appendChild(nameEl);
    nameRow.appendChild(pencil);

    // ── Ligne : classe + PI ───────────────────────────────────────────────
    const classRow = document.createElement('div');
    classRow.style.cssText = `
      display: flex; align-items: center; justify-content: center; gap: 12px;
    `;

    const classBadge = document.createElement('span');
    classBadge.style.cssText = `
      font-family: var(--font-mono, monospace);
      font-size: 1rem; font-weight: 900;
      padding: 3px 12px; border-radius: 5px;
      background: rgba(255,255,255,.06);
      letter-spacing: 1px;
    `;
    classBadge.textContent = '—';

    const piEl = document.createElement('span');
    piEl.style.cssText = `
      font-family: var(--font-mono, monospace);
      font-size: 1.05rem; font-weight: 700;
      color: var(--text, #e8e8f0);
    `;
    piEl.innerHTML = '— <span style="font-size:.6em; color:var(--text-dim,#8080a0); letter-spacing:1px;">PI</span>';

    classRow.appendChild(classBadge);
    classRow.appendChild(piEl);

    // ── Ligne : transmission + cylindres ─────────────────────────────────
    const techRow = document.createElement('div');
    techRow.style.cssText = `
      display: flex; align-items: center; justify-content: center; gap: 8px;
    `;

    const pill = `
      font-family: var(--font-mono, monospace);
      font-size: 0.78rem; font-weight: 700;
      color: var(--text-dim, #8080a0);
      background: var(--bg-elev-2, #1c1c2e);
      padding: 3px 9px; border-radius: 4px;
      letter-spacing: 1px;
    `;
    const dtEl  = document.createElement('span');  dtEl.style.cssText  = pill;  dtEl.textContent  = '—';
    const cylEl = document.createElement('span');  cylEl.style.cssText = pill;  cylEl.textContent = '—';

    techRow.appendChild(dtEl);
    techRow.appendChild(cylEl);

    // ── Footer : ID ordinal + source du nom ──────────────────────────────
    const footer = document.createElement('div');
    footer.style.cssText = `
      display: flex; align-items: center; justify-content: space-between;
      font-family: var(--font-mono, monospace);
      font-size: 0.6rem; color: var(--text-muted, #555);
      letter-spacing: 1px;
    `;
    const idEl  = document.createElement('span');  idEl.textContent  = 'ID —';
    const srcEl = document.createElement('span');  srcEl.textContent = '';
    footer.appendChild(idEl);
    footer.appendChild(srcEl);

    body.appendChild(nameRow);
    body.appendChild(classRow);
    body.appendChild(techRow);
    body.appendChild(footer);

    // Refs
    this._nameEl     = nameEl;
    this._classBadge = classBadge;
    this._piEl       = piEl;
    this._dtEl       = dtEl;
    this._cylEl      = cylEl;
    this._idEl       = idEl;
    this._srcEl      = srcEl;

    // Charger la table ordinal→modèle (non bloquant)
    fetch(CAR_NAMES_URL)
      .then(r => (r.ok ? r.json() : {}))
      .then(map => {
        this._autoNames = map && typeof map === 'object' ? map : {};
        // Si une voiture est déjà affichée, rafraîchir le nom maintenant que
        // la table est disponible (sauf si l'utilisateur est en train d'éditer).
        if (this._lastOrdinal != null && document.activeElement !== this._nameEl) {
          this._applyName(this._lastOrdinal);
        }
      })
      .catch(() => { this._autoNames = {}; });
  }

  /** Résout le nom à afficher + sa source pour un ordinal donné. */
  _resolveName(ordinal) {
    if (ordinal == null) return { name: '—', source: '' };
    const custom = localStorage.getItem(carNameKey(ordinal));
    if (custom) return { name: custom, source: 'perso' };
    const auto = this._autoNames[String(ordinal)];
    if (auto) return { name: auto, source: 'auto' };
    return { name: `#${ordinal}`, source: '' };
  }

  _applyName(ordinal) {
    const { name, source } = this._resolveName(ordinal);
    this._nameEl.textContent = name;
    this._srcEl.textContent  = source ? `nom : ${source}` : '';
  }

  /** Sauvegarde (ou retire) l'override perso au blur du champ éditable. */
  _commitName(text) {
    const ordinal = this._lastOrdinal;
    if (ordinal == null) return;
    const auto = this._autoNames[String(ordinal)] || '';
    // Texte vide, repli, ou identique au nom auto → pas d'override perso.
    if (!text || text === `#${ordinal}` || text === auto) {
      localStorage.removeItem(carNameKey(ordinal));
    } else {
      localStorage.setItem(carNameKey(ordinal), text);
    }
    this._applyName(ordinal);
  }

  update(data) {
    const ordinal = data.car_ordinal;
    if (ordinal == null || ordinal === 0) return;

    // Infos statiques : mises à jour uniquement quand la voiture change.
    if (ordinal !== this._lastOrdinal) {
      this._lastOrdinal = ordinal;

      this._applyName(ordinal);

      const cls   = data.car_class ?? -1;
      const label = CLASS_LABELS[cls] ?? '?';
      const color = CLASS_COLORS[cls] ?? '#888';
      this._classBadge.textContent      = label;
      this._classBadge.style.color      = color;
      this._classBadge.style.borderLeft = `3px solid ${color}`;

      this._piEl.innerHTML =
        `${data.car_pi ?? '—'} <span style="font-size:.6em; color:var(--text-dim,#8080a0); letter-spacing:1px;">PI</span>`;

      const dt = data.drivetrain ?? -1;
      this._dtEl.textContent = DRIVETRAIN_LABELS[dt] ?? '—';

      const cyl = data.cylinders;
      this._cylEl.textContent = cyl > 0 ? `${cyl} cyl.` : '—';

      this._idEl.textContent = `ID ${ordinal}`;
    }
  }

  dispose() { super.dispose(); }
}
