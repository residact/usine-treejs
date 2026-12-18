// Pas de temps fixe : la simulation avance par pas constants (reproductible, testable sans navigateur), le rendu
// interpole entre deux pas. Pur : aucune dépendance au DOM.

export class FixedStepper {
  /**
   * @param {number} stepSeconds durée d'un pas de simulation (ex. 1/60)
   * @param {number} [maxStepsPerFrame] plafond de pas rattrapés par image (évite la spirale de la mort)
   */
  constructor(stepSeconds, maxStepsPerFrame = 5) {
    this.step = stepSeconds;
    this.maxSteps = maxStepsPerFrame;
    this.accumulator = 0;
  }

  /**
   * Ajoute `frameSeconds` écoulées et appelle `update(step)` autant de fois que nécessaire.
   * Renvoie le nombre de pas joués et la fraction de pas restante (0..1) pour l'interpolation du rendu.
   * @param {number} frameSeconds
   * @param {(step: number) => void} update
   * @returns {{ steps: number, alpha: number }}
   */
  advance(frameSeconds, update) {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), this.step * this.maxSteps);
    let steps = 0;
    while (this.accumulator >= this.step) {
      update(this.step);
      this.accumulator -= this.step;
      steps += 1;
    }
    return { steps, alpha: this.accumulator / this.step };
  }
}
