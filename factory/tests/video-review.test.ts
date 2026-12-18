import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { renderVideoGlb } from "../src/apercu.ts";
import { assembleGlb } from "../src/gltf.ts";
import { encodePngRgb } from "../src/library.ts";
import { modelSupportsVideo, rewriteVideoPayload, setVideoModelsForTest } from "../src/llm.ts";
import { USINE_ROOT } from "../src/manifest.ts";
import { buildPrimitiveGlb } from "../src/sculpt.ts";
import { buildVideoToolParts, encodeFramesToMp4, extractVideoContactSheet, findFfmpeg, isVideoPath, transcodeVideoToMp4 } from "../src/video.ts";
import { toDto } from "../src/views.ts";

test("llm : rewriteVideoPayload transforme data:video/* en video_url si supporté et en texte sinon", () => {
  setVideoModelsForTest(["Qwen4-35B-A3B"]);
  assert.equal(modelSupportsVideo("Qwen4-35B-A3B"), true);
  assert.equal(modelSupportsVideo("Inkling 2 Mini"), false);

  const payload = {
    model: "Qwen4-35B-A3B",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Analyse ce clip" },
          { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw==" } },
          { type: "image_url", image_url: { url: "data:video/mp4;base64,AAAA" } },
        ],
      },
    ],
  };

  const withVideo = rewriteVideoPayload(payload, true) as {
    messages: Array<{ content: Array<Record<string, unknown>> }>;
  };
  assert.equal(withVideo.messages[0]!.content[1]!.type, "image_url");
  assert.deepEqual(withVideo.messages[0]!.content[2], {
    type: "video_url",
    video_url: { url: "data:video/mp4;base64,AAAA" },
  });

  const withoutVideo = rewriteVideoPayload(payload, false) as {
    messages: Array<{ content: Array<Record<string, unknown>> }>;
  };
  assert.equal(withoutVideo.messages[0]!.content[1]!.type, "image_url");
  assert.equal(withoutVideo.messages[0]!.content[2]!.type, "text");
  assert.ok(String(withoutVideo.messages[0]!.content[2]!.text).includes("non prise en charge"));

  // Sans data:video/* dans le payload, retourne la même référence (pas d'allocation inutile)
  const imgOnly = {
    messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,abc" } }] }],
  };
  assert.equal(rewriteVideoPayload(imgOnly, true), imgOnly);
  setVideoModelsForTest([]);
});

