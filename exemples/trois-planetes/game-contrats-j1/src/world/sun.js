// Soleil (S1 § 10) : DirectionalLight orientée selon la phase. J1 : phase fixe (Cfg.Base.START_SUN_PHASE) ;
// le cycle (Cfg.Sun.CYCLE_PERIOD) arrive au J3 avec SunPathSim. Nom de classe « SunLight » conservé de la
// référence (confusion évitée avec le bloc Cfg.Sun).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-12. Ne change aucune signature.
import * as THREE from "three";
import { Cfg } from "../core/cfg.js";

export class SunLight extends THREE.DirectionalLight {
  constructor() {
    super(0xffffff, Cfg.Sun.INTENSITY);
    this.name = "SunLight";
    /** Direction monde unitaire VERS le soleil. @type {THREE.Vector3} */
    this.direction = new THREE.Vector3(0, 1, 0);
    /** Phase courante (0..1). */
    this.phase = 0;
  }

  /**
   * Direction vers le soleil pour une phase : θ = TAU × phase ; i = Cfg.Sun.INCLINATION ;
   * (cos θ, sin θ × sin i, sin θ × cos i). Phase 0 → (1, 0, 0).
   * @param {number} _sunPhase
   * @returns {THREE.Vector3}
   */
  static directionForPhase(_sunPhase) {
    console.error("non implémenté : ticket J1-12");
    return new THREE.Vector3(0, 1, 0);
  }

  /**
   * Règle phase = valeur modulo 1, met à jour direction et place la lumière à
   * Cfg.Sun.DISTANCE × direction (target à l'origine ; la target doit être dans la scène).
   * @param {number} _value
   * @returns {void}
   */
  setPhase(_value) {
    console.error("non implémenté : ticket J1-12");
  }
}
