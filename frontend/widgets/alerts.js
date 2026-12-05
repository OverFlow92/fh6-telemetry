/**
 * Alerts — historique des alertes télémétrie.
 *
 * S'abonne à alertEngine.  En mode live (dashboard), les alertes arrivent
 * automatiquement via les toasts ET dans ce widget.
 * En mode replay, aucun événement n'est émis → affiche "replay mode".
 */
import { Widget, themeVar } from '../shared/widget-base.js';
import { alertEngine } from '../shared/alert-engine.js';

const COLORS = {
  danger: { bg: 'rgba(255,64,64,.18)',  border: '#ff4040', fg: '#ff4040' },
  warn:   { bg: 'rgba(255,160,64,.14)', border: '#ffa040', fg: '#ffa040' },
  info:   { bg: 'rgba(0,212,255,.12)',  border: '#00d4ff', fg: '#00d4ff' },
};

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export class AlertsWidget extends Widget {
  static id          = 'alerts';
  static title       = 'Alertes';
  static defaultSize = { w: 4, h: 3 };

  render() {
    const body = this.setupShell();
    body.style.cssText = 'overflow-y:auto; padding:4px 8px; display:flex; flex-direction:column; gap:4px;';
    this._body = body;

    this._handler = (e) => this._addAlert(e.detail);
    alertEngine.addEventListener('alert', this._handler);

    // Afficher l'historique déjà présent
    const hist = alertEngine.getHistory(20);
    if (hist.length === 0) {
      this._showEmpty();
    } else {
      for (const entry of [...hist].reverse()) {
        this._addAlert(entry);
      }
    }
  }

  _showEmpty() {
    if (this._body.querySelector('.alerts-empty')) return;
    const el = document.createElement('div');
    el.className = 'alerts-empty';
    el.style.cssText = `
      color: var(--text-muted, #5050a0);
      font-family: monospace;
      font-size: 0.78rem;
      text-align: center;
      padding: 16px 8px;
    `;
    el.textContent = 'Aucune alerte';
    this._body.appendChild(el);
  }

  _addAlert({ ts, rule, detail }) {
    // Supprimer le placeholder "Aucune alerte" si présent
    this._body.querySelector('.alerts-empty')?.remove();

    const { bg, border, fg } = COLORS[rule.level] || COLORS.info;
    const row = document.createElement('div');
    row.style.cssText = `
      display:flex; justify-content:space-between; align-items:center;
      padding: 5px 10px; border-radius: 5px;
      background: ${bg}; border-left: 3px solid ${border};
      font-family: monospace; font-size: 0.75rem;
      animation: fh6-toast-in .2s ease;
    `;

    const left = document.createElement('span');
    left.style.color = fg;
    left.style.fontWeight = '700';
    left.textContent = `${rule.label}  ${detail}`;

    const right = document.createElement('span');
    right.style.color = 'var(--text-dim, #8080a0)';
    right.style.fontSize = '0.7rem';
    right.textContent = fmtTime(ts);

    row.appendChild(left);
    row.appendChild(right);

    // Insérer en tête (plus récent en premier)
    this._body.insertBefore(row, this._body.firstChild);

    // Garder max 20 entrées dans le widget
    const rows = this._body.querySelectorAll('div[style]');
    if (rows.length > 20) rows[rows.length - 1].remove();
  }

  update(_data) { /* Les alertes arrivent via événements — pas de mise à jour par paquet */ }

  dispose() {
    alertEngine.removeEventListener('alert', this._handler);
    super.dispose();
  }
}
