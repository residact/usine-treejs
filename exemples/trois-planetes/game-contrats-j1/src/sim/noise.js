// Bruit simplex 3D seeded (S1 § 3) : port de l'algorithme `simplex-noise` du jeu d'origine (D-21 — la pile
// Three.js n'embarque pas d'addon de bruit ; la version Godot utilisait FastNoiseLite). Pur et déterministe :
// même graine → même suite (le maillage des chunks et la sim recalculent chacun, D-03).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-04. Ne change aucune signature.

/**
 * Fonction de bruit : coordonnées quelconques → valeur dans [−1, 1].
 * @typedef {(x: number, y: number, z: number) => number} Noise3D
 */

/**
 * Crée un bruit simplex 3D seedé. La graine passe par une permutation dérivée de la graine (mulberry32 de
 * MathSim) : deux objets créés avec la même graine donnent la même suite, jamais avec deux graines différentes.
 * @param {number} _seed
 * @returns {Noise3D}
 */
export function createNoise3D(_seed) {
  console.error("non implémenté : ticket J1-04");
  return () => 0;
}
