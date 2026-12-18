---
titre: Shaders Three.js r187 (ShaderMaterial, RawShaderMaterial, GLSL3, onBeforeCompile)
description: Pour écrire ou corriger un shader (ciel, atmosphère, nuages, halo, dissolution) et le piloter depuis JS — ShaderMaterial vs RawShaderMaterial, glslVersion GLSL3, uniforms, onBeforeCompile sur MeshStandardMaterial, extraits compilés et rendus sous SwiftShader.
fichiers: ["game/src/fx/**", "game/src/world/**"]
mots: [shader, ShaderMaterial, RawShaderMaterial, GLSL3, uniform, onBeforeCompile, glsl, ciel, nuages, "atmosphère"]
---
Toutes les recettes ci-dessous ont été COMPILÉES ET RENDUES sous three r187 dans Chromium headless
(ANGLE + SwiftShader), comme `tools/screens.sh`. Un shader qui ne compile pas fait échouer le scénario
(`Shader Error` dans la console) : le compilateur n'affiche que la PREMIÈRE erreur, corriger et relancer.

## Choisir la classe
| Classe | Cas |
|---|---|
| `ShaderMaterial` | 95 % des cas : three préfixe le code (uniforms built-in, attributes, precision) |
| `RawShaderMaterial` | contrôle total (post-processing bas niveau) : RIEN n'est préfixé sauf `#version` |
| `material.onBeforeCompile` | garder un matériau standard (lumière PBR, ombres) et y INCRUSTER du code (rim, flash, displacement) |

Règle r187 constatée dans le binaire : tout `ShaderMaterial` NON brut est compilé en `#version 300 es` (WebGL 2),
avec des `#define` de compatibilité (`attribute`→`in`, `varying`→`out`/`in`, `texture2D`→`texture`). Donc :
- sans `glslVersion` : `varying` et `gl_FragColor` fonctionnent (compat), mais écrire du GLSL ES 3.0 moderne est
  possible partout ;
- avec `glslVersion: THREE.GLSL3` : le `#define gl_FragColor` DISPARAÎT → déclarer soi-même `out vec4 fragColor;`
  en fragment et utiliser `in`/`out` ;
