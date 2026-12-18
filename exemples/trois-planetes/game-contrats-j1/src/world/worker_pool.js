// Pool de maillage de chunks (S1 § 8) : file de priorité, dédoublonnage, annulation, drain borné par image.
// Partagé par les 3 planètes. Budget : Cfg.Lod.MAX_UPLOADS_PER_FRAME (6) résultats par image, appliqués par
// universe.updateView via pool.drain.
// treejs (D-03) : J1, le maillage tourne sur le fil principal (pas de bundler : l'importmap de index.html ne
// s'applique pas dans un worker). La fabrique est injectable (contrat de la spec) ; un ticket ultérieur pourra
// brancher de vrais workers — modules purs en imports RELATIFS, three par l'URL servie
// "/vendor/three/build/three.module.js" (même URL que l'importmap).
// Piège historique (05-lecons § 2) : un `count ?? 0` créait zéro worker, invisible aux tests qui passaient
// toujours count. La valeur par défaut est exacte et testée.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-09. Ne change aucune signature.
import { Cfg } from "../core/cfg.js";

/**
 * Fabrique de « workers » (ou de files sur le fil principal en J1) : chaque unité exécute buildChunkData et
 * renvoie le résultat. Injectée par les tests (worker factice).
 * @typedef {(onResult: (data: import("./chunk_mesh.js").ChunkGeometryData) => void) => {
 *   send: (req: import("./chunk_mesh.js").ChunkRequest) => void,
 *   terminate: () => void,
 * }} WorkerFactory
 */

export class TerrainWorkerPool {
  /**
   * @param {number} [_count] nombre d'unités (défaut : Cfg.Lod.WORKER_COUNT)
   * @param {WorkerFactory | null} [_factory] fabrique injectable (tests) ; défaut : maillage sur le fil principal
   */
  constructor(_count = Cfg.Lod.WORKER_COUNT, _factory = null) {
    console.error("non implémenté : ticket J1-09");
  }

  /**
   * Demande le maillage d'un chunk ; renvoie son id. Même (planète, chunkId) déjà en file ou en cours : pas de
   * doublon, la priorité est mise à jour, l'id existant est renvoyé. Démarre immédiatement le dispatch.
   * @param {number} _planet
   * @param {string} _key id de chunk (chunkId)
   * @param {number} _priority plus petit = plus urgent (distance caméra-centre / chunkSize, S1 § 9)
   * @returns {number} id de la demande
   */
  request(_planet, _key, _priority) {
    console.error("non implémenté : ticket J1-09");
    return 0;
  }

  /**
   * Annule une demande : retire de la file ; si déjà envoyée, son résultat sera ignoré à l'arrivée.
   * @param {number} _id
   * @returns {void}
   */
  cancel(_id) {
    console.error("non implémenté : ticket J1-09");
  }

  /**
   * Transvase au plus max résultats (FIFO) dans out et renvoie le nombre ajouté.
   * @param {import("./chunk_mesh.js").ChunkGeometryData[]} _out
   * @param {number} _max
   * @returns {number}
   */
  drain(_out, _max) {
    console.error("non implémenté : ticket J1-09");
    return 0;
  }

  /** File + unités occupées. @returns {number} */
  get pending() {
    console.error("non implémenté : ticket J1-09");
    return 0;
  }

  /** Termine les unités, vide tout. @returns {void} */
  dispose() {
    console.error("non implémenté : ticket J1-09");
  }
}
