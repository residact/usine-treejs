// Rendu d'une planète (S1 § 9) : quadtree de LOD, demandes de chunks au pool (priorité = distance
// caméra-centre / chunkSize), drain borné par image (Cfg.Lod.MAX_UPLOADS_PER_FRAME), jupes (« jamais de trou »),
// océan enfant des chunks si minHeight < 0 (J3 ; sphère provisoire au J1).
// Contrats de la spec : object3d = Group nommé « planet-X » positionné au centre ; preload() fait
// splitTo(Cfg.Lod.STARTUP_DEPTH) et demande les 96 feuilles ; ready vrai quand toutes les feuilles désirées ont
// un mesh ; update(cameraWorld) met à jour le quadtree (caméra convertie en repère local) ; onChunk(data)
// ignore un résultat obsolète (planète different, entrée disparue, id de requête périmé) ; visibleChunks ;
// dispose (annule les requêtes, libère les géométries ; ne libère pas les matériaux partagés).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-10. Ne change aucune signature.
import * as THREE from "three";

/**
 * @typedef {import("./chunk_mesh.js").ChunkGeometryData} ChunkGeometryData
 * @typedef {import("./worker_pool.js").TerrainWorkerPool} TerrainWorkerPool
 * @typedef {import("three").ShaderMaterial} ShaderMaterial
 */

export class PlanetRenderer {
  /**
   * @param {number} _planet valeur de Ids.Planet
   * @param {TerrainWorkerPool} _pool pool partagé par les 3 planètes
   * @param {ShaderMaterial} _terrainMaterial matériau du terrain (un par planète, PlanetMaterials)
   * @param {ShaderMaterial | null} [_oceanMaterial] matériau océan (J3) ; absent → pas d'océan sur les chunks
   */
  constructor(_planet, _pool, _terrainMaterial, _oceanMaterial = null) {
    console.error("non implémenté : ticket J1-10");
    /** Groupe « planet-X » positionné au centre de la planète. @type {THREE.Group} */
    this.object3d = new THREE.Group();
  }

  /**
   * Préchargement : splitTo(Cfg.Lod.STARTUP_DEPTH) et demande des 96 feuilles (priorité = profondeur).
   * @returns {void}
   */
  preload() {
    console.error("non implémenté : ticket J1-10");
  }

  /**
   * Vrai quand toutes les feuilles désirées ont un mesh (commande « terrain_ready » via Universe).
   * @returns {boolean}
   */
  get ready() {
    console.error("non implémenté : ticket J1-10");
    return false;
  }

  /**
   * Met à jour le quadtree (caméra monde convertie en repère local planète) et demande les feuilles manquantes.
   * @param {THREE.Vector3} _cameraWorld position caméra (monde)
   * @returns {void}
   */
  update(_cameraWorld) {
    console.error("non implémenté : ticket J1-10");
  }

  /**
   * Reçoit un résultat du pool (ignoré si la planète diffère, si l'entrée a disparu ou si l'id de requête ne
   * correspond plus). Monte le maillage dans object3d (géométrie + matériau terrain + océan enfant le cas échéant).
   * @param {ChunkGeometryData} _data
   * @returns {void}
   */
  onChunk(_data) {
    console.error("non implémenté : ticket J1-10");
  }

  /** Nombre de chunks montés et visibles. @returns {number} */
  get visibleChunks() {
    console.error("non implémenté : ticket J1-10");
    return 0;
  }

  /** Annule les requêtes, libère les géométries (pas les matériaux partagés). @returns {void} */
  dispose() {
    console.error("non implémenté : ticket J1-10");
  }
}
