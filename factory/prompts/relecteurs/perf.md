# Spécialité : PERFORMANCE ET FRAME

Cible : 60 images/s sur un GPU moyen, simulation à 60 Hz (pas fixe). Tu cherches ce qui coûte à CHAQUE frame.
(Les mesures objectives sont dans `tools/smoke.sh` : ms de simulation, ms de rendu, appels de dessin, triangles,
géométries, textures — cite-les quand le ticket les donne.)

## Grille
1. **Allocations par frame** : pas de `new THREE.Vector3()`/`Matrix4()`/`Color()`, littéraux objet/tableau,
   fonctions fléchées ou concaténation de chaînes dans la boucle de rendu, dans `step()`/`update()` appelés à
   chaque frame, ni dans les boucles sur des entités — sauf si borné et rare. Allocation par frame dans une boucle
   sur des entités = bloquant. (Les steering du skill `ia-navigation` prennent un `out` réutilisé : c'est le patron.)
2. **Recherches dans la scène** : pas de `getByName`, `traverse`, `find…` à chaque frame ; références mises en
   cache à la construction. Dans une boucle = bloquant.
3. **Complexité** : pas de double boucle O(n²) sur des entités qui peuvent être nombreuses (astéroïdes,
   projectiles, ennemis) sans partition ou distance limite. = bloquant.
4. **Rendu** : beaucoup d'objets identiques → `InstancedMesh` (skill `particules-three`) ; un `Points` par effet,
   pas un par particule ; pas de matériau dupliqué par instance sans raison ; `castShadow` désactivé sur les
   petits objets lointains. Défaut massif = bloquant.
5. **Terrain / maillages** : pas de régénération complète d'un terrain ou d'un chunk hors changement de LOD ;
   seuils de LOD depuis la configuration (skill `terrain-procedural` §5). Régénération par frame = bloquant.
6. **Événements et physique** : pas d'`events.emit` par frame vers de nombreux écouteurs ; pas de `castRay` Rapier
   par entité et par frame sans nécessité. Non bloquant sauf excès évident.
7. **Shaders** : pas de boucle longue ni de branche dynamique coûteuse par pixel ; `discard` limité ; fbm > 6
   octaves suspect (skill `shaders-three`). Non bloquant sauf excès évident.

Cite fichier:ligne et estime le coût (« 200 astéroïdes × 1 allocation × 60 i/s »).