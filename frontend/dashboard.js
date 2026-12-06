import { TelemetryClient } from './shared/ws-client.js';
import { LAYOUTS, THEMES, THEME_LABELS, DEFAULT_THEME } from './layouts.js';
import { COLS, MAX_ROWS, MAX_H, clamp, placeStyle, collides, findFreeSpot, bottomRow, packFlow } from './shared/grid.js';
import {
  presetsApi, customKey, fillLayoutSelect, resolveLayout, migrateLegacyPresets, upgradeLayoutKey,
} from './shared/presets.js';
import { PresetManager } from './shared/preset-manager.js';

import { Speedometer }   from './widgets/speedometer.js';
import { Tachometer }    from './widgets/tachometer.js';
import { GearIndicator } from './widgets/gear.js';
import { InputBars }     from './widgets/inputs.js';
import { LapTimer }      from './widgets/lap-timer.js';
import { GMeter }        from './widgets/gmeter.js';
import { TireTemps }     from './widgets/tire-temps.js';
import { Suspension }    from './widgets/suspension.js';
import { Engine }        from './widgets/engine.js';
import { MiniMap }       from './widgets/minimap.js';
import { Traces }        from './widgets/traces.js';
import { AidIndicators } from './widgets/aids.js';
import { DamageTracker } from './widgets/damage.js';
import { MechStress }    from './widgets/mech-stress.js';
import { ShiftLights }   from './widgets/shift-lights.js';
import { SpeedDigital }  from './widgets/speed-digital.js';
import { DriftAngle }   from './widgets/drift.js';
import { Understeer }   from './widgets/understeer.js';
import { SectorTimes }  from './widgets/sectors.js';
import { AlertsWidget } from './widgets/alerts.js';
import { CarInfo }      from './widgets/car-info.js';
import { alertEngine }  from './shared/alert-engine.js';

const WIDGET_REGISTRY = {
  [Speedometer.id]:    Speedometer,
  [Tachometer.id]:     Tachometer,
  [GearIndicator.id]:  GearIndicator,
  [InputBars.id]:      InputBars,
  [LapTimer.id]:       LapTimer,
  [GMeter.id]:         GMeter,
  [TireTemps.id]:      TireTemps,
  [Suspension.id]:     Suspension,
  [Engine.id]:         Engine,
  [MiniMap.id]:        MiniMap,
  [Traces.id]:         Traces,
  [AidIndicators.id]:  AidIndicators,
  [DamageTracker.id]:  DamageTracker,
  [MechStress.id]:     MechStress,
  [ShiftLights.id]:    ShiftLights,
  [SpeedDigital.id]:   SpeedDigital,
  [DriftAngle.id]:     DriftAngle,
  [Understeer.id]:     Understeer,
  [SectorTimes.id]:    SectorTimes,
  [AlertsWidget.id]:   AlertsWidget,
  [CarInfo.id]:        CarInfo,
};

// All available widgets for the picker (id, display label, default size)
const ALL_WIDGET_DEFS = [
  { id: 'speedometer', label: 'Vitesse',           w: 4, h: 4 },
  { id: 'tachometer',  label: 'Tachymètre',        w: 4, h: 4 },
  { id: 'gear',        label: 'Rapport',            w: 2, h: 4 },
  { id: 'inputs',      label: 'Entrées',            w: 3, h: 3 },
  { id: 'lap-timer',   label: 'Chrono',             w: 4, h: 2 },
  { id: 'gmeter',      label: 'G-Mètre',            w: 2, h: 3 },
  { id: 'tire-temps',  label: 'Temp. Pneus',        w: 3, h: 3 },
  { id: 'suspension',  label: 'Suspension',         w: 3, h: 3 },
  { id: 'engine',      label: 'Moteur',             w: 3, h: 3 },
  { id: 'minimap',     label: 'Mini-carte',         w: 4, h: 4 },
  { id: 'traces',      label: 'Traces',             w: 8, h: 3 },
  { id: 'aids',         label: 'Aides actives',     w: 3, h: 2 },
  { id: 'damage',       label: 'Dégradation',       w: 3, h: 2 },
  { id: 'mech-stress',  label: 'Stress Mécanique',  w: 4, h: 3 },
  { id: 'shift-lights',  label: 'Shift Lights',      w: 12, h: 1 },
  { id: 'speed-digital', label: 'Vitesse (num.)',    w: 2,  h: 2 },
  { id: 'drift',         label: 'Dérive',            w: 3,  h: 3 },
  { id: 'understeer',    label: 'Sous / Sur-virage', w: 4,  h: 3 },
  { id: 'sectors',       label: 'Secteurs',          w: 3,  h: 3 },
  { id: 'alerts',        label: 'Alertes',           w: 4,  h: 3 },
  { id: 'car-info',      label: 'Voiture',           w: 3,  h: 3 },
];

