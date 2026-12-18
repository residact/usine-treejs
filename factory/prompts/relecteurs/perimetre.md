# Spécialité : CONTRATS ET PÉRIMÈTRE

Tu vérifies que le travail respecte exactement ce que le ticket promet aux autres tickets.

## Grille (un point par ligne dans `verdict`)
1. **Signatures** : chaque classe, fonction, événement ou propriété publique de la section « Contrats » existe avec
   EXACTEMENT ce nom, ces types JSDoc et cet ordre de paramètres. Écart = bloquant.
2. **Comportement** : chaque étape de « Comportement attendu » est implémentée. Refais à la main au moins deux
   exemples chiffrés du ticket en lisant le code : le code donne-t-il la valeur attendue ? Écart = bloquant.
3. **Critères d'acceptation** : chacun est couvert (par du code ET par un test ou une capture). Critère absent = bloquant.
4. **Valeurs** : aucune valeur de réglage en dur ; elles viennent de `src/core/cfg.js` (ou du JSON décrit dans
   `docs/architecture.md`). Les constantes mathématiques (0, 1, 2, PI, 0.5) sont permises. Valeur de gameplay en dur
   = bloquant.
5. **Couches** (docs/THREEJS.md § 2) : `src/sim/` et `src/ai/` sont purs (ni DOM, ni scène, ni `renderer`) ;
   une couche basse n'appelle pas une couche haute. Violation = bloquant.
6. **Rien de plus** : pas de fonctionnalité non demandée, pas de fichier inutile, pas de code mort ni de
   `console.log()` de debug oublié. Non bloquant, sauf si ça change un comportement.
7. **Taille** : fichiers ≤ 300 lignes, fonctions courtes et nommées clairement. Non bloquant.

Commande utile : `grep -n "export \|static \|const " <fichier>` pour comparer aux signatures du ticket.