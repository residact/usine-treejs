import { homedir } from "node:os";
import { join } from "node:path";
import { Hub as ProjectHub } from "meta-factory/hub";
import { Factory } from "./factory.ts";
import { loadManifest, USINE_ROOT, type Manifest } from "./manifest.ts";
import { TicketStore } from "./tickets.ts";
export { slugify, type ProjectEntry } from "meta-factory/hub";

export class Hub extends ProjectHub<Manifest, Factory> {
  constructor(opts: { paused: boolean }) {
    super({
      ...opts, root: USINE_ROOT, projectsDir: join(homedir(), "DEV", "jeux-treejs"),
      loadManifest, createFactory: m => new Factory(m, new TicketStore(m), { atelier: (process.env.FACTORY_ATELIER ?? process.env.USINE_ATELIER) !== "0" }),
    });
  }
}
