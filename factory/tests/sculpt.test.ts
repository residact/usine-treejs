// Tests de sculpture CSG (formes simples, transformation figée + miroir, ajout/soustraction booléenne) et simplification gltfpack.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { assembleGlb, bakeGlbTransform, glbMaterials, glbStats, invMat4, mul, quatXYZ, readGlb, trs } from "../src/gltf.ts";

const { PNG } = createRequire(import.meta.url)("pngjs") as {
  PNG: new (o: { width: number; height: number }) => { data: Buffer };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} & { PNG: { sync: { write: (p: unknown) => Buffer } } };
import { buildPrimitiveGlb, csgGlb, simplifyGlbFile } from "../src/sculpt.ts";

const mockShip = join(import.meta.dirname, "../scripts/mock-assets/player_ship.glb");

function boxOf(buf: Buffer): { min: number[]; max: number[] } {
  const { json } = readGlb(buf);
  const acc = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
  return { min: acc.min, max: acc.max };
}

test("buildPrimitiveGlb : 6 formes simples en repère glTF Y-haut", async () => {
  const box = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 4, lz: 6 }, couleur: "#ff4020", materiau: "bloc" });
  const b = boxOf(box);
  assert.deepEqual(b.min.map((x) => Math.round(x * 100) / 100), [-1, -2, -3]);
  assert.deepEqual(b.max.map((x) => Math.round(x * 100) / 100), [1, 2, 3]);
  assert.deepEqual(glbMaterials(box), ["bloc"]);

  for (const [forme, params] of [
    ["cyl", { r: 0.5, h: 2, segs: 16 }],
    ["sphere", { r: 1, segs: 16 }],
    ["cone", { r0: 0.8, r1: 0.2, h: 2, segs: 16 }],
    ["torus", { R: 1.0, r: 0.3, segs: 16 }],
    ["pipe", { ro: 0.7, ri: 0.4, h: 2 }],
  ] as const) {
    const glb = await buildPrimitiveGlb({ forme, params });
    const st = glbStats(glb);
    assert.ok(st.triangles > 0, `${forme} doit avoir des triangles`);
    assert.equal(st.materials, 1);
  }
});

test("invMat4 et bakeGlbTransform : translation, rotation et miroir (inversion winding)", async () => {
  const base = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 2, lz: 2 }, materiau: "corps" });
  const m = trs([3, 1, -2], quatXYZ([0, 90, 0]), [-1, 1, 1]);
  const inv = invMat4(m);
  const id = mul(inv, m);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      assert.ok(Math.abs(id[c * 4 + r]! - (c === r ? 1 : 0)) < 1e-6);
    }
  }
  const baked = bakeGlbTransform(base, m);
  const { json } = readGlb(baked);
  assert.equal(json.nodes[0].translation, undefined);
  assert.equal(json.nodes[0].scale, undefined);
  const b = boxOf(baked);
  assert.deepEqual(b.min.map((x) => Math.round(x * 100) / 100), [2, 0, -3]);
  assert.deepEqual(b.max.map((x) => Math.round(x * 100) / 100), [4, 2, -1]);
  // Le maillage miroir reste utilisable dans sculta pour un booléen.
  const cutTool = await buildPrimitiveGlb({ forme: "cyl", params: { r: 0.4, h: 3, segs: 12 } });
  const bakedTool = bakeGlbTransform(cutTool, trs([3, 1, -2], [0, 0, 0, 1], [1, 1, 1]));
  const res = await csgGlb(baked, bakedTool, "cut");
  assert.ok(glbStats(res).triangles > glbStats(baked).triangles);
});

test("csgGlb : ajout et soustraction préservent les matériaux", async () => {
  const a = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 2, lz: 2 }, materiau: "coque" });
  const bRaw = await buildPrimitiveGlb({ forme: "cyl", params: { r: 0.5, h: 3, segs: 16 }, materiau: "tuyere" });
  const b = bakeGlbTransform(bRaw, trs([0.8, 0, 0], [0, 0, 0, 1], [1, 1, 1]));

  const added = await csgGlb(a, b, "add");
  assert.ok(glbStats(added).triangles > 12);
  assert.deepEqual(glbMaterials(added), ["coque", "tuyere"]);

  const cut = await csgGlb(a, b, "cut");
  assert.ok(glbStats(cut).triangles > 12);
  assert.ok(glbMaterials(cut).includes("coque"));
});

