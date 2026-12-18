// Configuration ESLint (flat, ESLint 10) du jeu : style et taille imposés par le contrat de l'usine
// (docs/THREEJS.md §1-§2 : 120 colonnes, 300 lignes par fichier, eqeqeq, prefer-const…).
// Les dépendances (eslint, @eslint/js, globals) vivent dans .tooling à la racine du dépôt, lié par le workspace
// prepare de l'usine ; à la racine de l'usine on valide le gabarit lui-même, d'où les deux chemins essayés.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
// Attention : le `/` final est indispensable — sans lui, new URL("node_modules/x", base) résout par rapport
// au PARENT de .tooling et rogne le dossier.
const toolingUrl = ["../.tooling/", "../../.tooling/"]
  .map((d) => new URL(d, import.meta.url))
  .find((u) => existsSync(u));
if (!toolingUrl) throw new Error(".tooling introuvable : lance tools/setup.sh à la racine de l'usine");
const pkg = (name) => require(fileURLToPath(new URL(`node_modules/${name}`, toolingUrl)));
const js = pkg("@eslint/js");
const globals = pkg("globals");

export default [
  { ignores: ["node_modules/", ".cache/", ".tooling/", "../.cache/"] },
  js.configs.recommended,
  {
    files: ["src/**/*.js", "tests/**/*.js", "*.config.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.browser },
    },
    rules: {
      "max-len": ["error", { code: 120, ignoreUrls: true, ignoreStrings: false, ignoreComments: false }],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      eqeqeq: ["error", "always"],
      "prefer-const": "error",
      "no-var": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "semi": ["error", "always"],
      "curly": ["error", "multi-line"],
    },
  },
  {
    // Tests et outils : Node (node:test, node:assert…) en plus du navigateur.
    files: ["tests/**/*.js", "tools/**/*.mjs", "*.config.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
];
