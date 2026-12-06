// Applique le thème enregistré (ou celui par défaut) AVANT le premier affichage,
// sur toutes les pages : évite le flash d'un autre thème au chargement.
// Script classique (pas un module) : doit s'exécuter dans le <head>.
(function () {
  var theme = 'overflow92';
  try {
    var saved = JSON.parse(localStorage.getItem('fh6.dashboard') || '{}');
    if (saved && typeof saved.theme === 'string' && /^[a-z0-9_-]+$/.test(saved.theme)) theme = saved.theme;
  } catch (e) { /* localStorage indisponible : thème par défaut */ }
  var link = document.getElementById('theme-stylesheet');
  if (!link) {
    link = document.createElement('link');
    link.id = 'theme-stylesheet';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  link.href = '/themes/' + theme + '.css';
})();
