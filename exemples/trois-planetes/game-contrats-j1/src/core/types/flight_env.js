// Environnement local d'un vaisseau pour un pas (contrat J1-01, ex « Environment » de S2 § 0.3). Données seules.
// Rempli par l'appelant (J1 : Universe.fillEnv ; J2 : GravitySim). Réutilisé d'un pas à l'autre (aucune
// allocation). Nom évolutif : « Environment » est un nom trop générateur de confusion (docs/02 § 3.2).
import * as THREE from "three";

export class FlightEnv {
  constructor() {
    /** Planète la plus proche (valeur de Ids.Planet), −1 si aucune (hors sphère d'influence). */
    this.planet = -1;
    /** Gravité monde (m/s²). Jamais supposée nulle hors planète (gravité sommée). @type {THREE.Vector3} */
    this.gravity = new THREE.Vector3(0, 0, 0);
    /** Densité de l'air, 0 (vide) à 1 (niveau de la mer). */
    this.airDensity = 0;
    /** Altitude au-dessus du niveau de la MER (m) ; Infinity si planet = −1. */
    this.altitude = Infinity;
    /** Densité de la géante gazeuse, 0 hors de ses nuages. */
    this.gasDensity = 0;
  }

  /**
   * Copie champ par champ.
   * @param {FlightEnv} other
   * @returns {void}
   */
  copyFrom(other) {
    this.planet = other.planet;
    this.gravity.copy(other.gravity);
    this.airDensity = other.airDensity;
    this.altitude = other.altitude;
    this.gasDensity = other.gasDensity;
  }
}
