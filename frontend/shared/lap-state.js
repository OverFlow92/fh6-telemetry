/**
 * Shared start/finish line state — used by both lap-timer and minimap widgets.
 *
 * lapState.sfLine  → {x, z} in game-world metres, or null
 * lapState.set({x, z}) → persist to localStorage + emit 'change' event
 * lapState.set(null)   → clear
 */
class LapStateManager extends EventTarget {
  constructor() {
    super();
    this.sfLine = null;
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem('fh6.sf-line');
      if (raw) this.sfLine = JSON.parse(raw);
    } catch (_) {}
  }

  set(pos) {
    this.sfLine = pos ? { x: pos.x, z: pos.z } : null;
    if (this.sfLine) localStorage.setItem('fh6.sf-line', JSON.stringify(this.sfLine));
    else             localStorage.removeItem('fh6.sf-line');
    this.dispatchEvent(new CustomEvent('change', { detail: this.sfLine }));
  }
}

export const lapState = new LapStateManager();
