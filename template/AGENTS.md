# Règles de code de {{NOM}} — pour tout agent ou humain

## Le jeu (`game/`, Three.js r187, servi en HTTP par `tools/web/serve.mjs`)
- **JavaScript ES2023, modules natifs, JSDoc typé** : les types sont vérifiés par `tsc --checkJs` (`game/tsconfig.json`).
  Les API inventées ou supprimées de three r187 sont des erreurs.
- 2 espaces, 120 colonnes, 300 lignes par fichier (`game/eslint.config.mjs`). `snake_case` pour les fichiers, classes `PascalCase`,
  fonctions et variables `camelCase`, constantes `UPPER_SNAKE_CASE`.
- **Aucune valeur de réglage en dur** : une seule source, `game/src/core/cfg.js` (`Cfg.Bloc.CLE_EN_SNAKE`, objets gelés).
- **Couches** : `src/core/` (contrats : cfg, types, événements, actions) ← `src/sim/` (logique **pure** : ni DOM, ni `renderer`,
  ni scène ; testable avec `node --test`) ← `src/world/`, `src/entities/`, `src/fx/`, `src/ui/`, `src/audio/`, `src/ai/`
  ← modules d'intégration `src/*.js` ← `main.js`.
- Communication montante par `events` (`src/core/events.js`). Pas de globales, sauf `window.__game` (pilotage de l'usine).
- Repère = glTF : Y haut, **+Z avant (nez)**, −X droite, mètres, radians. Temps : `THREE.Timer` (pas `Clock`, déprécié),
  pas de simulation fixe à 60 Hz sans `FixedStepper` et rendu interpolé.
- Ressources GPU : tout `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget` créé est `dispose()` à la fin ;
  le smoke test vérifie qu'il ne reste rien (`renderer.info.memory`).
- API : la référence est `.cache/three-api/` (three r187, `@types/three` de la même révision) et les skills de l'usine,
  pas la mémoire. Interdits : `Geometry`, `Face3`, `sRGBEncoding`, `outputEncoding`, `THREE.Math`, `Clock`,
  `useLegacyLights`, `examples/jsm/…` (écrire `three/addons/…`)… (liste complète : `tools/check.sh`, étape « noms obsolètes »).
- Tests : `game/tests/unit/` (sim pure, `node --test`). Scénarios de capture : `game/scenarios/`.

## Outillage installé (partagé par l'usine)
Three.js r187 + `@types/three`, Rapier (corps rigides, si besoin), TypeScript (`checkJs`), ESLint 10 — le tout dans `.tooling/`
(lié à la racine) ; chrome-headless-shell (WebGL logiciel SwiftShader) dans `.bin/` ; meshoptimizer (gltfpack) ;
Material Maker ; sculta (modèles 3D en script). Pas de bundler : `game/index.html` charge three par importmap,
`tools/web/serve.mjs` sert `/vendor/*` depuis `.tooling/node_modules`.

## Vérifier — le code décide, pas l'agent
- `tools/check.sh` : types (tsc), tests (node --test), ESLint, noms obsolètes, chargement de tous les modules dans
  Chromium headless (avertissements console = erreurs). Doit afficher `CHECK OK`.
- `tools/test.sh [fichier]` : tests seuls. `tools/screens.sh --out DIR scénario.json…` : captures (Chromium headless, HUD compris).
- `tools/smoke.sh [--out m.json]` : 60 images mesurées + déchet GPU après `dispose()`. `tools/console.sh [--eval expr]` :
  console, `renderer.info`, expression.
- `tools/jouer.sh [port]` : pour l'humain, sert le jeu et affiche l'URL.
- `tools/asset.sh fichier.sculta [nom]` : modèle 3D → `game/assets/models/<nom>.glb` + aperçu `.cache/assets/<nom>.png`.

## Fichiers réservés
`usine.yaml`, `tools/`, `tickets/`, `docs/`, `game/index.html`, `game/src/core/`, `game/src/debug/debug_hook.js`,
`.gitignore`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/` : seulement par un ticket `contrat`, `integration`
ou `architecture` qui les cite.

## Assistance IA externe (pi.dev, Gemini CLI, Claude Code, Codex, Antigravity…)
Un agent IA externe peut intervenir ponctuellement quand l'usine bloque ou régresse :
- Skills standards : `.agents/skills/usine-assist/SKILL.md` (général), `.agents/skills/usine-debloquer/SKILL.md` (ticket bloqué) — également sous `.claude/skills/`.
- CLI : `./tools/assist.sh status | ticket <ID> | create | claim <ID> | complete <ID> | release <ID> | escalate <ID>` (API HTTP `/api/assist/*`, `USINE_URL=http://127.0.0.1:4800`).
- **Tâche simple / localisée (1–4 fichiers)** → `./tools/assist.sh create --assign worker` : validée et prise en charge par les ouvriers de l'usine.
- **Tâche difficile / transversale / échecs répétés** → `./tools/assist.sh create --assign self` ou `claim <ID>` : worktree isolé dédié, vérifié par `tools/check.sh`, puis clôturé et fusionné proprement par `./tools/assist.sh complete <ID>`.
