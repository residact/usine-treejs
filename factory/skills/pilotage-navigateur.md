---
titre: Piloter le jeu en headless (Chromium + SwiftShader) — console, scénarios, captures
description: Pour lancer le jeu sans fenêtre, lire sa console, évaluer une expression JS, jouer un scénario et obtenir des captures — window.__game, window.__usine, debug_hook.js, tools/console.sh, tools/screens.sh, tools/smoke.sh, outils three_console et three_screenshot.
fichiers: ["game/scenarios/**", "game/src/debug/**", "game/src/main.js"]
mots: [headless, console.sh, screens.sh, smoke.sh, "__game", "__usine", debug_hook, scénario, capture, SwiftShader, CDP]
---
Le jeu est piloté par un Chromium headless (`chrome-headless-shell`, WebGL logiciel ANGLE + SwiftShader) sans
dépendance : `tools/web/browser.mjs` parle le DevTools Protocol. Rendu 1280×720, lent : quelques secondes par
scénario, garder les scènes légères. L'interface DOM/CSS (HUD) est capturée AVEC le rendu.

## Règle d'usage
| Besoin | Outil |
|---|---|
| Savoir si le code se charge, s'il y a des erreurs console / WebGL | `tools/console.sh` (outil `three_console`) |
| Voir le rendu, prouver un comportement en jeu | scénario + `tools/screens.sh` (outil `three_screenshot`, skill `scenarios-captures`) |
| Mesurer perfs et fuites GPU (géométries, textures, ms) | `tools/smoke.sh` |
| Tout vérifier avant de rendre un ticket | `run_check` (= `tools/check.sh`), puis `three_screenshot` |
| Logique pure (pas de rendu) | `three_test` (`node --test`) : plus rapide, pas de navigateur |

## `window.__game` et `window.__usine`
`main.js` publie l'objet de pilotage du jeu dans `window.__game` : `{ renderer, scene, camera, actions, events,
state, advance(count), start(), stop(), dispose() }`. `advance(n)` joue n images à 60 Hz SANS attendre l'horloge
(c'est ce que font smoke et les scénarios pour rester déterministes). Le navigateur pilote lit aussi
`window.__usine` : `{ done, code, failures }` — le résultat d'un scénario.

## `tools/console.sh` — lancer, écouter, évaluer
```bash
tools/console.sh                          # charge le jeu, 5 s, console + renderer.info
tools/console.sh --seconds 10 --eval "window.__game.state.frame"
tools/console.sh --scenario game/scenarios/demo.json
```
Sortie : erreurs et avertissements de console (les avertissements WebGL/shader font ÉCHOUER le contrôle, comme
dans `tools/check.sh`), `renderer.info` (render.calls, render.triangles, memory.geometries, memory.textures), et
la valeur de `--eval`. Erreurs fréquentes :
| Message | Cause | Que faire |
|---|---|---|
| `THREE.WebGLRenderer: … Context Lost` / rien ne rend | SwiftShader indisponible | ne pas contourner : c'est l'outillage de l'usine, signaler |
| `THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN` | position NaN dans un attribut | chercher le NaN en amont (division par zéro, normale non normalisée) |
| `Shader Error: …` (console) | GLSL invalide | le message donne la ligne ; skill `shaders-three` |
| `[debug] …` | messages du crochet de debug (scénario) | normaux pendant un scénario |

## Scénarios (`game/scenarios/<nom>.json`) et `tools/screens.sh`
1. Le jeu enregistre des commandes de debug : `debugHook.registerCommand("nom", fn)` (dans un module
   d'intégration ou le `_ready`-équivalent de la vue ; JAMAIS dans `src/sim/`).
2. Le scénario charge le jeu (URL `?scenario=/scenarios/<nom>.json`), attend, appelle, vérifie, capture.
3. On le joue : `tools/screens.sh [--out DOSSIER] game/scenarios/a.json [b.json…]` → PNG + `DOSSIER/<nom>.log`
   (défaut `.cache/shots/`). Outil ouvrier : `three_screenshot` (rend jusqu'à 4 images, les REGARDER).
   Code de sortie : 0 = toutes les étapes passées ; 1 = étape en échec (`[debug] …` dans le log) ; 2 = délai
   dépassé (`--max-seconds`, défaut 120).
4. Pour un ticket, le champ `captures:` liste les scénarios : le contrôle « captures » les joue dans
   `.cache/shots/<ticket>/` et le relecteur visuel regarde les PNG.

### Format du scénario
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

| Étape | Effet |
|---|---|
| `{"wait_frames": n}` | attend n images de rendu |
| `{"wait_seconds": s}` | attend s secondes (minuterie réelle) |
| `{"call": "cmd", "args": [...]}` | appelle la commande ; la valeur rendue est ignorée |
| `{"expect": "cmd", "equals": v}` | appelle et compare (`===` ; nombres comparés à 1e-6 près) |
| `{"expect": "cmd", "min": a, "max": b}` | bornes incluses (une seule suffit) ; imprime `[debug] cmd = valeur` |
| `{"wait_until": "cmd", "equals"/"min"/"max": …, "timeout": s}` | rappelle la commande chaque image jusqu'à vrai ; défaut 30 s |
| `{"press": "action", "seconds": s}` | appuie sur une action pendant s (défaut 0,2), BLOQUE pendant ce temps |
| `{"call": "hold", "args": ["action", s]}` | appuie s secondes SANS bloquer (commande intégrée) |
| `{"screenshot": "nom"}` | écrit `<dossier>/nom.png` (HUD compris) |

- `press`/`hold` passent par le récepteur d'actions du jeu (`actions.feed`) : comme une vraie touche ; l'action
  doit être déclarée par l'architecture (`src/core/actions.js`).
- Une étape inconnue (« étape inconnue »), une commande absente (« commande de debug inconnue ») ou une attente
  fausse (« attente count : obtenu 0, attendu 9 ») arrête le scénario en code 1 : les captures suivantes ne sont
  pas prises. Une exception non attrapée ou une erreur WebGL/shader pendant le scénario fait aussi échouer.
- Pas de `Vector3` en JSON : passer `x, y, z` séparés. Les nombres JSON sont des flottants.

## Côté jeu : enregistrer des commandes (vérifié)
```js
// Dans un module d'intégration (src/flight.js), après la création du jeu :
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
  non semé. `game.advance(n)` dans une commande rend les scénarios déterministes.

## `tools/smoke.sh` — perfs et fuites GPU
Charge le jeu, simule 60 images, mesure (ms de simulation, ms de rendu, appels de dessin, triangles, géométries,
textures) et vérifie qu'après `dispose()` il ne reste rien (`renderer.info.memory` à 0, `budgets.perf` de
`usine.yaml`). Un ouvrier qui ajoute du rendu doit le garder vert.

## Pièges
- `tools/screens.sh` sans scénario passe en console simple ; le navigateur headless ne rend RIEN tant que
  `game.start()` n'a pas tourné une image : attendre `wait_frames` avant toute capture.
- SwiftShader est 10 à 50× plus lent qu'un GPU : un scénario qui dépasse `--max-seconds` finit en code 2 ; réduire
  la scène ou le nombre d'images, pas le délai.
- Le fond par défaut est la couleur d'effacement du renderer : ajouter ciel/éclairage si le fond compte.
- Ne jamais lancer Chrome soi-même (`bash`, installation interdite) : uniquement via `tools/*.sh` et les outils.