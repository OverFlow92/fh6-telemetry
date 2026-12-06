# Changelog

## [1.1.0] - à publier

**Presets personnalisables** (demande de Flow) : fini les 3 presets rigides.

### Ajouts
- **Presets perso illimités** : créer, **renommer**, dupliquer, supprimer (fenêtre « Presets »). Chaque preset est libre de nom : l'appareil et l'orientation se mettent dans le nom (« Tablette 1 vertical », « PC », « Téléphone horizontal »…), la liste est triée par nom.
- **Stockés dans l'application** (`data/presets.json`, à côté de l'exécutable) au lieu du navigateur : **partagés entre tous les appareils** connectés au même serveur ; mise à jour au retour sur l'onglet.
- **Export / import** d'un preset en fichier `.fh6preset.json` pour le sauvegarder ou le donner à un autre joueur (validation stricte à l'import).
- **Placement libre** : chaque module a une position (x, y) et une taille sur la grille de 12 colonnes ; déplacement au pointeur (souris ou doigt) avec case fantôme verte/rouge, redimensionnement par le coin, quadrillage et lignes vides en mode édition, aimantation, **pas de chevauchement**. Enregistrement automatique (« Enregistré ✓ »).
- Modifier un preset prédéfini crée une **copie modifiable** (les prédéfinis restent intacts) ; « Créer à partir d'un preset prédéfini » dans la fenêtre.
- **Reprise de l'existant** : les anciens « Perso 1/2/3 » du navigateur sont convertis en presets du serveur, une fois par appareil (positions calculées comme le faisait la grille).
- Le replay affiche aussi les presets perso. Sur écran étroit, l'en-tête passe sur deux lignes au lieu d'un défilement caché.
- API : `/api/presets` (liste, création, modification, suppression, `/{id}/export`, `/import`).
- Tests : stockage et API des presets (`tests/test_presets.py`) et logique de grille avec Node (`tests/js/grid.test.mjs`).

### Notes
- Un preset perso utilise toujours la grille de 12 colonnes, quelle que soit la largeur de l'écran : concevez-le pour l'appareil indiqué dans son nom.
- Les presets sont dans le dossier `data/` : à sauvegarder avec lui.

## [1.0.2] - à publier

Polish visuel : raccord avec la charte OverFlow92 (accent FH6 « vert piste »).

### Ajouts
- **Thème « OverFlow92 »**, par défaut pour les nouveaux utilisateurs (un thème déjà choisi est conservé ; Sober, Neon, Retro et F1 restent disponibles) : palette nuit / holo / or / vert piste, cartes à coin coupé, cadre holo discret, polices **Exo 2** (titres) et **Share Tech Mono** (données), embarquées (licence OFL, fonctionne hors ligne).
- Logo OverFlow92 (déclinaison fh6-telemetrie) dans l'en-tête de toutes les pages, icône de l'exécutable et de sa fenêtre.
- Lisibilité en course : chiffres plus gros et proportionnels à la taille de la carte, contraste mesuré (toutes les couleurs de texte ≥ 4,5:1, WCAG AA), rouge réservé aux alertes et au point « En direct ».
- Pages sessions, replay, analyse et mobile, et fenêtre de l'exécutable au même style ; elles suivent le thème choisi.
- Le point de statut passe en or avec « DÉMO » (au lieu d'un texte long qui cassait l'en-tête) ; la page sessions et la vue mobile indiquent aussi la démo.
- Tests de cohérence du frontend (`tests/test_theme.py`).

### Notes
- Après une mise à jour depuis la v1.0.0, un rechargement forcé du navigateur (Ctrl+F5) peut être nécessaire une fois, si d'anciens fichiers sont restés en cache.

## [1.0.1] - 2026-12-06

### Ajouts
- **Mode démo** dans la fenêtre de `FH6Telemetry.exe` : données simulées pour régler le dashboard avant de jouer, sans le jeu. Le dashboard affiche « DÉMO (données simulées) ». Rien n'est enregistré dans la base, et la démo se met en retrait dès que le jeu envoie de vraies données (`backend/demo.py`, tests dans `tests/test_demo.py`).

### Corrections
- Le serveur demande au navigateur de revalider les fichiers du dashboard à chaque chargement (`Cache-Control: no-cache`) : après une mise à jour, plus d'ancien code en cache.

## [1.0.0] - 2026-12-06

Première publication (dépôt privé).

### Fonctionnalités
- Réception UDP 60 Hz du flux Data Out de Forza Horizon 6, diffusion WebSocket (30 Hz) vers le navigateur
- Dashboard temps réel : 17 widgets, 8 dispositions, 4 thèmes, éditeur glisser-déposer (3 dispositions personnalisables)
- Enregistrement des sessions dans SQLite, replay (lecture/pause, ×0,5 à ×4, scrubber), export CSV
- Vue mobile et accès réseau local
- Faux émetteur (`FAKE_TRANSMITTER.bat`) pour tester sans le jeu
- Installation Python (`INSTALL.bat`) ou `.exe` PyInstaller (`BUILD_EXE.bat`)

### Publication
- Licence PolyForm Noncommercial 1.0.0
- Parseur : accepte les paquets de 323 octets ou plus (structure décodée : 323 octets) ; tests pour 323 et 324 octets
- Faux émetteur : tours complets simulés (≈ 20 à 21,5 s, compteur de tours, dernier/meilleur tour cohérents) ; la détection de tours et le meilleur tour sont vérifiés de bout en bout
- Python 3.11+ partout (README, `INSTALL.bat`, `pyproject.toml`)
- README : chemin principal « télécharger `FH6Telemetry.exe` et double-cliquer » (aucun Python requis) ; installation Python déplacée dans « Pour les développeurs » ; invite du pare-feu Windows documentée (le .exe ne demande pas d'administrateur)
- `START.bat` : lance `FH6Telemetry.exe` en priorité (à côté ou dans `dist\`), sinon venv, sinon `py -3`, sinon Python du système, sinon message clair renvoyant vers la Release
- `INSTALL.bat` : utilise `py -3` si `python` est absent du PATH ; message qui oriente vers le `.exe` plutôt que d'imposer Python
- Fenêtre de l'exécutable : affiche l'adresse du dashboard
- `.gitattributes` : fins de ligne CRLF pour les `.bat`
- Documentation : endpoint d'export CSV `/api/sessions/{id}/export` ajouté à `CLAUDE.md`
- README aux couleurs d'OverFlow92, captures du dashboard, `.gitignore` excluant `data/`, `*.db`, `build/`, `dist/`
