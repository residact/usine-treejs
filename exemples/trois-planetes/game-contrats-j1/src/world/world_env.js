// Environnement global (S1 § 1) : fond noir, tone mapping ACES Filmic, lumière ambiante Cfg.Sun.AMBIENT.
// Le ciel lointain (dôme BackSide, renderOrder −100) viendra au J12. Le renderer (WebGLRenderer, antialias,
// logarithmicDepthBuffer Cfg.Render.LOGARITHMIC_DEPTH_BUFFER, pixel ratio ≤ Cfg.Render.MAX_PIXEL_RATIO) est
// créé par main.js ; setup() le règle et prépare la scène.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-12. Ne change aucune signature.

/**
 * @typedef {import("three").WebGLRenderer} WebGLRenderer
 * @typedef {import("three").Scene} Scene
 */

export class WorldEnv {
  /**
   * Règle le renderer (toneMapping ACESFilmic) et la scène (fond noir, AmbientLight Cfg.Sun.AMBIENT).
   * @param {WebGLRenderer} _renderer
   * @param {Scene} _scene
   * @returns {void}
   */
  setup(_renderer, _scene) {
    console.error("non implémenté : ticket J1-12");
  }
}
