// Outils mathématiques purs partagés par la sim (S2 § 0.2, V-01). Aucune allocation dans les fonctions appelées
// par frame (S1 § 0) : les fonctions Vector3/Quaternion écrivent dans un « out » fourni et le renvoient.
// STUB (contrat J1-01) : chaque corps est à écrire par le ticket J1-02. Ne change aucune signature.

/**
 * @typedef {import("three").Vector3} Vector3
 * @typedef {import("three").Quaternion} Quaternion
 */

export class MathSim {
  /**
   * Borne value entre a et b ; si a > b, les bornes sont échangées. clampRange(5, 10, 0) = 5 ; (12, 10, 0) = 10.
   * @param {number} _value
   * @param {number} _a
   * @param {number} _b
   * @returns {number}
   */
  static clampRange(_value, _a, _b) {
    console.error("non implémenté : ticket J1-02");
    return 0;
  }

  /**
   * Interpolation linéaire NON bornée : a + (b − a) × t. lerpUnclamped(0, 10, 1.5) = 15.
   * @param {number} _a
   * @param {number} _b
   * @param {number} _t
   * @returns {number}
   */
  static lerpUnclamped(_a, _b, _t) {
    console.error("non implémenté : ticket J1-02");
    return 0;
  }

  /**
   * t = clamp((x − edge0) / (edge1 − edge0), 0, 1) ; renvoie t² (3 − 2t).
   * Cas dégénéré edge0 == edge1 : 0 si x < edge0, sinon 1.
   * @param {number} _edge0
   * @param {number} _edge1
   * @param {number} _x
   * @returns {number}
   */
  static smoothStep(_edge0, _edge1, _x) {
    console.error("non implémenté : ticket J1-02");
    return 0;
  }

  /**
   * Rapproche current de target d'au plus maxDelta (≥ 0), sans dépasser. approach(0, 5, 2) = 2 ; (4, 5, 2) = 5.
   * @param {number} _current
   * @param {number} _target
   * @param {number} _maxDelta
   * @returns {number}
   */
  static approach(_current, _target, _maxDelta) {
    console.error("non implémenté : ticket J1-02");
    return 0;
  }

  /**
   * Angle (rad) entre a et b, dans [0, PI] ; 0 si l'un des deux est (presque) nul (lengthSq ≤ 1e-12).
   * @param {Vector3} _a
   * @param {Vector3} _b
   * @returns {number}
   */
  static angleBetween(_a, _b) {
    console.error("non implémenté : ticket J1-02");
    return 0;
  }

  /**
   * Un vecteur UNITAIRE perpendiculaire à v (v non nul). Ex. : v = (0, 0, 1) → (1, 0, 0) ou tout autre unitaire ⟂.
   * Règle : v × (1, 0, 0) normalisé, sauf si |v.x| > 0,9 × |v| : alors v × (0, 1, 0) normalisé.
   * Écrit dans out et le renvoie (aucune allocation par frame).
   * @param {Vector3} _v
   * @param {Vector3} _out
   * @returns {Vector3}
   */
  static anyPerpendicular(_v, _out) {
    console.error("non implémenté : ticket J1-02");
    return _out;
  }

  /**
   * Tourne v vers la direction targetDir d'un angle d'au plus maxAngle (rad), en CONSERVANT la norme de v.
   * v nul ou targetDir nul → v inchangé. Déjà aligné (angle ≤ maxAngle) → |v| × targetDir normalisé.
   * Antiparallèle (angle ≈ PI) : rotation autour de anyPerpendicular(v). Écrit dans out et le renvoie.
   * @param {Vector3} _v
   * @param {Vector3} _targetDir
   * @param {number} _maxAngle
   * @param {Vector3} _out
   * @returns {Vector3}
   */
  static rotateTowards(_v, _targetDir, _maxAngle, _out) {
    console.error("non implémenté : ticket J1-02");
    return _out;
  }

  /**
   * Intègre une vitesse angulaire LOCALE : écrit (q · Δq).normalized() dans out et le renvoie,
   * Δq = rotation d'axe ω/|ω|, d'angle |ω| × dt. |ω| × dt ≤ 1e-12 → q inchangé (normalisé).
   * @param {Quaternion} _q
   * @param {Vector3} _omegaLocal
   * @param {number} _dt
   * @param {Quaternion} _out
   * @returns {Quaternion}
   */
  static integrateRotation(_q, _omegaLocal, _dt, _out) {
    console.error("non implémenté : ticket J1-02");
    return _out;
  }
}
