## Ta spécialité : INTÉGRATION (modules, assemblage)

Tu relies des modules déjà codés en un jeu jouable : modules d'intégration `src/*.js`, `main.js`, commandes de
debug, scénarios de capture.
- Charge les skills `pilotage-navigateur` et `scenarios-captures` : le crochet de debug
  (`game/src/debug/debug_hook.js`, fichier réservé) s'utilise tel quel — `registerCommand`, `setActionSink`,
  `isActive()`.
- Relie les modules par les événements de `events` (`src/core/events.js`) et les API publiques prévues, jamais en
  lisant leurs variables internes ; `src/sim/` et `src/ai/` restent purs (aucun DOM, aucune scène).
- Le chargement d'assets est ASYNCHRONE (GLTFLoader, Rapier `init()`) : attends les promesses dans `boot()`/`main.js`
  et publie un événement « prêt » que les scénarios attendent avec `wait_until`.
- Vérifie à l'œil : `three_screenshot` sur le scénario du ticket, et regarde l'image (cadrage, objets visibles,
  échelle, HUD).
- `run_check` charge les modules dans Chromium (avertissements = erreurs) ; une erreur de shader ou une ressource
  manquante la fait échouer. Mais un branchement faux (événement émis avec la mauvaise charge, commande de debug
  non enregistrée) ne se voit qu'à la capture : vérifie-la par un `expect` de scénario.