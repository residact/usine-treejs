// Entrées du pilote → ShipControls (S2 § 1, V-03). Ne lit jamais une touche directement : les actions arrivent
// par le module Actions du gabarit (src/core/actions.js, codes physiques KeyboardEvent.code, AZERTY = QWERTY,
// fronts montants via justPressed) et la souris par feedMouseMove (pointer lock, movementX/Y de S2 § 1).
// Testable sans navigateur : Actions.feed(action, true) simule une vraie touche ; le crochet de debug (scénarios)
// passe par le même chemin (setActionSink). Piège historique (05-lecons § 2) : les fronts montants se lisent
// AVANT poll() — Actions.endFrame() les vide en fin de pas.
// STUB (contrat J1-01) : corps à écrire par le ticket J1-03. Ne change aucune signature.
import * as THREE from "three";
import { ShipControls } from "./types/ship_controls.js";

/**
 * Interface structurelle du module Actions du gabarit (pas d'import : le contrat reste autonome).
 * @typedef {{
 *   isDown(action: string): boolean,
 *   justPressed(action: string): boolean,
 *   justReleased(action: string): boolean,
 *   axis(negative: string, positive: string): number,
 *   releaseAll(): void,
 * }} ActionsLike
 */

export class ShipInput {
  /** @param {ActionsLike} actions */
  constructor(actions) {
    /**
     * Manche virtuel de la souris, −1..1 par axe (y > 0 = vers le bas de l'écran). Lecture seule hors de
     * cette classe. Intégré par feedMouseMove (sensibilité Cfg.Ship.MOUSE_SENSITIVITY, recentrage
     * Cfg.Ship.MOUSE_RECENTER), remis à zéro si la souris n'est pas capturée.
     * @type {THREE.Vector2}
     */
    this.stick = new THREE.Vector2(0, 0);
    /** @type {ActionsLike} */
    this._actions = actions;
    /** @type {ShipControls} */
    this._controls = new ShipControls();
    this._captured = false;
  }

  /**
   * Mouvement de la souris en pointer lock (pixels, movementX/movementY) : intègre le manche virtuel.
   * @param {number} _dx
   * @param {number} _dy
   * @returns {void}
   */
  feedMouseMove(_dx, _dy) {
    console.error("non implémenté : ticket J1-03");
  }

  /**
   * Calcule les commandes du pas (S2 § 1.3) : axes clavier (actions du gabarit) + manche virtuel, purge les
   * fronts montants consommés, renvoie TOUJOURS le même objet (aucune allocation par frame).
   * @param {number} _dt
   * @returns {ShipControls}
   */
  poll(_dt) {
    console.error("non implémenté : ticket J1-03");
    return this._controls;
  }

  /**
   * Vrai une seule fois par appui de l'action, jusqu'au prochain poll(). Lire les fronts AVANT poll()
   * (gear, flight_assist, base_menu, pause, minimap — 05-lecons § 2).
   * @param {string} _action
   * @returns {boolean}
   */
  pressed(_action) {
    console.error("non implémenté : ticket J1-03");
    return false;
  }

  /**
   * État courant (maintenu) de l'action.
   * @param {string} _action
   * @returns {boolean}
   */
  isDown(_action) {
    console.error("non implémenté : ticket J1-03");
    return false;
  }

  /**
   * Souris capturée (pointer lock : canvas.requestPointerLock) ou non. false → manche et deltas remis à zéro.
   * @param {boolean} _captured
   * @returns {void}
   */
  setCaptured(_captured) {
    console.error("non implémenté : ticket J1-03");
  }

  /** Vrai si la souris est déclarée capturée. @returns {boolean} */
  isCaptured() {
    console.error("non implémenté : ticket J1-03");
    return false;
  }

  /** Perte du focus de la fenêtre (blur, perte du pointer lock) : touches, boutons, fronts, manche et deltas à zéro. */
  releaseAll() {
    console.error("non implémenté : ticket J1-03");
  }
}
