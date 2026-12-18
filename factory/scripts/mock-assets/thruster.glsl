// Flamme de réacteur (T-0059) : cône additif, dégradé CORE_COLOR (centre face caméra) →
// OUTER_COLOR (bord/silhouette), défilement animé par time. ShaderMaterial three.js
// (game/src/fx/thruster.js) : blending AdditiveBlending, side: BackSide, depthWrite false.
uniform float lengthRatio;  // Longueur normalisée (courante / FLAME_MAX) : opacité ∝ longueur.
uniform float time;         // Temps animé (s), incrémenté à chaque frame par EngineFx.
uniform vec3 coreColor;     // Couleur du cœur (face caméra) — Cfg.Ship.Engines.CORE_COLOR.
uniform vec3 outerColor;    // Couleur du bord (silhouette) — Cfg.Ship.Engines.OUTER_COLOR.

varying float vAxial;       // Position le long du cône : 0 (tuyère) à 1 (queue).
varying vec3 vNormal;       // Normale monde (fournie par three via normal).

void main() {
	// Centre → bord : normale face caméra → cœur, silhouette → bord.
	float facing = clamp(abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 0.0, 1.0);
	float core = facing * facing;
	// Défilement animé vers la queue (bandes sinusoïdales, pas de texture lue en boucle).
	float scroll = 0.5 + 0.5 * sin(vAxial * 12.0 - time * 24.0);
	// Fondu le long du cône : pleine luminosité à la tuyère, éteinte à la queue.
	float taper = 1.0 - vAxial;
	// Additif → la luminance porte l'opacité (pas d'alpha).
	float strength = (0.35 + 0.65 * scroll) * (0.2 + 0.8 * taper) * lengthRatio;
	vec3 col = mix(outerColor, coreColor, core);
	gl_FragColor = vec4(col * strength * (0.4 + 1.2 * core), 1.0);
}