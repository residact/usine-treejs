// Énumérations partagées (contrat J1-01). Voir docs/03-architecture-threejs.md § 6.2. Réservé aux tickets « contrat ».
// Pas d'enum TypeScript (ES2023 + JSDoc) : chaque enum est un objet gelé, valeur → nombre. Les valeurs sont
// stables (sérialisées dans les sauvegardes et les scénarios) : jamais renommer ni réordonner une entrée.

/** Planet. Index dans Cfg.Planet.PLANETS (Spawn.PLANET, BUILT_PLANETS, planètes de Cfg.Testbed…). */
export const PLANET = Object.freeze({ A: 0, B: 1, C: 2 });
/** Équipe d'une entité. */
export const TEAM = Object.freeze({ PLAYER: 0, ENEMY: 1, NEUTRAL: 2 });
/** Ressource minable. Index dans Cfg.Resources.TYPES et les poids de Cfg.Asteroids.Mining.WEIGHTS. */
export const ORE = Object.freeze({ IRON: 0, CRYSTAL: 1, PLASMA: 2 });
/** Amélioration du vaisseau. Index dans Cfg.Upgrades.TRACKS (clés : hull, engine, cargo, weapon, shield, drill). */
export const UPGRADE = Object.freeze({ HULL: 0, ENGINE: 1, CARGO: 2, WEAPON: 3, SHIELD: 4, DRILL: 5 });
/** Défense de la base. Index dans Cfg.Defenses (clés : Turret, TurretLevel, MissileBattery, BaseShield, Radar,
 * RepairDrones, Refinery) et Cfg.Base.SLOTS. */
export const DEFENSE = Object.freeze({
  TURRET: 0, TURRET_LEVEL: 1, MISSILE_BATTERY: 2, BASE_SHIELD: 3, RADAR: 4, REPAIR_DRONES: 5, REFINERY: 6,
});
/** Cause de dégâts du joueur (Ids.DamageCause de la spec S2). */
export const DAMAGE_CAUSE = Object.freeze({ CRASH: 0, WATER: 1, COMBAT: 2, HEAT: 3, PRESSURE: 4 });
/** Issue d'un contact sol/eau (ContactResult, spec S2 § 6). */
export const CONTACT_KIND = Object.freeze({ NONE: 0, LANDED: 1, BOUNCE: 2, DESTROYED: 3, WATER: 4, DROWNED: 5 });
/** Kind d'un message (couleur de l'ATH). */
export const MESSAGE_KIND = Object.freeze({ INFO: 0, WARN: 1, DANGER: 2 });
/** Type de structure de base. Index dans Cfg.Base.SLOTS / Cfg.EnemyBase.SLOTS. */
export const STRUCTURE = Object.freeze({
  HQ: 0, PAD: 1, HANGAR: 2, HQ_ENEMY: 3, TURRET: 4, MISSILE_BATTERY: 5, SHIELD_GENERATOR: 6, RADAR: 7,
  REFINERY: 8, DRONE_BAY: 9,
});
/** Kind d'un marqueur d'interface (spec S4 § 7.2). */
export const MARKER_KIND = Object.freeze({ BASE: 0, ENEMY_BASE: 1, PLANET: 2, ENEMY: 3 });
/** Biomes du relief (S1 § 4 biomeAt) ; sert d'index aux statistiques de ReliefRawSim.biomeFractions. */
export const BIOME = Object.freeze({ SEABED: 0, SAND: 1, GRASS: 2, ROCK: 3, SNOW: 4 });

/**
 * Enumérations du jeu, accès `Ids.Planet.A`, `Ids.Biome.SNOW`… (noms de la version Godot conservés pour la
 * référence ; en JS les modules n'ont pas de collision de noms globaux).
 */
export const Ids = Object.freeze({
  Planet: PLANET,
  Team: TEAM,
  Ore: ORE,
  Upgrade: UPGRADE,
  Defense: DEFENSE,
  DamageCause: DAMAGE_CAUSE,
  ContactKind: CONTACT_KIND,
  MessageKind: MESSAGE_KIND,
  Structure: STRUCTURE,
  MarkerKind: MARKER_KIND,
  Biome: BIOME,
  /** Identifiant du joueur ; les autres entités reçoivent des ids croissants à partir de 2. */
  PLAYER_ID: 1,
});

let _nextId = Ids.PLAYER_ID;

/** Identifiant croissant de la prochaine entité (le joueur a l'id 1). */
export function nextEntityId() {
  _nextId += 1;
  return _nextId;
}

/** Pour les tests : repart de zéro. */
export function resetEntityIds() {
  _nextId = Ids.PLAYER_ID;
}
