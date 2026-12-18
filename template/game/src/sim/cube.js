// Simulation pure : la rotation du cube de départ. Ni DOM, ni renderer, ni scène : testable avec node --test.
// La couche sim ne fait que calculer ; le monde (src/world/) applique les résultats à la scène three.
export class CubeSpin {
  /** @param {number} speed radians par seconde */
  constructor(speed) {
    this.angle = 0;
    this.speed = speed;
  }

  /** @param {number} dt pas de simulation en secondes */
  step(dt) {
    this.angle += dt * this.speed;
  }
}
