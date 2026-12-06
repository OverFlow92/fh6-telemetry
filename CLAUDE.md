# FH6 Telemetry — Documentation technique

> Référence développeur. Pour l'installation et l'usage utilisateur, voir [README.md](README.md).

---

## Architecture générale

```
Forza Horizon 6
  └─ UDP 60 Hz ──────────────────────────────────────────────────────────┐
                                                                          ▼
                                                              udp_listener.py
                                                            (_UDPProtocol)
                                                               │        │
                                          parse(data) ─────────┘        │
                                               │                         │
                                               ▼                         │
                                         buffer.push()          recorder.record()
                                        (RollingBuffer)          (asyncio.Queue)
                                               │                         │
                              ┌────────────────┘             ┌───────────┘
                              ▼                               ▼
                     broadcast_loop()              _record_loop()  _flush_loop()
                    (ws_server.py 30 Hz)          (session_recorder.py)
                              │                               │
               fire-and-forget│per client                     │ run_in_executor
                              ▼                               ▼
                   WebSocket /ws                          SQLite
                  (dashboard.html)                       data/fh6.db
                  (replay.html)                              │
                                                             ▼
                                                  rest_api.py /api/sessions/…
                                                  (replay.html, sessions.html)
```

### Règle fondamentale : ne jamais bloquer l'event loop

`datagram_received()` est synchrone sur la boucle asyncio. Toute opération lente (SQLite, I/O) qui s'y glisse provoque des coupures UDP et WebSocket.

