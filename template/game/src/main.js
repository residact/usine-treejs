// Point d'entrée et module d'intégration : assemble le rendu, la simulation à pas fixe, les entrées, le HUD et
// le crochet de debug. Reste petit (≤ 300 lignes) : la logique vit dans src/sim/, le monde dans src/world/…
// et s'y branche par createGame. Les valeurs de réglage viennent de src/core/cfg.js, jamais d'ici.
import * as THREE from "three";
import { Actions } from "./core/actions.js";
import { Cfg } from "./core/cfg.js";
import { events } from "./core/events.js";
import { FixedStepper } from "./core/loop.js";
import { debugHook } from "./debug/debug_hook.js";
import { CubeSpin } from "./sim/cube.js";
import { createWorld, disposeWorld } from "./world/scene.js";
import { Hud } from "./ui/hud.js";

/**
 * Crée le jeu sur un canvas. Renvoie l'objet de pilotage (aussi publié dans `window.__game` pour les contrôles de
 * l'usine : smoke test, captures, outil three_console).
 * @param {HTMLCanvasElement} canvas
 */
export function createGame(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Cfg.Render.ANTI_ALIAS });
  renderer.setClearColor(Cfg.Render.CLEAR_COLOR);
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, Cfg.Render.MAX_PIXEL_RATIO));

  const { scene, cube } = createWorld();
  const camera = new THREE.PerspectiveCamera(Cfg.Camera.FOV_DEGREES, 1, Cfg.Camera.NEAR, Cfg.Camera.FAR);
  // fromArray : les positions de cfg.js sont gelées (objets figés, THREEJS.md §2), pas de spread de tuple.
  camera.position.fromArray(Cfg.Camera.POSITION);
  const lookAt = new THREE.Vector3().fromArray(Cfg.Camera.LOOK_AT);
  camera.lookAt(lookAt);

  const actions = new Actions();
  const stepper = new FixedStepper(Cfg.Sim.STEP_SECONDS, Cfg.Sim.MAX_STEPS_PER_FRAME);
  const timer = new THREE.Timer();
  const spin = new CubeSpin(Cfg.World.CUBE_SPIN_SPEED);
  const hud = new Hud(document.getElementById("hud") ?? document.body);
  const state = {
    frame: 0,
    simSteps: 0,
    running: false,
    /** Durées CPU lissées (ms) et cumulées (pour les mesures du smoke test). */
    perf: {
      simMs: 0, renderMs: 0,
      simTotal: 0, simMax: 0, renderTotal: 0, renderMax: 0,
    },
  };

  function resize() {
    const width = canvas.clientWidth || globalThis.innerWidth || 1;
    const height = canvas.clientHeight || globalThis.innerHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  /** Un pas de simulation (durée fixe). La logique du jeu s'ajoute ici, jamais dans le rendu.
   * @param {number} step durée du pas en secondes */
  function update(step) {
    spin.step(step);
    state.simSteps += 1;
    actions.endFrame();
  }

  /**
   * Une image : avance la simulation de `deltaSeconds`, puis rend.
   * @param {number} deltaSeconds
   */
  function frame(deltaSeconds) {
    const t0 = performance.now();
    stepper.advance(deltaSeconds, update);
    const t1 = performance.now();
    renderer.render(scene, camera);
    const t2 = performance.now();
    const simMs = t1 - t0;
    const renderMs = t2 - t1;
    state.perf.simMs += (simMs - state.perf.simMs) * Cfg.Perf.SMOOTHING_ALPHA;
    state.perf.renderMs += (renderMs - state.perf.renderMs) * Cfg.Perf.SMOOTHING_ALPHA;
    state.perf.simTotal += simMs;
    state.perf.renderTotal += renderMs;
    state.perf.simMax = Math.max(state.perf.simMax, simMs);
    state.perf.renderMax = Math.max(state.perf.renderMax, renderMs);
    state.frame += 1;
    hud.update(state);
  }

  /**
   * @param {number} timestamp horloge rAF (ms)
   */
  function onAnimationFrame(timestamp) {
    timer.update(timestamp);
    frame(timer.getDelta());
  }

  const game = {
    renderer,
    scene,
    camera,
    actions,
    events,
    state,
    /** Avance de `count` images à 60 Hz, sans attendre l'horloge (tests, smoke). */
    advance(count = 1) {
      for (let i = 0; i < count; i++) frame(Cfg.Sim.STEP_SECONDS);
    },
    /** Une image de durée donnée en secondes (mesures du smoke test).
     * @param {number} deltaSeconds */
    step(deltaSeconds) {
      frame(deltaSeconds);
    },
    start() {
      if (state.running) return;
      state.running = true;
      renderer.setAnimationLoop(onAnimationFrame);
    },
    stop() {
      state.running = false;
      renderer.setAnimationLoop(null);
    },
    /** Libère tout ce que le jeu a créé : géométries, matériaux, textures, écouteurs. */
    dispose() {
      this.stop();
      globalThis.removeEventListener?.("resize", resize);
      actions.dispose();
      events.clear();
      hud.dispose();
      disposeWorld({ scene });
      renderer.dispose();
    },
  };

  globalThis.addEventListener?.("resize", resize);
  resize();
  actions.attach();
  registerDebugCommands(game, cube);
  return game;
}

/**
 * Commandes utilisables par les scénarios (tools/screens.sh) : voir src/debug/debug_hook.js.
 * @param {{ actions: Actions, state: { frame: number } }} game
 * @param {THREE.Mesh} cube
 */
function registerDebugCommands(game, cube) {
  debugHook.setActionSink((action, pressed) => game.actions.feed(action, pressed));
  debugHook.registerCommand("ping", () => "pong");
  debugHook.registerCommand("frame_count", () => game.state.frame);
  debugHook.registerCommand("cube_angle", () => cube.rotation.y);
}

function boot() {
  const canvas = document.getElementById("game");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const game = createGame(canvas);
  // @ts-expect-error publié pour le navigateur pilote (smoke, captures, outil three_console).
  globalThis.__game = game;
  game.start();
  debugHook.start();
}

if (typeof document !== "undefined") boot();
