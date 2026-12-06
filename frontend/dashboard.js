import { TelemetryClient } from './shared/ws-client.js';
import { LAYOUTS, THEMES, THEME_LABELS, DEFAULT_THEME } from './layouts.js';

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

class Dashboard {
  constructor() {
    this.grid         = document.getElementById('grid');
    this.widgets      = [];
    this.currentItems = [];   // [{id, w, h}, …] mirroring the live grid
    this.editMode     = false;

    this.state = this._loadState();
    this._populateSelectors();
    this._applyTheme(this.state.theme);
    this.applyLayout(this.state.layout);

    // ── Topbar events ──────────────────────────────────────────────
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
    document.getElementById('btn-edit').addEventListener('click',
      () => this._toggleEditMode());
    document.getElementById('btn-add-widget').addEventListener('click',
      () => this._openPicker());

    // ── Picker modal events ────────────────────────────────────────
    document.getElementById('picker-close').addEventListener('click',
      () => this._closePicker());
    document.getElementById('picker-backdrop').addEventListener('click', e => {
      if (e.target === document.getElementById('picker-backdrop')) this._closePicker();
    });

    // ── Fullscreen ────────────────────────────────────────────────
    this._initFullscreen();

    // ── Screen Wake Lock (prevents display sleep) ─────────────────
    this._wakeLock = null;
    this._initWakeLock();

    // ── WebSocket ──────────────────────────────────────────────────
    this.ws = new TelemetryClient(`ws://${location.host}/ws`);
    this.ws.onPacket(d => this.onPacket(d));
    this.ws.onStatus(s => this.onStatus(s));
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

  // ── State ──────────────────────────────────────────────────────────
  _loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { layout: 'gt', theme: DEFAULT_THEME, ...JSON.parse(raw) };
    } catch (_) {}
    return { layout: 'gt', theme: DEFAULT_THEME };
  }
  _saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); }

  _customKey(name) { return `fh6.custom.${name}`; }
  _getCustomItems(name) {
    try {
      return JSON.parse(localStorage.getItem(this._customKey(name)) || 'null') || [];
    } catch { return []; }
  }
  _saveCustomItems() {
    if (LAYOUTS[this.state.layout]?.custom) {
      localStorage.setItem(this._customKey(this.state.layout),
                           JSON.stringify(this.currentItems));
    }
  }

  // ── Selectors & Theme ──────────────────────────────────────────────
  _populateSelectors() {
    const layoutSel = document.getElementById('layout-select');
    for (const [key, cfg] of Object.entries(LAYOUTS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = cfg.label;
      if (key === this.state.layout) opt.selected = true;
      layoutSel.appendChild(opt);
    }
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
  applyLayout(name) {
    this._setEditMode(false);
    this._disposeWidgets();

    const layout = LAYOUTS[name] || LAYOUTS.gt;
    this.currentItems = layout.custom
      ? this._getCustomItems(name)
      : layout.items.map(i => ({ ...i }));

    const isCustom = !!layout.custom;
    document.getElementById('btn-edit').style.display       = isCustom ? '' : 'none';
    document.getElementById('btn-add-widget').style.display = 'none';  // shown only in edit mode

    this._buildGrid();
  }

  _disposeWidgets() {
    for (const w of this.widgets) w.dispose();
    this.widgets = [];
    this.grid.innerHTML = '';
  }

  _buildGrid() {
    const isCustom = !!LAYOUTS[this.state.layout]?.custom;

    this.currentItems.forEach((item, i) => {
      const W = WIDGET_REGISTRY[item.id];
      if (!W) { console.warn('Unknown widget:', item.id); return; }

      const el = document.createElement('div');
      el.style.gridColumn = `span ${item.w || 3}`;
      el.style.gridRow    = `span ${item.h || 2}`;
      this.grid.appendChild(el);
      this.widgets.push(new W(el, item.opts || {}));

      // Edit handles only for custom presets
      if (isCustom) this._addEditHandles(el, i);
    });
  }

  // ── Edit handles ──────────────────────────────────────────────────
  _addEditHandles(el, index) {
    // Drag handle
    const drag = document.createElement('span');
    drag.className = 'drag-handle';
    drag.textContent = '⠿';
    drag.title = 'Déplacer';

    // Remove button
    const rm = document.createElement('button');
    rm.className = 'remove-btn';
    rm.type = 'button';
    rm.textContent = '✕';
    rm.title = 'Supprimer';
    rm.addEventListener('click', () => this._removeWidget(index));

    // Resize handle
    const resize = document.createElement('div');
    resize.className = 'resize-handle';
    resize.textContent = '◢';
    resize.title = 'Redimensionner';

    // Tag element with its index (used by pointer-drag to identify drop target)
    el.dataset.wi = index;

    el.appendChild(drag);
    el.appendChild(rm);
    el.appendChild(resize);

    // ── Pointer-based drag-to-reorder (works on mobile + desktop) ─
    drag.addEventListener('pointerdown', e => {
      if (!this.editMode) return;
      e.preventDefault();
      e.stopPropagation();
      drag.setPointerCapture(e.pointerId);

      el.classList.add('dragging');
      let dropTarget = null;

      const onMove = me => {
        // Find which widget element the pointer is currently over
        const allWidgets = [...this.grid.querySelectorAll('[data-wi]')];
        let hit = null;
        for (const w of allWidgets) {
          if (w === el) continue;
          const r = w.getBoundingClientRect();
          if (me.clientX >= r.left && me.clientX <= r.right &&
              me.clientY >= r.top  && me.clientY <= r.bottom) {
            hit = w; break;
          }
        }
        this.grid.querySelectorAll('.drag-over').forEach(n => n.classList.remove('drag-over'));
        if (hit) { hit.classList.add('drag-over'); dropTarget = hit; }
        else      { dropTarget = null; }
      };

      const onUp = () => {
        drag.removeEventListener('pointermove', onMove);
        drag.removeEventListener('pointerup',   onUp);
        el.classList.remove('dragging');
        this.grid.querySelectorAll('.drag-over').forEach(n => n.classList.remove('drag-over'));

        if (!dropTarget) return;
        const targetIdx = parseInt(dropTarget.dataset.wi, 10);
        if (isNaN(targetIdx) || targetIdx === index) return;

        const [moved] = this.currentItems.splice(index, 1);
        const adjusted = targetIdx > index ? targetIdx - 1 : targetIdx;
        this.currentItems.splice(adjusted, 0, moved);

        this._saveCustomItems();
        this._disposeWidgets();
        this._buildGrid();
      };

      drag.addEventListener('pointermove', onMove);
      drag.addEventListener('pointerup',   onUp);
    });

    // ── Pointer resize ───────────────────────────────────────────
    resize.addEventListener('pointerdown', e => {
      if (!this.editMode) return;
      e.preventDefault();
      e.stopPropagation();
      resize.setPointerCapture(e.pointerId);

      // Snapshot start state
      const elRect  = el.getBoundingClientRect();
      const startX  = e.clientX, startY  = e.clientY;
      const startElW = elRect.width, startElH = elRect.height;

      // Grid metrics
      const gs = getComputedStyle(this.grid);
      const gap  = parseFloat(gs.columnGap) || 12;
      const padL = parseFloat(gs.paddingLeft)  || 12;
      const padR = parseFloat(gs.paddingRight) || 12;
      const innerW = this.grid.clientWidth - padL - padR;
      const colW   = (innerW - 11 * gap) / 12; // single column width
      const colUnit = colW + gap;               // one span unit (col + gap)
      const rowUnit = 90 + gap;                 // one row span unit (90px row + gap)

      const onMove = me => {
        const nW = Math.max(1, Math.min(12,
          Math.round((startElW + me.clientX - startX + gap) / colUnit)));
        const nH = Math.max(1, Math.min(20,
          Math.round((startElH + me.clientY - startY + gap) / rowUnit)));
        if (nW !== this.currentItems[index].w ||
            nH !== this.currentItems[index].h) {
          this.currentItems[index] = { ...this.currentItems[index], w: nW, h: nH };
          el.style.gridColumn = `span ${nW}`;
          el.style.gridRow    = `span ${nH}`;
          // ResizeObserver inside canvas widgets fires automatically
        }
      };

      const onUp = () => {
        resize.removeEventListener('pointermove', onMove);
        resize.removeEventListener('pointerup',   onUp);
        this._saveCustomItems();
      };

      resize.addEventListener('pointermove', onMove);
      resize.addEventListener('pointerup',   onUp);
    });
  }

  // ── Edit mode ─────────────────────────────────────────────────────
  _toggleEditMode() { this._setEditMode(!this.editMode); }

  _setEditMode(on) {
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
    }
  }

  _removeWidget(index) {
    this.currentItems.splice(index, 1);
    this._saveCustomItems();
    this._disposeWidgets();
    this._buildGrid();
    // body.dataset.edit is still set → handles remain visible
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
          this.currentItems.push({ id: def.id, w: def.w, h: def.h });
          this._saveCustomItems();
          this._disposeWidgets();
          this._buildGrid();
          this._closePicker();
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
