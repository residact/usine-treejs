---
titre: Scénarios de capture et commandes de debug (jeu Three.js)
description: Pour écrire un scénario game/scenarios/*.json, enregistrer des commandes de debug dans le jeu (debug_hook.js) et obtenir des captures (three_screenshot, tools/screens.sh, contrôle « captures » d'un ticket) ; ce qui fait une capture utile au relecteur visuel.
fichiers: ["game/scenarios/**", "game/src/debug/**", "game/src/*.js"]
mots: [scénario, scenario, capture, screenshot, debug_hook, registerCommand, screens.sh, three_screenshot, "commande de debug"]
---
Vérifié contre le VRAI `template/game/src/debug/debug_hook.js` et `tools/screens.sh` (Chromium headless +
SwiftShader) : le format ci-dessous est celui que le crochet de debug exécute. Le pilote technique complet
(console, smoke, `window.__game`/`__usine`, lancements) : skill `pilotage-navigateur`. Source :
`game/src/debug/debug_hook.js` (fichier réservé : on ne le modifie pas, on l'utilise).

## La chaîne
1. Le jeu enregistre des commandes : `debugHook.registerCommand("nom", fn)` (dans un module d'intégration
   `src/*.js` ou le `createGame` de `main.js`, JAMAIS dans `src/sim/` ni `src/ai/` — c'est du DOM/rendu).
2. Un scénario JSON dans `game/scenarios/<nom>.json` attend, appelle, vérifie, capture.
3. On le joue : outil `three_screenshot` (rend jusqu'à 4 images, les REGARDER), ou
   `tools/screens.sh [--out DOSSIER] game/scenarios/a.json…` (PNG + `DOSSIER/<nom>.log`, défaut `.cache/shots/`).
   Pour un ticket, le champ `captures:` liste les scénarios : le contrôle « captures » (`gates` de `usine.yaml`)
   les joue dans `.cache/shots/<ticket>/` et le relecteur visuel regarde les PNG.
4. Code de sortie : 0 = toutes les étapes passées ; 1 = étape en échec (message `[debug] …` dans le log) ;
   2 = délai dépassé (`max-seconds`, défaut 120). Rendu 1280×720 en SwiftShader : lent, quelques secondes par
   scénario — garder les scènes légères. L'interface DOM/CSS (HUD) est capturée AVEC le rendu.

## Format du scénario (exécuté par debug_hook.js)
```json
{
  "steps": [
    {"wait_frames": 30},
    {"call": "teleport", "args": [0, 1200, 0]},
    {"expect": "ship_hull", "equals": 100},
    {"expect": "player_speed", "min": 10, "max": 82},
    {"press": "thrust", "seconds": 0.5},
    {"call": "hold", "args": ["thrust", 2]},
    {"wait_until": "terrain_ready", "equals": true, "timeout": 30},
    {"wait_seconds": 1.5},
    {"screenshot": "vue-espace"}
  ]
}
```
- Une étape = un objet avec UNE de ces clés :

| Étape | Effet (debug_hook.js) |
|---|---|
| `{"wait_frames": n}` | attend n images de rendu |
| `{"wait_seconds": s}` | attend s secondes (minuterie réelle) |
| `{"call": "cmd", "args": [...]}` | appelle la commande ; la valeur rendue est ignorée |
| `{"expect": "cmd", "equals": v}` | appelle et compare (`===` ; nombres à 1e-6 près) ; journalise `[debug] cmd = valeur` |
| `{"expect": "cmd", "min": a, "max": b}` | bornes incluses (une seule suffit) |
| `{"wait_until": "cmd", "equals"/"min"/"max": …, "timeout": s}` | rappelle la commande chaque image jusqu'à vrai ; défaut 30 s |
| `{"press": "action", "seconds": s}` | appuie sur une action pendant s (défaut 0,2), BLOQUE pendant ce temps |
| `{"call": "hold", "args": ["action", s]}` | appuie s secondes SANS bloquer (commande intégrée au crochet) |
| `{"screenshot": "nom"}` | écrit `<dossier>/nom.png` (HUD compris), après 2 images d'attente |

- `press`/`hold` passent par le récepteur d'actions du jeu (`debugHook.setActionSink` → `actions.feed`) : comme
  une vraie touche. L'action doit être déclarée par l'architecture (`src/core/actions.js`).
- Une étape inconnue (« étape inconnue »), une commande absente (« commande de debug inconnue : nom ») ou une
  attente fausse (« attente count : obtenu 0, attendu 9 ») arrête le scénario en code 1 : les captures suivantes
  ne sont pas prises. Une exception non attrapée ou une erreur WebGL/shader fait aussi échouer.
- Pas de clé « scène » : le scénario joue le jeu PRINCIPAL (URL `?scenario=/scenarios/<nom>.json`). Pas de
  `Vector3` en JSON : passer `x, y, z` séparés. Le JSON n'est pas vérifié par `run_check` : une faute de syntaxe
  ne donne « scénario illisible » qu'au lancement.

## Côté jeu : enregistrer des commandes (vérifié contre le gabarit)
```js
// Dans un module d'intégration (src/flight.js) ou main.js, après la création du jeu :
import { debugHook } from "./debug/debug_hook.js";

debugHook.setActionSink((action, pressed) => game.actions.feed(action, pressed));
debugHook.registerCommand("teleport", (x, y, z) => game.state.ship.position.set(x, y, z));
debugHook.registerCommand("ship_hull", () => game.state.ship.hull);
debugHook.registerCommand("frame_count", () => game.state.frame);
debugHook.registerCommand("terrain_ready", () => game.state.terrainReady);
```
- Commande de lecture = rend un `boolean`, `number` ou `string` comparable à `equals`/`min`/`max`.
- Commande d'action = ne rend rien, paramètres simples (`number`, `string`, `boolean`).
- Noms en `snake_case`, stables : d'autres scénarios en dépendent. Les documenter dans `docs/architecture.md`.
- `debugHook.isActive()` est vrai pendant un scénario : couper menus, capture de souris, cinématiques, aléatoire
  non semé. `game.advance(n)` dans une commande rend les scénarios déterministes (rend n images sans attendre
  l'horloge — c'est ce que font smoke et les scénarios).

## Faire une capture utile (le relecteur visuel la juge)
- Caméra explicite (position/lookAt dans `Cfg.Camera` ou une commande qui la place) ; lumière
  (`DirectionalLight` + ambiante) : sans elles, tout est noir.
- Le fond par défaut est la couleur d'effacement du renderer (`Cfg.Render.CLEAR_COLOR`) : ajouter ciel/éclairage
  (`makeSky`, skill `shaders-three` recette 4) si le fond compte.
- Attendre que le monde soit prêt : `wait_until` sur une commande (`terrain_ready`, `frame_count`), pas un
  `wait_seconds` au hasard. Le navigateur headless ne rend RIEN tant que la première image n'a pas tourné :
  `wait_frames` avant toute capture.
- Une capture par point de vue à juger, nommée par ce qu'elle montre (`vaisseau-face`, `hud-degats`), pas `shot1`.
- Un `expect` AVANT la capture prouve l'état (position, vitesse, PV) : l'image seule ne suffit pas au relecteur.
- Regarder vraiment l'image renvoyée par `three_screenshot` : objet visible, cadré, couleurs attendues, pas
  d'écran noir/uniforme. SwiftShader : couleurs et ombres un peu ternes qu'un vrai GPU, c'est normal.

## Lancement à la main (rare)
`tools/screens.sh --out .cache/shots/essai game/scenarios/demo.json` — accepte `game/scenarios/x.json`,
`scenarios/x.json`. Arguments utilisateur vus par le crochet (après `--`) : `?scenario=…`, `max-seconds` (défaut
120). Ne jamais lancer Chrome soi-même : uniquement via `tools/*.sh` et les outils (`three_screenshot`,
`three_console`).