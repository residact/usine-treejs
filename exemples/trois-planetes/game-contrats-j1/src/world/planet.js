// Une planète : groupe positionné au centre (Cfg.Planet.PLANETS[i].position), sans rotation, avec les enfants
// « Terrain » (chunks cube-sphère du PlanetRenderer, S1 § 9) et « Océan » (sphère provisoire au niveau de la
// mer, remplacée au J3 par l'océan sur la géométrie des chunks, S1 § 9.4 — D-20).
// Nom de classe « PlanetBody » conservé de la référence : évite toute confusion avec le bloc Cfg.Planet.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-10. Ne change aucune signature.
import * as THREE from "three";

export class PlanetBody extends THREE.Group {
  constructor() {
    super();
    this.name = "PlanetBody";
    /** Planète (valeur de Ids.Planet), −1 avant setup(). @type {number} */
    this.planetId = -1;
  }

  /**
   * Construit la planète : position (Cfg.Planet.PLANETS[planet].position), nom « Planet_A/B/C », enfants
   * Terrain (PlanetRenderer avec le pool partagé) et Océan (sphère provisoire Cfg.Ocean).
   * @param {number} _planet valeur de Ids.Planet
   * @param {import("three").ShaderMaterial} _terrainMaterial matériau du terrain (PlanetMaterials.terrainMaterial)
   * @returns {void}
   */
  setup(_planet, _terrainMaterial) {
    console.error("non implémenté : ticket J1-10");
  }

  /**
   * Le groupe enfant « Terrain » (null avant setup()).
   * @returns {THREE.Group | null}
   */
  getTerrain() {
    console.error("non implémenté : ticket J1-10");
    return null;
  }

  /**
   * Le mesh enfant « Ocean » (sphère provisoire ; null avant setup()).
   * @returns {THREE.Mesh | null}
   */
  getOcean() {
    console.error("non implémenté : ticket J1-10");
    return null;
  }

  /**
   * Vrai si le terrain est maillé sous worldPos (commande « terrain_ready » des scénarios) : les chunks
   * couvrant le point du sol sous worldPos sont construits, à la profondeur désirée pour une caméra à
   * l'altitude courante (algorithme du quadtree, S1 § 6 ; PlanetRenderer.ready, S1 § 9).
   * @param {THREE.Vector3} _worldPos
   * @returns {boolean}
   */
  isGroundMeshed(_worldPos) {
    console.error("non implémenté : ticket J1-10");
    return false;
  }
}
