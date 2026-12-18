// Aperçu du monde (outil de l'architecte, J1-01) : planète A, soleil, étoiles, caméra libre. Sert aux captures
// des tickets visuels du J1 (J1-09, J1-10, J1-11, J1-12) AVANT l'intégration de main.js. Pas de fichier de
// scène (D-12) : la commande « open_preview » (squelette de main.js) remplace le contenu de la scène par
// l'aperçu. Scénarios : game/scenarios/j1_preview_planet.json, game/scenarios/j1_preview_sky.json.
// Commandes DebugHook enregistrées : preview_view(altitude, latDeg, lonDeg, pitchDeg), preview_ready() → bool.
// pitchDeg > 0 : la caméra regarde au-dessus de l'horizon ; −90 : droit vers le sol.
// Repère tangent (S1 § 5) : up = (cos lat × sin lon, sin lat, cos lat × cos lon) ; nord = projection de
// (0, 1, 0) sur le plan tangent, repli (0, 0, −1) si |up.y| > 0,99 ; droite = nord × up ; base caméra =
// (droite, up, −nord) puis rotation de pitchDeg autour de droite (sens à revérifier au premier ticket, critère
// « pitchDeg > 0 : au-dessus de l'horizon » fait foi). Caméra à centre + up × (R + max(relief, 0) + altitude),
// fov/near/far = Cfg.Render ; étoiles suivant la caméra ; PlanetMaterials.setSunDirection(sun.direction).
// Complété par le ticket J1-12 (après planète J1-10, matériaux J1-11, soleil/étoiles J1-12).
// STUB (contrat J1-01). Ne change aucune signature.

/**
 * Pilotage du jeu (retour de createGame, src/main.js) : scène, caméra, renderer.
 * @typedef {{ scene: import("three").Scene, camera: import("three").PerspectiveCamera,
 *   renderer: import("three").WebGLRenderer }} GameHandle
 */

/**
 * Remplace le contenu de la scène par l'aperçu du monde (planète A, soleil, étoiles, caméra libre) et
 * enregistre les commandes preview_view / preview_ready.
 * @param {GameHandle} _game
 * @returns {void}
 */
export function openPreview(_game) {
  console.error("non implémenté : ticket J1-01 (complété au J1-12)");
}
