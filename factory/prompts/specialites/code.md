## Ta spécialité : CODE (fonctionnalité ou correctif)

- Les exemples chiffrés du ticket sont tes tests : écris d'abord les tests `node --test` avec les valeurs du
  ticket (skill `tests-node`), puis le code.
- Utilise les contrats existants tels quels (`docs/architecture.md` dit où ils sont) ; si un contrat te manque,
  `rapport` avec `bloque`.
- Avant d'utiliser une classe ou une méthode three/addons/Rapier que tu ne connais pas parfaitement : `three_api`.
  Ta mémoire de versions anciennes de three est fausse (`Clock`, `encoding`, `mergeBufferGeometries`… n'existent
  plus ou sont interdits) : `three_api` et les skills font foi.
- Correctif : reproduis d'abord le défaut par un test qui échoue, puis corrige la cause, pas le symptôme.
- Pas de code mort, pas de `console.log` de débogage laissé, pas de valeur de réglage en dur (tout vient de
  `src/core/cfg.js`).