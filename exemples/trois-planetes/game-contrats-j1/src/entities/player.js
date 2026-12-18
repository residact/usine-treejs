// Vaisseau du joueur (S2 § 8, V-12 partiel). Pas de corps rigide (D-02) : la sim (FlightSim) calcule vitesse,
// orientation ET position (intégration maison, comme le jeu d'origine) ; ce module applique ShipState au groupe
// three (interpolé entre deux pas via l'alpha du FixedStepper) et resout le contact sol/eau via LandingSim +
// relief pur (J2). J1 : vol seul. J2 ajoute PV, contact sol, train, signaux.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-14. Ne change aucune signature.
import * as THREE from "three";
import { FlightParams } from "../core/types/flight_params.js";
import { ShipControls } from "../core/types/ship_controls.js";
import { ShipState } from "../core/types/ship_state.js";

/**
 * @typedef {import("../core/types/flight_env.js").FlightEnv} FlightEnv
 */

export class Player extends THREE.Group {
  constructor() {
    super();
    this.name = "Player";
    /** État physique (créé dans le constructeur, jamais remplacé). @type {ShipState} */
    this.state = new ShipState();
    /** Paramètres de vol (FlightSim.playerParams(0) au démarrage). @type {FlightParams} */
    this.params = new FlightParams();
    /** Commandes du pas courant (copie, jamais l'objet de ShipInput). @type {ShipControls} */
    this.controls = new ShipControls();
  }

  /**
   * Copie les commandes champ par champ.
   * @param {ShipControls} _c
   * @returns {void}
   */
  setControls(_c) {
    console.error("non implémenté : ticket J1-14");
  }

  /**
   * Place le vaisseau EN VOL au-dessus du sol (S2 § 8.3 placeAt) : altitude m au-dessus de max(relief, 0)
   * (ReliefRawSim/ReliefSim), vitesse nulle, haut = verticale locale, nez = nord local (tangentBasis) ;
   * téléportation sans interpolation (snap de la caméra).
   * @param {number} _planet valeur de Ids.Planet
   * @param {number} _altitude
   * @param {number} _latDeg degrés (commandes de debug, JSON)
   * @param {number} _lonDeg degrés
   * @returns {void}
   */
  placeAt(_planet, _altitude, _latDeg, _lonDeg) {
    console.error("non implémenté : ticket J1-14");
  }

  /**
   * Place le vaisseau à une position et une orientation monde (banc d'essai, debug), vitesse nulle, en vol.
   * @param {THREE.Vector3} _position
   * @param {THREE.Quaternion} _quaternion
   * @returns {void}
   */
  placeAtTransform(_position, _quaternion) {
    console.error("non implémenté : ticket J1-14");
  }

  /**
   * Vitesse speed (m/s) le long du nez, posé = faux.
   * @param {number} _speed
   * @returns {void}
   */
  setSpeed(_speed) {
    console.error("non implémenté : ticket J1-14");
  }

  /**
   * Norme de la vitesse (m/s).
   * @returns {number}
   */
  speed() {
    console.error("non implémenté : ticket J1-14");
    return 0;
  }

  /**
   * Un pas de simulation : FlightSim.step(state, controls, params, env, dt), puis intégration de la position
   * (state.position += state.velocity × dt), puis contact sol/eau (J2). Ne modifie pas controls.
   * @param {number} _dt
   * @param {FlightEnv} _env
   * @returns {void}
   */
  step(_dt, _env) {
    console.error("non implémenté : ticket J1-14");
  }

  /**
   * Base « haut = up, nez (+Z) = nord local » (S2 § 8.3, S1 § 5) : nord = projection de (0, 1, 0) sur le plan
   * tangent, repli sur (0, 0, −1) si |up.y| > 0,99. Colonnes : x = up × nord, y = up, z = nord. Orthonormée
   * (Gram-Schmidt), sans NaN. Écrit dans out et le renvoie.
   * @param {THREE.Vector3} _up verticale locale (monde, normalisée)
   * @param {THREE.Matrix4} _out
   * @returns {THREE.Matrix4}
   */
  static tangentBasis(_up, _out) {
    console.error("non implémenté : ticket J1-14");
    return _out;
  }
}
