// Monde : la scène three du jeu (cube de départ, lumières). Remplacée par le monde du premier jalon.
// Le monde construit et possède les ressources GPU ; main.js les dispose via disposeWorld().
import * as THREE from "three";
import { Cfg } from "../core/cfg.js";

/**
 * @returns {{ scene: THREE.Scene, cube: THREE.Mesh }}
 */
export function createWorld() {
  const scene = new THREE.Scene();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: Cfg.World.CUBE_COLOR, roughness: Cfg.World.CUBE_ROUGHNESS });
  const cube = new THREE.Mesh(geometry, material);
  scene.add(cube);
  const sun = new THREE.DirectionalLight(Cfg.World.SUN_COLOR, Cfg.World.SUN_INTENSITY);
  sun.position.fromArray(Cfg.World.SUN_POSITION); // position de cfg.js gelée : pas de spread de tuple
  scene.add(sun, new THREE.AmbientLight(Cfg.World.SUN_COLOR, Cfg.World.AMBIENT_INTENSITY));
  return { scene, cube };
}

/**
 * Libère tout ce que createWorld() a créé (géométries, matériaux, textures).
 * @param {{ scene: THREE.Scene }} world
 */
export function disposeWorld({ scene }) {
  scene.traverse((object) => {
    const mesh = /** @type {THREE.Mesh} */ (object);
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
  scene.clear();
}
