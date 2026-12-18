// Fond d'étoiles (S1 § 11.2) : THREE.Points sur une sphère de rayon Cfg.StarField.RADIUS (40000) qui suit la
// caméra. Déterministe pour un même seedValue (Cfg.StarField.SEED) ; teintes et variation par canal d'après
// Cfg.StarField ; étoiles ABSENTES autour du trou noir (cone Cfg.DeepSky.HOLE_DIR / HOLE_VOID).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-12. Ne change aucune signature.
import * as THREE from "three";
import { Cfg } from "../core/cfg.js";

export class Stars extends THREE.Points {
  constructor() {
    super(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: Cfg.StarField.POINT_SIZE }));
    this.name = "Stars";
  }

  /**
   * Construit le maillage de points (positions + couleurs, déterministe pour un même seedValue).
   * @param {number} _count nombre de étoiles demandées (Cfg.StarField.COUNT)
   * @param {number} _seedValue graine (Cfg.StarField.SEED)
   * @returns {void}
   */
  build(_count, _seedValue) {
    console.error("non implémenté : ticket J1-12");
  }

  /**
   * Nombre d'étoiles réellement gardées (après le trou noir).
   * @returns {number}
   */
  starCount() {
    console.error("non implémenté : ticket J1-12");
    return 0;
  }

  /**
   * Place le centre de la sphère sur la caméra.
   * @param {THREE.Vector3} _cameraPos
   * @returns {void}
   */
  follow(_cameraPos) {
    console.error("non implémenté : ticket J1-12");
  }

  /**
   * Opacité 0..1 ; invisible (visible = false) si opacity ≤ 0,01.
   * @param {number} _opacity
   * @returns {void}
   */
  setOpacity(_opacity) {
    console.error("non implémenté : ticket J1-12");
  }
}
