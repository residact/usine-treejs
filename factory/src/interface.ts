import { mountUI } from "meta-factory/ui";
import type { Express } from "express";
import { fileURLToPath } from "node:url";

export function mountThreeUI(app: Express, dir: string) {
  const assets = fileURLToPath(new URL(".", import.meta.resolve("asset-factory/web/plugin.js")));
  mountUI(app, {
    dir,
    plugins: [{ dir: assets, entry: "plugin.js" }, { dir, entry: "three-plugin.js" }],
    actions: '<button id="play-btn" type="button" class="btn" hidden>Jouer</button>',
    head: `<link rel="stylesheet" href="style.css">
  <script type="importmap">
    { "imports": { "three": "./vendor/three/build/three.module.js", "three/addons/": "./vendor/three/examples/jsm/" } }
  </script>`,
  });
}