test("video : encodeFramesToMp4, extractVideoContactSheet et buildVideoToolParts (MP4 natif vs repli PNG)", async (t) => {
  if (!findFfmpeg()) {
    t.skip("ffmpeg non disponible");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "usine-vidtest-"));
  try {
    const framesDir = join(dir, "frames");
    mkdirSync(framesDir, { recursive: true });
    for (let i = 1; i <= 12; i++) {
      const rgb = Buffer.alloc(64 * 48 * 3);
      for (let p = 0; p < 64 * 48; p++) {
        rgb[p * 3] = (i * 20) % 255;
        rgb[p * 3 + 1] = 80;
        rgb[p * 3 + 2] = 200;
      }
      writeFileSync(join(framesDir, `frame_${String(i).padStart(4, "0")}.png`), encodePngRgb(64, 48, rgb));
    }

    const mp4Path = join(dir, "clip.mp4");
    const enc = await encodeFramesToMp4(framesDir, mp4Path, { fps: 6, pattern: "frame_%04d.png" });
    assert.equal(enc.ok, true);
    assert.ok(enc.bytes > 200);
    assert.ok(existsSync(mp4Path));

    const partsNative = await buildVideoToolParts(mp4Path, { label: "Clip test", supportsVideo: true });
    assert.equal(partsNative.length, 2);
    assert.equal(partsNative[1]!.type, "image");
    if (partsNative[1]!.type === "image") {
      assert.equal(partsNative[1]!.mimeType, "video/mp4");
      assert.ok(partsNative[1]!.data.length > 100);
    }

    const sheetOut = join(dir, "sheet.png");
    const sheet = await extractVideoContactSheet(mp4Path, sheetOut, { cols: 3, rows: 2, tileWidth: 160 });
    assert.ok(sheet && existsSync(sheet) && statSync(sheet).size > 100);

    const partsFallback = await buildVideoToolParts(mp4Path, { label: "Clip test", supportsVideo: false });
    assert.equal(partsFallback.length, 2);
    assert.equal(partsFallback[1]!.type, "image");
    if (partsFallback[1]!.type === "image") {
      assert.equal(partsFallback[1]!.mimeType, "image/png");
      const pngBytes = Buffer.from(partsFallback[1]!.data, "base64");
      assert.equal(pngBytes.subarray(0, 4).toString("hex"), "89504e47");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("apercu : renderVideoGlb génère un MP4 pour turntable 360° et animation glTF", async (t) => {
  if (!findFfmpeg()) {
    t.skip("ffmpeg non disponible");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "usine-glbvidtest-"));
  try {
    const cube = await buildPrimitiveGlb({ forme: "box", params: { lx: 2, ly: 0.6, lz: 1 }, materiau: "coque", couleur: "#60a5fa" });
    const assembled = assembleGlb(
      [{ nom: "coque-1", piece: "coque", glb: cube, position: [0, 0, 0], rotation: [0, 0, 0], echelle: [1, 1, 1] }],
      () => undefined,
      () => Buffer.alloc(0),
      undefined,
      undefined,
      {
        animations: [
          {
            id: "spin",
            nom: "spin",
            mode: "boucle",
            duree: 1.5,
            lissage: "linear",
            pistes: [
              {
                cible: "coque-1",
                cles: [
                  { t: 0, rotation: [0, 0, 0] },
                  { t: 1, rotation: [0, 180, 0] },
                ],
              },
            ],
          },
        ],
      },
    );
    const glbPath = join(dir, "model.glb");
    writeFileSync(glbPath, assembled);

    const turnMp4 = join(dir, "turntable.mp4");
    const rTurn = await renderVideoGlb(USINE_ROOT, glbPath, turnMp4, {
      mode: "turntable",
      frames: 10,
      fps: 8,
      size: 256,
    });
    assert.equal(rTurn.ok, true, rTurn.error ?? undefined);
    assert.equal(rTurn.frames, 10);
    assert.ok(rTurn.bytes > 500 && existsSync(turnMp4));

    const animMp4 = join(dir, "anim.mp4");
    const rAnim = await renderVideoGlb(USINE_ROOT, glbPath, animMp4, {
      mode: "animation",
      clipIndex: 0,
      split: true,
      frames: 10,
      fps: 8,
      size: 256,
    });
    assert.equal(rAnim.ok, true, rAnim.error ?? undefined);
    assert.equal(rAnim.frames, 10);
    assert.ok(rAnim.bytes > 500 && existsSync(animMp4));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("views : toDto sépare videos[] de images[] pour user et toolResult", () => {
  const dto = toDto(
    10,
    { conversationId: 10, role: "relecteur", title: "Visuel", ticketId: "T-1" },
    {
      entries: [
        {
          id: 1,
          kind: "pi.user",
          model: [
            {
              role: "user",
              timestamp: 1000,
              content: [
                { type: "text", text: "Vérifie le scénario" },
                { type: "image", data: "QUFB", mimeType: "video/mp4" },
              ],
            },
          ],
        },
        {
          id: 2,
          kind: "pi.tool",
          model: [
            {
              role: "toolResult",
              timestamp: 1010,
              toolCallId: "tc1",
              toolName: "three_video",
              isError: false,
              content: [
                { type: "text", text: "Vidéo gameplay" },
                { type: "image", data: "aVZCT1I=", mimeType: "image/png" },
                { type: "image", data: "QUFB", mimeType: "video/mp4" },
              ],
            },
          ],
        },
      ],
      docs: {},
    },
  );
  assert.equal(dto.messages.length, 2);
  assert.deepEqual(dto.messages[0]?.videos, ["data:video/mp4;base64,QUFB"]);
  assert.deepEqual(dto.messages[1]?.tool?.images, ["data:image/png;base64,aVZCT1I="]);
  assert.deepEqual(dto.messages[1]?.tool?.videos, ["data:video/mp4;base64,QUFB"]);
});

test("video : isVideoPath et transcodeVideoToMp4 (transcodage vers MP4 H.264 pour navigateur et LLM)", async (t) => {
  assert.equal(isVideoPath(".usine/pieces/clip.mp4"), true);
  assert.equal(isVideoPath("capture-3d.webm"), true);
  assert.equal(isVideoPath("anim.mov"), true);
  assert.equal(isVideoPath("capture.png"), false);

  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    t.skip("ffmpeg non disponible");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "usine-transcode-"));
  try {
    // Génère un court clip VP8 .webm (ou .mkv si libvpx absent) puis transcode vers .mp4 H.264
    const srcExt = (() => {
      const r = spawnSync(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=c=blue:s=160x120:d=0.6", "-c:v", "libvpx", join(dir, "in.webm")], {
        encoding: "utf8",
        timeout: 15_000,
      });
      if (r.status === 0 && existsSync(join(dir, "in.webm"))) return join(dir, "in.webm");
      const r2 = spawnSync(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=c=blue:s=160x120:d=0.6", join(dir, "in.mov")], {
        encoding: "utf8",
        timeout: 15_000,
      });
      return r2.status === 0 && existsSync(join(dir, "in.mov")) ? join(dir, "in.mov") : null;
    })();
    if (!srcExt) {
      t.skip("aucun encodeur test (.webm/.mov) disponible");
      return;
    }

    const outMp4 = join(dir, "out.mp4");
    const tr = await transcodeVideoToMp4(srcExt, outMp4, { maxSeconds: 5 });
    assert.equal(tr.ok, true, tr.error);
    assert.ok(tr.bytes > 200 && existsSync(outMp4));

    const parts = await buildVideoToolParts(srcExt, { label: "Capture navigateur", supportsVideo: true });
    assert.equal(parts.length, 2);
    assert.equal(parts[1]!.type, "image");
    if (parts[1]!.type === "image") {
      assert.equal(parts[1]!.mimeType, "video/mp4");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
