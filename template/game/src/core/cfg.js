// Source unique des valeurs de réglage (THREEJS.md §2) : aucune valeur en hard dans le reste du code.
// Un bloc = un objet gelé, une clé = UPPER_SNAKE_CASE (Cfg.Bloc.CLE_EN_SNAKE). L'architecte déclare les blocs ;
// les tickets de code ajoutent des clés existantes ou en déclare de nouvelles dans docs/architecture.md.
export const Cfg = Object.freeze({
  // Pas de simulation et boucle.
  Sim: Object.freeze({
    STEP_SECONDS: 1 / 60,
    MAX_STEPS_PER_FRAME: 5,
  }),
  // Rendu.
  Render: Object.freeze({
    CLEAR_COLOR: 0x05070d,
    MAX_PIXEL_RATIO: 2,
    ANTI_ALIAS: true,
  }),
  // Mesures de performance (lisées par le smoke test) : lissage exponentiel des durées par image (0..1).
  Perf: Object.freeze({
    SMOOTHING_ALPHA: 0.1,
  }),
  // Caméra (perspective).
  Camera: Object.freeze({
    FOV_DEGREES: 60,
    NEAR: 0.1,
    FAR: 5000,
    POSITION: Object.freeze([0, 1.5, 4]),
    LOOK_AT: Object.freeze([0, 0, 0]),
  }),
  // Monde de départ (remplacé par le monde du premier jalon).
  World: Object.freeze({
    CUBE_COLOR: 0x4fa3ff,
    CUBE_ROUGHNESS: 0.5,
    CUBE_SPIN_SPEED: 0.8,
    SUN_COLOR: 0xffffff,
    SUN_INTENSITY: 3,
    SUN_POSITION: Object.freeze([3, 5, 2]),
    AMBIENT_INTENSITY: 0.4,
  }),
});
