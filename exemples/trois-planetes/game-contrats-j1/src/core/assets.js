// Modèles 3D du jeu (S5 § 1.1) : liste, préchargement, instanciation. Seul fichier autorisé à charger des .glb.
// Un modèle = assets/models/<nom>.glb (produit par tools/asset.sh : sculta → gltfpack), écrit dans le repère
// glTF du jeu (nez vers +Z), AUCUNE rotation au chargement (05-lecons § 4).
// STUB (contrat J1-01) : corps à écrire par le ticket J1-08. Ne change aucune signature.
import * as THREE from "three";
// GLTFLoader vient de "three/addons/loaders/GLTFLoader.js" (importmap de index.html). L'import runtime arrive
// avec le ticket J1-08 ; le stub n'embarque que le remplacement.

/** Dossier des modèles (URL servie par tools/web/serve.mjs). */
export const MODELS_DIR = "assets/models/";

/** Modèles connus du jeu (les jalons suivants en ajoutent : S5). */
export const MODELS = Object.freeze(["player_ship"]);

export class Assets {
  /**
   * Charge en cache chaque modèle de MODELS dont le .glb existe. Renvoie le nombre de modèles chargés.
   * @returns {number}
   */
  static preloadAll() {
    console.error("non implémenté : ticket J1-08");
    return 0;
  }

  /**
   * Vrai si modelName est dans MODELS ET que son .glb existe.
   * @param {string} _modelName
   * @returns {boolean}
   */
  static hasModel(_modelName) {
    console.error("non implémenté : ticket J1-08");
    return false;
  }

  /**
   * Nouvelle instance du modèle (THREE.Group, nom = modelName). Modèle absent ou inconnu : jamais null,
   * renvoie un Group de remplacement contenant un Mesh nommé « Placeholder ».
   * @param {string} _modelName
   * @returns {THREE.Group}
   */
  static instantiateModel(_modelName) {
    console.error("non implémenté : ticket J1-08");
    const group = new THREE.Group();
    group.name = _modelName;
    const placeholder = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 8),
      new THREE.MeshBasicMaterial({ color: 0x5999e6 }),
    );
    placeholder.name = "Placeholder";
    group.add(placeholder);
    return group;
  }

  /** Vide le cache (tests). */
  static clearCache() {
    console.error("non implémenté : ticket J1-08");
  }
}
