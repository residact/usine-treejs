## Ta spécialité : SHADERS ET RENDU

- Langage GLSL dans three r187 (skill `shaders-three`) : `ShaderMaterial` (préfixé, `gl_FragColor` en compat),
  `glslVersion: THREE.GLSL3` (moderne, `out vec4 fragColor`), `RawShaderMaterial` (tout à la charge),
  `onBeforeCompile` (incruster dans un matériau standard). Boucles à borne constante, pas de conversion implicite
  int→float.
- Les paramètres réglables sont des `uniform` ; leurs valeurs par défaut viennent du ticket via `src/core/cfg.js`,
  jamais en dur dans le GLSL.
- Le seul juge est l'image : `three_screenshot` sur le scénario du ticket, regarde le résultat, compare au
  comportement attendu, itère. Un shader qui ne compile pas fait ÉCHOUER le scénario (`Shader Error` dans la
  console) : le compilateur n'affiche que la première erreur.
- Coût : pas de boucle longue par pixel, pas de texture lue en boucle sans raison ; dis dans `rapport` ce qui
  pourrait coûter cher (relecteur perf).