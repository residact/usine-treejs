// Géométrie d'un chunk (S1 § 9, étapes 1 à 3) : échantillonne le relief PUR (ReliefRawSim, puis ReliefSim
// aplani au J4) sur une grille N × N (Cfg.Lod.CHUNK_RESOLUTION = 33), ajoute les jupes (4 × N sommets),
// les couleurs de biome et la hauteur (aHeight, profondeur de l'océan). buildChunkData est PUR (Float32Array,
// aucun objet three) ; buildChunkGeometry assemble la BufferGeometry.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-09. Ne change aucune signature.
import * as THREE from "three";

/**
 * Demande de maillage d'un chunk.
 * @typedef {{ id: number, planet: number, key: import("../sim/quadtree.js").ChunkKey }} ChunkRequest
 */
/**
 * Données d'un chunk maillé. Positions RELATIVES au centre du chunk (précision Float32) ; le mesh est
 * positionné à center. heights = hauteur par sommet (sert de profondeur à l'océan, S1 § 9.4).
 * @typedef {{
 *   id: number, planet: number, key: string, center: import("three").Vector3,
 *   positions: Float32Array, normals: Float32Array, colors: Float32Array, heights: Float32Array,
 *   indices: Uint32Array, minHeight: number, maxHeight: number,
 * }} ChunkGeometryData
 */

/**
 * Construit les données d'un chunk (pur, exporté pour les tests) : grille N × N (index = j·N + i, i suit u,
 * j suit v), chaque sommet : faceUvToDir → sampleTerrain → position = dir × (R + height) − center ; normale =
 * normale du terrain ; couleur = biomeColor de la palette de la planète (Ids.Biome) ; minHeight/maxHeight sur
 * la grille seule. Jupes : sommet de bord abaissé radialement de chunkSize(depth) × Cfg.Lod.SKIRT_DEPTH_FACTOR.
 * @param {ChunkRequest} _req
 * @returns {ChunkGeometryData}
 */
export function buildChunkData(_req) {
  // Pas de valeur neutre possible (données chiffrées) : le stub lève, comme les tests de contrat le vérifient.
  throw new Error("non implémenté : ticket J1-09");
}

/**
 * Les 5 buffers transférables d'un résultat (positions, normals, colors, heights, indices) : postMessage avec
 * transfer list, sans copie (S1 § 7).
 * @param {ChunkGeometryData} _data
 * @returns {ArrayBuffer[]}
 */
export function transferables(_data) {
  console.error("non implémenté : ticket J1-09");
  return [];
}

/**
 * Assemble la BufferGeometry (attributs position, normal, color (3), aHeight (1), index, computeBoundingSphere)
 * à partir des données d'un chunk. Les Float32Array sont utilisés tels quels (sans copie).
 * @param {ChunkGeometryData} _data
 * @returns {THREE.BufferGeometry}
 */
export function buildChunkGeometry(_data) {
  console.error("non implémenté : ticket J1-09");
  return new THREE.BufferGeometry();
}
