// Commandes de pilotage d'un vaisseau pour un pas (contrat J1-01, S2 § 0.3). Données seules, aucune logique.
// Axes dans [−1, 1] ; signes (S2 § 0.1, repère LOCAL glTF : +Z avant (nez), +Y haut, −X droite) :
// thrust > 0 avant (+Z local), strafe > 0 droite (−X local), lift > 0 haut (+Y local),
// pitch > 0 nez qui monte, yaw > 0 nez vers la droite, roll > 0 aile droite qui descend.
export class ShipControls {
  constructor() {
    /** Poussée avant (+1) / frein ou marche arrière (−1). */
    this.thrust = 0;
    /** Translation latérale : +1 = vers la droite. */
    this.strafe = 0;
    /** Translation verticale : +1 = vers le haut du vaisseau. */
    this.lift = 0;
    /** Tangage : +1 = nez qui monte. */
    this.pitch = 0;
    /** Lacet : +1 = nez vers la droite. */
    this.yaw = 0;
    /** Roulis : +1 = aile droite qui descend. */
    this.roll = 0;
    /** Turbo maintenu. */
    this.boost = false;
    /** Tir laser maintenu. */
    this.fire = false;
    /** Front montant « missile » de ce pas. */
    this.missile = false;
    /** Interaction (minage, extracteur) maintenue. */
    this.interact = false;
  }

  /**
   * Copie champ par champ (aucune référence partagée).
   * @param {ShipControls} other
   * @returns {void}
   */
  copyFrom(other) {
    this.thrust = other.thrust;
    this.strafe = other.strafe;
    this.lift = other.lift;
    this.pitch = other.pitch;
    this.yaw = other.yaw;
    this.roll = other.roll;
    this.boost = other.boost;
    this.fire = other.fire;
    this.missile = other.missile;
    this.interact = other.interact;
  }

  /** Remet toutes les commandes au repos (menu ouvert, perte du focus). @returns {void} */
  reset() {
    this.thrust = 0;
    this.strafe = 0;
    this.lift = 0;
    this.pitch = 0;
    this.yaw = 0;
    this.roll = 0;
    this.boost = false;
    this.fire = false;
    this.missile = false;
    this.interact = false;
  }
}
