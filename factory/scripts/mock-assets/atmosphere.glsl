// Coque atmosphérique (T-0048, S1 § 12) : halo vu de l'espace, ciel et couchers de soleil vus de
// l'intérieur, diffusion Rayleigh + Mie. ShaderMaterial three.js (game/src/fx/atmosphere.js) :
// coque sphère de rayon Cfg.Planet.ATMOSPHERE_RADIUS centrée sur la planète ; side: BackSide
// (on voit l'intérieur) ; blending additif prémultiplié (rgb = lumière diffusée).
// Uniforms remplis depuis Cfg par Atmosphere.setup (game/src/fx/atmosphere.js).
// Profondeur : depthWrite false (S1 § 14.1) ; éclairage manuel (pas de lumières three).

uniform vec3 planetCenter;      // Position monde de la planète.
uniform float planetRadius;     // Cfg.Planet.RADIUS (1000.0).
uniform float atmoRadius;       // Cfg.Planet.ATMOSPHERE_RADIUS (1600.0).
uniform vec3 rayleigh;          // Palette Terra (Cfg.Planet.PLANETS[0]).
uniform float mie;              // Coefficient Mie de la palette.
uniform float rayleighH;        // Cfg.Atmosphere.RAYLEIGH_SCALE_HEIGHT.
uniform float mieH;             // Cfg.Atmosphere.MIE_SCALE_HEIGHT.
uniform vec3 sunDir;            // Vers le soleil, monde, normalisé.
uniform float sunIntensity;     // Cfg.Atmosphere.SUN_INTENSITY.
uniform float opticalScale;     // Cfg.Atmosphere.OPTICAL_SCALE : coque épaissie, même opacité.

varying vec3 vWorldPos;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722); // Rec.709.

// Trajet caméra → coque : origine sur la sphère atmosphérique, longueur du segment utile.
void cameraRay(vec3 rd, out vec3 ro, out float rayLen) {
	float t = 0.0;
	vec3 oc = planetCenter - cameraPosition;
	float tca = dot(oc, rd);
	float d2 = dot(oc, oc) - tca * tca;
	float rIn = planetRadius, rOut = atmoRadius;
	// Intersection secteur [rIn, rOut] le long du rayon.
	float thc = sqrt(max(rOut * rOut - d2, 0.0));
	t = max(tca - thc, 0.0);
	float tExit = tca + thc;
	vec3 p = cameraPosition + rd * t;
	if (length(p - planetCenter) < rIn) { // La caméra est dans l'atmosphère.
		float thi = sqrt(max(rIn * rIn - d2, 0.0));
		t = tca - thi;
		if (t < 0.0) t = 0.0;
		p = cameraPosition + rd * t;
	}
	ro = p;
	rayLen = max(tExit - t, 0.0);
}

// Diffusion Rayleigh + Mie le long [ro, ro + rd * rayLen] (échantillonnage maison, 8 pas).
void scatter(vec3 ro, float rayLen, vec3 rd, vec3 radianceOut[1]) {
	vec3 sum = vec3(0.0);
	float od = 0.0; // Optique le long du trajet.
	for (int i = 0; i < 8; i++) {
		vec3 p = ro + rd * (rayLen * (float(i) + 0.5) / 8.0);
		float h = max(length(p - planetCenter) - planetRadius, 0.0);
		float hr = exp(-h / rayleighH) * (rayLen / 8.0);
		float hm = exp(-h / mieH) * (rayLen / 8.0);
		od += (hr + hm) * sunIntensity;
		vec3 l = ro + rd * dot(planetCenter - ro, rd); // point le plus proche du soleil… (simplifié)
		float sunCos = dot(rd, sunDir);
		float phaseR = 0.0597 * (1.0 + sunCos * sunCos);
		float phaseM = 0.035 * (1.0 + sunCos * sunCos) / (1.0 + 0.5 * sunCos);
		sum += (rayleigh * hr * phaseR + vec3(mie * hm * phaseM)) * 1e5;
	}
	radianceOut[0] = sum * exp(-od * opticalScale);
}

void main() {
	vec3 rd = normalize(vWorldPos - cameraPosition);
	vec3 ro;
	float rayLen;
	cameraRay(rd, ro, rayLen);
	if (rayLen <= 0.0) discard; // Aucun trajet utile : pas de coque à afficher ici.
	vec3 outRadiance[1];
	scatter(ro, rayLen, rd, outRadiance);
	vec3 col = outRadiance[0];
	// Sortie prémultipliée : alpha = 1 − min(transmittance approximée, 1).
	float alpha = clamp(1.0 - exp(-length(col) * 0.35), 0.0, 1.0);
	gl_FragColor = vec4(col, alpha);
}