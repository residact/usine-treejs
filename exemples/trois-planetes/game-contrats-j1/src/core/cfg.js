// Source unique de vérité de toutes les constantes du jeu (traduit de src/config.ts de l'original).
// Réservé à l'architecte : les agents lisent, ne modifient jamais (seul un ticket « contrat » ajoute une clé).
// Unités : mètres, secondes, radians (sauf mention « deg »). Couleurs RGB 0..1.
// Accès : Cfg.Ship.MAX_SPEED_SPACE, Cfg.Ship.ENGINES.FLAME_MAX, etc. (blocs imbriqués en UPPER_SNAKE_CASE).
// Objets gelés ; les THREE.Vector3 / THREE.Color sont immuables par convention (jamais réassignés par le code).
// Fichier volontairement long : source unique des valeurs de réglage (THREEJS.md § 2). La limite ESLint de
// 300 lignes s'applique à tout SAUF ce fichier (équivalent du « gdlint: disable=max-file-lines » de cfg.gd).
/* eslint-disable max-lines */
import * as THREE from "three";

const deg = THREE.MathUtils.degToRad;

/**
 * Configuration d'une planète (Cfg.Planet.PLANETS, indexée par Ids.Planet).
 * @typedef {{ id: string, name: string, position: THREE.Vector3, g0: number, seed: number,
 *   palette: Record<string, THREE.Color | THREE.Vector3 | number> }} PlanetConfig
 */

