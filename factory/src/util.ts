export * from "meta-factory/util";
const PERF_RE = /\b(setAnimationLoop|requestAnimationFrame|InstancedMesh|Points|ShaderMaterial|RawShaderMaterial|onBeforeRender|onBeforeCompile|BufferGeometry|uniforms?)\b|\.(glsl|frag|vert)\b/;

/** Vrai si un diff touche des zones sensibles aux performances (boucles de frame, shaders, maillages, instanciation). */
export function needsPerfReview(diff: string): boolean {
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ b/") && /\.(glsl|frag|vert)$/.test(line)) return true;
    if (line.startsWith("+") && !line.startsWith("+++") && PERF_RE.test(line)) return true;
  }
  return false;
}

import { searchUsagesInDir as search } from "meta-factory/search";
export const searchUsagesInDir = (root: string, symbol: string, dirs = ["game/tests", "game/src"], maxResults = 60) => search(root, symbol, dirs, maxResults);
