import assert from "node:assert/strict";
import { test } from "node:test";
import { Actions } from "../../src/core/actions.js";
import { Cfg } from "../../src/core/cfg.js";
import { EventBus } from "../../src/core/events.js";
import { FixedStepper } from "../../src/core/loop.js";
import { CubeSpin } from "../../src/sim/cube.js";

test("FixedStepper rattrape des pas entiers et garde le reste", () => {
  const stepper = new FixedStepper(1 / 60);
  let calls = 0;
  const { steps, alpha } = stepper.advance(2.5 / 60, () => {
    calls += 1;
  });
  assert.equal(steps, 2);
  assert.equal(calls, 2);
  assert.ok(Math.abs(alpha - 0.5) < 1e-9);
});

test("FixedStepper plafonne le rattrapage", () => {
  const stepper = new FixedStepper(1 / 60, 5);
  const { steps } = stepper.advance(10, () => {});
  assert.equal(steps, 5);
});

test("Actions : appui, relâchement, axe", () => {
  const actions = new Actions({ thrust: ["KeyW"] });
  actions.feed("thrust", true);
  assert.equal(actions.isDown("thrust"), true);
  assert.equal(actions.justPressed("thrust"), true);
  actions.endFrame();
  assert.equal(actions.justPressed("thrust"), false);
  assert.equal(actions.axis("brake", "thrust"), 1);
  actions.feed("thrust", false);
  assert.equal(actions.isDown("thrust"), false);
});

test("EventBus : abonnement, émission, désabonnement", () => {
  const bus = new EventBus();
  /** @type {number[]} */
  const received = [];
  const off = bus.on("ping", (p) => received.push(p.at));
  bus.emit("ping", { at: 1 });
  off();
  bus.emit("ping", { at: 2 });
  assert.deepEqual(received, [1]);
});

test("CubeSpin : angle proportionnel au pas", () => {
  const spin = new CubeSpin(1);
  spin.step(0.5);
  spin.step(0.25);
  assert.ok(Math.abs(spin.angle - 0.75) < 1e-9);
});

test("Cfg : blocs gelés, pas de réécriture possible", () => {
  assert.ok(Object.isFrozen(Cfg));
  assert.ok(Object.isFrozen(Cfg.Sim));
  assert.throws(() => {
    // @ts-expect-error écrit volontairement illégal : les blocs de Cfg sont gelés (THREEJS.md §2).
    Cfg.Sim.STEP_SECONDS = 1;
  }, TypeError);
});
