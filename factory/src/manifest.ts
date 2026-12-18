import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SECTIONS } from "./conception.ts";
import { loadManifest as load, ManifestError, type Manifest as Base, type RoleModel } from "meta-factory/config";
export * from "meta-factory/config";

export type Role = "concepteur" | "pilote" | "ouvrier" | "relecteur" | "atelier";
export const ROLES: Role[] = ["concepteur", "pilote", "ouvrier", "relecteur", "atelier"];

/** Dossier de l'usine (le dépôt qui contient factory/, template/, .tooling/, .bin/…). */
export const USINE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export interface Manifest extends Base {
  models: Base["models"] & { roles: Record<Role, RoleModel> };
  budgets: {
    assets: { maxTriangles: number; maxGlbKb: number; maxTexturePx: number };
    perf: { maxPhysicsMs: number; maxOrphans: number; regressionPct: number };
  };
}

export function loadManifest(file: string, usine = USINE_ROOT): Manifest {
  const m = load(file, usine, {
    roles: ROLES, fallback: { atelier: "ouvrier" }, sections: SECTIONS,
    pluginRoots: [resolve(dirname(fileURLToPath(import.meta.resolve("asset-factory/prompts/atelier.md"))), "..")],
    budgets: budgets => ({
      assets: {
        maxTriangles: Math.max(100, Number(budgets?.assets?.max_triangles ?? 25_000)),
        maxGlbKb: Math.max(10, Number(budgets?.assets?.max_glb_kb ?? 1024)),
        maxTexturePx: Math.max(64, Number(budgets?.assets?.max_texture_px ?? 2048)),
      },
      perf: {
        maxPhysicsMs: Math.max(1, Number(budgets?.perf?.max_physics_ms ?? 16.6)),
        maxOrphans: Math.max(0, Math.round(Number(budgets?.perf?.max_orphans ?? 0))),
        regressionPct: Math.max(5, Number(budgets?.perf?.regression_pct ?? 35)),
      },
    }),
  }) as Manifest;
  if (!m.tickets.types.some((t) => t.id === "code")) throw new ManifestError("usine.yaml : le type de ticket « code » est obligatoire");
  return m;
}
