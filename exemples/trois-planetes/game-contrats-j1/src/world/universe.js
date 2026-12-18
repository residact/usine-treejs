// Module d'intégration du monde (docs/03-architecture-threejs.md § 1.2) : étoiles, planètes, environnement de
// vol. J1 : planète A seulement (Cfg.Spawn.BUILT_PLANETS), gravité nulle (GravitySim arrive au J2).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-17. Ne change aucune signature.
import * as THREE from "three";

/**
 * @typedef {import("../core/types/flight_env.js").FlightEnv} FlightEnv
 * @typedef {import("./planet.js").PlanetBody} PlanetBody
 * @typedef {import("./sun.js").SunLight} SunLight
 */

export class Universe extends THREE.Group {
  constructor() {
    super();
    this.name = "Universe";
  }

  /**
   * Crée les enfants « Stars » et « Planet_A » (PlanetBody + PlanetMaterials + PlanetRenderer, pool partagé).
   * Groupe nommé « Universe ».
   * @param {SunLight} _sun
   * @returns {void}
   */
  build(_sun) {
    console.error("non implémenté : ticket J1-17");
  }

  /**
   * Pas de simulation (J1 : rien ; J3 : cycle du soleil).
   * @param {number} _dt
   * @returns {void}
   */
  step(_dt) {
    console.error("non implémenté : ticket J1-17");
  }

  /**
   * Par image : drain du pool (budget Cfg.Lod.MAX_UPLOADS_PER_FRAME) vers les PlanetRenderer, étoiles sur la
   * caméra, direction du soleil dans les matériaux (PlanetMaterials.setSunDirection), uniform uTime des océans.
   * @param {THREE.Vector3} _camPos
   * @param {number} _time
   * @returns {void}
   */
  updateView(_camPos, _time) {
    console.error("non implémenté : ticket J1-17");
  }

  /**
   * Nombre de planètes construites (J1 : 1).
   * @returns {number}
   */
  readyCount() {
    console.error("non implémenté : ticket J1-17");
    return 0;
  }

  /**
   * Planète construite (PlanetBody), null si absente.
   * @param {number} _planet valeur de Ids.Planet
   * @returns {PlanetBody | null}
   */
  getPlanet(_planet) {
    console.error("non implémenté : ticket J1-17");
    return null;
  }

  /**
   * Remplit out pour un vaisseau en pos (J1 : planète A si à moins de Cfg.Planet.SOI_RADIUS de son centre ;
   * altitude au-dessus du niveau de la mer ; gravité nulle au J1 ; densité d'air via FlightSim.airDensity).
   * @param {THREE.Vector3} _pos
   * @param {FlightEnv} _out réutilisé (aucune allocation)
   * @returns {void}
   */
  fillEnv(_pos, _out) {
    console.error("non implémenté : ticket J1-17");
  }

  /**
   * Vrai si le terrain de la planète la plus proche est maillé sous worldPos ; vrai si aucune planète proche.
   * @param {THREE.Vector3} _worldPos
   * @returns {boolean}
   */
  isGroundMeshed(_worldPos) {
    console.error("non implémenté : ticket J1-17");
    return false;
  }
}
