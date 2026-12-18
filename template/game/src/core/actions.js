// Actions d'entrée : le jeu ne lit jamais une touche, il lit une action. Les touches sont des codes physiques
// (KeyboardEvent.code : AZERTY et QWERTY donnent la même position). Le crochet de debug et les tests pilotent les
// actions avec `feed()`, comme une vraie touche.

/**
 * Liaisons : action → codes (KeyboardEvent.code, ou "Mouse0".."Mouse2" pour les boutons de la souris).
 * @typedef {Record<string, string[]>} ActionBindings
 */

export class Actions {
  /** @param {ActionBindings} [bindings] */
  constructor(bindings = {}) {
    /** @type {ActionBindings} */
    this.bindings = bindings;
    /** @type {Set<string>} */
    this._down = new Set();
    /** @type {Set<string>} */
    this._pressedThisFrame = new Set();
    /** @type {Set<string>} */
    this._releasedThisFrame = new Set();
    /** @type {Set<(action: string, pressed: boolean) => void>} */
    this._listeners = new Set();
    /** @type {() => void} */
    this._detach = () => {};
  }

  /** Branche le clavier et la souris d'une cible (window). Renvoie la fonction de débranchement. */
  attach(target = globalThis) {
    /** @param {Event} e */
    const key = (e) => {
      const k = /** @type {KeyboardEvent} */ (e);
      return this._code(k.code, e.type === "keydown", k.repeat);
    };
    /** @param {Event} e */
    const mouse = (e) => this._code(`Mouse${/** @type {MouseEvent} */ (e).button}`, e.type === "mousedown", false);
    const blur = () => this.releaseAll();
    target.addEventListener("keydown", key);
    target.addEventListener("keyup", key);
    target.addEventListener("mousedown", mouse);
    target.addEventListener("mouseup", mouse);
    target.addEventListener("blur", blur);
    this._detach = () => {
      target.removeEventListener("keydown", key);
      target.removeEventListener("keyup", key);
      target.removeEventListener("mousedown", mouse);
      target.removeEventListener("mouseup", mouse);
      target.removeEventListener("blur", blur);
    };
    return this._detach;
  }

  /** @param {string} code @param {boolean} down @param {boolean} repeat */
  _code(code, down, repeat) {
    if (repeat) return;
    for (const [action, codes] of Object.entries(this.bindings)) {
      if (codes.includes(code)) this.feed(action, down);
    }
  }

  /**
   * Appuie (ou relâche) une action, comme le ferait une touche.
   * @param {string} action
   * @param {boolean} pressed
   */
  feed(action, pressed) {
    const was = this._down.has(action);
    if (pressed === was) return;
    if (pressed) {
      this._down.add(action);
      this._pressedThisFrame.add(action);
    } else {
      this._down.delete(action);
      this._releasedThisFrame.add(action);
    }
    for (const listener of this._listeners) listener(action, pressed);
  }

  /**
   * Vrai tant que l'action est maintenue.
   * @param {string} action
   */
  isDown(action) {
    return this._down.has(action);
  }

  /**
   * Vrai pendant le pas qui suit l'appui (jusqu'à `endFrame`).
   * @param {string} action
   */
  justPressed(action) {
    return this._pressedThisFrame.has(action);
  }

  /**
   * @param {string} action
   */
  justReleased(action) {
    return this._releasedThisFrame.has(action);
  }

  /**
   * Axe −1..1 : `positive` maintenue moins `negative` maintenue.
   * @param {string} negative
   * @param {string} positive
   * @returns {number}
   */
  axis(negative, positive) {
    return (this.isDown(positive) ? 1 : 0) - (this.isDown(negative) ? 1 : 0);
  }

  /** À appeler à la fin de chaque pas de simulation. */
  endFrame() {
    this._pressedThisFrame.clear();
    this._releasedThisFrame.clear();
  }

  releaseAll() {
    for (const action of [...this._down]) this.feed(action, false);
  }

  /** @param {(action: string, pressed: boolean) => void} listener @returns {() => void} */
  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  dispose() {
    this._detach();
    this._listeners.clear();
    this.releaseAll();
  }
}
