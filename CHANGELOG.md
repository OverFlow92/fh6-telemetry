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
- Parseur : accepte les paquets de 323 octets ou plus (structure décodée : 323 octets) ; tests pour 323 et 324 octets
- Faux émetteur : tours complets simulés (≈ 20 à 21,5 s, compteur de tours, dernier/meilleur tour cohérents) ; la détection de tours et le meilleur tour sont vérifiés de bout en bout
- Python 3.11+ partout (README, `INSTALL.bat`, `pyproject.toml`)
- Documentation : endpoint d'export CSV `/api/sessions/{id}/export` ajouté à `CLAUDE.md`
- README aux couleurs d'OverFlow92, captures du dashboard, `.gitignore` excluant `data/`, `*.db`, `build/`, `dist/`
