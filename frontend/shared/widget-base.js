// Base class for all widgets. A widget owns a DOM element and updates it on each packet.
//
// Subclasses define:
//   static id    — string identifier used in layouts
//   static title — display name
//   render()     — build initial DOM (called once)
//   update(data) — called on each telemetry packet

export class Widget {
  static id = 'base';
  static title = 'Widget';
  static defaultSize = { w: 3, h: 2 };

  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.el.classList.add('widget');
    this.render();
  }

  render() {}
  update(_data) {}
  dispose() { this.el.innerHTML = ''; }

  /** Header w/ title + an optional secondary line. */
  setupShell(extraClass = '') {
    this.el.innerHTML = `
      <div class="widget-title">${this.constructor.title}</div>
      <div class="widget-body ${extraClass}"></div>
    `;
    this.body = this.el.querySelector('.widget-body');
    return this.body;
  }
}

// Read a CSS custom property from :root (or any element) — handy in canvas widgets.
export function themeVar(name, fallback = '#ffffff', el = document.documentElement) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

// Canvas helper: handle DPI + resize, redraw on resize.
// We observe the canvas's *parent* element, not the canvas itself —
// because the canvas has no CSS size of its own and only grows when we
// explicitly set its style.width/height. The parent (widget-body) grows
// automatically via flexbox when the grid cell is resized.
export function setupCanvas(canvas, drawFn) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (!w || !h) return;
    // Size the canvas element to fill the parent
    canvas.style.width  = w + 'px';
    canvas.style.height = h + 'px';
    // Set the pixel buffer at full DPR resolution
    canvas.width  = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFn(ctx, w, h);
  }

  resize();
  // Observe the parent so any container resize (grid span change, window
  // resize, flex relayout) triggers a redraw automatically.
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement || canvas);
  return { ctx, resize, dispose: () => ro.disconnect() };
}