export const Cfg = Object.freeze({
  Sim: Object.freeze({
    /** Pas fixe de la simulation (s). */
    DT: 1 / 60,
    /** Nombre max de pas de rattrapage par image (évite la spirale de la mort). */
    MAX_STEPS_PER_FRAME: 5,
  }),

  Render: Object.freeze({
    NEAR: 0.5,
    FAR: 60000,
    /** Champ de vision vertical (deg). */
    FOV: 70,
    /** Budget de draw calls. */
    MAX_DRAW_CALLS: 300,
    /** Profondeur logarithmique : pas de scintillement de 0,5 m à 60 km. */
    LOGARITHMIC_DEPTH_BUFFER: true,
    /** Pixel ratio plafonné. */
    MAX_PIXEL_RATIO: 2,
  }),

  Planet: Object.freeze({
    /** Rayon au niveau de la mer. */
    RADIUS: 1000,
    SEA_LEVEL: 1000,
    MIN_HEIGHT: -120,
    MAX_HEIGHT: 180,
    ATMOSPHERE_RADIUS: 1600,
    /** Rayon de la sphère d'influence gravitationnelle (depuis le centre). */
    SOI_RADIUS: 3000,
    /** Planètes du système. palette : couleurs de biomes ; rayleigh = coefficients de diffusion
     * (par mètre, échelle du jeu, par canal R, G, B) — teinte du ciel ; mie = coefficient Mie. */
    /** @type {readonly PlanetConfig[]} */
    PLANETS: Object.freeze([
      Object.freeze({
        id: "A",
        name: "Terra",
        position: new THREE.Vector3(0, 0, 0),
        g0: 9,
        seed: 1337,
        palette: Object.freeze({
          seabed: new THREE.Color(0.32, 0.3, 0.22),
          sand: new THREE.Color(0.82, 0.76, 0.55),
          grass: new THREE.Color(0.28, 0.5, 0.2),
          rock: new THREE.Color(0.42, 0.4, 0.38),
          snow: new THREE.Color(0.95, 0.96, 0.98),
          ocean_shallow: new THREE.Color(0.12, 0.55, 0.65),
          ocean_deep: new THREE.Color(0.02, 0.12, 0.3),
          rayleigh: new THREE.Vector3(0.83e-3, 1.95e-3, 3.36e-3),
          mie: 1e-3,
        }),
      }),
      Object.freeze({
        id: "B",
        name: "Kharon",
        position: new THREE.Vector3(16000, 0, 0),
        g0: 11,
        seed: 6661,
        palette: Object.freeze({
          seabed: new THREE.Color(0.12, 0.1, 0.08),
          sand: new THREE.Color(0.3, 0.22, 0.18),
          grass: new THREE.Color(0.22, 0.16, 0.13),
          rock: new THREE.Color(0.14, 0.12, 0.12),
          snow: new THREE.Color(0.55, 0.5, 0.45),
          ocean_shallow: new THREE.Color(0.45, 0.85, 0.15),
          ocean_deep: new THREE.Color(0.1, 0.3, 0.05),
          rayleigh: new THREE.Vector3(3.3e-3, 1.65e-3, 0.6e-3),
          mie: 2e-3,
        }),
      }),
      Object.freeze({
        id: "C",
        name: "Mineria",
        position: new THREE.Vector3(9000, 0, 6000),
        g0: 7,
        seed: 4242,
        palette: Object.freeze({
          seabed: new THREE.Color(0.4, 0.35, 0.3),
          sand: new THREE.Color(0.85, 0.7, 0.45),
          grass: new THREE.Color(0.72, 0.5, 0.25),
          rock: new THREE.Color(0.55, 0.38, 0.22),
          snow: new THREE.Color(0.9, 0.85, 0.8),
          ocean_shallow: new THREE.Color(0.2, 0.85, 0.8),
          ocean_deep: new THREE.Color(0.05, 0.35, 0.45),
          rayleigh: new THREE.Vector3(2.1e-3, 1.35e-3, 3e-3),
          mie: 1e-3,
        }),
      }),
    ]),
  }),

  Terrain: Object.freeze({
    /** fBm des continents : octaves, fréquence de base (sur la sphère unité), lacunarité, persistance. */
    OCTAVES: 5,
    BASE_FREQUENCY: 0.9,
    LACUNARITY: 2,
    PERSISTENCE: 0.45,
    /** Amplitude (m) du relief continental : h = c × CONTINENT_AMPLITUDE, c ∈ [-1, 1]. */
    CONTINENT_AMPLITUDE: 60,
    /** Décalage ajouté à c avant mise à l'échelle (> 0 : plus de terres). */
    CONTINENT_BIAS: 0.08,
    /** Montagnes : fBm « ridged », pondérée par smoothstep(0, MOUNTAIN_ONSET, c). */
    RIDGE_OCTAVES: 3,
    RIDGE_FREQUENCY: 2,
    MOUNTAIN_AMPLITUDE: 150,
    MOUNTAIN_ONSET: 0.45,
    /** Pas angulaire (m sur la surface) des différences finies pour la normale. */
    NORMAL_EPSILON: 1,
    /** Biomes : seuils en mètres par rapport au niveau de la mer. */
    SAND_MAX_HEIGHT: 6,
    SNOW_MIN_HEIGHT: 140,
    /** Pente (rad, angle avec la verticale) au-dessus de laquelle on affiche de la roche. */
    ROCK_SLOPE: deg(40),
    /** La neige descend vers les pôles : abaissement max (m) à latitude 90°. */
    SNOW_POLAR_DROP: 50,
    /** Crêtes (bruit ridged, src/sim/noise.js) : lacunarité et gain par octave. */
    RIDGE_LACUNARITY: 2,
    RIDGE_GAIN: 0.5,
  }),

  /** LOD cube-sphère (S1 § 2, 6, 9) : quadtree de chunks, maillage en worker natif. */
  Lod: Object.freeze({
    MAX_DEPTH: 6,
    /** Sommets par côté d'un chunk. */
    CHUNK_RESOLUTION: 33,
    SPLIT_FACTOR: 2,
    MERGE_FACTOR: 2.6,
    /** Profondeur des jupes, en fraction de la taille du chunk. */
    SKIRT_DEPTH_FACTOR: 0.05,
    STARTUP_DEPTH: 2,
    /** Chunks dont le maillage est envoyé au GPU par image, au plus. */
    MAX_UPLOADS_PER_FRAME: 6,
    /** Files de maillage de chunks (S1 § 8). J1 : maillage sur le fil principal (DECISIONS D-03),
     * fabrique injectable pour les tests ; de vrais workers possible ensuite (imports relatifs uniquement). */
    WORKER_COUNT: 4,
  }),

  /** Ciel lointain (inaccessible) : nébuleuse et trou noir supermassif peints sur un dôme qui suit la caméra. */
  DeepSky: Object.freeze({
    RADIUS: 45000,
    /** Direction (à normaliser au chargement) et taille angulaire de la nébuleuse (rad). */
    NEBULA_DIR: new THREE.Vector3(-0.55, 0.35, 0.76),
    NEBULA_SIZE: 0.75,
    NEBULA_INTENSITY: 1.1,
    /** Trou noir : direction, rayon angulaire (rad) de l'ombre, du disque d'accrétion, et du vide d'étoiles autour. */
    HOLE_DIR: new THREE.Vector3(0.62, 0.22, -0.75),
    HOLE_SHADOW: 0.045,
    HOLE_DISK: 0.21,
    HOLE_VOID: 0.4,
    /** Inclinaison du disque d'accrétion (rad) autour de la ligne de visée. */
    HOLE_TILT: 0.45,
  }),

  /** Géante gazeuse explorable (pas de sol) : gravité forte qui attire de loin, couches de nuages, pression qui
   * abîme la coque progressivement avec la profondeur (jamais instantané). */
  GasGiant: Object.freeze({
    NAME: "Tempestas",
    POSITION: new THREE.Vector3(-17000, 2500, 13000),
    /** Sommet des nuages (m) et épaisseur de la brume au-dessus (m). */
    RADIUS: 4000,
    HAZE: 900,
    /** Gravité au sommet des nuages (m/s²), en g0 × (R / r)², bornée sous le sommet. */
    G0: 14,
    /** Portée de la gravité (m du centre) : pleine jusqu'à INFLUENCE, nulle à INFLUENCE + FADE (épargne Terra). */
    INFLUENCE: 12000,
    FADE: 3000,
    /** Traînée (1/s) à densité 1 : l'atmosphère freine sans plafonner la vitesse (la gravité accélère). */
    DRAG: 0.12,
    /** Profondeur (m sous le sommet des nuages) pour une densité 1. */
    DENSITY_DEPTH: 1500,
    /** Dégâts de pression (PV/s) = CRUSH_RATE × (profondeur / CRUSH_DEPTH)², à partir de SAFE_DEPTH. */
    SAFE_DEPTH: 300,
    CRUSH_DEPTH: 1000,
    CRUSH_RATE: 6,
    /** Profondeurs d'alerte (m). */
    WARN_DEPTH: 600,
    CRITICAL_DEPTH: 1400,
    /** Couleurs des bandes. */
    BAND_A: new THREE.Color(0.86, 0.66, 0.42),
    BAND_B: new THREE.Color(0.62, 0.38, 0.22),
    BAND_C: new THREE.Color(0.95, 0.88, 0.74),
    STORM: new THREE.Color(0.78, 0.28, 0.16),
  }),

  /** Gravité : somme de toutes les planètes, g0 × (R / r)² ; × SPACE_MUL au-delà de l'atmosphère (fronde). */
  Gravity: Object.freeze({
    SPACE_MUL: 3,
    /** Largeur (m) du raccord 1 → SPACE_MUL au-dessus de Planet.ATMOSPHERE_RADIUS. */
    BLEND: 400,
  }),

  /** Astéroïdes : ceinture autour de Mineria + champ épars dans le système. */
  Asteroids: Object.freeze({
    SEED: 9001,
    /** Dégâts de collision : PV de coque par m/s de vitesse d'impact (au-delà de 8 m/s). */
    COLLISION_DAMAGE: 0.5,
    Belt: Object.freeze({
      PLANET: "C",
      INNER_RADIUS: 2100,
      OUTER_RADIUS: 2700,
      /** Épaisseur totale (m) perpendiculaire au plan de la ceinture. */
      THICKNESS: 140,
      /** Inclinaison du plan de la ceinture autour de l'axe X monde. */
      TILT: deg(18),
      COUNT: 320,
      MIN_SIZE: 4,
      MAX_SIZE: 34,
    }),
    Field: Object.freeze({
      COUNT: 110,
      MIN_SIZE: 8,
      MAX_SIZE: 60,
      /** Distance minimale au centre d'une planète (m). */
      MIN_PLANET_DISTANCE: 1800,
      /** Boîte de placement (monde) : coins min / max. */
      MIN: new THREE.Vector3(-3000, -2500, -6000),
      MAX: new THREE.Vector3(19000, 2500, 10000),
    }),
    Mining: Object.freeze({
      /** Distance max (m) entre le vaisseau et la SURFACE de l'astéroïde. */
      RANGE: 40,
      /** Durée d'un cycle d'extraction (s). */
      INTERVAL: 1.2,
      /** Chance qu'un cycle d'extraction donne 1 unité. */
      YIELD_CHANCE: 0.55,
      /** Tirage de la ressource obtenue (poids). */
      WEIGHTS: Object.freeze({ iron: 0.6, crystal: 0.3, plasma: 0.1 }),
      /** Unités extractibles par astéroïde (x = min, y = max), selon sa taille. */
      UNITS: Object.freeze({ min: 3, max: 12 }),
      RESPAWN_TIME: 240,
      /** Vitesse relative max (m/s) pour miner. */
      MAX_SPEED: 25,
    }),
  }),

  Sun: Object.freeze({
    /** Distance du soleil au centre du système (rendu). */
    DISTANCE: 50000,
    /** Durée d'un tour complet (s). */
    CYCLE_PERIOD: 1200,
    /** Inclinaison de l'orbite du soleil. */
    INCLINATION: deg(20),
    /** Intensité du DirectionalLight (three). */
    INTENSITY: 3,
    /** Lumière ambiante. */
    AMBIENT: 0.15,
  }),

  /** Fond d'étoiles (S1 § 11.2) : THREE.Points sur une sphère qui suit la caméra. */
  StarField: Object.freeze({
    COUNT: 5000,
    SEED: 1,
    RADIUS: 40000,
    /** Taille d'un point (px). */
    POINT_SIZE: 1.5,
    /** Teintes de base tirées au hasard (blanc, bleuté, jaune) et variation aléatoire par canal
     * (± VARIATION, borné 0..1). */
    TINTS: Object.freeze([
      new THREE.Color(1, 1, 1),
      new THREE.Color(0.8, 0.86, 1),
      new THREE.Color(1, 0.93, 0.78),
    ]),
    VARIATION: 0.12,
  }),

  /** Océan provisoire du J1 (sphère au niveau de la mer ; le vrai shader d'océan arrive au J3). */
  Ocean: Object.freeze({
    RADIAL_SEGMENTS: 128,
    RINGS: 64,
    ALPHA: 0.85,
    ROUGHNESS: 0.2,
  }),

  Atmosphere: Object.freeze({
    VIEW_SAMPLES: 10,
    LIGHT_SAMPLES: 6,
    /** Hauteur d'échelle Rayleigh / Mie (m). */
    RAYLEIGH_SCALE_HEIGHT: 160,
    MIE_SCALE_HEIGHT: 60,
    /** Multiplie les coefficients de diffusion de la palette : coque épaissie (300 → 600 m), même opacité. */
    OPTICAL_SCALE: 0.5,
    MIE_G: 0.76,
    SUN_INTENSITY: 13,
  }),

  /** Rentrée atmosphérique : charge thermique 0..1 (1 = désintégration). Taux = GAIN × profondeur ×
   * (excès / SPEED_REF)² × (SHALLOW + STEEP × sin²(pente)), pente = angle de descente sous l'horizontale. */
  Reentry: Object.freeze({
    /** Vitesse sans échauffement (m/s) : au-dessous, aucune charge. */
    SAFE_SPEED: 260,
    SPEED_REF: 400,
    GAIN: 0.3,
    /** Facteur d'angle : rasant (≈ 0°) → SHALLOW ; vertical → SHALLOW + STEEP. */
    SHALLOW: 0.35,
    STEEP: 2.6,
    /** Profondeur (m sous le plafond de l'air) pour la pleine densité de chauffe. */
    DEPTH: 240,
    /** Refroidissement (1/s) quand la charge ne monte plus. */
    COOL: 0.15,
    /** Seuils d'alerte. */
    WARN: 0.3,
    CRITICAL: 0.7,
  }),

  Air: Object.freeze({
    /** Densité = exp(-altitude / SCALE_HEIGHT) entre le niveau de la mer et CEILING (m). */
    SCALE_HEIGHT: 160,
    CEILING: 600,
  }),

  Camera: Object.freeze({
    /** Caméra 3e personne : distance derrière et hauteur au-dessus du vaisseau (m). */
    FOLLOW_DISTANCE: 24,
    FOLLOW_HEIGHT: 6,
    /** Style NMS : l'orientation de la caméra rattrape celle du vaisseau avec un léger retard (1/s). */
    ROTATION_STIFFNESS: 7,
    /** Point visé : devant le vaisseau, un peu au-dessus (le vaisseau apparaît sous le centre de l'écran). */
    LOOK_AHEAD: 30,
    LOOK_HEIGHT: 2.5,
    /** Champ de vision (deg) : + FOV_SPEED_BONUS à la vitesse max, + FOV_BOOST_BONUS en boost, lissage (1/s). */
    FOV_SPEED_BONUS: 10,
    FOV_BOOST_BONUS: 16,
    FOV_SMOOTHING: 4,
    /** Tremblement en boost (m). */
    BOOST_SHAKE: 0.1,
    /** Élan de la caméra : en boost elle recule de SURGE_BACK m (le vaisseau s'éloigne), au freinage elle
     * avance de SURGE_BRAKE m vers le vaisseau (emportée par l'élan), FOV − BRAKE_FOV (deg),
     * tremblement BRAKE_SHAKE (m). Lissage SURGE_SMOOTHING (1/s). */
    SURGE_BACK: 5,
    SURGE_BRAKE: 9,
    SURGE_SMOOTHING: 3,
    BRAKE_FOV: 8,
    BRAKE_SHAKE: 0.12,
    /** Pulsations (rad/s) du tremblement : décalage (shake·sin(X·t), shake·sin(Y·t + SHAKE_PHASE_Y), 0). */
    SHAKE_FREQUENCY: Object.freeze({ x: 37, y: 53 }),
    SHAKE_PHASE_Y: 1,
    /** Retour visuel du freinage (S2 § 9.2) : S maintenu et vitesse > BRAKE_FEEDBACK_MIN_SPEED (m/s) →
     * braking = 1 avec turbo disponible, sinon BRAKE_FEEDBACK. */
    BRAKE_FEEDBACK: 0.6,
    BRAKE_FEEDBACK_MIN_SPEED: 2,
  }),

  Ship: Object.freeze({
    HULL: 100,
    SHIELD: 0,
    /** Poussées (m/s²). */
    THRUST_MAIN: 60,
    THRUST_VERTICAL: 25,
    THRUST_LATERAL: 20,
    /** Boost : vitesse max et poussée avant × BOOST_MULTIPLIER (atmo 600 m/s, espace 1000 m/s).
     * Durée (s) et recharge (s). */
    BOOST_MULTIPLIER: 4,
    BOOST_DURATION: 5,
    BOOST_RECHARGE: 8,
    /** Limiteur de vitesse de l'assistance de vol (FA ON) : atmosphère / espace (m/s).
     * FA OFF : seulement SAFETY_MAX_SPEED. */
    MAX_SPEED_ATMO: 80,
    MAX_SPEED_SPACE: 350,
    /** Air : vitesse de survol MAX_SPEED_ATMO atteinte dès cette densité (≈ 220 m d'altitude).
     * Turbo coupé dans l'air. */
    ATMO_FULL_DENSITY: 0.25,
    SAFETY_MAX_SPEED: 1500,
    /** Atmosphère (FA ON ou OFF : c'est l'air), au-dessus de la vitesse max : frottement progressif (1/s),
     * × (0.35 + 0.65 × √densité) : faible en haute atmosphère, plein près du sol. */
    ATMO_BRAKE: 0.6,
    /** Vide, FA ON, poussée avant : la vitesse tourne vers le nez à ce taux (rad/s), norme conservée. */
    SPACE_STEER_RATE: 1.5,
    /** Coefficient de traînée à densité 1 (1/s). */
    DRAG_ATMO: 0.4,
    /** Vide : aucune traînée (newtonien). */
    DRAG_SPACE: 0,
    /** Freinage intelligent (FA ON, S) : décélération (m/s²) opposée à la vitesse, jusqu'à l'arrêt (× boost). */
    BRAKE_ACCEL: 90,
    /** Freinage vaisseau retourné (nez opposé à la vitesse) : le réacteur principal s'ajoute aux nacelles,
     * décélération × (1 + RETRO_BRAKE_BONUS × alignement). */
    RETRO_BRAKE_BONUS: 0.8,
    /** Poussée arrière (S) = THRUST_MAIN × REVERSE_FACTOR. */
    REVERSE_FACTOR: 0.9,
    /** Vitesses angulaires max visées par l'assistance (rad/s). */
    PITCH_RATE: 1.8,
    YAW_RATE: 1.5,
    ROLL_RATE: 2.6,
    /** Accélérations angulaires des propulseurs de manœuvre (rad/s²). */
    PITCH_ACCEL: 4,
    YAW_ACCEL: 3.5,
    ROLL_ACCEL: 6,
    /** Constante de temps (s) de l'assistance pour annuler la dérive latérale/verticale. */
    ASSIST_RESPONSE: 0.6,
    /** Sensibilité souris : radians de commande par pixel (saturé à 1). */
    MOUSE_SENSITIVITY: 0.004,
    /** Retour au centre du manche virtuel de la souris (1/s, décroissance exponentielle). */
    MOUSE_RECENTER: 0.8,
    /** Rayon de collision (m). */
    RADIUS: 5,
    /** Boîte de collision de la coque (m, centrée sur l'origine du vaisseau ; filet de sécurité : Rapier ou
     * collisions maison. Hauteur 1,0 : le ventre (-0,5) reste au-dessus du sol quand le vaisseau est posé
     * sur son train (1,75 m). */
    COLLISION_BOX: new THREE.Vector3(12, 1, 8.4),
    /** Capacité de soute (unités). */
    CARGO: 10,

    /** Tuyères (repère du vaisseau : avant +Z) et flammes animées des réacteurs. */
    ENGINES: Object.freeze({
      NOZZLES: Object.freeze([
        Object.freeze({ position: new THREE.Vector3(0.48, 0, -4.3), radius: 0.32 }),
        Object.freeze({ position: new THREE.Vector3(-0.48, 0, -4.3), radius: 0.32 }),
      ]),
      /** Longueur de flamme (m) au ralenti / à pleine poussée ; × BOOST_LENGTH_MUL en boost. */
      FLAME_IDLE: 0.8,
      FLAME_MAX: 9,
      BOOST_LENGTH_MUL: 2.2,
      /** Réponse de la poussée affichée (1/s). */
      RESPONSE: 8,
      CORE_COLOR: new THREE.Color(0.75, 0.9, 1),
      OUTER_COLOR: new THREE.Color(0.2, 0.5, 1),
      LIGHT_INTENSITY: 6,
      LIGHT_RANGE: 25,
    }),

    /** Propulseurs sous les ailes (modèle player_wing_pod, origine = pivot), montés en MOUNTS.
     * Tuyère du pod en repère pod. Repère du vaisseau : avant +Z. */
    WING_PODS: Object.freeze({
      /** Mi-envergure, dans une baie découpée dans l'aile : axe de rotation = X local au centre de la nacelle. */
      MOUNTS: Object.freeze([
        new THREE.Vector3(3.4, -0.03, -0.08),
        new THREE.Vector3(-3.4, -0.03, -0.08),
      ]),
      /** Vitesse de rotation max des nacelles (rad/s), réponse (1/s). */
      ROTATE_SPEED: 12,
      ROTATE_RESPONSE: 16,
      /** Angle de repos (nacelle rangée à l'horizontale, éteinte). Rotation libre sur 360°. */
      REST_ANGLE: deg(0),
      /** Roulis : demande verticale ± roll × ROLL_GAIN par nacelle (gauche +, droite −) ; une en haut, une en bas. */
      ROLL_GAIN: 0.8,
      /** Délai sans demande avant de ranger et d'éteindre les nacelles (s). */
      IDLE_DELAY: 0.4,
      /** Sous cette norme de demande, l'angle ne change pas. */
      IDLE_DEMAND: 0.05,
      /** Le boost n'allonge la flamme que si l'angle est sous cette valeur. */
      BOOST_MAX_ANGLE: deg(30),
      NOZZLE: Object.freeze({ position: new THREE.Vector3(0, 0, -1.05), radius: 0.22 }),
    }),

    /** Train d'atterrissage (repère du vaisseau : +Y haut, +Z avant, −X droite). Pivots des jambes ;
     * une jambe déployée pend vers −Y ; repliée = rotation de stow_angle autour de stow_axis
     * (axe local du vaisseau ; source : "x" → (1, 0, 0), "z" → (0, 0, 1)). */
    GEAR: Object.freeze({
      /** Durée de sortie / rentrée du train (s) et longueur d'une jambe (m). */
      DEPLOY_TIME: 1.5,
      LEG_LENGTH: 1.2,
      NOSE: Object.freeze({
        mount: new THREE.Vector3(0, -0.55, 2.4),
        stowAxis: new THREE.Vector3(1, 0, 0),
        stowAngle: deg(-90),
      }),
      MAINS: Object.freeze([
        Object.freeze({
          mount: new THREE.Vector3(1.3, -0.55, -0.9),
          stowAxis: new THREE.Vector3(0, 0, 1),
          stowAngle: deg(-90),
        }),
        Object.freeze({
          mount: new THREE.Vector3(-1.3, -0.55, -0.9),
          stowAxis: new THREE.Vector3(0, 0, 1),
          stowAngle: deg(90),
        }),
      ]),
    }),

    LASER: Object.freeze({
      DAMAGE: 10,
      /** Tirs par seconde. */
      FIRE_RATE: 6,
      PROJECTILE_SPEED: 900,
      RANGE: 800,
      /** Assistance de visée : le tir s'aligne sur le point d'interception s'il est à moins de cet angle du nez. */
      GIMBAL_ANGLE: deg(4),
    }),
  }),

  Landing: Object.freeze({
    /** Distance centre du vaisseau → sol quand il est posé (hauteur du train) / au contact du ventre (m). */
    GEAR_HEIGHT: 1.75,
    BELLY_HEIGHT: 0.6,
    /** Vitesse (m/s) et inclinaison max d'un atterrissage réussi. */
    MAX_SPEED: 6,
    MAX_TILT: deg(25),
    /** Dégâts d'atterrissage dur : PV par m/s d'excès, minimum. */
    DAMAGE_PER_MS: 5,
    MIN_DAMAGE: 5,
    BOUNCE: 0.3,
    /** Contact sol (hors atterrissage réussi) au-delà de cette vitesse : vaisseau détruit (explosion). */
    DESTROY_SPEED: 10,
    /** Dégâts dans l'eau (PV/s). */
    WATER_DPS: 20,
    /** Traînée dans l'eau (1/s). */
    WATER_DRAG: 3,
    /** Profondeur sous la surface (m, centre du vaisseau) à partir de laquelle c'est fatal. */
    WATER_KILL_DEPTH: 0,
    /** Rayon du pad (m) et réparation sur le pad (PV/s). */
    PAD_RADIUS: 25,
    PAD_REPAIR_RATE: 2,
    GEAR_AUTO_RETRACT_ALTITUDE: 40,
    /** Garde au sol (assistance ON, poussée avant sans descente) : hauteur mini (m), montée max (m/s),
     * anticipation du relief (s), temps de réponse (s). */
    GROUND_CLEARANCE: 6,
    GROUND_CLIMB_SPEED: 60,
    GROUND_LOOK_AHEAD: 1,
    GROUND_RESPONSE: 0.4,
    /** Décollage assisté : poussée avant × TAKEOFF_THRUST_SCALE tant que le vaisseau n'a pas atteint
     * GROUND_CLEARANCE. */
    TAKEOFF_THRUST_SCALE: 0.15,
    /** Limiteur de descente (assistance ON) : |v/s| ≤ max(DESCENT_MIN_SPEED, (alt − GEAR_HEIGHT) × DESCENT_RATE). */
    DESCENT_MIN_SPEED: 4,
    DESCENT_RATE: 1.5,
  }),

  Resources: Object.freeze({
    /** Par type de ressource : prix (crédits/unité), nombre de gisements, quantité par gisement (min, max). */
    TYPES: Object.freeze({
      iron: Object.freeze({ price: 10, deposits: 60, minQty: 10, maxQty: 25 }),
      crystal: Object.freeze({ price: 25, deposits: 32, minQty: 8, maxQty: 18 }),
      plasma: Object.freeze({ price: 60, deposits: 14, minQty: 5, maxQty: 10 }),
    }),
  }),

  Mining: Object.freeze({
    RANGE: 20,
    /** Minage en vol stationnaire (F maintenu) : distance max au gisement (m) et vitesse max (m/s). */
    HOVER_RANGE: 50,
    HOVER_MAX_SPEED: 8,
    /** Durée d'un cycle (s), × DRILL_FACTOR_PER_LEVEL par niveau de foreuse. */
    INTERVAL: 1.5,
    DRILL_FACTOR_PER_LEVEL: 0.75,
    RESPAWN_TIME: 180,
    MAX_SLOPE: deg(15),
    DEPOSIT_SEED: 777,
    LOOT_PICKUP_RANGE: 10,
    /** Planète des gisements, espacement minimal (m), altitude min (m / mer), altitude min du plasma
     * (zones exposées). */
    DEPOSIT_PLANET: "C",
    MIN_SPACING: 60,
    MIN_ALTITUDE: 3,
    PLASMA_MIN_ALTITUDE: 60,
  }),

  Upgrades: Object.freeze({
    /** Par amélioration : valeurs par niveau (0..3) et prix des niveaux 1..3. */
    TRACKS: Object.freeze({
      hull: Object.freeze({ values: Object.freeze([100, 150, 220, 300]), prices: Object.freeze([200, 500, 1200]) }),
      engine: Object.freeze({ values: Object.freeze([1, 1.2, 1.4, 1.6]), prices: Object.freeze([150, 400, 1000]) }),
      cargo: Object.freeze({ values: Object.freeze([10, 20, 35, 50]), prices: Object.freeze([150, 450, 1100]) }),
      weapon: Object.freeze({
        values: Object.freeze([10, 14, 20, 28]),
        fireRateBonus: 0.1,
        prices: Object.freeze([250, 600, 1500]),
      }),
      shield: Object.freeze({ values: Object.freeze([0, 50, 100, 160]), prices: Object.freeze([300, 700, 1600]) }),
      drill: Object.freeze({
        values: Object.freeze([1, 0.75, 0.5625, 0.421875]),
        prices: Object.freeze([100, 300, 800]),
      }),
    }),
  }),

  Shield: Object.freeze({
    /** Régénération (PV/s) après REGEN_DELAY (s) sans dégâts. */
    REGEN_RATE: 5,
    REGEN_DELAY: 4,
  }),

  Base: Object.freeze({
    /** Seed du placement de la base joueur (terrain plat côté jour). */
    PLACEMENT_SEED: 99,
    MAX_PLACEMENT_SLOPE: deg(5),
    MIN_PLACEMENT_ALTITUDE: 10,
    HQ_HP: 1500,
    PAD_HP: 600,
    HANGAR_HP: 800,
    REPAIR_CREDITS_PER_HP: 0.5,
    /** Emplacements fixes en m dans le repère tangent local : x = est, y = nord. */
    SLOTS: Object.freeze({
      hq: Object.freeze({ x: 0, y: 40 }),
      pad: Object.freeze({ x: 0, y: 0 }),
      hangar: Object.freeze({ x: -45, y: 30 }),
      turrets: Object.freeze([
        Object.freeze({ x: 60, y: 0 }),
        Object.freeze({ x: -60, y: 0 }),
        Object.freeze({ x: 40, y: 60 }),
        Object.freeze({ x: -40, y: 60 }),
        Object.freeze({ x: 40, y: -50 }),
        Object.freeze({ x: -40, y: -50 }),
      ]),
      missileBattery: Object.freeze({ x: 70, y: 45 }),
      shieldGenerator: Object.freeze({ x: -25, y: 55 }),
      radar: Object.freeze({ x: 30, y: 75 }),
      refinery: Object.freeze({ x: -70, y: -10 }),
      droneBay: Object.freeze({ x: -55, y: -45 }),
    }),
    STARTING_TURRETS: 2,
    STARTING_CREDITS: 0,
    /** Terrain aplani autour du centre d'une base : rayon plein (m) puis raccord progressif (m). */
    FLATTEN_RADIUS: 100,
    FLATTEN_BLEND: 40,
    /** Recherche du site : candidats testés, phase du soleil au démarrage (matinée),
     * élévation du soleil visée (min, max, rad). */
    SITE_CANDIDATES: 4000,
    START_SUN_PHASE: 0.62,
    START_SUN_ELEVATION: Object.freeze({ min: deg(15), max: deg(50) }),
  }),

  /** Base ennemie (QG sur Kharon) : seed de placement et emplacements (x = est, y = nord) en m. */
  EnemyBase: Object.freeze({
    PLANET: "B",
    PLACEMENT_SEED: 7,
    HQ_HP: 3000,
    SLOTS: Object.freeze({
      hq: Object.freeze({ x: 0, y: 0 }),
      pad: Object.freeze({ x: 0, y: -60 }),
      turrets: Object.freeze([
        Object.freeze({ x: 80, y: 0 }),
        Object.freeze({ x: -80, y: 0 }),
        Object.freeze({ x: 0, y: 80 }),
        Object.freeze({ x: 0, y: -80 }),
        Object.freeze({ x: 57, y: 57 }),
        Object.freeze({ x: -57, y: 57 }),
        Object.freeze({ x: 57, y: -57 }),
        Object.freeze({ x: -57, y: -57 }),
      ]),
    }),
  }),

  /** Défenses achetables de la base. Les tableaux sont indexés par niveau (prices[i] = prix du niveau i + 1). */
  Defenses: Object.freeze({
    Turret: Object.freeze({ PRICE: 400, MAX_SLOTS: 6 }),
    TurretLevel: Object.freeze({ BONUS_PER_LEVEL: 0.25, PRICES: Object.freeze([500, 1200, 2500]) }),
    MissileBattery: Object.freeze({
      PRICES: Object.freeze([900, 1800]),
      RANGE: 1500,
      DAMAGE: 60,
      /** Intervalle entre salves (s), missiles par salve selon le niveau. */
      SALVO_INTERVAL: 6,
      MISSILES_PER_SALVO: Object.freeze([1, 2]),
      MISSILE_SPEED: 220,
      /** Virage max (rad/s). */
      MISSILE_TURN_RATE: 2.5,
      MISSILE_LIFETIME: 10,
      HP: 300,
    }),
    BaseShield: Object.freeze({
      PRICES: Object.freeze([1000, 2200, 4000]),
      /** Capacité (PV) selon le niveau. */
      CAPACITY: Object.freeze([500, 1000, 2000]),
      /** Régénération (PV/s) après REGEN_DELAY (s) sans dégâts. */
      REGEN_RATE: 20,
      REGEN_DELAY: 8,
      RADIUS: 120,
      HP: 300,
    }),
    Radar: Object.freeze({
      PRICES: Object.freeze([600, 1400]),
      /** Préavis des raids (s) et portée de détection (m) selon le niveau. */
      WARNING_TIME: 45,
      ENEMY_RANGE: Object.freeze([2000, 5000]),
      HP: 250,
    }),
    RepairDrones: Object.freeze({
      PRICES: Object.freeze([700, 1500]),
      /** Réparation (PV/s) selon le niveau, active après OUT_OF_COMBAT_DELAY (s) hors combat. */
      RATE: Object.freeze([10, 25]),
      OUT_OF_COMBAT_DELAY: 5,
    }),
    Refinery: Object.freeze({
      PRICES: Object.freeze([800, 2000]),
      /** Bonus de revenu (fraction) selon le niveau. */
      BONUS: Object.freeze([0.15, 0.3]),
      HP: 400,
    }),
  }),

  /** Tourelles (alliées et ennemies). */
  Turret: Object.freeze({
    HP: 200,
    RANGE: 1200,
    /** Vitesse de rotation (rad/s). */
    TURN_RATE: deg(90),
    DAMAGE: 12,
    /** Tirs par seconde. */
    FIRE_RATE: 1.5,
    PROJECTILE_SPEED: 500,
    RESPAWN_TIME: 90,
    /** Tourelles de la base ennemie, rayon de l'anneau (m). */
    ENEMY_COUNT: 8,
    ENEMY_RING_RADIUS: 90,
    /** Pas d'échantillonnage (m) du test de ligne de vue. */
    LOS_SAMPLE_STEP: 20,
  }),

  Enemy: Object.freeze({
    /** Niveaux de menace : atteints quand le joueur a livré `delivered` crédits (cumul).
     * raidInterval (s) = 0 : pas de raid. */
    THREAT: Object.freeze([
      Object.freeze({
        level: 1, delivered: 0, maxFighters: 3, hpMul: 1, turretDmgMul: 1, raidInterval: 0, raidSize: 0,
      }),
      Object.freeze({
        level: 2, delivered: 400, maxFighters: 4, hpMul: 1.1, turretDmgMul: 1.1, raidInterval: 360, raidSize: 3,
      }),
      Object.freeze({
        level: 3, delivered: 1000, maxFighters: 5, hpMul: 1.2, turretDmgMul: 1.2, raidInterval: 300, raidSize: 4,
      }),
      Object.freeze({
        level: 4, delivered: 2000, maxFighters: 6, hpMul: 1.3, turretDmgMul: 1.3, raidInterval: 240, raidSize: 5,
      }),
      Object.freeze({
        level: 5, delivered: 3500, maxFighters: 8, hpMul: 1.4, turretDmgMul: 1.4, raidInterval: 180, raidSize: 6,
      }),
    ]),

    Harvester: Object.freeze({
      HP: 120,
      MAX_SPEED_ATMO: 80,
      MAX_SPEED_SPACE: 155,
      CARGO: 20,
      /** Durée d'un cycle de minage (s). */
      MINE_INTERVAL: 4,
      BASE_COUNT: 2,
      MAX_COUNT: 4,
      RADIUS: 6,
    }),

    Fighter: Object.freeze({
      HP: 40,
      MAX_SPEED_ATMO: 140,
      MAX_SPEED_SPACE: 350,
      /** Poussée (m/s²) et virage max (rad/s). */
      THRUST: 70,
      TURN_RATE: 1.8,
      RADIUS: 3,
      ESCORT_DISTANCE: 60,
      ESCORT_THREAT_RADIUS: 800,
      DETECT_RANGE: 1500,
      ATTACK_RANGE: 600,
      FIRE_CONE: deg(8),
      /** Durée d'une manœuvre d'évitement (s) : min, max. */
      EVADE_MIN: 2,
      EVADE_MAX: 4,
      FLEE_HP_FRACTION: 0.25,
      LOSE_TARGET_TIME: 10,
      MIN_TERRAIN_CLEARANCE: 30,
      LOOT_CREDITS_MIN: 30,
      LOOT_CREDITS_MAX: 60,
      LOOT_CRYSTAL_CHANCE: 0.3,
      LOOT_CRYSTAL_MIN: 1,
      LOOT_CRYSTAL_MAX: 2,

      Laser: Object.freeze({
        DAMAGE: 6,
        FIRE_RATE: 3,
        RANGE: 500,
        /** Dispersion (rad). */
        SPREAD: deg(2),
        PROJECTILE_SPEED: 800,
      }),
    }),

    /** Convois de plasma : cargos lourds escortés, de Mineria (C) vers la base ennemie (B). */
    Convoy: Object.freeze({
      /** Premier départ (s de partie) puis intervalle entre deux convois (s). */
      FIRST_DELAY: 150,
      INTERVAL: 300,
      CARGO_COUNT: 2,
      ESCORTS: 2,
      HP: 360,
      RADIUS: 9,
      /** Échelle du modèle provisoire (récolteur agrandi, en attendant le modèle dédié). */
      MODEL_SCALE: 1.8,
      MAX_SPEED_ATMO: 60,
      MAX_SPEED_SPACE: 120,
      THRUST: 35,
      TURN_RATE: 0.8,
      MIN_TERRAIN_CLEARANCE: 40,
      /** Distance au centre de la planète pendant la croisière (> Planet.ATMOSPHERE_RADIUS). */
      CRUISE_RADIUS: 2000,
      /** Pas angulaire max entre deux points de passage d'un arc autour d'une planète. */
      ARC_STEP: deg(40),
      /** Hauteur (m) au-dessus du pad pour le dernier point de passage. */
      APPROACH_HEIGHT: 60,
      /** Rayon (m) « point de passage atteint ». */
      ARRIVE_RADIUS: 80,
      /** Distance (m) sous laquelle le cargo ralentit à l'approche du dernier point. */
      SLOW_RADIUS: 400,
      /** Écart (m) entre deux cargos au départ (en file). */
      SPACING: 60,
      /** Plasma transporté par cargo : livré (× prix) à l'arrivée, lâché (en conteneurs) si détruit. */
      PLASMA: 15,
      LOOT_CONTAINERS: 3,
      LOOT_CREDITS: 120,
    }),
  }),

  Death: Object.freeze({
    RESPAWN_DELAY: 3,
  }),

  Combat: Object.freeze({
    MAX_PROJECTILES: 512,
    /** Durée de vie d'un projectile = portée / vitesse × PROJECTILE_LIFETIME_MARGIN. */
    PROJECTILE_LIFETIME_MARGIN: 1.1,
  }),

  /** Couche nuageuse : coque sphérique, bruit fbm 3D animé. */
  Clouds: Object.freeze({
    /** Altitude de la couche au-dessus du niveau de la mer (m). */
    HEIGHT: 220,
    /** Rotation de la couche autour de l'axe Y de la planète (rad/s). */
    DRIFT_SPEED: 0.003,
    /** Fréquence de base du bruit (cycles par rayon unitaire). */
    NOISE_SCALE: 3.5,
    /** Opacité max d'un nuage plein. */
    OPACITY: 0.7,
    /** Fondu quand la caméra approche de la couche (m, de part et d'autre). */
    FADE_DISTANCE: 60,
    /** Couverture 0..1 et teinte par planète (clé = id). */
    PLANETS: Object.freeze({
      A: Object.freeze({ coverage: 0.38, color: new THREE.Color(1, 1, 1) }),
      B: Object.freeze({ coverage: 0.5, color: new THREE.Color(0.55, 0.47, 0.4) }),
      C: Object.freeze({ coverage: 0.25, color: new THREE.Color(0.98, 0.88, 0.75) }),
    }),
  }),

  /** Minicarte : vue de dessus du système (plan XZ, +X à droite, +Z en bas). */
  Minimap: Object.freeze({
    /** Côté du contrôle (px d'interface). */
    SIZE: 200,
    /** Centre de la vue (x = x monde, y = z monde) et demi-largeur couverte (m) :
     * A, B et C tiennent avec leur atmosphère. */
    CENTER: Object.freeze({ x: 8000, y: 3000 }),
    RANGE: 9500,
    /** Fréquence max de redessin (Hz). */
    REFRESH_RATE: 10,
  }),

  /** Scanner 3D (à la Elite) : disque orienté selon le vaisseau, contacts sur tiges verticales. */
  Scanner: Object.freeze({
    /** Portée (m) : au-delà, contacts ramenés sur le bord du disque. */
    RANGE: 2500,
    /** Viewport (px d'interface), centré en bas de l'écran, BOTTOM px au-dessus du bord. */
    WIDTH: 340,
    HEIGHT: 190,
    BOTTOM: 24,
    MAX_CONTACTS: 64,
  }),

  /** Missiles du joueur : verrouillage dans un cône, tir sur la cible verrouillée. */
  PlayerMissiles: Object.freeze({
    LOCK_RANGE: 1500,
    LOCK_CONE: deg(10),
    /** Temps continu dans le cône pour verrouiller (s). */
    LOCK_TIME: 1.2,
    DAMAGE: 60,
    SPEED: 480,
    /** Virage max (rad/s) et durée de vie (s). */
    TURN_RATE: 3.2,
    LIFETIME: 8,
    /** Délai min entre deux tirs (s). */
    COOLDOWN: 1.5,
    /** Munitions max ; rechargées en entier sur le pad de la base. */
    AMMO: 6,
    /** Largage : le missile tombe sous le vaisseau (vitesse du vaisseau + DROP_SPEED vers le bas du vaisseau),
     * sans guidage, pendant DROP_TIME (s). */
    DROP_TIME: 0.45,
    DROP_SPEED: 16,
    /** Allumage : la vitesse monte de la vitesse au largage jusqu'à SPEED en BOOST_TIME (s), guidage actif. */
    BOOST_TIME: 0.9,
  }),

  /** Indicateurs de visée : point d'interception des lasers sur les ennemis proches. */
  Aim: Object.freeze({
    /** Portée d'affichage (m). */
    RANGE: 1200,
    /** Indicateurs simultanés max. */
    MAX_INDICATORS: 6,
    /** Rayon écran (px) autour du centre pour « dans le viseur ». */
    ON_TARGET_PX: 18,
    /** Viseur flottant (style No Man's Sky) : rayon de débattement (fraction de min(largeur, hauteur)). */
    RETICLE_RADIUS: 0.22,
    /** Les lasers visent le viseur flottant, dans ce cône autour du nez (rad). */
    RETICLE_GIMBAL: deg(20),
    /** Distance (m) du point visé par le viseur flottant. */
    RETICLE_DISTANCE: 600,
  }),

  /** Rayon extracteur : minage visuel + aspiration du butin proche quand F est maintenu en vol. */
  Extractor: Object.freeze({
    LOOT_RANGE: 120,
    /** Vitesse d'aspiration (m/s), ajoutée à celle du vaisseau (le butin le rattrape même en vol rapide). */
    PULL_SPEED: 70,
    /** Aspiration automatique du butin (sans touche) dans ce rayon (m). */
    AUTO_RANGE: 400,
    /** Butin refusé (soute pleine) : ignoré par l'aspiration pendant ce délai (s). */
    REFUSE_DELAY: 5,
  }),

  /** Touches : codes physiques (KeyboardEvent.code — AZERTY et QWERTY donnent la même position). */
  Keys: Object.freeze({
    THRUST_FORWARD: "KeyW",
    THRUST_BACK: "KeyS",
    /** Schéma « No Man's Sky » : lacet sur Q / E (AZERTY), roulis sur A / D (AZERTY), s'ajoute à la souris. */
    YAW_LEFT: "KeyQ",
    YAW_RIGHT: "KeyE",
    /** Translation latérale : flèches gauche / droite. */
    STRAFE_LEFT: "ArrowLeft",
    STRAFE_RIGHT: "ArrowRight",
    ROLL_LEFT: "KeyA",
    ROLL_RIGHT: "KeyD",
    UP: "Space",
    DOWN: "ControlLeft",
    BOOST: "ShiftLeft",
    INTERACT: "KeyF",
    GEAR: "KeyG",
    FLIGHT_ASSIST: "KeyV",
    BASE_MENU: "KeyB",
    /** Missile (aussi : clic droit, MISSILE_BUTTON). */
    MISSILE: "KeyR",
    /** Minicarte affichée / masquée. */
    MINIMAP: "KeyM",
    PAUSE: "Escape",
    /** Boutons de la souris : tir laser (maintenu), missile (front montant, comme MISSILE).
     * Convention de src/core/actions.js : "Mouse0".."Mouse2". */
    FIRE_BUTTON: "Mouse0",
    MISSILE_BUTTON: "Mouse2",
  }),

  /** Apparition provisoire du J1 (avant les bases du J4) : planète A, côté jour (soleil ≈ 40° au-dessus de
   * l'horizon à la phase Base.START_SUN_PHASE), EN VOL à ALTITUDE m au-dessus du sol. */
  Spawn: Object.freeze({
    PLANET: 0,
    LAT_DEG: -10,
    LON_DEG: -80,
    ALTITUDE: 150,
    /** Planètes construites par Universe (indices dans Cfg.Planet.PLANETS) : A seule au J1, toutes au J4. */
    BUILT_PLANETS: Object.freeze([0]),
  }),

  /** Banc d'essai plat (src/testbed/) : terrain carré centré sur l'origine, piste au centre.
   * Relief en code (PlaneGeometry subdivisée + hauteurs d'un bruit simplex maison, src/sim/noise.js). */
  Testbed: Object.freeze({
    /** Côté du terrain (m) et résolution de la grille de hauteurs : 1 pas = SIZE / RESOLUTION m. */
    SIZE: 2048,
    RESOLUTION: 512,
    /** Relief : bruit simplex 3D coupé en 2D de fréquence RELIEF_FREQUENCY (1/m), hauteur 0..RELIEF_AMPLITUDE (m). */
    RELIEF_AMPLITUDE: 60,
    RELIEF_FREQUENCY: 0.004,
    SEED: 7,
    /** Zone plate autour du centre : rayon plein (m) puis raccord (m). */
    FLAT_RADIUS: 300,
    FLAT_BLEND: 200,
    /** Piste au centre, dans l'axe −Z (m). */
    RUNWAY_LENGTH: 600,
    RUNWAY_WIDTH: 40,
    /** Piste : couleur et épaisseur (m) de la dalle posée sur le sol plat. */
    RUNWAY_COLOR: new THREE.Color(0.18, 0.18, 0.2),
    RUNWAY_THICKNESS: 0.2,
    /** Gravité uniforme (m/s², vers −Y) et altitude d'apparition (m au-dessus du sol). */
    GRAVITY: 9,
    SPAWN_ALTITUDE: 20,
  }),

  Messages: Object.freeze({
    /** Durée d'affichage par défaut (s) et nombre de messages visibles. */
    DEFAULT_DURATION: 3,
    MAX_VISIBLE: 4,
  }),

  Hud: Object.freeze({
    /** Fréquence max de mise à jour de l'interface (Hz). */
    REFRESH_RATE: 15,
    /** Seuils de vitesse verticale (m/s) : alerte, danger. */
    VERTICAL_SPEED_WARN: 4,
    VERTICAL_SPEED_DANGER: 6,
  }),
});
