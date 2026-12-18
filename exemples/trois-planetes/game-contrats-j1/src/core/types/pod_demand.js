// Demande envoyée aux nacelles et au réacteur principal (contrat J1-01, S2 § 0.3).
// Calculée par la sim, jamais par les touches (05-lecons § 3 : les nacelles reçoivent PodDemand, jamais les touches).
export class PodDemand {
  constructor() {
    /** Avant / arrière, −1..1 (négatif = freinage). */
    this.forward = 0;
    /** Haut / bas, −1..1. */
    this.up = 0;
    /** Roulis, −1..1. */
    this.roll = 0;
    /** Réacteur principal, 0..1. */
    this.main = 0;
  }

  /** Remet la demande à zéro. @returns {void} */
  reset() {
    this.forward = 0;
    this.up = 0;
    this.roll = 0;
    this.main = 0;
  }
}
