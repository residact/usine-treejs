// Tests unitaires du moteur pur d'annotation de captures (web/annotator-core.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  screenToImage,
  imageToScreen,
  fitViewToStage,
  zoomAtPoint,
  constrainLine,
  constrainSquare,
  nextBadgeNumber,
  formatAgentLegend,
  cloneItems,
  hitTestItems,
  moveItem,
  isLightColor,
  drawAnnotation,
  type AnnotationItem,
} from "../web/annotator-core.js";

test("annotator : aller-retour screenToImage ↔ imageToScreen et fitViewToStage", () => {
  const view = fitViewToStage(1000, 700, 1600, 900, 20);
  assert.equal(Math.round(view.scale * 1000), 600); // 960 / 1600 = 0.6
  assert.equal(Math.round(view.ox), 20);
  assert.equal(Math.round(view.oy), (700 - 900 * 0.6) / 2);

  const [ix, iy] = screenToImage(350, 280, view);
  const [sx, sy] = imageToScreen(ix, iy, view);
  assert.ok(Math.abs(sx - 350) < 1e-9);
  assert.ok(Math.abs(sy - 280) < 1e-9);
});

test("annotator : zoomAtPoint garde le point sous le curseur fixe et respecte les bornes", () => {
  const view0 = { scale: 1.2, ox: 40, oy: 25 };
  const sx = 410;
  const sy = 310;
  const [ix0, iy0] = screenToImage(sx, sy, view0);

  const view1 = zoomAtPoint(view0, sx, sy, 1.5);
  const [ix1, iy1] = screenToImage(sx, sy, view1);
  assert.ok(Math.abs(ix1 - ix0) < 1e-9);
  assert.ok(Math.abs(iy1 - iy0) < 1e-9);
  assert.ok(Math.abs(view1.scale - 1.8) < 1e-9);

  const zoomedMin = zoomAtPoint(view0, sx, sy, 0.01, 0.15, 12);
  assert.equal(zoomedMin.scale, 0.15);
  const zoomedMax = zoomAtPoint(view0, sx, sy, 100, 0.15, 12);
  assert.equal(zoomedMax.scale, 12);
});

test("annotator : constrainLine (45°) et constrainSquare (carré/cercle)", () => {
  const [lx, ly] = constrainLine(100, 100, 200, 108);
  assert.ok(Math.abs(ly - 100) < 1e-6);
  assert.ok(lx > 199);

  const [dx, dy] = constrainLine(0, 0, 95, 100);
  assert.ok(Math.abs(dx - dy) < 1e-6);

  const [sqX, sqY] = constrainSquare(200, 200, 150, 100);
  assert.equal(sqX, 100);
  assert.equal(sqY, 100);
});

test("annotator : nextBadgeNumber, formatAgentLegend et cloneItems", () => {
  const items: AnnotationItem[] = [
    { id: "a1", type: "pen", color: "#ff5c77", pts: [[10, 10], [20, 20]] },
    { id: "a2", type: "pin", color: "#ffd166", num: 3, note: "Raccorder l'aile", x: 50, y: 60 },
    { id: "a3", type: "rect", color: "#4cc9f0", num: 1, note: "Trop large", x1: 0, y1: 0, x2: 40, y2: 40 },
  ];
  assert.equal(nextBadgeNumber([]), 1);
  assert.equal(nextBadgeNumber(items), 4);

  assert.equal(
    formatAgentLegend(items),
    "Repères sur la capture :\n1. Trop large\n3. Raccorder l'aile",
  );

  const emptyNotes: AnnotationItem[] = [
    { id: "b1", type: "pin", color: "#ff5c77", num: 2, note: "   ", x: 10, y: 10 },
    { id: "b2", type: "pin", color: "#ff5c77", num: 1, note: "", x: 20, y: 20 },
  ];
  assert.equal(formatAgentLegend(emptyNotes, { includeEmpty: true }), "1. \n2. ");
  assert.equal(formatAgentLegend(emptyNotes, { includeEmpty: false }), "");
  assert.equal(formatAgentLegend([{ id: "c1", type: "line", color: "#fff", x1: 0, y1: 0, x2: 5, y2: 5 }]), "");

  const copy = cloneItems(items);
  copy[0].pts![0][0] = 999;
  assert.equal(items[0].pts![0][0], 10);
});

