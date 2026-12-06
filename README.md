<p align="center">
  <img src="docs/img/logo-256.png" alt="OverFlow92 – FH6 Télémétrie" width="128">
</p>

# FH6 Télémétrie

Tableau de bord de télémétrie **temps réel** pour **Forza Horizon 6**, avec enregistrement des sessions et replay.
Un projet **OverFlow92**.

![Widgets](https://img.shields.io/badge/widgets-17-7EE06A?labelColor=14281A)
![Dev : Python 3.11+](https://img.shields.io/badge/dev-python%203.11%2B-7EE06A?labelColor=14281A)
![Windows](https://img.shields.io/badge/OS-Windows-7EE06A?labelColor=14281A)
![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-7EE06A?labelColor=14281A)

<p align="center">
  <img src="docs/img/dashboard.jpg" alt="Dashboard temps réel (disposition GT, thème OverFlow92, mode démo)" width="720">
</p>

> Captures prises avec le faux émetteur fourni (`FAKE_TRANSMITTER.bat`), sans le jeu.

## Fonctionnalités

- **Temps réel** : UDP 60 Hz → FastAPI → WebSocket → navigateur
- **17 widgets**, **8 dispositions**, **5 thèmes** (dont le thème **OverFlow92**, par défaut), **presets perso illimités** à placement libre, partagés entre vos appareils
- **Sessions enregistrées** (SQLite) et **replay** avec scrubber et vitesse ×0,5 à ×4
- **Vue mobile** et **accès réseau local** (tablette, téléphone, second PC)
- **Mode démo** intégré à l'exécutable : régler le dashboard avant de jouer, sans lancer le jeu
- **Export CSV** d'une session, page d'analyse
- **`.exe` autonome, sans Python** (PyInstaller) ; installation depuis les sources en option pour les développeurs

| Sessions enregistrées | Replay |
|---|---|
| <img src="docs/img/sessions.jpg" alt="Liste des sessions" width="360"> | <img src="docs/img/replay.jpg" alt="Replay d'une session" width="360"> |

| Vue mobile (téléphone, tablette) | Fenêtre de l'exécutable |
|---|---|
| <img src="docs/img/mobile.jpg" alt="Vue mobile" width="360"> | <img src="docs/img/fenetre-exe.png" alt="Fenêtre de FH6Telemetry.exe" width="360"> |

---

## Démarrage rapide (aucun Python requis)

1. Téléchargez **`FH6Telemetry.exe`** depuis la page [Releases](https://github.com/OverFlow92/fh6-telemetry/releases).
2. **Double-cliquez** dessus. C'est tout : une petite fenêtre « FH6 Telemetry » s'ouvre, le serveur démarre et affiche l'adresse du dashboard.
3. Cliquez sur **« Ouvrir le dashboard »** (ou allez sur `http://localhost:8000/dashboard.html`).
4. Réglez le jeu (section suivante) et roulez.

Prérequis : **Windows 10 / 11 (64 bits)**. Rien d'autre à installer.

> **SmartScreen :** l'exécutable n'est pas signé. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur **« Informations complémentaires » → « Exécuter quand même »**.
>
> **Pare-feu Windows :** au premier lancement, Windows peut demander d'autoriser l'application sur le réseau. Cliquez sur **Autoriser l'accès** (réseaux privés). C'est nécessaire seulement si le jeu ou le navigateur est sur un autre appareil (autre PC, Xbox, tablette, téléphone) ; sur le même PC, tout fonctionne sans.
>
> L'exécutable ne demande pas de droits administrateur. Vos sessions enregistrées sont stockées dans un dossier `data/` créé **à côté de l'exécutable**.

---

## Configuration dans Forza Horizon 6

Dans le jeu, allez dans :
**Paramètres → HUD et gameplay → Télémétrie de données**

| Option | Valeur |
|--------|--------|
| Données actives | **ON** |
| Adresse IP | `127.0.0.1` *(même PC que le jeu)* |
| Port | `5300` |
| Format | **Car Dash** |

> **Jeu sur un autre PC ?** Remplacez `127.0.0.1` par l'adresse IP locale du PC qui fait tourner le serveur (ex. `192.168.1.42`). Voir section [Réseau local](#réseau-local) ci-dessous.

---

## Interface

### Dashboard temps réel
`http://localhost:8000/dashboard.html`

- **17 widgets** au choix : compteur, tachymètre, rapport, entrées, chrono, G-mètre, températures pneus, suspension, boost/carburant, minimap, traces, puissance/couple, aides (ABS/TC/ESP/LC), dégâts, stress mécanique, shift-lights
- **8 layouts** préconfigurés : GT, F1, Rally, Drag, Sprint, Endurance, Cockpit F1, Diagnostic
- **5 thèmes** : **OverFlow92** (par défaut : charte OverFlow92, accent vert piste, polices Exo 2 et Share Tech Mono), Sober, Neon, Retro, F1. Un thème déjà choisi est conservé après une mise à jour.
- **Presets perso illimités** : placement libre, renommables, partagés entre appareils, export/import (voir [Presets](#presets--vos-propres-dispositions))

### Sessions enregistrées
`http://localhost:8000/sessions.html`

- Liste de toutes les sessions enregistrées
- Meilleur tour, durée, nombre de paquets
- Renommer, supprimer, ouvrir en replay
- Export CSV de la télémétrie d'une session (`/api/sessions/<N>/export`)

### Replay
`http://localhost:8000/replay.html?id=<N>`

- Lecture/pause, vitesse ×0.5 / ×1 / ×2 / ×4
- Scrubber horodaté, avance rapide ±5 s / ±30 s
- Même widgets et layouts que le dashboard temps réel

---

## Presets : vos propres dispositions

Le bouton **Presets** (en haut) ouvre la liste de vos dispositions. Vous pouvez en créer autant que vous voulez, les **renommer**, les **dupliquer**, les **supprimer**, les **exporter** et les **importer**.

<p align="center">
  <img src="docs/img/presets.jpg" alt="Fenêtre « Mes presets »" width="560">
</p>

- **Placement libre.** Cliquez sur **✏ Éditer** : un quadrillage apparaît. Déplacez un module avec sa poignée **⠿**, redimensionnez-le avec **◢**, retirez-le avec **✕**, ajoutez-en avec **＋ Widget**. Les modules s'aimantent à la grille (12 colonnes) et **ne peuvent pas se chevaucher** : la case fantôme est verte si la place est libre, rouge sinon. Les lignes vides en bas permettent de continuer à placer plus bas.
- **Enregistrement automatique** : la mention « Enregistré ✓ » confirme que le preset est sauvegardé.
- **Presets prédéfinis** (GT, F1, Rally…) : ils restent intacts. Les modifier crée une copie à votre nom (ou utilisez « Créer à partir d'un preset prédéfini » dans la fenêtre).
- **Partagés entre vos appareils.** Les presets sont enregistrés par l'application (dans `data/presets.json`, à côté de l'exécutable) : le PC, la tablette et le téléphone connectés au même serveur voient **les mêmes presets**, et une modification faite sur l'un apparaît sur les autres au retour sur l'onglet.
- **Un seul jeu de presets sur tous les écrans.** Concevez chaque preset pour un écran précis et dites-le dans le **nom** : « PC », « Tablette 1 horizontal », « Tablette 2 vertical », « Téléphone 1 vertical »… La liste est triée par nom, donc regroupée par appareil. La grille garde ses 12 colonnes quelle que soit la largeur de l'écran.
- **Partage avec d'autres joueurs** : **⬇ Exporter** crée un fichier `.fh6preset.json` ; l'autre joueur le charge avec **⬆ Importer un fichier**. Le fichier ne contient que la disposition (noms de modules et positions).
- **Reprise de l'existant** : vos anciens « Perso 1/2/3 » sont repris automatiquement, une seule fois par appareil.
- **Sauvegarde** : copiez le fichier `data/presets.json`. Limites : 200 presets, 60 modules par preset.

| Éditeur : la case verte montre où le module se posera |
|---|
| <img src="docs/img/editeur.jpg" alt="Éditeur de preset avec la case fantôme verte" width="760"> |

| Preset « Téléphone 1 vertical » | Preset « Téléphone 1 horizontal » |
|---|---|
| <img src="docs/img/preset-telephone.jpg" alt="Preset Téléphone 1 vertical" width="300"> | <img src="docs/img/preset-telephone-horizontal.jpg" alt="Preset Téléphone 1 horizontal" width="420"> |

---

## Pour les développeurs (installation avec Python)

Utile pour modifier le code ou compiler l'exécutable. **Python 3.11 ou supérieur** requis ([python.org](https://www.python.org/downloads/), cocher « Add Python to PATH »).

1. Double-cliquez sur **`INSTALL.bat`** : il crée un environnement virtuel (`.venv/`), installe `fastapi`, `uvicorn` et `pydantic`, puis crée `data/`. Le lanceur `py -3` est utilisé si `python` n'est pas dans le PATH.
2. Lancez **`START.bat`**. Il démarre, dans l'ordre : `FH6Telemetry.exe` (à côté ou dans `dist\`) s'il existe, sinon le venv, sinon `py -3`, sinon le Python du système (avec une demande UAC pour ouvrir le port 8000 du pare-feu). Si rien n'est utilisable, il vous renvoie vers l'exécutable de la page Releases.
3. `OUVRIR_DASHBOARD.bat` ouvre le dashboard et la liste des sessions dans le navigateur.
4. `BUILD_EXE.bat` compile `dist\FH6Telemetry.exe` (PyInstaller).

---

## Mode démo : régler le dashboard avant de jouer

Dans la fenêtre de `FH6Telemetry.exe`, cliquez sur **« Activer le mode démo »** : le dashboard s'anime avec des données simulées (vitesse, régime, tours, pneus…), ce qui permet de choisir une disposition, un thème ou de déplacer les widgets **sans lancer le jeu**.

- Le dashboard affiche **« DÉMO (données simulées) »** à la place de « En direct ».
- **Aucune session n'est enregistrée** : la démo n'écrit rien dans votre base.
- Dès que le jeu envoie de vraies données, la démo se met en retrait toute seule.
- Cliquez sur **« Arrêter le mode démo »** quand vous avez fini.
- Astuce : lancer `FH6Telemetry.exe --demo` (par exemple depuis un raccourci) démarre directement en mode démo.

## Faux émetteur (développeurs)

Le faux émetteur est un **outil de développement** qui envoie de faux paquets UDP, comme le ferait le jeu (il enregistre donc de vraies sessions de test). Il nécessite Python (installation des sources, voir ci-dessus) et n'est pas inclus dans `FH6Telemetry.exe` ; le mode démo ci-dessus utilise le même générateur de données.

Pour tester sans lancer FH6 :

1. Lancez d'abord **`START.bat`**
2. Lancez **`FAKE_TRANSMITTER.bat`** et choisissez une durée

Le transmetteur simule une session à 60 Hz avec accélérations, freinages, changements de rapport, impacts, glissades, etc.

> **État des tests :** FH6 Télémétrie a été testé et validé avec le vrai jeu par son auteur et par deux autres joueurs de Forza Horizon 6. Le mode démo de l'exécutable (ou `FAKE_TRANSMITTER.bat` pour les développeurs) permet de tester sans le jeu.

---

## Réseau local

Si le jeu tourne sur un PC différent du serveur :

1. Trouvez l'IP du PC serveur :
   ```
   ipconfig
   ```
   Notez l'adresse `IPv4` (ex. `192.168.1.42`)

2. Dans FH6, utilisez cette IP comme adresse de sortie des données

3. Pare-feu : avec `FH6Telemetry.exe`, acceptez l'invite de Windows au premier lancement (**Autoriser l'accès**, réseaux privés) : elle ouvre le TCP 8000 et l'UDP 5300 pour l'application. Avec `START.bat` en mode développeur, le port TCP 8000 est géré par le lanceur ; pour l'UDP 5300 (réception de la télémétrie), ajoutez si besoin :
   ```powershell
   New-NetFirewallRule -DisplayName "FH6 Telemetry UDP" -Direction Inbound -Protocol UDP -LocalPort 5300 -Action Allow
   ```

4. Accédez au dashboard depuis n'importe quel appareil du réseau :
   `http://192.168.1.42:8000/dashboard.html`

---

## Structure du projet

```
fh6-telemetry/
│
├── INSTALL.bat              ← Installation automatique
├── START.bat                ← Lancer le serveur
├── OUVRIR_DASHBOARD.bat     ← Ouvrir le navigateur
├── FAKE_TRANSMITTER.bat     ← Tester sans le jeu
├── requirements.txt         ← Dépendances Python
├── launch_server.py         ← Lanceur (pare-feu + UAC)
│
├── backend/
│   ├── main.py              ← Point d'entrée FastAPI
│   ├── config.py            ← Ports, paramètres
│   ├── packet_format.py     ← Format paquet FH6 (323 octets décodés)
│   ├── packet_parser.py     ← Décodage struct UDP
│   ├── buffer.py            ← Buffer circulaire 30 s
│   ├── udp_listener.py      ← Réception UDP asyncio
│   ├── ws_server.py         ← Broadcast WebSocket 30 Hz
│   ├── session_recorder.py  ← Enregistrement en base (async)
│   ├── rest_api.py          ← API REST sessions/replay
│   └── db.py                ← SQLite (sessions, tours, télémétrie)
│
├── frontend/
│   ├── dashboard.html       ← Dashboard temps réel
│   ├── sessions.html        ← Liste des sessions
│   ├── replay.html          ← Replay d'une session
│   ├── dashboard.js         ← Logique dashboard
│   ├── replay.js            ← Logique replay
│   ├── layouts.js           ← Définition des layouts
│   ├── widgets/             ← 17 widgets (un fichier JS chacun)
│   ├── themes/              ← 5 fichiers CSS de thèmes
│   ├── fonts/               ← Exo 2 et Share Tech Mono (licence OFL, embarquées)
│   └── assets/              ← logo OverFlow92, icône de l'exécutable
│
├── tools/
│   └── fake_transmitter.py  ← Émetteur UDP de test
│
└── data/                    ← Base de données SQLite (créé auto)
    └── telemetry.db
```

---

## Dépannage

**"Python n'est pas installé" / "'python' n'est pas reconnu" (INSTALL.bat ou START.bat)**
→ Vous n'avez pas besoin de Python : téléchargez **`FH6Telemetry.exe`** depuis la page [Releases](https://github.com/OverFlow92/fh6-telemetry/releases) et double-cliquez dessus. Python 3.11+ n'est utile que pour le développement (cocher « Add Python to PATH » à l'installation).

**"INSTALL.bat est bloqué par Windows SmartScreen"**
→ Clic droit sur INSTALL.bat → Propriétés → cochez "Débloquer" → OK.

**Le dashboard reste sur "Déconnecté" (pas de données)**
- Vérifiez que le port dans FH6 est bien **5300** et l'IP **127.0.0.1**
- Vérifiez que le serveur est bien démarré (la fenêtre « FH6 Telemetry » de l'exécutable est ouverte et indique « En ligne »)
- Vérifiez que le format des données est **"Car Dash"** (pas "Sled")

**Le pare-feu Windows bloque le port 8000**
→ Avec l'exécutable, acceptez l'invite de Windows au premier lancement (« Autoriser l'accès »). En mode développeur, `START.bat` gère le port via UAC. Si le problème persiste :
```
netsh advfirewall firewall add rule name="FH6 Telemetry HTTP" dir=in action=allow protocol=tcp localport=8000
```

**Erreur à l'installation : "pip n'est pas reconnu"**
→ Relancez INSTALL.bat. Si le problème persiste, exécutez :
```
python -m ensurepip --upgrade
```

---

## Documentation technique

Pour les développeurs : architecture, ajout de widgets, référence du payload WebSocket, schéma SQLite → **[CLAUDE.md](CLAUDE.md)**

---

## Format du paquet FH6

Structure décodée : **323 octets**, little-endian ; les paquets de 324 octets (ou plus) sont acceptés, les octets en trop sont ignorés. Compatible avec la structure Forza Motorsport 7 / Horizon 5,
avec 3 champs supplémentaires FH6 insérés à l'offset 232 :

| Champ | Offset | Type | Description |
|-------|--------|------|-------------|
| `car_group` | 232 | int32 | Catégorie de voiture |
| `smashable_vel_diff` | 236 | float | Intensité de collision (m/s) |
| `smashable_mass` | 240 | float | Masse de collision |

Offsets clés confirmés : `speed` @ 256, `throttle` @ 315, `gear` @ 319.

> **Format du paquet :** la structure décodée par `backend/packet_format.py` fait 323 octets (dernier champ à l'offset 322) ; les paquets de 324 octets ou plus sont acceptés, les octets en trop sont ignorés (tests unitaires pour 323 et 324 octets).

---

## Licence

FH6 Télémétrie est créé par **OverFlow92**, qui en garde la propriété. Il est diffusé sous licence **PolyForm Noncommercial 1.0.0** ([LICENSE.md](LICENSE.md)) :

- **Autorisé** : utiliser, modifier et partager le projet gratuitement, pour un usage personnel, entre amis, en organisation, ou au sein d'une association.
- **Interdit sans accord** : tout usage commercial (vente, intégration dans un produit ou un service payant…). Pour un usage commercial avec contrepartie, contactez l'auteur : [github.com/OverFlow92](https://github.com/OverFlow92).
- **Obligatoire** : garder la mention de licence et le nom de l'auteur dans toute copie.

## Soutenir

Si le projet vous est utile : **[fr.tipeee.com/overflow92](https://fr.tipeee.com/overflow92)**

## Crédits

Conçu et développé par **OverFlow92**. Logo : kit OverFlow92 (déclinaison « fh6-telemetrie »).

*FH6 Télémétrie est un projet de fan, non officiel. Il n'est ni affilié, ni approuvé, ni soutenu par Microsoft, Xbox Game Studios ou Playground Games. Forza Horizon® est une marque de Microsoft.*
