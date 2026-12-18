import { createServer as serve } from "meta-factory/server";
import { mountAssetRoutes } from "asset-factory/routes";
import { mountThreeUI } from "./interface.ts";
import { USINE_ROOT } from "./manifest.ts";
import type { Hub } from "./hub.ts";
import { playGame } from "./play.ts";
import { resolve } from "node:path";

export function createServer(hub: Hub) {
  return serve(hub, {
    root: USINE_ROOT,
    publicDirs: ["game", ".cache/shots", ".cache/assets"],
    plugins: f => ({ assetVideo: true, atelier: !!f.atelierNode }),
    ui: app => mountThreeUI(app, resolve(import.meta.dirname, "../web")),
    routes(app, F, wrap, body, HttpError) {
      mountAssetRoutes(app, F, wrap, body, HttpError);
      app.post(
        "/api/game/play",
        wrap(async (_req, res) => {
          const r = await playGame(F().m.root);
          if (!r.ok) throw new HttpError(r.status, r.error);
          res.status(202);
          return { pid: r.pid, log: r.log, url: r.url, deja: r.deja };
        }),
      );
    },
  });
}
