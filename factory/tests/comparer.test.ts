// Vérification bout-en-bout de compareGlb + ebauche : l'orientation X/Y de la vue de dessus n'est pas tournée à 90°,
// et l'ébauche générée conserve envergure (X) vs longueur (Y) exactes avec une couleur distincte par pièce.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { test } from "node:test";
import { compareGlb } from "../src/apercu.ts";
import { ebauche } from "../src/ebauche.ts";
import type { Contours } from "../src/silhouettes.ts";
import { USINE_ROOT } from "../src/manifest.ts";

/** Écrit un PNG RGB minimal sans dépendance externe. */
function writePng(file: string, w: number, h: number, pixel: (x: number, y: number) => [number, number, number]) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y);
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const chunk = (type: string, data: Buffer) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 4, "ascii");
    data.copy(b, 8);
    let c = 0xffffffff;
    for (let i = 4; i < 8 + data.length; i++) c = crcTable[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
    b.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  writeFileSync(file, Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

test("compareGlb + ebauche : vue dessus conserve X=envergure et Y=longueur (pas d'inversion à 90°)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cmp-orient-"));
  try {
    // Vaisseau synthétique : longueur 8 m (Y : −4..+4), envergure 12 m (X : −6..+6), hauteur 2 m (Z : −1..+1).
    // Vue dessus (240x200) : fuselage central vertical (haut/bas) + larges ailes horizontales (gauche/droite).
    const topImg = join(dir, "dessus.png");
    const sideImg = join(dir, "cote.png");
    const frontImg = join(dir, "face.png");
    const bg: [number, number, number] = [255, 255, 255];
    const fg: [number, number, number] = [40, 90, 140];
    // 1 px = 0.08 m autour du centre (120, 100) : X in ±75 px (±6 m), Y in ±50 px (±4 m).
    writePng(topImg, 240, 200, (x, y) => {
      const mx = (x - 120) * 0.08;
      const my = (y - 100) * 0.08;
      const inHull = Math.abs(mx) <= 1.2 && Math.abs(my) <= 4.0;
      const inWing = Math.abs(mx) <= 6.0 && my >= -1.0 && my <= 2.0;
      return inHull || inWing ? fg : bg;
    });
    writePng(sideImg, 200, 120, (x, y) => {
      const my = (x - 100) * 0.08;
      const mz = (60 - y) * 0.08;
      return Math.abs(my) <= 4.0 && Math.abs(mz) <= 1.0 ? fg : bg;
    });
    writePng(frontImg, 240, 120, (x, y) => {
      const mx = (x - 120) * 0.08;
      const mz = (60 - y) * 0.08;
      const inHull = Math.abs(mx) <= 1.2 && Math.abs(mz) <= 1.0;
      const inWing = Math.abs(mx) <= 6.0 && Math.abs(mz) <= 0.16;
      return inHull || inWing ? fg : bg;
    });

    const res = await compareGlb(
      USINE_ROOT,
      null,
      [
        { vue: "dessus", image: topImg },
        { vue: "cote_gauche", image: sideImg },
        { vue: "face", image: frontImg },
      ],
      join(dir, "out"),
      8.0,
    );
    if (typeof res === "string") {
      if (/introuvable|absent/i.test(res)) { t.skip(res); return; }
      assert.fail(res);
    }

    const topMes = res.vues.find((v) => v.vue === "dessus")?.mesures;
    assert.ok(topMes?.contours_sculta?.length, "contours dessus manquants");
    const pts = topMes.contours_sculta.flat();
    const xs = pts.map((p) => p[0]!);
    const ys = pts.map((p) => p[1]!);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    assert.ok(spanX > 10.5 && spanX < 13.0, `envergure X attendue ~12 m, obtenu ${spanX}`);
    assert.ok(spanY > 7.0 && spanY < 9.0, `longueur Y attendue ~8 m, obtenu ${spanY}`);

    const contours: Contours = {};
    for (const v of res.vues) {
      if (v.mesures?.plan_sculta && v.mesures.contours_sculta?.length) {
        contours[v.mesures.plan_sculta as keyof Contours] = v.mesures.contours_sculta;
      }
    }
    const eb = ebauche(contours);
    const coque = eb.pieces.find((p) => p.piece === "coque");
    const aile = eb.pieces.find((p) => p.piece === "aile");
    assert.ok(coque, eb.rapport.join("\n"));
    assert.ok(aile, eb.rapport.join("\n"));
    assert.ok(coque.zone.y[1] - coque.zone.y[0] > 7.0, `coque Y trop courte : ${JSON.stringify(coque.zone)}`);
    assert.ok(aile.zone.x[1] > 5.0, `aile X trop courte : ${JSON.stringify(aile.zone)}`);
    const couleurs = eb.pieces.map((p) => p.couleur.join(","));
    assert.equal(new Set(couleurs).size, couleurs.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
