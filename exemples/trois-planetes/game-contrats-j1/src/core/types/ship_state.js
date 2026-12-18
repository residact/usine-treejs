// État physique d'un vaisseau (contrat J1-01, S2 § 0.3). Données seules ; la sim (FlightSim) le modifie sur place.
// Repère LOCAL glTF du vaisseau : avant = +Z, haut = +Y, droite = −X. Réutilisé d'un pas à l'autre (aucune
// allocation) : les modules qui l'écrivent (Player, testbed) le gardent dans un membre.
import * as THREE from "three";
import { Cfg } from "../cfg.js";

export class ShipState {
  constructor() {
    /** Position monde (m). @type {THREE.Vector3} */
    this.position = new THREE.Vector3(0, 0, 0);
    /** Vitesse monde (m/s). @type {THREE.Vector3} */
    this.velocity = new THREE.Vector3(0, 0, 0);
    /** Orientation (repère local → monde). Toujours normalisée. @type {THREE.Quaternion} */
    this.quaternion = new THREE.Quaternion();
    /**
     * Vitesse angulaire en repère LOCAL (rad/s) : x = tangage, y = lacet, z = roulis.
     * Cible FA ON (S2 § 0.1) : x = −pitch × pitchRate, y = −yaw × yawRate, z = +roll × rollRate.
     * @type {THREE.Vector3}
     */
    this.angularVelocity = new THREE.Vector3(0, 0, 0);
    /** Jauge de turbo restante (s), de 0 à Cfg.Ship.BOOST_DURATION. @type {number} */
    this.boostRemaining = Cfg.Ship.BOOST_DURATION;
    /** Vrai après épuisement du turbo, jusqu'à la recharge complète. */
    this.boostDepleted = false;
    /** Train d'atterrissage sorti. */
    this.gearDown = false;
    /** Posé au sol (immobile). */
    this.landed = false;
    /** Assistance de vol (FA) active. Vraie par défaut. */
    this.flightAssist = true;
  }

  /**
   * Copie champ par champ.
   * @param {ShipState} other
   * @returns {void}
   */
  copyFrom(other) {
    this.position.copy(other.position);
    this.velocity.copy(other.velocity);
    this.quaternion.copy(other.quaternion);
    this.angularVelocity.copy(other.angularVelocity);
    this.boostRemaining = other.boostRemaining;
    this.boostDepleted = other.boostDepleted;
    this.gearDown = other.gearDown;
    this.landed = other.landed;
    this.flightAssist = other.flightAssist;
  }
}
