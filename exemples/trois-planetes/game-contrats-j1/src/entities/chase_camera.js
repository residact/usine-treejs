// Caméra de poursuite (S2 § 10, V-14) : retard de ROTATION seulement (Cfg.Camera.ROTATION_STIFFNESS), aucune
// dérive de position (le ressort faisait dériver la caméra de dizaines de mètres à 150 m/s — 05-lecons § 3).
// Repère glTF : la caméra est DERRIÈRE le vaisseau = −Z local du vaisseau (avant = +Z).
// Interpolation : lit la position et l'orientation INTERPOLÉES du vaisseau (FixedStepper : alpha entre le pas
// précédent et le pas courant) ; snap = true (téléportation) : aucun retard, aucun lissage.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-13. Ne change aucune signature.

/**
 * @typedef {import("three").PerspectiveCamera} PerspectiveCamera
 * @typedef {import("three").Vector3} Vector3
 * @typedef {import("three").Quaternion} Quaternion
 */

export class ChaseCamera {
  /**
   * @param {PerspectiveCamera} _camera caméra du jeu (créée par main.js, réglée par Cfg.Render)
   */
  constructor(_camera) {
    console.error("non implémenté : ticket J1-13");
    /**
     * Élan lissé, −1 (freinage) .. 1 (turbo). Lecture seule hors de cette classe.
     * @type {number}
     */
    this.surge = 0;
  }

  /**
   * Suit la cible (position et orientation du vaisseau, interpolées). snap = true : aucun retard
   * (téléportation).
   * @param {Vector3} _targetPos
   * @param {Quaternion} _targetQuat
   * @param {number} _dt
   * @param {boolean} _snap
   * @returns {void}
   */
  updateView(_targetPos, _targetQuat, _dt, _snap) {
    console.error("non implémenté : ticket J1-13");
  }

  /**
   * Retour visuel : speedRatio = |v| / Cfg.Ship.MAX_SPEED_SPACE, boosting, braking (0..1). Non fini → 0 ;
   * borné 0..1. Élan : recule de Cfg.Camera.SURGE_BACK en boost, avance de SURGE_BRAKE au freinage ; FOV
   * + FOV_SPEED_BONUS / FOV_BOOST_BONUS ; tremblement BOOST_SHAKE / BRAKE_SHAKE.
   * @param {number} _speedRatio
   * @param {boolean} _boosting
   * @param {number} _braking
   * @returns {void}
   */
  setFeedback(_speedRatio, _boosting, _braking) {
    console.error("non implémenté : ticket J1-13");
  }

  /** Fige la caméra (updateView ne fait plus rien). @returns {void} */
  freeze() {
    console.error("non implémenté : ticket J1-13");
  }

  /** Reprend le suivi. @returns {void} */
  unfreeze() {
    console.error("non implémenté : ticket J1-13");
  }

  /** Vrai si figée. @returns {boolean} */
  isFrozen() {
    console.error("non implémenté : ticket J1-13");
    return false;
  }
}