- `RawShaderMaterial` : three ajoute quand même `#version 300 es` si `glslVersion: THREE.GLSL3` est réglé — ne PAS
  réécrire `#version` dans la source (sinon « ERROR: 'version' : #version should come first »). Précision, uniforms
  et attributes (`position`, `normal`, `uv`) sont 100 % à votre charge.

## Uniforms built-in fournies par three (ShaderMaterial, vertex)
`modelMatrix`, `modelViewMatrix`, `projectionMatrix`, `viewMatrix`, `normalMatrix`, `cameraPosition` ;
attributes `position`, `normal`, `uv` (selon la géométrie). En fragment : `cameraPosition` aussi.
NE PAS les redéclarer (double déclaration = erreur de compilation). Vos uniforms : objet `{ nom: { value: … } }`.

## Recette 1 — ShaderMaterial (style halo/fresnel, vérifiée)
```js
import * as THREE from "three";

/** Halo fresnel autour d'un objet : couleurs et puissance viennent de cfg.js, jamais en dur. */
export function makeRimMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRimColor: { value: new THREE.Color(Cfg.Fx.RIM_COLOR) },
      uRimPower: { value: Cfg.Fx.RIM_POWER },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0), uRimPower);
        vec3 base = vec3(0.1, 0.2, 0.5) + 0.05 * sin(uTime);
        gl_FragColor = vec4(base + uRimColor * fresnel, 1.0);
      }`,
  });
}
// Chaque image : mat.uniforms.uTime.value = elapsedSeconds;
```
Le marqueur `/* glsl */` est purement documentaire (coloration). Types : pas de conversion implicite int→float
(`1.0` et jamais `1`) ; `vec3(0.1, 0.2, 0.5)` pas `vec3(0.1)`.

## Recette 2 — GLSL3 moderne (vérifiée)
```js
const mat = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { uTime: { value: 1.0 } },
  vertexShader: /* glsl */ `
    uniform float uTime;
    out vec3 vPos;
    void main() {
      vPos = position + 0.1 * sin(uTime + position.y * 4.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform float uTime;
    in vec3 vPos;
    out vec4 fragColor;
    void main() {
      fragColor = vec4(0.5 + 0.5 * sin(vPos.y * 3.0 + uTime), 0.2, 0.4, 1.0);
    }`,
});
```
GLSL3 ouvre les entiers (`int`, bit ops), `texture()` uniquement, pas de `gl_FragColor`.

## Recette 3 — RawShaderMaterial (vérifiée)
```js
const mat = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, // three écrit « #version 300 es » : NE PAS le mettre dans la source
  uniforms: {
    projectionMatrix: { value: new THREE.Matrix4() },
    modelViewMatrix: { value: new THREE.Matrix4() },
  },
  vertexShader: /* glsl */ `
    precision highp float;
    in vec3 position;
    uniform mat4 modelViewMatrix;
    uniform mat4 projectionMatrix;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    out vec4 fragColor;
    void main() { fragColor = vec4(0.2, 0.6, 0.9, 1.0); }`,
});
```
En raw, TOUT est à fournir : les matrices built-in ne sont PAS déclarées par three, il faut les passer en uniforms
(les valeurs sont remplies par three à chaque rendu si les noms correspondent).

## Recette 4 — Ciel : dôme dégradé + soleil (vérifiée, rendue)
```js
/** Ciel procédural : sphère BackSide autour de la scène, dégradé + disque et halo solaires. */
export function makeSky(radius = 4000) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(Cfg.Sky.TOP_COLOR) },
      uHorizonColor: { value: new THREE.Color(Cfg.Sky.HORIZON_COLOR) },
      uSunDir: { value: new THREE.Vector3(0.3, 0.5, -0.8).normalize() },
      uSunColor: { value: new THREE.Color(Cfg.Sky.SUN_COLOR) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize((modelMatrix * vec4(position, 1.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.6));
        float sun = pow(max(dot(dir, normalize(uSunDir)), 0.0), 256.0);
        float glow = pow(max(dot(dir, normalize(uSunDir)), 0.0), 8.0) * 0.25;
        gl_FragColor = vec4(col + uSunColor * (sun + glow), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), mat);
  sky.name = "Sky";
  return sky; // ajouter à la scène ; la lumière directionnelle du jeu suit uSunDir
}
```
Variante « atmosphère » : ajouter un rayleigh approché en multipliant le bleu près de l'horizon, ou un
`Fog`/`FogExp2` de la scène accordé sur `uHorizonColor` (`scene.fog = new THREE.FogExp2(color, density)`).

## Recette 5 — Nuages fbm sur plan (vérifiée, rendue)
```js
// fragmentShader (uniforms uTime, uCoverage 0..1, uColor) — bruit de valeur + fbm 5 octaves :
/* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 p = vUv * 6.0 + vec2(uTime * 0.02, 0.0);
    float n = fbm(p);
    float a = smoothstep(uCoverage, uCoverage + 0.25, n);
    gl_FragColor = vec4(uColor, a * 0.85);
  }`
```
Matériau : `transparent: true, depthWrite: false`. Boucle `for` à borne CONSTANTE (`int i < 5`) : exigée par
GLSL ES 3.0. Même fbm en 3D (`hash(vec3)`) pour des nuages volumétriques par raymarching — plus cher, à réserver
aux petits cadres.

## Recette 6 — onBeforeCompile : PBR standard + rim/flash (vérifiée)
Garder `MeshStandardMaterial` (lumière, ombres, tonemapping) et y ajouter un Rim light + flash d'impact :
```js
/** @param {THREE.MeshStandardMaterial} mat */
function addRimAndFlash(mat) {
  /** @type {{ uHitFlash: { value: number } } | null} */
  let injected = null;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHitFlash = { value: 0 };
    shader.uniforms.uRimColor = { value: new THREE.Color(Cfg.Fx.RIM_COLOR) };
    injected = shader.uniforms;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vViewNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvViewNormal = normalize(normalMatrix * normal);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uHitFlash;\nuniform vec3 uRimColor;\nvarying vec3 vViewNormal;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
         float rim = pow(1.0 - abs(dot(normalize(vViewNormal), vec3(0.0, 0.0, 1.0))), 3.0);
         totalEmissiveRadiance += uRimColor * rim * 0.6 + vec3(1.0, 0.3, 0.1) * uHitFlash;`,
      );
  };
  // Chaque image : mat.onBeforeCompile ? … — garder `injected` et faire injected.uHitFlash.value = flash.
  // IMPORTANT : une fonction onBeforeCompile identique est PARTAGÉE par tous les matériaux égaux ;
  // pour des valeurs par instance, dupliquer le matériau (mat.clone()) avant de l'annoter.
}
```
Points validés : les `#include <…>` sont remplacés AVANT compilation (le nom exact doit exister dans le shader
standard) ; `totalEmissiveRadiance` est la variable du fragment standard ; `mat.needsUpdate = true` après un
changement structurel. Un shader custom complet (recettes 1-5) ne passe PAS par `onBeforeCompile`.

## Côté JS
- Uniforms : `{ value: … }` ; changer `.value` chaque image (objets THREE.Vector3/Color mutables : `.set(...)`).
- Textures dans un shader : `uniform sampler2D uTex;` + `texture(uTex, vUv)` (GLSL3) ou `texture2D` (compat).
  Couleur : `texture.colorSpace = THREE.SRGBColorSpace` ; données : `NoColorSpace` (skill `material-maker`).
- Transparence : `transparent: true` passe le rendu dans la liste triée (pas d'ombre portée, tri arrière vers
  avant) ; `depthWrite: false` pour ce qui se superpose (halos, nuages). Découpe nette : `alphaTest: 0.5`
  (material) ou `if (a < 0.5) discard;`.
- Ciel de scène sans shader : `scene.background = new THREE.Color(…)` ou une `Texture` en équirectangulaire ;
  les recettes 4-5 sont pour un ciel QUI ANIME.
- Valeurs réglables (couleurs, vitesses, couverture) : dans `src/core/cfg.js`, passées en uniforms — jamais en dur
  dans le GLSL.
- Coût (relecteur perf) : pas de boucle longue par pixel (fbm > 6 octaves suspect), `discard` limité, pas de
  raymarching plein écran. Disposer : `geometry.dispose()`, `material.dispose()` (skill `three-js` §7).