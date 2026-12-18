// Liaisons action → touches (contrat J1-01, docs/02-stack-threejs.md § 2.1). Pas d'InputMap côté usine : le
// module Actions du gabarit (src/core/actions.js) reçoit une table de liaisons (action → codes physiques).
// buildBindings() la reconstruit depuis Cfg.Keys : idempotent par construction (un appel de plus = la même table).
// Touches PHYSIQUES (KeyboardEvent.code) : AZERTY = QWERTY. Les codes « Gauche » (ControlLeft, ShiftLeft)
// distinguent déjà la moitié gauche du clavier — pas de « location » à gérer (piège Godot de la version
// référence, sans équivalent ici).
//
// Actions (nom exact → touche physique QWERTY, AZERTY entre parenthèses) :
//   thrust_forward  W (Z)          thrust_back   S          roll_left  A (Q)     roll_right  D
//   yaw_left        Q (A)          yaw_right     E          strafe_left / strafe_right : flèches gauche / droite
//   lift_up         Espace         lift_down     Ctrl gauche (ControlLeft)
//   boost           Maj gauche (ShiftLeft)       interact  F
//   gear G   flight_assist V   base_menu B   minimap M (position QWERTY ; « , » étiquetée en AZERTY)   pause Échap
//   missile        R  ET clic droit (Cfg.Keys.MISSILE_BUTTON = "Mouse2")
//   fire            clic gauche (Cfg.Keys.FIRE_BUTTON = "Mouse0")
import { Cfg } from "./cfg.js";

export const THRUST_FORWARD = "thrust_forward";
export const THRUST_BACK = "thrust_back";
export const ROLL_LEFT = "roll_left";
export const ROLL_RIGHT = "roll_right";
export const YAW_LEFT = "yaw_left";
export const YAW_RIGHT = "yaw_right";
export const STRAFE_LEFT = "strafe_left";
export const STRAFE_RIGHT = "strafe_right";
export const LIFT_UP = "lift_up";
export const LIFT_DOWN = "lift_down";
export const BOOST = "boost";
export const INTERACT = "interact";
export const GEAR = "gear";
export const FLIGHT_ASSIST = "flight_assist";
export const BASE_MENU = "base_menu";
export const MISSILE = "missile";
export const MINIMAP = "minimap";
export const PAUSE = "pause";
export const FIRE = "fire";

/** Toutes les actions, dans l'ordre ci-dessus. */
export const ALL = Object.freeze([
  THRUST_FORWARD, THRUST_BACK, ROLL_LEFT, ROLL_RIGHT, YAW_LEFT, YAW_RIGHT, STRAFE_LEFT, STRAFE_RIGHT,
  LIFT_UP, LIFT_DOWN, BOOST, INTERACT, GEAR, FLIGHT_ASSIST, BASE_MENU, MISSILE, MINIMAP, PAUSE, FIRE,
]);

/**
 * Table de liaisons : action → codes (KeyboardEvent.code, ou "Mouse0".."Mouse2" pour les boutons de la souris,
 * convention de src/core/actions.js du gabarit).
 * @typedef {Record<string, string[]>} ActionBindings
 */

/**
 * Construit la table de liaisons depuis Cfg.Keys (une entrée par action de ALL ; missile = R + clic droit,
 * fire = clic gauche). Appelé UNE fois au démarrage par main.js (et par les tests).
 * @returns {ActionBindings}
 */
export function buildBindings() {
  /** @type {ActionBindings} */
  const bindings = {
    [THRUST_FORWARD]: [Cfg.Keys.THRUST_FORWARD],
    [THRUST_BACK]: [Cfg.Keys.THRUST_BACK],
    [ROLL_LEFT]: [Cfg.Keys.ROLL_LEFT],
    [ROLL_RIGHT]: [Cfg.Keys.ROLL_RIGHT],
    [YAW_LEFT]: [Cfg.Keys.YAW_LEFT],
    [YAW_RIGHT]: [Cfg.Keys.YAW_RIGHT],
    [STRAFE_LEFT]: [Cfg.Keys.STRAFE_LEFT],
    [STRAFE_RIGHT]: [Cfg.Keys.STRAFE_RIGHT],
    [LIFT_UP]: [Cfg.Keys.UP],
    [LIFT_DOWN]: [Cfg.Keys.DOWN],
    [BOOST]: [Cfg.Keys.BOOST],
    [INTERACT]: [Cfg.Keys.INTERACT],
    [GEAR]: [Cfg.Keys.GEAR],
    [FLIGHT_ASSIST]: [Cfg.Keys.FLIGHT_ASSIST],
    [BASE_MENU]: [Cfg.Keys.BASE_MENU],
    [MISSILE]: [Cfg.Keys.MISSILE, Cfg.Keys.MISSILE_BUTTON],
    [MINIMAP]: [Cfg.Keys.MINIMAP],
    [PAUSE]: [Cfg.Keys.PAUSE],
    [FIRE]: [Cfg.Keys.FIRE_BUTTON],
  };
  return bindings;
}
