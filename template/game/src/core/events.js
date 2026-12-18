// Bus d'événements typé : la communication montante (simulation → monde → interface) passe par lui.
// L'architecte déclare chaque événement dans `EventMap` (nom → type de la charge utile) ; rien d'autre ne l'étend.

/**
 * Événements du jeu : nom → type de la charge utile.
 * @typedef {{ ping: { at: number } }} EventMap
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<(payload: any) => void>>} */
    this._handlers = new Map();
  }

  /**
   * Abonne `handler` à `name` ; renvoie la fonction de désabonnement.
   * @template {keyof EventMap} K
   * @param {K} name
   * @param {(payload: EventMap[K]) => void} handler
   * @returns {() => void}
   */
  on(name, handler) {
    let set = this._handlers.get(name);
    if (!set) this._handlers.set(name, (set = new Set()));
    set.add(handler);
    return () => this.off(name, handler);
  }

  /**
   * @template {keyof EventMap} K
   * @param {K} name
   * @param {(payload: EventMap[K]) => void} handler
   */
  off(name, handler) {
    this._handlers.get(name)?.delete(handler);
  }

  /**
   * @template {keyof EventMap} K
   * @param {K} name
   * @param {EventMap[K]} payload
   */
  emit(name, payload) {
    for (const handler of [...(this._handlers.get(name) ?? [])]) handler(payload);
  }

  /** Retire tous les abonnés (fin de partie, tests). */
  clear() {
    this._handlers.clear();
  }
}

/** Bus unique du jeu. */
export const events = new EventBus();