test("glbStats : compte les triangles instanciés par les nœuds", async () => {
  const dir = mkdtempSync(join(tmpdir(), "usine-glbstats-"));
  try {
    const sphere = await buildPrimitiveGlb({ forme: "sphere", params: { r: 1, segs: 12 }, materiau: "coque" });
    const single = glbStats(sphere);
    const outBuf = assembleGlb(
      [
        { nom: "s-1", piece: "sphere", glb: sphere, position: [-2, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
        { nom: "s-2", piece: "sphere", glb: sphere, position: [2, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] },
      ],
      () => undefined,
      () => Buffer.alloc(0),
    );
    const outAbs = join(dir, "dup.glb");
    writeFileSync(outAbs, outBuf);
    assert.ok(existsSync(outAbs));
    const dup = glbStats(readFileSync(outAbs));
    assert.equal(dup.triangles, single.triangles * 2);
    assert.equal(dup.vertices, single.vertices * 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("simplifyGlbFile : réduit réellement en mode standard et compresse les textures en WebP", async () => {
  const dir = mkdtempSync(join(tmpdir(), "usine-simp-"));
  try {
    const gltfpackBin = join(import.meta.dirname, "../../.bin/gltfpack");

    // Mode standard (non agressif) avec ratio bas : doit réduire nettement sous -sp -se
    const outStd = join(dir, "ship-30-std.glb");
    const std = await simplifyGlbFile(mockShip, outStd, { ratio: 0.3, agressif: false, gltfpackBin });
    assert.ok(std.before.triangles > 5000);
    assert.ok(std.after.triangles < std.before.triangles * 0.65, `attendu <65%, reçu ${std.after.triangles}/${std.before.triangles}`);
    assert.equal(std.after.materials, std.before.materials);

    // Mode agressif : suit de près la cible
    const outAgg = join(dir, "ship-50-agg.glb");
    const agg = await simplifyGlbFile(mockShip, outAgg, { ratio: 0.5, agressif: true, gltfpackBin });
    assert.ok(agg.after.triangles < agg.before.triangles * 0.65);
    assert.ok(agg.after.bytes < agg.before.bytes);
    assert.ok(readFileSync(outAgg).length === agg.after.bytes);

    // Textures : OK sur GLB sans texture, et fort gain WebP sur GLB avec grande texture PNG
    const outPlainTex = join(dir, "ship-plain-tex.glb");
    const plainTex = await simplifyGlbFile(mockShip, outPlainTex, { ratio: 0.5, textures: true, maxTexturePx: 512, gltfpackBin });
    assert.ok(plainTex.after.triangles > 0);

    const png = new PNG({ width: 1024, height: 1024 });
    for (let y = 0; y < 1024; y++) {
      for (let x = 0; x < 1024; x++) {
        const i = (y * 1024 + x) * 4;
        png.data[i] = (x * 7 + y * 3) & 255;
        png.data[i + 1] = ((x * 5) ^ (y * 11)) & 255;
        png.data[i + 2] = (x + y * 13) & 255;
        png.data[i + 3] = 255;
      }
    }
    const pngBuf = PNG.sync.write(png);
    writeFileSync(join(dir, "big.png"), pngBuf);
    const sphere = await buildPrimitiveGlb({ forme: "sphere", params: { r: 1, segs: 24 }, materiau: "coque" });
    const texBuf = assembleGlb(
      [{ nom: "p-1", piece: "part", glb: sphere, position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      (piece, mat) => (piece === "part" && mat === "coque" ? { texture: join(dir, "big.png") } : undefined),
      (p) => readFileSync(p),
    );
    const texGlb = join(dir, "textured.glb");
    writeFileSync(texGlb, texBuf);
    const outWebp = join(dir, "textured-opt.glb");
    const opt = await simplifyGlbFile(texGlb, outWebp, { ratio: 0.4, textures: true, maxTexturePx: 512, gltfpackBin });
    assert.ok(opt.after.bytes < opt.before.bytes * 0.25, `attendu <25% du poids, reçu ${opt.after.bytes}/${opt.before.bytes}`);
    const parsed = readGlb(readFileSync(outWebp));
    assert.ok(parsed.json.extensionsUsed?.includes("EXT_texture_webp"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
