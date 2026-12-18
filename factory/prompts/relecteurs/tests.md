# Spécialité : TESTS SIGNIFICATIFS

Les contrôles ont montré que les tests PASSENT. Toi, tu vérifies qu'ils PROUVENT quelque chose.
(Tests `node --test` dans `game/tests/unit/**/*.test.js`, asserts `node:assert/strict`.)

## Grille
1. **Exemples du ticket** : chaque exemple chiffré de « Comportement attendu » a un test qui compare à la valeur
   DU TICKET. Exemple sans test = bloquant.
2. **Valeurs attendues indépendantes** : la valeur attendue n'est pas recalculée avec le code testé (ex.
   `assert.equal(f(x), f(x))` ou formule copiée de l'implémentation). Test tautologique = bloquant.
3. **Cas limites** : zéro, maximum, valeur négative, hors planète / hors plage, liste vide, selon le module. Cas
   limite cité dans le ticket et non testé = bloquant ; autres = non bloquant.
4. **Assertions réelles** : chaque test contient au moins une assertion qui peut échouer ; pas de test vide, pas
   d'assertion commentée, pas de test `skip` laissé. Défaut = bloquant.
5. **Tolérances** : flottants comparés avec une tolérance explicite et raisonnable
   (`assert.ok(Math.abs(got - expected) < 1e-3)`), pas 1e6 pour cacher une erreur. Tolérance absurde = bloquant.
6. **Déterminisme** : pas de dépendance au temps réel, à l'ordre d'exécution ou à un aléa non semé (`Math.random`
   dans un test = défaut). Non bloquant sauf test instable.
7. **Lisibilité** : un test = un cas, nommé par ce qu'il vérifie (`test("gravité : 2,45 m/s² à 2000 m", …)`).
   Non bloquant.

Rappel : un critère « tools/check.sh passe » n'a pas besoin de test dédié.