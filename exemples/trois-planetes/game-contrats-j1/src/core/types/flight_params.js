// Paramètres de vol d'un vaisseau (contrat J1-01, S2 § 0.3, 19 champs). Données seules.
// Valeurs par défaut = vaisseau du joueur au niveau moteur 0 (Cfg.Ship).
// FlightSim.playerParams(level) multiplie les 5 premiers champs marqués (*) par le niveau du moteur.
// Les champs initialisés depuis Cfg portent @type {number} : sans lui, tsc infère le littéral gelé (60, 4…)
// et interdirait toute réassignation (achats d'amélioration, tests).
import { Cfg } from "../cfg.js";

export class FlightParams {
  constructor() {
    /** (*) Poussée avant (m/s²). @type {number} */
    this.thrustMain = Cfg.Ship.THRUST_MAIN;
    /** (*) Poussée haut / bas (m/s²). @type {number} */
    this.thrustVertical = Cfg.Ship.THRUST_VERTICAL;
    /** (*) Poussée latérale (m/s²). @type {number} */
    this.thrustLateral = Cfg.Ship.THRUST_LATERAL;
    /** Multiplicateur du turbo (poussée, vitesse max dans le vide). @type {number} */
    this.boostMultiplier = Cfg.Ship.BOOST_MULTIPLIER;
    /** Durée de la jauge de turbo (s). @type {number} */
    this.boostDuration = Cfg.Ship.BOOST_DURATION;
    /** Durée d'une recharge complète du turbo (s). @type {number} */
    this.boostRecharge = Cfg.Ship.BOOST_RECHARGE;
    /** (*) Vitesse max dans l'air (m/s). @type {number} */
    this.maxSpeedAtmo = Cfg.Ship.MAX_SPEED_ATMO;
    /** (*) Vitesse max dans le vide (m/s). @type {number} */
    this.maxSpeedSpace = Cfg.Ship.MAX_SPEED_SPACE;
    /** Traînée linéaire à densité 1 (1/s). @type {number} */
    this.dragAtmo = Cfg.Ship.DRAG_ATMO;
    /** Traînée dans le vide (1/s). @type {number} */
    this.dragSpace = Cfg.Ship.DRAG_SPACE;
    /** Vitesses angulaires visées par l'assistance (rad/s). @type {number} */
    this.pitchRate = Cfg.Ship.PITCH_RATE;
    /** Lacet (rad/s). @type {number} */
    this.yawRate = Cfg.Ship.YAW_RATE;
    /** Roulis (rad/s). @type {number} */
    this.rollRate = Cfg.Ship.ROLL_RATE;
    /** Accélérations angulaires (rad/s²). @type {number} */
    this.pitchAccel = Cfg.Ship.PITCH_ACCEL;
    /** Lacet (rad/s²). @type {number} */
    this.yawAccel = Cfg.Ship.YAW_ACCEL;
    /** Roulis (rad/s²). @type {number} */
    this.rollAccel = Cfg.Ship.ROLL_ACCEL;
    /** Poussée arrière = thrustMain × reverseFactor (assistance coupée). @type {number} */
    this.reverseFactor = Cfg.Ship.REVERSE_FACTOR;
    /** Plafond de vitesse dans le vide (m/s). @type {number} */
    this.safetyMaxSpeed = Cfg.Ship.SAFETY_MAX_SPEED;
    /** Constante de temps (s) de l'annulation de dérive dans l'air. @type {number} */
    this.assistResponse = Cfg.Ship.ASSIST_RESPONSE;
  }

  /**
   * Copie champ par champ.
   * @param {FlightParams} other
   * @returns {void}
   */
  copyFrom(other) {
    this.thrustMain = other.thrustMain;
    this.thrustVertical = other.thrustVertical;
    this.thrustLateral = other.thrustLateral;
    this.boostMultiplier = other.boostMultiplier;
    this.boostDuration = other.boostDuration;
    this.boostRecharge = other.boostRecharge;
    this.maxSpeedAtmo = other.maxSpeedAtmo;
    this.maxSpeedSpace = other.maxSpeedSpace;
    this.dragAtmo = other.dragAtmo;
    this.dragSpace = other.dragSpace;
    this.pitchRate = other.pitchRate;
    this.yawRate = other.yawRate;
    this.rollRate = other.rollRate;
    this.pitchAccel = other.pitchAccel;
    this.yawAccel = other.yawAccel;
    this.rollAccel = other.rollAccel;
    this.reverseFactor = other.reverseFactor;
    this.safetyMaxSpeed = other.safetyMaxSpeed;
    this.assistResponse = other.assistResponse;
  }
}
