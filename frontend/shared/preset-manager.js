// Fenêtre « Mes presets » : créer, renommer, dupliquer, supprimer, exporter, importer.
// N'utilise aucune boîte de dialogue du navigateur (alert/confirm/prompt) : tout se passe dans la page.
import { presetsApi, customKey, sortPresets } from './presets.js';

const MAX_FILE_BYTES = 200 * 1024;

export class PresetManager {
  /**
   * host : { getPresets(), getBuiltins(), getCurrentKey(), select(key), create(name, items),
   *          duplicate(key), rename(id, name), remove(id), importPreset(obj), startEditing(), refresh() }
   */
  constructor(host) {
    this.host = host;
    this.root = null;
  }

  _build() {
    const backdrop = document.createElement('div');
    backdrop.className = 'picker-backdrop pm-backdrop';
    backdrop.style.display = 'none';
    backdrop.innerHTML = `
      <div class="picker-modal pm-modal" role="dialog" aria-modal="true" aria-labelledby="pm-title">
        <h2 id="pm-title">Mes presets</h2>
        <p class="pm-hint">Les presets sont enregistrés dans l'application : tous vos appareils (PC, tablette, téléphone)
          les voient. Astuce : mettez l'appareil et l'orientation dans le nom, par exemple
          « Tablette 1 vertical », « PC », « Téléphone horizontal ».</p>
        <div id="pm-msg" class="pm-msg" role="status" aria-live="polite"></div>
        <div id="pm-list" class="pm-list"></div>
        <h3 class="pm-sub">Créer à partir d'un preset prédéfini</h3>
        <div id="pm-builtins" class="pm-builtins"></div>
        <div class="picker-footer pm-footer">
          <button class="picker-item pm-primary" id="pm-new" type="button">＋ Nouveau preset vide</button>
          <button class="picker-item" id="pm-import" type="button">⬆ Importer un fichier</button>
          <button class="picker-close" id="pm-close" type="button">Fermer</button>
        </div>
        <input id="pm-file" type="file" accept=".json,application/json" hidden>
      </div>`;
    document.body.appendChild(backdrop);
    this.root = backdrop;
    this.$ = sel => backdrop.querySelector(sel);

    backdrop.addEventListener('click', e => { if (e.target === backdrop) this.close(); });
    this.$('#pm-close').addEventListener('click', () => this.close());
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && this.isOpen) this.close(); });
    this.$('#pm-new').addEventListener('click', () => this._run(async () => {
      const p = await this.host.create('Nouveau preset', []);
      this.host.select(customKey(p.id));
      this.close();
      this.host.startEditing();
    }));
    this.$('#pm-import').addEventListener('click', () => this.$('#pm-file').click());
    this.$('#pm-file').addEventListener('change', e => this._importFile(e.target.files[0], e.target));
  }

  get isOpen() { return !!this.root && this.root.style.display !== 'none'; }

  async open() {
    if (!this.root) this._build();
    this._message('');
    this.root.style.display = 'flex';
    this._render();
    await this.host.refresh();     // récupère les changements faits depuis un autre appareil
    if (this.isOpen) this._render();
  }

  close() { if (this.root) this.root.style.display = 'none'; }

  _message(text, kind = 'ok') {
    const el = this.$('#pm-msg');
    el.textContent = text;
    el.className = `pm-msg ${text ? kind : ''}`;
  }

  async _run(fn) {
    try { await fn(); }
    catch (e) { this._message(e.message || String(e), 'err'); }
    if (this.isOpen) this._render();
  }

  _btn(text, title, onClick, extraClass = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pm-btn ${extraClass}`.trim();
    b.textContent = text;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', onClick);
    return b;
  }

  _render() {
    const list = this.$('#pm-list');
    list.innerHTML = '';
    const presets = sortPresets(this.host.getPresets());
    const current = this.host.getCurrentKey();
    if (!presets.length) {
      const empty = document.createElement('p');
      empty.className = 'pm-empty';
      empty.textContent = 'Aucun preset perso pour l\'instant. Créez-en un, ou copiez un preset prédéfini ci-dessous.';
      list.appendChild(empty);
    }
    for (const p of presets) list.appendChild(this._row(p, current === customKey(p.id)));

    const b = this.$('#pm-builtins');
    b.innerHTML = '';
    for (const [key, layout] of Object.entries(this.host.getBuiltins())) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-item';
      btn.textContent = `⧉ ${layout.label}`;
      btn.title = `Créer une copie modifiable de « ${layout.label} »`;
      btn.addEventListener('click', () => this._run(async () => {
        const p = await this.host.duplicate(key);
        this._message(`Preset créé : « ${p.name} ».`);
      }));
      b.appendChild(btn);
    }
  }

  _row(p, isCurrent) {
    const row = document.createElement('div');
    row.className = 'pm-row' + (isCurrent ? ' current' : '');

    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'pm-name';
    name.textContent = (isCurrent ? '✓ ' : '') + p.name;
    name.title = 'Afficher ce preset';
    name.addEventListener('click', () => { this.host.select(customKey(p.id)); this.close(); });

    const actions = document.createElement('div');
    actions.className = 'pm-actions';
    actions.append(
      this._btn('✎', 'Renommer', () => this._rename(row, name, p)),
      this._btn('⧉', 'Dupliquer', () => this._run(async () => {
        const c = await this.host.duplicate(customKey(p.id));
        this._message(`Preset créé : « ${c.name} ».`);
      })),
      this._btn('⬇', 'Exporter en fichier', () => {
        const a = document.createElement('a');
        a.href = presetsApi.exportUrl(p.id);
        a.download = '';
        document.body.appendChild(a); a.click(); a.remove();
      }),
      this._deleteButton(p),
    );
    row.append(name, actions);
    return row;
  }

  _rename(row, nameBtn, p) {
    const input = document.createElement('input');
    input.className = 'pm-input';
    input.type = 'text';
    input.maxLength = 60;
    input.value = p.name;
    input.setAttribute('aria-label', 'Nouveau nom du preset');
    row.replaceChild(input, nameBtn);
    input.focus();
    input.select();
    let done = false;
    const commit = save => {
      if (done) return;
      done = true;
      const value = input.value.trim();
      if (save && value && value !== p.name) {
        this._run(async () => { await this.host.rename(p.id, value); this._message('Preset renommé.'); });
      } else if (this.isOpen) {
        this._render();
      }
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') commit(true);
      else if (e.key === 'Escape') { e.stopPropagation(); commit(false); }
    });
    input.addEventListener('blur', () => commit(true));
  }

  _deleteButton(p) {
    let armed = null;
    const btn = this._btn('🗑', 'Supprimer', () => {
      if (!armed) {                           // premier clic : demande de confirmation (sans boîte native)
        btn.textContent = 'Confirmer ?';
        btn.classList.add('danger', 'armed');
        armed = setTimeout(() => {
          armed = null;
          btn.textContent = '🗑';
          btn.classList.remove('danger', 'armed');
        }, 4000);
        return;
      }
      clearTimeout(armed);
      this._run(async () => { await this.host.remove(p.id); this._message(`« ${p.name} » supprimé.`); });
    });
    return btn;
  }

  async _importFile(file, input) {
    input.value = '';   // permet de réimporter le même fichier
    if (!file) return;
    await this._run(async () => {
      if (file.size > MAX_FILE_BYTES) throw new Error('Fichier trop gros pour être un preset.');
      let obj;
      try { obj = JSON.parse(await file.text()); }
      catch (_) { throw new Error('Ce fichier n\'est pas un preset valide (JSON illisible).'); }
      const p = await this.host.importPreset(obj);
      this._message(`Preset importé : « ${p.name} ».`);
    });
  }
}
