// Relief brut des planètes (S1 § 3, S1-01), sans aplanissement des bases. Pur et déterministe.
// Bruit : src/sim/noise.js (simplex seeded maison, D-21). Les DEUX objets de bruit par planète sont créés au
// premier appel puis toujours les MÊMES (déterminisme). Contrairement à la version Godot (graphe voxel
// partageant les mêmes bruit), ici le maillage des chunks échantillonne CE module : la concordance maillage /
// relief pur est structurelle (D-03) — le test vérifie quand même ≤ 0,5 m sur 200 directions.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-04. Ne change aucune signature.
import { Ids } from "../core/ids.js";

/**
 * @typedef {import("three").Vector3} Vector3
 * @typedef {import("./noise.js").Noise3D} Noise3D
 */

export class ReliefRawSim {
  /**
   * Hauteur (m, par rapport à la mer) du relief brut dans la direction dir (unitaire, repère local de la
   * planète), bornée [Cfg.Planet.MIN_HEIGHT, Cfg.Planet.MAX_HEIGHT]. Planète inconnue → console.error et 0.
   * @param {number} _planet valeur de Ids.Planet
   * @param {Vector3} _dir
   * @returns {number}
   */
  static heightAt(_planet, _dir) {
    console.error("non implémenté : ticket J1-04");
    return 0;
  }

  /**
   * Bruit des continents de la planète (créé au premier appel, puis toujours le MÊME objet).
   * @param {number} _planet
   * @returns {Noise3D}
   */
  static continentNoise(_planet) {
    console.error("non implémenté : ticket J1-04");
    return () => 0;
  }

  /**
   * Bruit des crêtes de la planète (créé au premier appel, puis toujours le MÊME objet).
   * @param {number} _planet
   * @returns {Noise3D}
   */
  static ridgeNoise(_planet) {
    console.error("non implémenté : ticket J1-04");
    return () => 0;
  }

  /**
   * Normale unitaire sortante du relief brut (différences finies, S1 § 4 normalAt ; pas angulaire
   * Cfg.Terrain.NORMAL_EPSILON). dir n'a pas besoin d'être unitaire. Écrit dans out et le renvoie.
   * @param {number} _planet
   * @param {Vector3} _dir
   * @param {Vector3} _out
   * @returns {Vector3}
   */
  static normalAt(_planet, _dir, _out) {
    console.error("non implémenté : ticket J1-04");
    return _out;
  }

  /**
   * Biome d'un point (S1 § 4 biomeAt) : hauteur (m), pente et latitude en radians. Renvoie une valeur de
   * Ids.Biome.
   * @param {number} _height
   * @param {number} _slope
   * @param {number} _latitude
   * @returns {number}
   */
  static biomeAt(_height, _slope, _latitude) {
    console.error("non implémenté : ticket J1-04");
    return Ids.Biome.SEABED;
  }

  /**
   * Fractions (0..1) de chaque biome sur samples directions uniformes tirées avec seedValue ; index = Ids.Biome
   * (ordre SEABED, SAND, GRASS, ROCK, SNOW). Alloue (test et critère de sortie, hors boucle chaude).
   * @param {number} _planet
   * @param {number} _samples
   * @param {number} _seedValue
   * @returns {Float32Array}
   */
  static biomeFractions(_planet, _samples, _seedValue) {
    console.error("non implémenté : ticket J1-04");
    return new Float32Array(5);
  }
}