| Opération | Solution |
|-----------|----------|
| SQLite depuis le recorder | `asyncio.Queue` → `_record_loop()` → `run_in_executor()` |
| Envoi WebSocket lent | `asyncio.ensure_future(_send_or_drop(...))` par client, timeout 1,5 s |
| Maintien de cadence WS | `t_next += interval` (pas de dérive d'horloge) |

---

## Backend — modules

### `config.py`
Variables globales de configuration. Modifier ici pour changer ports ou intervalles.

| Variable | Défaut | Description |
|----------|--------|-------------|
| `UDP_PORT` | `5300` | Port d'écoute télémétrie FH6 |
| `HTTP_PORT` | `8000` | Port du serveur web |
| `BUFFER_SIZE` | `1800` | Taille du buffer circulaire (30 s à 60 Hz) |
| `WS_RATE_HZ` | `30` | Fréquence de broadcast WebSocket |
| `DB_FLUSH_INTERVAL` | `2.0` | Intervalle de flush SQLite (secondes) |
| `DB_PATH` | `data/fh6.db` | Chemin de la base de données |
| `RECORDER_TIMEOUT_S` | `5` | Fermeture de session après N s sans paquet |

---

### `packet_format.py`
Structure du paquet UDP FH6 (`Car Dash`, little-endian). Structure décodée : 323 octets ; les paquets de 324 octets (ou plus) sont acceptés, les octets en trop sont ignorés.

```
Offsets principaux :
  0     is_race_on (int32)
  4     timestamp_ms (uint32)
  8–19  RPM moteur (max, idle, actuel)
  20–31 accélérations x/y/z (m/s²)
  56–67 yaw/pitch/roll (rad)
  68–83 débattement suspension normalisé (FL/FR/RL/RR, 0–1)
  84–99 tire_slip_ratio (FL/FR/RL/RR)
  164–179 tire_slip_angle (FL/FR/RL/RR)
  180–195 tire_combined_slip (FL/FR/RL/RR)
  196–211 susp_travel_m (FL/FR/RL/RR, mètres)
  212–231 car_ordinal, car_class, car_pi, drivetrain, cylinders
  232–243 [FH6] car_group, smashable_vel_diff, smashable_mass
  244–255 position x/y/z (m)
  256    speed (m/s)
  260    power (W)
  264    torque (N·m)
  268–283 tire_temp FL/FR/RL/RR (°F bruts → convertis en °C dans to_dashboard_dict)
  284    boost (psi)
  288    fuel (0–1)
  296–311 best_lap_time, last_lap_time, cur_lap_time, cur_race_time (s)
  312    lap_no (uint16)
  315–319 accel/brake/clutch/handbrake/gear (uint8)
  320    steer (int8, -127..127)
  322    norm_ai_brake_diff (int8)
```

**Méthodes de `Packet` :**
- `speed_kmh()` → `speed * 3.6`
- `rpm_pct()` → fraction 0–1 entre idle et max RPM
- `to_dict()` → tous les champs bruts
- `to_dashboard_dict()` → payload WebSocket allégé (voir section dédiée)

---

### `buffer.py`
Buffer circulaire `deque(maxlen=1800)` partagé via singleton `buffer`.

- `push(pkt)` : ajoute un paquet, met à jour `_last_push` (monotonic)
- `is_fresh(timeout_s=2.0)` : `True` si un paquet est arrivé dans les 2 dernières secondes
- `latest()` : dernier paquet reçu (`None` si buffer vide)
- `last_n(n)` : les N derniers paquets

---

### `udp_listener.py`
`asyncio.DatagramProtocol` créé par `loop.create_datagram_endpoint()`.

`datagram_received()` fait **uniquement** :
1. `parse(data)` → `Packet`
2. `buffer.push(pkt)` (O(1), non-bloquant)
3. `recorder.record(data, pkt)` → `queue.put_nowait()` (non-bloquant)

---

### `session_recorder.py`
Enregistrement des sessions de jeu en base de données.

**Cycle de vie d'une session :**
```
is_race_on=1 → _open_session() → INSERT INTO sessions
  → paquets accumulés dans _batch[]
  → _flush_loop() flush toutes les DB_FLUSH_INTERVAL secondes
  → _check_lap_boundary() insère les tours détectés
is_race_on=0 × 60 fois (≈1 s) → _close_session()
  → flush final du batch
  → mark_best_lap()
  → UPDATE sessions SET ended_at=…
```

**Constantes :**
- `_RACE_OFF_GRACE = 60` paquets consécutifs sans `is_race_on` avant fermeture

---

### `ws_server.py`
Broadcast WebSocket à `WS_RATE_HZ` Hz (30 Hz par défaut).

**Logique :**
1. Si le dernier paquet est `fresh` → envoie `to_dashboard_dict()`
2. Si `_was_fresh` était `True` → envoie `{"connected": false}` une seule fois
3. Sinon → silencieux (pas de données, pas de bruit)

Chaque client reçoit son envoi en `ensure_future` indépendant avec timeout 1,5 s.
Un client mort est retiré automatiquement sans impacter les autres.

---

### `rest_api.py` — Endpoints

| Méthode | URL | Description |
|---------|-----|-------------|
| `GET` | `/api/status` | État du serveur (connecté, session active…) |
| `GET` | `/api/snapshot` | Dernier paquet complet (tous champs bruts) |
| `GET` | `/api/sessions` | Liste des sessions (`?limit=200`) |
| `GET` | `/api/sessions/{id}` | Session + laps + bornes temporelles |
| `PATCH` | `/api/sessions/{id}` | Renommer ou marquer comme favori |
| `DELETE` | `/api/sessions/{id}` | Supprimer une session |
| `GET` | `/api/sessions/{id}/packets` | Paquets décodés pour replay (`?limit=360000`) |
| `GET` | `/api/presets` | Liste des presets de disposition (`{"presets":[{id,name,items,created,updated}]}`) |
| `POST` | `/api/presets` | Crée un preset `{name, items}` (nom dédoublonné automatiquement) |
| `PUT` | `/api/presets/{id}` | Renomme et/ou remplace les modules `{name?, items?}` |
| `DELETE` | `/api/presets/{id}` | Supprime un preset |
| `GET` | `/api/presets/{id}/export` | Fichier `.fh6preset.json` (`{"format":"fh6-telemetry-preset","version":1,name,items}`) |
| `POST` | `/api/presets/import` | Importe un fichier exporté (validation stricte, renvoie le preset créé) |
| `GET` | `/api/sessions/{id}/export` | Export CSV de toute la télémétrie de la session (téléchargement, 360 000 lignes max) |

---

### `db.py` — Schéma SQLite

```sql
sessions (
  id INTEGER PRIMARY KEY,
  started_at INTEGER,   -- epoch ms
  ended_at INTEGER,     -- epoch ms
  car_ordinal INTEGER,
  car_class INTEGER,    -- 0=D 1=C 2=B 3=A 4=S1 5=S2 6=X
  car_pi INTEGER,       -- 100–999
  packet_count INTEGER,
  duration_ms INTEGER,
  best_lap_ms INTEGER,
  label TEXT,
  bookmarked INTEGER    -- 0 ou 1
)

telemetry (
  session_id INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
  t_ms INTEGER,         -- timestamp UDP (jeu)
  payload BLOB          -- paquet brut tel que reçu (≥ 323 octets)
  INDEX (session_id, t_ms)
)

laps (
  id INTEGER PRIMARY KEY,
  session_id INTEGER REFERENCES sessions(id),
  lap_number INTEGER,
  lap_time_ms INTEGER,
  start_t_ms INTEGER,
  end_t_ms INTEGER,
  is_best INTEGER       -- 1 = meilleur tour
  INDEX (session_id)
)
```

WAL mode activé ; `PRAGMA synchronous=NORMAL` pour performance.

---

## Payload WebSocket — `to_dashboard_dict()`

Champs envoyés par le serveur à chaque tick WebSocket (30 Hz) :

| Clé | Type | Source | Description |
|-----|------|--------|-------------|
| `ts` | int | `timestamp_ms` | Timestamp jeu (ms) |
| `race` | int | `is_race_on` | 1 = en course, 0 = pause/menu |
| `speed_kmh` | float | `speed * 3.6` | Vitesse (km/h) |
| `rpm` | int | `current_engine_rpm` | Régime actuel |
| `rpm_max` | int | `engine_max_rpm` | Régime maxi du moteur |
| `gear` | int | `gear` | Rapport (0=N, 1–9, 10=R) |
| `throttle` | int | `accel` | Gaz (0–255) |
| `brake` | int | `brake` | Frein (0–255) |
| `clutch` | int | `clutch` | Embrayage (0–255) |
| `steer` | int | `steer` | Volant (-127..127) |
| `boost` | float | `boost` | Pression turbo (psi) |
| `fuel` | float | `fuel` | Carburant (0–1) |
| `g_lat` | float | `accel_x / 9.81` | G latéral (+ = vers la gauche) |
| `g_lon` | float | `accel_y / 9.81` | G longitudinal (+ = vers l'avant) |
| `susp` | float[4] | `norm_susp_*` | Débattement normalisé FL/FR/RL/RR (0–1) |
| `tire_temp` | float[4] | `tire_temp_*` | Températures pneus FL/FR/RL/RR — **converties °F→°C** via `_f2c()` (FH6 transmet en °F) |
| `tire_slip` | float[4] | `tire_combined_slip_*` | Glissement combiné FL/FR/RL/RR |
| `slip_ratio` | float[4] | `tire_slip_ratio_*` | Ratio de glissement FL/FR/RL/RR |
| `smash_vel` | float | `abs(smashable_vel_diff)` | Intensité d'impact (m/s) |
| `power_cv` | int | `power / 735.5` | Puissance en chevaux-vapeur (CV) |
| `torque` | float | `torque` | Couple (N·m) |
| `ang_vel_y` | float | `ang_vel_y` | Vitesse angulaire de lacet (rad/s) |
| `ai_brake` | int | `norm_ai_brake_diff` | Différentiel ABS (-127..127) |
| `pos` | float[3] | `position_x/y/z` | Position 3D (m) |
| `lap` | int | `lap_no` | Numéro de tour |
| `lap_cur` | float | `cur_lap_time` | Temps tour en cours (s) |
| `lap_best` | float | `best_lap_time` | Meilleur tour (s) |
| `lap_last` | float | `last_lap_time` | Tour précédent (s) |
| `race_time` | float | `cur_race_time` | Temps de course total (s) |
| `race_pos` | int | `race_pos` | Position en course |
| `car_ordinal` | int | `car_ordinal` | ID de la voiture |
| `car_class` | int | `car_class` | Classe (D=0 … X=6) |
| `car_pi` | int | `car_pi` | Indice de performance (100–999) |

**Message de déconnexion** (une seule fois quand le flux s'arrête) :
```json
{ "connected": false }
```

---

## Frontend — système de widgets

### Cycle de vie d'un widget

```js
class MonWidget {
  static id = 'mon-widget';          // clé dans LAYOUTS / WIDGETS
  static defaultOpts = {};           // options configurables

  constructor(el, opts = {}) {       // el = div container injecté dans la grille
    // Initialisation DOM, canvas, état
  }

  update(data) {                     // appelé à chaque paquet WS (30 Hz live)
    // data = to_dashboard_dict() ou paquet replay
  }

  dispose() {                        // appelé lors du changement de layout
    // Nettoyage timers, observers, listeners
  }
}
```

### Canvas responsive

```js
import { setupCanvas } from '../widget-base.js';

this._cv = setupCanvas(this._el);   // retourne { canvas, ctx, dpr }
// ResizeObserver intégré : redessine automatiquement quand le container change de taille
```

### Liste des 17 widgets

| ID | Fichier | Taille défaut | Données utilisées |
|----|---------|--------------|-------------------|
| `speedometer` | speedometer.js | 4×4 | `speed_kmh` — jauge analogique, sélecteur max : 200/250/300/320/400/450 km/h |
| `speed-digital` | speed-digital.js | 2×2 | `speed_kmh`, `gear` — affichage numérique + rapport + barre de couleur |
| `tachometer` | tachometer.js | 6×4 | `rpm`, `rpm_max` |
| `gear` | gear.js | 2×4 | `gear` |
| `inputs` | inputs.js | 4×2 | `throttle`, `brake`, `clutch`, `steer` |
| `lap-timer` | lap-timer.js | 4×2 | `lap`, `lap_cur`, `lap_best`, `lap_last`, `race_time` |
| `gmeter` | gmeter.js | 3×3 | `g_lat`, `g_lon` — portée ±3,5 G |
| `tire-temps` | tire-temps.js | 3×3 | `tire_temp[4]` |
| `suspension` | suspension.js | 3×3 | `susp[4]` |
| `engine` | engine.js | 3×3 | `power_cv`, `torque`, `boost`, `fuel` — module moteur unifié |
| `minimap` | minimap.js | 4×4 | `pos[3]` |
| `traces` | traces.js | 8×3 | `speed_kmh`, `throttle`, `brake`, `rpm` |
| `aids` | aids.js | 4×2 | `throttle`, `brake`, `slip_ratio`, `ang_vel_y`, `ai_brake`, `rpm`, `speed_kmh`, `gear` |
| `damage` | damage.js | 3×2 | `smash_vel` |
| `mech-stress` | mech-stress.js | 4×3 | `rpm`, `rpm_max`, `tire_temp`, `susp`, `tire_slip` |
| `shift-lights` | shift-lights.js | 12×1 | `rpm`, `rpm_max` |
| `traces` | traces.js | 8×3 | historique glissant |

### Détails des nouveaux widgets (ajoutés en session)

#### `shift-lights`
12 LEDs reproduisant un bandeau MoTec/MOTEC7CE.
- Plage active : 70 % → 97 % du régime
- Couleurs : 4 vertes → 3 jaunes → 3 oranges → 2 rouges
- Flash toutes LEDs quand RPM ≥ 98,5 % (interval 120 ms)

#### `engine` — module moteur unifié
Quatre barres horizontales (remplace les anciens `power-torque` et `boost-fuel`) :
- `power_cv` en CV (1 CV = 735,5 W) — barre relative au max de session
- `torque` en N·m — barre relative au max de session
- `boost` en psi — échelle fixe 0–25
- `fuel` en % — vert → orange (<30 %) → rouge (<15 %)

#### `aids` — Détection des aides actives
| Aide | Condition de déclenchement | Maintien |
|------|---------------------------|----------|
| ABS | `brake > 20 && abs(ai_brake) > 2` | 400 ms |
| TC | `throttle > 80 && slip_ratio_arrière > 0,05` | 400 ms |
| ESP | `speed > 20 && abs(ang_vel_y) > 0,4 && slip_arrière > slip_avant × 1,4 && slip_arrière > 0,1` | 400 ms |
| LC | `speed < 8 && throttle > 180 && rpm > rpm_max × 0,5 && gear ≤ 1` | 400 ms |

#### `damage` — Historique des collisions
- Seuil de détection : `smash_vel > 3,0 m/s`
- Debounce : 800 ms entre deux impacts
- Score d'impact : <8 m/s → 1 pt, <15 → 2 pts, <30 → 5 pts, <50 → 10 pts, ≥50 → 20 pts
- 8 derniers impacts conservés en mémoire, score total sur 100

#### `mech-stress` — Proxy de stress mécanique
4 indicateurs temps réel sans données de composants directes :
| Indicateur | Source | Seuils |
|-----------|--------|--------|
| MOTEUR (RPM) | `rpm / rpm_max` | warn 85 %, crit 95 % |
| PNEUS (°C) | `tire_temp` | froid <55, optimal 55–95, chaud >115 |
| SUSP Δ (asymétrie) | différence AV–AR des débattements | warn 0,15, crit 0,30 |
| TRANSMISSION | `tire_slip` combiné max | warn 0,5, crit 0,8 |

#### `gmeter` — Convention de signe FH6
Le point suit le **vecteur d'accélération** : accélère → haut (F), freine → bas (B),
virage → côté du virage (G/D). Les signes bruts FH6 sont inversés par rapport à
cette convention, on négocie donc les deux axes :
```js
dx = -g_lat * r   // axe latéral inversé
dy = -g_lon * r   // axe longitudinal inversé (canvas Y down)
```

---

## Presets perso (placement libre, partagés)

Les presets perso sont enregistrés **côté serveur** dans `data/presets.json` (`backend/presets.py` : `PresetStore`, écriture atomique, fichier abîmé mis de côté en `presets.corrupt-<ts>.json`), donc partagés entre tous les appareils. Un module = `{id, x, y, w, h}` sur 12 colonnes (validation pydantic : identifiant `[a-z0-9-]{1,32}`, `x+w ≤ 12`, `h ≤ 20`, `y < 200`) ; limites : 200 presets, 60 modules, nom de 60 caractères.

Frontend : `shared/grid.js` (fonctions pures : `placeStyle`, `collides`, `findFreeSpot`, `packFlow` qui convertit un ancien placement « dans l'ordre » en positions, `normalizeItems` ; testé avec Node dans `tests/js/grid.test.mjs`), `shared/presets.js` (API + liste déroulante + reprise des anciens `fh6.custom.customN` du navigateur), `shared/preset-manager.js` (fenêtre « Mes presets »), `dashboard.js` (éditeur : déplacement libre avec case fantôme, redimensionnement sans chevauchement, enregistrement auto après 500 ms, resynchronisation au retour sur l'onglet). La clé du preset affiché est `p:<id>` (ou une clé prédéfinie comme `gt`) dans `localStorage` (`fh6.dashboard`, propre à chaque appareil). Les presets prédéfinis (`layouts.js`) n'ont pas de x/y (placement dans l'ordre) ; en éditer un en crée une copie convertie par `packFlow`. Un preset perso utilise toujours la grille de 12 colonnes (`.dashboard.free`), quelle que soit la largeur d'écran.

## Layouts

Définis dans `frontend/layouts.js`. Chaque layout est un tableau d'items `{ id, w, h }` en grille 12 colonnes.

| Layout | Description |
|--------|-------------|
| `gt` | Dashboard polyvalent route/circuit |
| `f1` | Focalisé piste : tachy large, pas de minimap |
| `rally` | G-mètre et suspension mis en avant |
| `drag` | Tachy et rapport géants, pas de pneus |
| `diagnostic` | Tous les widgets, format compact |
| `racing_sprint` | MOD7CE : shift-lights + 3 lignes, 10 widgets |
| `racing_endurance` | Gestion pneus/carburant/dégâts |
| `racing_cockpit` | Style MFD F1 : stress mécanique + aides |
| `custom1/2/3` | Layouts éditables, items stockés dans `localStorage` |

---

## Thèmes

5 fichiers CSS dans `frontend/themes/` (liste dans `layouts.js` : `THEMES`, `THEME_LABELS`, `DEFAULT_THEME`) :
- `overflow92` — **thème par défaut des nouveaux utilisateurs** : charte OverFlow92 (nuit #04101C, holo #4CC9FF, or #F5B53C, vert piste #7EE06A ; rouge #FF3B4E réservé aux alertes et au point « En direct » via `--live`), cartes à coin coupé (clip-path + diagonale en `::after`), polices Exo 2 (`--font-title`) et Share Tech Mono (`--font-mono`), chiffres proportionnels à la carte (`container-type: size`, `cqmin`)
- `sober` — noir/gris professionnel
- `neon` — cyan/magenta sur fond sombre
- `retro` — ambre sur fond très sombre, style vintage
- `f1` — rouge/blanc sur fond noir, style Ferrari MFD

Variables CSS principales : `--bg`, `--bg-elev`, `--text`, `--accent`, `--accent-2`, `--good`, `--warn`, `--danger`, `--live`, `--font-mono`.

Le thème est choisi par `shared/theme-boot.js` (script classique dans le `<head>`, avant l'affichage) : thème enregistré dans `localStorage` (`fh6.dashboard`) sinon `DEFAULT_THEME`. Polices : `shared/fonts.css` (`@font-face` vers `frontend/fonts/`, licences OFL jointes). Les widgets canvas lisent les couleurs et la police avec `themeVar()`. Un test (`tests/test_theme.py`) vérifie que chaque thème listé, les polices et le logo existent.

---

## Ajouter un nouveau widget

1. Créer `frontend/widgets/mon-widget.js` :
```js
export class MonWidget {
  static id = 'mon-widget';

  constructor(el, opts = {}) {
    this._el = el;
    el.classList.add('widget');
    el.innerHTML = '<div class="widget-title">Mon Widget</div>';
    // ... initialisation canvas ou DOM
  }

  update(data) {
    // data.speed_kmh, data.rpm, etc.
  }

  dispose() {
    // nettoyage timers/observers
  }
}
```

2. Importer et enregistrer dans `frontend/dashboard.js` :
```js
import { MonWidget } from './widgets/mon-widget.js';
// Dans WIDGETS :
[MonWidget.id]: MonWidget,
// Dans ALL_WIDGET_DEFS :
{ id: MonWidget.id, label: 'Mon Widget', defaultW: 3, defaultH: 3 },
```

3. Faire la même chose dans `frontend/replay.js`.

4. Ajouter au(x) layout(s) souhaité(s) dans `layouts.js` :
```js
{ id: 'mon-widget', w: 3, h: 3 },
```

5. Si le widget nécessite de nouvelles données UDP, les ajouter dans `backend/packet_format.py` → `to_dashboard_dict()` et redémarrer le serveur.

---

## Outils de développement

### Mode démo (intégré à l'exécutable)
`backend/demo.py` (`DemoFeeder`) pousse des paquets simulés (même générateur que le faux émetteur) **directement dans le buffer**, sans passer par l'enregistreur : aucune fausse session en base. `buffer.push(pkt, demo=True)` ; `buffer.real_fresh()` permet à la démo de se taire quand un vrai paquet UDP arrive ; `buffer.is_demo()` ajoute `"demo": true` au payload WebSocket (badge « DÉMO » dans le dashboard). Bouton dans `desktop_app.py`.

### Fake Transmitter
```bash
# Session infinie à 60 Hz
python -m tools.fake_transmitter --hz 60

# Session limitée
python -m tools.fake_transmitter --hz 60 --duration 60

# Vers un autre host
python -m tools.fake_transmitter --host 192.168.1.10 --port 5300
```

Le transmetteur simule des tours complets (≈ 20 à 21,5 s, compteur de tours, dernier et meilleur tour cohérents) et : accélérations, freinages, changements de rapport, variation de régime, températures pneus, glissades TC/ABS, yaw ESP, impacts à t%60=15 s (8 m/s) et t%60=45 s (35 m/s).

### Logs serveur
Le serveur loggue à la console. Niveaux utiles :
- `INFO` : connexions WS, ouverture/fermeture de sessions, détection de tours
- `DEBUG` : clients WS retirés (timeout), paquets recorder droppés
- `WARNING` : fermeture de session par inactivité
- `ERROR`/`EXCEPTION` : erreurs inattendues (reprises automatiquement)

---

## Performance

| Mécanisme | Valeur | Raison |
|-----------|--------|--------|
| Buffer UDP → WS | asyncio.Queue(600) | ~10 s à 60 Hz, drop silencieux si plein |
| Flush DB | toutes 2 s | Évite N insertions par seconde |
| Race-off grace | 60 paquets | ~1 s à 60 Hz avant fermeture de session |
| WS send timeout | 1,5 s | Client mort retiré sans bloquer les autres |
| Cadence WS | 30 Hz | Suffisant pour le visuel, moitié de la charge UDP |
