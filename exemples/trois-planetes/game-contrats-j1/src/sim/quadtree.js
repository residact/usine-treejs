// Cube-sphère : repère commun des chunks + quadtree de LOD (S1 § 2, § 6). Logique pure ; le « jamais de trou »
// est géré par le renderer (planet_renderer.js). Pure : classes mathématiques de three seulement, aucun DOM.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-09. Ne change aucune signature.

/**
 * Clé d'un chunk.
 * @typedef {{ face: number, depth: number, x: number, y: number }} ChunkKey
 * @typedef {import("three").Vector3} Vector3
 */

/**
 * Texte d'identification d'un chunk : `face:depth:x:y`.
 * @param {ChunkKey} _key
 * @returns {string}
 */
export function chunkId(_key) {
  console.error("non implémenté : ticket J1-09");
  return "";
}

/**
 * Arête approximative d'un chunk en m : (π/2 × R) / 2^depth. R = 1000 : profondeur 0 ≈ 1570,8 ; 6 ≈ 24,54.
 * @param {number} _depth
 * @param {number} _radius
 * @returns {number}
 */
export function chunkSize(_depth, _radius) {
  console.error("non implémenté : ticket J1-09");
  return 0;
}

/**
 * (u, v) ∈ [−1, 1]² sur la face du cube, puis projection « spherified cube » (S1 § 2) et normalisation.
 * Écrit dans out et le renvoie (unitaire). Table des faces : face 0 = (1, v, −u) ; face 1 = (−1, v, u) ;
 * face 2 = (u, 1, −v) ; face 3 = (u, −1, v) ; face 4 = (u, v, 1) ; face 5 = (−u, v, −1).
 * @param {number} _face
 * @param {number} _u
 * @param {number} _v
 * @param {Vector3} _out
 * @returns {Vector3}
 */
export function faceUvToDir(_face, _u, _v, _out) {
  console.error("non implémenté : ticket J1-09");
  return _out;
}

/**
 * Direction (unitaire, repère local planète) du centre du chunk : u = −1 + (2x+1)/2^depth, idem v ; puis
 * faceUvToDir. Écrit dans out et le renvoie.
 * @param {ChunkKey} _key
 * @param {Vector3} _out
 * @returns {Vector3}
 */
export function chunkCenterDir(_key, _out) {
  console.error("non implémenté : ticket J1-09");
  return _out;
}

/**
 * Quadtree de LOD d'une planète : 6 racines (faces, profondeur 0). Une feuille se divise en 4 enfants si
 * depth < Cfg.Lod.MAX_DEPTH ET distance(camera, centre du nœud) < chunkSize(depth) × Cfg.Lod.SPLIT_FACTOR ;
 * fusion si distance > chunkSize × Cfg.Lod.MERGE_FACTOR (hystérésis : update ne change rien entre les seuils).
 * Le centre du nœud est pris sur la sphère de rayon radius (hauteur du relief ignorée).
 */
export class PlanetQuadtree {
  /**
   * @param {number} _radius rayon de la sphère (Cfg.Planet.RADIUS)
   */
  constructor(_radius) {
    console.error("non implémenté : ticket J1-09");
  }

  /**
   * Met à jour l'ensemble des feuilles désirées pour une caméra en repère local planète.
   * @param {Vector3} _cameraLocal
   * @returns {boolean} vrai si l'ensemble de feuilles a changé
   */
  update(_cameraLocal) {
    console.error("non implémenté : ticket J1-09");
    return false;
  }

  /**
   * Vide out puis le remplit des clés des feuilles désirées (liste réutilisée par l'appelant, aucune allocation
   * par frame : out est fourni).
   * @param {ChunkKey[]} _out
   * @returns {void}
   */
  leaves(_out) {
    console.error("non implémenté : ticket J1-09");
  }

  /**
   * Force toutes les feuilles à une profondeur ≥ depth (démarrage : Cfg.Lod.STARTUP_DEPTH = 96 feuilles par
   * planète). Ne doit jamais boucler (piège historique : boucle infinie synchrone, 05-lecons § 1).
   * @param {number} _depth
   * @returns {void}
   */
  splitTo(_depth) {
    console.error("non implémenté : ticket J1-09");
  }
}
