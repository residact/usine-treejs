// Point d'entrée et module d'intégration : assemble le rendu, la simulation à pas fixe, les entrées et le
// crochet de debug. Reste petit (≤ 300 lignes) : la logique vit dans src/sim/, le monde dans src/world/…
// Squelette J1-01 : caméra, soleil et une sphère témoin (« Placeholder », retirée à l'intégration J1-17) pour
// les captures. world_env.js / sun.js / stars.js (J1-12) et universe.js (J1-17) remplacent ce squelette.
// Les valeurs de réglage viennent de src/core/cfg.js, jamais d'ici.
import * as THREE from "three";
import { Actions } from "./core/actions.js";
import { Cfg } from "./core/cfg.js";
import { events } from "./core/events.js";
import { buildBindings } from "./core/input_setup.js";
import { FixedStepper } from "./core/loop.js";
import { debugHook } from "./debug/debug_hook.js";
import { openPreview } from "./debug/world_preview.js";

/**
 * Crée le jeu sur un canvas. Renvoie l'objet de pilotage (aussi publié dans `window.__game` pour les contrôles
 * de l'usine : smoke test, captures, outil three_console).
 * @param {HTMLCanvasElement} canvas
 */
export function createGame(canvas) {
  // antialias : true et logarithmicDepthBuffer d'après S1 § 1 (0,5 m à 60 km sans scintillement).
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    logarithmicDepthBuffer: Cfg.Render.LOGARITHMIC_DEPTH_BUFFER,
  });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, Cfg.Render.MAX_PIXEL_RATIO));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000); // fond noir (S1 § 1)
  const camera = new THREE.PerspectiveCamera(Cfg.Render.FOV, 1, Cfg.Render.NEAR, Cfg.Render.FAR);
  camera.position.set(0, 0, 3); // regarde l'origine (même pose que la scène squelette de la version Godot)

  const sun = new THREE.DirectionalLight(0xffffff, Cfg.Sun.INTENSITY);
  sun.position.set(3, 5, 2); // remplacé par world/sun.js (J1-12)
  const placeholder = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 32, 16),
    new THREE.MeshStandardMaterial({ color: 0x5999e6 }),
  );
  placeholder.name = "Placeholder"; // sphère témoin, à retirer à l'intégration J1-17
  scene.add(sun, placeholder);

  const actions = new Actions(buildBindings());
  const stepper = new FixedStepper(Cfg.Sim.DT, Cfg.Sim.MAX_STEPS_PER_FRAME);
  const timer = new THREE.Timer();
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

  /**
   * Un pas de simulation (durée fixe). La logique du jeu s'ajoute ici (J1-17), jamais dans le rendu.
   * @param {number} _step
   */
  function update(_step) {
    // Squelette : rien à simuler. Les fronts montants se lisent en début de pas (05-lecons § 2).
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
    state.perf.simMs += (simMs - state.perf.simMs) * 0.1;
    state.perf.renderMs += (renderMs - state.perf.renderMs) * 0.1;
    state.perf.simTotal += simMs;
    state.perf.renderTotal += renderMs;
    state.perf.simMax = Math.max(state.perf.simMax, simMs);
    state.perf.renderMax = Math.max(state.perf.renderMax, renderMs);
    state.frame += 1;
  }

  /**
   * @param {number} timestamp horloge de requestAnimationFrame (THREE.Timer)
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
    /**
     * Avance de `count` images à 60 Hz, sans attendre l'horloge (tests, smoke).
     * @param {number} [count]
     */
    advance(count = 1) {
      for (let i = 0; i < count; i++) frame(Cfg.Sim.DT);
    },
    /**
     * Une image de durée donnée en secondes (mesures du smoke test).
     * @param {number} deltaSeconds
     */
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
      disposeScene(scene);
      renderer.dispose();
    },
  };

  globalThis.addEventListener?.("resize", resize);
  resize();
  actions.attach();
  registerDebugCommands(game);
  return game;
}

/**
 * Commandes utilisables par les scénarios (tools/screens.sh) : voir src/debug/debug_hook.js.
 * @param {import("./debug/world_preview.js").GameHandle & { actions: Actions, state: { frame: number } }} game
 */
function registerDebugCommands(game) {
  debugHook.setActionSink((action, pressed) => game.actions.feed(action, pressed));
  debugHook.registerCommand("ping", () => "pong");
  debugHook.registerCommand("frame_count", () => game.state.frame);
  debugHook.registerCommand("open_preview", () => openPreview(game));
  // Chaque jalon ajoute les commandes nécessaires à ses scénarios (03-architecture-threejs.md § 8).
}

/**
 * Libère géométries, matériaux et textures de la scène (dispose GPU, THREEJS.md § 2).
 * @param {THREE.Scene} scene
 */
function disposeScene(scene) {
  scene.traverse((object) => {
    const mesh = /** @type {THREE.Mesh} */ (object);
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
  scene.clear();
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
