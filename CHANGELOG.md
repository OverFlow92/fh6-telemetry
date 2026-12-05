# Changelog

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
- README aux couleurs d'OverFlow92, captures du dashboard, `.gitignore` excluant `data/`, `*.db`, `build/`, `dist/`