const STORAGE_KEY = 'fh6.dashboard';
const SAVE_DELAY_MS = 500;

class Dashboard {
  constructor() {
    this.grid         = document.getElementById('grid');
    this.widgets      = [];
    this.currentItems = [];   // [{id, x, y, w, h}, …] mirroring the live grid (x/y absents pour les presets prédéfinis)
    this.current      = null; // disposition affichée : { key, id?, label, custom, items }
    this.presets      = [];   // presets perso, venus du serveur (partagés entre appareils)
    this.presetsError = false;
    this.editMode     = false;
    this._dirty       = false;
    this._saveTimer   = null;

    this.state = this._loadState();
    this._applyTheme(this.state.theme);
    this._populateThemeSelector();
    this._bindTopbar();

    // ── Fullscreen ────────────────────────────────────────────────
    this._initFullscreen();

    // ── Screen Wake Lock (prevents display sleep) ─────────────────
    this._wakeLock = null;
    this._initWakeLock();

    // ── WebSocket ──────────────────────────────────────────────────
    this.ws = new TelemetryClient(`ws://${location.host}/ws`);
    this.ws.onPacket(d => this.onPacket(d));
    this.ws.onStatus(s => this.onStatus(s));

    this.ready = this._init();
  }

  async _init() {
    try {
      this.presets = await presetsApi.list();
      const legacy = await migrateLegacyPresets();          // anciens « Perso 1/2/3 » du navigateur
      if (Object.keys(legacy).length) this.presets = await presetsApi.list();
    } catch (e) {
      console.warn('Presets indisponibles :', e);
      this.presets = [];
      this.presetsError = true;
    }
    const upgraded = upgradeLayoutKey(this.state.layout);
    if (upgraded !== this.state.layout) { this.state.layout = upgraded; this._saveState(); }
    this._populateLayoutSelector();
    this.applyLayout(this.state.layout);
    this.manager = new PresetManager(this._managerHost());
    // Un autre appareil a pu modifier les presets : on resynchronise au retour sur l'onglet.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this._syncPresets();
    });
  }

  _bindTopbar() {
    document.getElementById('layout-select').addEventListener('change', e => {
      this.state.layout = e.target.value;
      this._saveState();
      this.applyLayout(this.state.layout);
    });
    document.getElementById('theme-select').addEventListener('change', e => {
      this.state.theme = e.target.value;
      this._saveState();
      this._applyTheme(this.state.theme);
    });
    document.getElementById('btn-edit').addEventListener('click', () => this._onEditClick());
    document.getElementById('btn-add-widget').addEventListener('click', () => this._openPicker());
    document.getElementById('btn-presets').addEventListener('click', () => this.manager && this.manager.open());

    document.getElementById('picker-close').addEventListener('click', () => this._closePicker());
    document.getElementById('picker-backdrop').addEventListener('click', e => {
      if (e.target === document.getElementById('picker-backdrop')) this._closePicker();
    });
  }

  // ── Fullscreen ────────────────────────────────────────────────────
  _initFullscreen() {
    const btn = document.getElementById('btn-fullscreen');
    btn.addEventListener('click', () => this._toggleFullscreen());
    document.addEventListener('fullscreenchange', () => this._onFullscreenChange());
    document.addEventListener('webkitfullscreenchange', () => this._onFullscreenChange());
  }

  _toggleFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {});
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch(() => {});
    }
  }

  _onFullscreenChange() {
    const btn = document.getElementById('btn-fullscreen');
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    btn.textContent = isFs ? '⊠' : '⛶';
    btn.title = isFs ? 'Quitter le plein écran' : 'Plein écran';
  }

  // ── Screen Wake Lock ──────────────────────────────────────────────
  _initWakeLock() {
    if (!('wakeLock' in navigator)) return;
    this._requestWakeLock();
    // Wake lock is auto-released when the tab goes to background.
    // Re-request it when the user comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this._requestWakeLock();
    });
  }

  async _requestWakeLock() {
    try {
      this._wakeLock = await navigator.wakeLock.request('screen');
    } catch (_) {
      // Silently ignore — wake lock is a best-effort feature
    }
  }

  // ── State (réglages propres à cet appareil : thème, preset affiché) ─
  _loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { layout: 'gt', theme: DEFAULT_THEME, ...JSON.parse(raw) };
    } catch (_) {}
    return { layout: 'gt', theme: DEFAULT_THEME };
  }
  _saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); }

  // ── Presets partagés (serveur) ────────────────────────────────────
  _managerHost() {
    return {
      getPresets:    () => this.presets,
      getBuiltins:   () => LAYOUTS,
      getCurrentKey: () => this.current.key,
      select:        key => { this.state.layout = key; this._saveState(); this.applyLayout(key); },
      create:        (name, items) => this._createPreset(name, items),
      duplicate:     key => this._duplicate(key),
      rename:        (id, name) => this._renamePreset(id, name),
      remove:        id => this._removePreset(id),
      importPreset:  obj => this._importPreset(obj),
      startEditing:  () => { if (this.current.custom) this._setEditMode(true); },
      refresh:       () => this._syncPresets(true),
    };
  }

  _requirePresets() {
    if (this.presetsError) throw new Error('Les presets perso sont indisponibles (serveur injoignable).');
  }

  async _createPreset(name, items) {
    this._requirePresets();
    const p = await presetsApi.create(name, items);
    this.presets.push(p);
    this._populateLayoutSelector();
    return p;
  }

  async _duplicate(key) {
    const src = resolveLayout(key, LAYOUTS, this.presets);
    const items = src.custom ? src.items : packFlow(src.items);   // un preset prédéfini est converti en positions
    const base = src.label.replace(/ \(copie\)$/, '');            // évite « … (copie) (copie) »
    const p = await this._createPreset(`${base} (copie)`, items);
    this.state.layout = customKey(p.id);
    this._saveState();
    this.applyLayout(this.state.layout);
    return p;
  }

  async _renamePreset(id, name) {
    this._requirePresets();
    const p = await presetsApi.update(id, { name });
    this._replacePreset(p);
    if (this.current.id === id) this.current.label = p.name;
    this._populateLayoutSelector();
    return p;
  }

  async _removePreset(id) {
    this._requirePresets();
    await presetsApi.remove(id);
    this.presets = this.presets.filter(p => p.id !== id);
    if (this.current.id === id) {
      this._dirty = false;
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
      this.state.layout = 'gt';
      this._saveState();
      this.applyLayout('gt');
    } else {
      this._populateLayoutSelector();
    }
  }

  async _importPreset(obj) {
    this._requirePresets();
    const p = await presetsApi.importFile(obj);
    this.presets.push(p);
    this.state.layout = customKey(p.id);
    this._saveState();
    this.applyLayout(this.state.layout);
    return p;
  }

  _replacePreset(p) {
    const i = this.presets.findIndex(x => x.id === p.id);
    if (i >= 0) this.presets[i] = p; else this.presets.push(p);
  }

  /** Recharge les presets (changements faits depuis un autre appareil). */
  async _syncPresets(force = false) {
    if (this.presetsError || this._saveTimer || this._dirty) return;
    if (this.editMode && !force) return;
    let list;
    try { list = await presetsApi.list(); } catch (_) { return; }
    if (JSON.stringify(list) === JSON.stringify(this.presets)) return;
    const previous = this.presets.find(p => p.id === this.current?.id);
    this.presets = list;
    this._populateLayoutSelector();
    if (!this.current?.custom) return;
    const now = list.find(p => p.id === this.current.id);
    if (!now) { this.state.layout = 'gt'; this._saveState(); this.applyLayout('gt'); return; }
    if (!this.editMode && (!previous || JSON.stringify(previous.items) !== JSON.stringify(now.items))) {
      this.applyLayout(this.current.key);
    }
  }

  // ── Selectors & Theme ──────────────────────────────────────────────
  _populateLayoutSelector() {
    const select = document.getElementById('layout-select');
    fillLayoutSelect(select, LAYOUTS, this.presets, this.current ? this.current.key : this.state.layout);
  }

  _populateThemeSelector() {
    const themeSel = document.getElementById('theme-select');
    for (const t of THEMES) {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = THEME_LABELS[t] ?? t;
      if (t === this.state.theme) opt.selected = true;
      themeSel.appendChild(opt);
    }
  }

  _applyTheme(name) {
    const old = document.getElementById('theme-stylesheet');
    if (old) old.remove();
    const link = document.createElement('link');
    link.id = 'theme-stylesheet';
    link.rel = 'stylesheet';
    link.href = `/themes/${name}.css`;
    document.head.appendChild(link);
    document.body.dataset.theme = name;
  }

  // ── Layout ────────────────────────────────────────────────────────
  applyLayout(key) {
    this._setEditMode(false);
    this._disposeWidgets();

    const layout = resolveLayout(key, LAYOUTS, this.presets);
    if (layout.key !== key) { this.state.layout = layout.key; this._saveState(); }
    this.current      = layout;
    this.currentItems = layout.items;
    this.grid.classList.toggle('free', layout.custom);
    this._populateLayoutSelector();

    document.getElementById('btn-edit').style.display       = '';
    document.getElementById('btn-add-widget').style.display = 'none';  // shown only in edit mode
    this._setSaveState('');
    this._buildGrid();
  }

  _disposeWidgets() {
    for (const w of this.widgets) w.dispose();
    this.widgets = [];
    this.grid.innerHTML = '';
  }

  _buildGrid() {
    const isCustom = !!this.current?.custom;

    this.currentItems.forEach((item, i) => {
      const W = WIDGET_REGISTRY[item.id];
      if (!W) { console.warn('Unknown widget:', item.id); return; }

      const el = document.createElement('div');
      Object.assign(el.style, placeStyle(item));
      this.grid.appendChild(el);
      this.widgets.push(new W(el, item.opts || {}));

      // Edit handles only for custom presets
      if (isCustom) this._addEditHandles(el, i);
    });
    this._renderGuides();
  }

  /** Quadrillage visible en mode édition + lignes vides en bas pour pouvoir déposer plus bas. */
  _renderGuides() {
    this.grid.querySelectorAll('.cell-guide').forEach(n => n.remove());
    if (!this.editMode || !this.current?.custom) { this.grid.style.gridTemplateRows = ''; return; }
    const rows = Math.max(8, bottomRow(this.currentItems) + 4);
    this.grid.style.gridTemplateRows = `repeat(${rows}, var(--row-h, 90px))`;
    const frag = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell-guide';
        cell.style.gridColumn = String(c + 1);
        cell.style.gridRow = String(r + 1);
        frag.appendChild(cell);
      }
    }
    this.grid.prepend(frag);
  }

  _gridMetrics() {
    const gs = getComputedStyle(this.grid);
    const gap   = parseFloat(gs.columnGap) || 12;
    const padL  = parseFloat(gs.paddingLeft)  || 12;
    const padR  = parseFloat(gs.paddingRight) || 12;
    const rowH  = parseFloat(gs.gridAutoRows) || 90;
    const innerW = this.grid.clientWidth - padL - padR;
    const colW   = (innerW - (COLS - 1) * gap) / COLS;
    return { gap, colUnit: colW + gap, rowUnit: rowH + gap };
  }

  // ── Edit handles ──────────────────────────────────────────────────
  _addEditHandles(el, index) {
    const drag = document.createElement('span');
    drag.className = 'drag-handle';
    drag.textContent = '⠿';
    drag.title = 'Déplacer';

    const rm = document.createElement('button');
    rm.className = 'remove-btn';
    rm.type = 'button';
    rm.textContent = '✕';
    rm.title = 'Supprimer';
    rm.addEventListener('click', () => this._removeWidget(index));

    const resize = document.createElement('div');
    resize.className = 'resize-handle';
    resize.textContent = '◢';
    resize.title = 'Redimensionner';

    el.dataset.wi = index;
    el.appendChild(drag);
    el.appendChild(rm);
    el.appendChild(resize);

    drag.addEventListener('pointerdown',   e => this._startMove(e, el, index, drag));
    resize.addEventListener('pointerdown', e => this._startResize(e, el, index, resize));
  }

  /** Déplacement libre : le module suit le pointeur, une case fantôme montre où il se posera. */
  _startMove(e, el, index, handle) {
    if (!this.editMode) return;
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);

    const m     = this._gridMetrics();
    const item  = this.currentItems[index];
    const start = { x: item.x, y: item.y };
    const sx = e.clientX, sy = e.clientY, sScroll = window.scrollY;
    let last   = { clientX: sx, clientY: sy };
    let target = { ...start };
    let valid  = true;

    const ghost = document.createElement('div');
    ghost.className = 'drop-ghost';
    this.grid.appendChild(ghost);
    el.classList.add('dragging');

    const update = () => {
      const dx = last.clientX - sx;
      const dy = (last.clientY - sy) + (window.scrollY - sScroll);
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      target = {
        x: clamp(Math.round(start.x + dx / m.colUnit), 0, COLS - item.w),
        y: clamp(Math.round(start.y + dy / m.rowUnit), 0, MAX_ROWS - item.h),
      };
      valid = !collides({ ...item, ...target }, this.currentItems, index);
      Object.assign(ghost.style, placeStyle({ ...item, ...target }));
      ghost.classList.toggle('bad', !valid);
    };
    const onMove = me => { last = me; update(); };
    // Défilement automatique près des bords de l'écran (dashboard plus grand que l'écran)
    const scroller = setInterval(() => {
      if (last.clientY > window.innerHeight - 60)      window.scrollBy(0, 16);
      else if (last.clientY < 90 && window.scrollY > 0) window.scrollBy(0, -16);
      else return;
      update();
    }, 30);

    const finish = commit => {
      handle.removeEventListener('pointermove',   onMove);
      handle.removeEventListener('pointerup',     onUp);
      handle.removeEventListener('pointercancel', onCancel);
      clearInterval(scroller);
      el.style.transform = '';
      el.classList.remove('dragging');
      ghost.remove();
      if (commit && valid && (target.x !== start.x || target.y !== start.y)) {
        this.currentItems[index] = { ...item, ...target };
        Object.assign(el.style, placeStyle(this.currentItems[index]));
        this._saveCustomItems();
        this._renderGuides();
      }
    };
    const onUp     = () => finish(true);
    const onCancel = () => finish(false);
    handle.addEventListener('pointermove',   onMove);
    handle.addEventListener('pointerup',     onUp);
    handle.addEventListener('pointercancel', onCancel);
    update();
  }

  /** Redimensionnement aimanté sur la grille ; une taille qui chevaucherait un autre module est refusée. */
  _startResize(e, el, index, handle) {
    if (!this.editMode) return;
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);

    const m    = this._gridMetrics();
    const item = this.currentItems[index];
    const sx = e.clientX, sy = e.clientY;
    let size = { w: item.w, h: item.h };

    const onMove = me => {
      const nW = clamp(Math.round(item.w + (me.clientX - sx) / m.colUnit), 1, COLS - item.x);
      const nH = clamp(Math.round(item.h + (me.clientY - sy) / m.rowUnit), 1, MAX_H);
      if (nW === size.w && nH === size.h) return;
      const candidate = { ...this.currentItems[index], w: nW, h: nH };
      if (collides(candidate, this.currentItems, index)) return;   // on garde la dernière taille valide
      size = { w: nW, h: nH };
      this.currentItems[index] = candidate;
      Object.assign(el.style, placeStyle(candidate));
      // ResizeObserver inside canvas widgets fires automatically
    };
    const finish = commit => {
      handle.removeEventListener('pointermove',   onMove);
      handle.removeEventListener('pointerup',     onUp);
      handle.removeEventListener('pointercancel', onCancel);
      if (commit && (size.w !== item.w || size.h !== item.h)) {
        this._saveCustomItems();
        this._renderGuides();
      }
    };
    const onUp     = () => finish(true);
    const onCancel = () => finish(true);
    handle.addEventListener('pointermove',   onMove);
    handle.addEventListener('pointerup',     onUp);
    handle.addEventListener('pointercancel', onCancel);
  }

  // ── Edit mode ─────────────────────────────────────────────────────
  async _onEditClick() {
    if (this.editMode) { this._setEditMode(false); return; }
    if (this.current.custom) { this._setEditMode(true); return; }
    // Preset prédéfini : on édite une copie (les prédéfinis restent intacts).
    try {
      this._requirePresets();
      const p = await this._createPreset(`${this.current.label} (perso)`, packFlow(this.current.items));
      this.state.layout = customKey(p.id);
      this._saveState();
      this.applyLayout(this.state.layout);
      this._setEditMode(true);
      this._setSaveState('Copie créée : modifiable', 'ok');
    } catch (err) {
      this._setSaveState(err.message || 'Impossible de créer la copie', 'err');
    }
  }

  _toggleEditMode() { this._onEditClick(); }

  _setEditMode(on) {
    if (on && !this.current?.custom) return;
    this.editMode = on;
    const btn    = document.getElementById('btn-edit');
    const addBtn = document.getElementById('btn-add-widget');
    if (on) {
      document.body.dataset.edit = 'true';
      btn.textContent    = '✓ Terminer';
      addBtn.style.display = '';
    } else {
      delete document.body.dataset.edit;
      btn.textContent    = '✏ Éditer';
      addBtn.style.display = 'none';
      this._flushSave();
    }
    this._renderGuides();
  }

  _removeWidget(index) {
    this.currentItems.splice(index, 1);
    this._saveCustomItems();
    this._disposeWidgets();
    this._buildGrid();
    // body.dataset.edit is still set → handles remain visible
  }

  // ── Enregistrement automatique (serveur) ──────────────────────────
  _setSaveState(text, kind = '') {
    const el = document.getElementById('save-state');
    if (!el) return;
    el.textContent = text;
    el.className = `save-state ${kind}`.trim();
  }

  _saveCustomItems() {
    if (!this.current?.custom) return;
    const p = this.presets.find(x => x.id === this.current.id);
    if (p) p.items = this.currentItems.map(i => ({ ...i }));
    this._dirty = true;
    this._setSaveState('Enregistrement…');
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._flushSave(), SAVE_DELAY_MS);
  }

  async _flushSave() {
    clearTimeout(this._saveTimer);
    this._saveTimer = null;
    if (!this._dirty || !this.current?.custom) return;
    const id    = this.current.id;
    const items = this.currentItems.map(i => ({ ...i }));
    this._dirty = false;
    try {
      const saved = await presetsApi.update(id, { items });
      const p = this.presets.find(x => x.id === id);
      if (p) p.updated = saved.updated;
      if (!this._dirty) this._setSaveState('Enregistré ✓', 'ok');
    } catch (err) {
      this._dirty = true;       // réessayé à la prochaine modification
      this._setSaveState(`Échec de l'enregistrement : ${err.message}`, 'err');
    }
  }

  // ── Widget picker ─────────────────────────────────────────────────
  _openPicker() {
    const usedIds = new Set(this.currentItems.map(i => i.id));
    const list = document.getElementById('picker-list');
    list.innerHTML = '';

    for (const def of ALL_WIDGET_DEFS) {
      const btn = document.createElement('button');
      btn.className = 'picker-item';
      btn.type = 'button';
      btn.textContent = def.label;
      if (usedIds.has(def.id)) {
        btn.disabled = true;
        btn.textContent += ' ✓';
      } else {
        btn.addEventListener('click', () => {
          const spot = findFreeSpot(def.w, def.h, this.currentItems);
          this.currentItems.push({ id: def.id, x: spot.x, y: spot.y, w: Math.min(def.w, COLS), h: def.h });
          this._saveCustomItems();
          this._disposeWidgets();
          this._buildGrid();
          this._closePicker();
          const added = this.grid.querySelectorAll('[data-wi]');
          if (added.length) added[added.length - 1].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          // keep edit mode active
        });
      }
      list.appendChild(btn);
    }

    document.getElementById('picker-backdrop').style.display = 'flex';
  }

  _closePicker() {
    document.getElementById('picker-backdrop').style.display = 'none';
  }

  // ── Packets ───────────────────────────────────────────────────────
  onPacket(data) {
    for (const w of this.widgets) {
      try { w.update(data); }
      catch (e) { console.error(`widget ${w.constructor.id} update failed:`, e); }
    }
    alertEngine.process(data);
    document.getElementById('no-data').classList.add('hidden');
  }

  onStatus({ connected, pps, demo }) {
    const dot   = document.getElementById('status-dot');
    const text  = document.getElementById('status-text');
    const ppsEl = document.getElementById('status-pps');
    if (connected) {
      dot.className    = demo ? 'dot demo' : 'dot live';
      text.textContent = demo ? 'DÉMO' : 'En direct';
      ppsEl.textContent = `${pps} pkt/s`;
    } else {
      dot.className    = 'dot dead';
      text.textContent = 'En attente';
      ppsEl.textContent = '';
    }
  }
}

new Dashboard();
