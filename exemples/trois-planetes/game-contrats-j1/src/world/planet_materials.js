// Matériaux des planètes : ShaderMaterial du terrain (GLSL en gabarits de chaîne, src/world/shaders/terrain.js —
// pas de bundler, donc pas d'import « ?raw »), un par planète, en cache. Uniforms d'après S1 § 9.3 : uSunDir
// (monde, vers le soleil), uSunIntensity = Cfg.Sun.INTENSITY, uAmbient = Cfg.Sun.AMBIENT, uPlanetCenter =
// position de la planète, uSeed = (seed mod 997) × 0,173 ; vertexColors : true. Les shaders incluent les 4
// chunks logdepthbuf_* (S1 § 1, 14.1) + tonemapping_fragment + colorspace_fragment (sortie opaque).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-11 (le GLSL arrive avec, même ticket).
import * as THREE from "three";

export class PlanetMaterials {
  /**
   * Matériau du terrain de la planète (même objet à chaque appel pour une planète). Uniforms remplis depuis
   * Cfg (palette de la planète, soleil).
   * @param {number} _planet valeur de Ids.Planet
   * @returns {THREE.ShaderMaterial}
   */
  static terrainMaterial(_planet) {
    console.error("non implémenté : ticket J1-11");
    return new THREE.ShaderMaterial();
  }

  /**
   * Écrit la direction VERS le soleil (monde, normalisée) dans l'uniform uSunDir de tous les matériaux créés.
   * @param {THREE.Vector3} _dir
   * @returns {void}
   */
  static setSunDirection(_dir) {
    console.error("non implémenté : ticket J1-11");
  }
}