test("annotator : hitTestItems et moveItem pour les 6 types d'annotations", () => {
  const items: AnnotationItem[] = [
    { id: "pen1", type: "pen", color: "#fff", pts: [[10, 10], [60, 10]] },
    { id: "line1", type: "line", color: "#fff", x1: 100, y1: 100, x2: 200, y2: 100 },
    { id: "arrow1", type: "arrow", color: "#fff", x1: 100, y1: 160, x2: 200, y2: 160 },
    { id: "rect1", type: "rect", color: "#fff", num: 1, x1: 250, y1: 50, x2: 350, y2: 130 },
    { id: "ell1", type: "ellipse", color: "#fff", x1: 400, y1: 50, x2: 500, y2: 150 },
    { id: "pin1", type: "pin", color: "#fff", num: 2, x: 600, y: 80, tx: null, ty: null },
    { id: "pin2", type: "pin", color: "#fff", num: 3, x: 700, y: 80, tx: 760, ty: 140 },
  ];

  assert.equal(hitTestItems(items, 35, 11, 1600)?.id, "pen1");
  assert.equal(hitTestItems(items, 150, 102, 1600)?.id, "line1");
  assert.equal(hitTestItems(items, 150, 159, 1600)?.id, "arrow1");
  assert.equal(hitTestItems(items, 300, 90, 1600)?.id, "rect1");
  assert.equal(hitTestItems(items, 450, 100, 1600)?.id, "ell1");
  assert.equal(hitTestItems(items, 402, 52, 1600), null); // coin hors ellipse
  assert.equal(hitTestItems(items, 602, 82, 1600)?.id, "pin1");
  assert.equal(hitTestItems(items, 730, 110, 1600)?.id, "pin2"); // touche la flèche de renvoi du repère
  assert.equal(hitTestItems(items, 950, 950, 1600), null);

  const movedPen = moveItem(items[0], 15, -5);
  assert.deepEqual(movedPen.pts, [[25, 5], [75, 5]]);
  const movedRect = moveItem(items[3], 10, 20);
  assert.equal(movedRect.x1, 260);
  assert.equal(movedRect.y2, 150);
  const movedPin2 = moveItem(items[6], 5, -10);
  assert.equal(movedPin2.x, 705);
  assert.equal(movedPin2.tx, 765);
  assert.equal(movedPin2.ty, 130);
});

test("annotator : drawAnnotation trace sans erreur les 6 types et les pastilles numérotées", () => {
  const calls: string[] = [];
  const fakeCtx = {
    lineCap: "",
    lineJoin: "",
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineDashOffset: 0,
    font: "",
    textAlign: "",
    textBaseline: "",
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    beginPath: () => calls.push("beginPath"),
    moveTo: () => calls.push("moveTo"),
    lineTo: () => calls.push("lineTo"),
    closePath: () => calls.push("closePath"),
    rect: () => calls.push("rect"),
    ellipse: () => calls.push("ellipse"),
    arc: () => calls.push("arc"),
    stroke: () => calls.push("stroke"),
    fill: () => calls.push("fill"),
    setLineDash: () => calls.push("setLineDash"),
    fillText: (txt: string) => calls.push(`text:${txt}`),
  };

  assert.equal(isLightColor("#ffffff"), true);
  assert.equal(isLightColor("#111111"), false);

  const sample: AnnotationItem[] = [
    { type: "pen", color: "#ff5c77", pts: [[10, 10], [40, 30]] },
    { type: "line", color: "#4cc9f0", x1: 10, y1: 10, x2: 100, y2: 100 },
    { type: "arrow", color: "#52e58c", x1: 20, y1: 20, x2: 120, y2: 90 },
    { type: "rect", color: "#ffd166", num: 1, x1: 50, y1: 50, x2: 200, y2: 150 },
    { type: "ellipse", color: "#c77dff", num: 2, x1: 220, y1: 50, x2: 320, y2: 150 },
    { type: "pin", color: "#ffffff", num: 3, x: 400, y: 120, tx: 460, ty: 180 },
  ];

  for (const item of sample) {
    drawAnnotation(fakeCtx, item, 1600, 900, { selected: true });
  }

  assert.ok(calls.includes("stroke"));
  assert.ok(calls.includes("fill"));
  assert.ok(calls.includes("ellipse"));
  assert.ok(calls.includes("setLineDash"));
  assert.ok(calls.includes("text:1"));
  assert.ok(calls.includes("text:2"));
  assert.ok(calls.includes("text:3"));
});
