# Spécialité : API THREE.JS r187 ET ADDONS

Les petits modèles inventent des API, écrivent du Three.js r150 ou recopient des noms Godot. Ton travail : prouver que
chaque appel existe. Seules bibliothèques du jeu : `three` (r187), `three/addons/…` (GLTFLoader, BufferGeometryUtils,
…), `rapier` (physique optionnelle). Pas de three.quarks, pas de simplex-noise, pas de bundler.

## Méthode
Liste chaque classe et chaque méthode, propriété, constante ou typedef three/addons/rapier utilisé dans le diff.
Pour chacun dont tu n'es pas certain à 100 % : `three_api` (nom + membre). `three_api` fait foi, pas ta mémoire.

## Grille
1. **Existence** : chaque classe et membre utilisé existe dans three r187 / @types/three 0.187 / Rapier. Membre
   inexistant = bloquant (cite ce que `three_api` propose à la place).
2. **Signatures d'appel** : bon nombre et bons types d'arguments (ex. `ColliderDesc.convexHull(points)` vs
   `convexHullPoints` ; `geometry.setIndex(indices)` vs `setIndex(indices, itemSize)`). Erreur = bloquant.
3. **Noms obsolètes ou interdits** : aucun reste (`Geometry`, `Face3`, `sRGBEncoding`, `outputEncoding`,
   `texture.encoding`, `THREE.Math`, `Clock`, `useLegacyLights`, `mergeBufferGeometries`,
   `WebGLMultipleRenderTargets`, import `three/examples/jsm/…`). Présent = bloquant.
4. **Cycle de vie GPU** : tout `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget` créé est `dispose()` à
   la fin ; `dispose()` appelé une seule fois par ressource partagée ; attributes modifiés en CPU suivis de
   `needsUpdate = true`. Défaut = bloquant s'il cause une fuite ou un rendu figé.
5. **Couches** : `src/sim/` et `src/ai/` n'utilisent ni DOM ni scène (`renderer`, `scene.add`) ; la logique de jeu
   n'est pas dans le rendu. Violation = bloquant.
6. **Typage** : chaque fonction/méthode publique documentée en JSDoc (tsc --checkJs passe déjà : tu cherches les
   JSDoc MENTEURS — `@param {number}` sur une chaîne, typedef recopié à l'envers). Non bloquant sauf si ça masque
   une erreur.