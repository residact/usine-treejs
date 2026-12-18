import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL, buildBindings } from "../../src/core/input_setup.js";
import { Cfg } from "../../src/core/cfg.js";
import { FlightEnv } from "../../src/core/types/flight_env.js";
import { FlightParams } from "../../src/core/types/flight_params.js";
import { PodDemand } from "../../src/core/types/pod_demand.js";
import { ShipControls } from "../../src/core/types/ship_controls.js";
import { ShipState } from "../../src/core/types/ship_state.js";
import { Ids } from "../../src/core/ids.js";

// Contrats du J1 (J1-01) : valeurs par défaut des types, copies, liaisons d'entrées depuis Cfg.Keys.

test("ShipControls : repos", () => {
  const c = new ShipControls();
  assert.equal(c.thrust, 0);
  assert.equal(c.strafe, 0);
  assert.equal(c.lift, 0);
  assert.equal(c.pitch, 0);
  assert.equal(c.yaw, 0);
  assert.equal(c.roll, 0);
  assert.equal(c.boost, false);
  assert.equal(c.fire, false);
  assert.equal(c.missile, false);
  assert.equal(c.interact, false);
});

test("ShipControls : copie et remise à zéro", () => {
  const a = new ShipControls();
  a.thrust = 1;
  a.yaw = -0.5;
  a.fire = true;
  const b = new ShipControls();
  b.copyFrom(a);
  a.thrust = 0;
  assert.equal(b.thrust, 1, "copie indépendante");
  assert.equal(b.yaw, -0.5);
  assert.equal(b.fire, true);
  b.reset();
  assert.equal(b.thrust, 0);
  assert.equal(b.fire, false);
});

test("ShipState : valeurs par défaut", () => {
  const s = new ShipState();
  assert.deepEqual(s.position.toArray(), [0, 0, 0]);
  assert.deepEqual(s.velocity.toArray(), [0, 0, 0]);
  assert.deepEqual(s.quaternion.toArray(), [0, 0, 0, 1]);
  assert.deepEqual(s.angularVelocity.toArray(), [0, 0, 0]);
  assert.equal(s.boostRemaining, Cfg.Ship.BOOST_DURATION);
  assert.equal(s.boostDepleted, false);
  assert.equal(s.gearDown, false);
  assert.equal(s.landed, false);
  assert.equal(s.flightAssist, true, "assistance de vol active par défaut");
});

test("ShipState : copie", () => {
  const a = new ShipState();
  a.velocity.set(1, 2, 3);
  a.landed = true;
  const b = new ShipState();
  b.copyFrom(a);
  a.velocity.set(0, 0, 0);
  assert.deepEqual(b.velocity.toArray(), [1, 2, 3]);
  assert.equal(b.landed, true);
});

test("FlightParams : valeurs par défaut au niveau moteur 0", () => {
  const p = new FlightParams();
  assert.equal(p.thrustMain, 60);
  assert.equal(p.thrustVertical, 25);
  assert.equal(p.thrustLateral, 20);
  assert.equal(p.boostMultiplier, 4);
  assert.equal(p.boostDuration, 5);
  assert.equal(p.boostRecharge, 8);
  assert.equal(p.maxSpeedAtmo, 80);
  assert.equal(p.maxSpeedSpace, 350);
  assert.equal(p.dragAtmo, 0.4);
  assert.equal(p.dragSpace, 0);
  assert.equal(p.pitchRate, 1.8);
  assert.equal(p.yawRate, 1.5);
  assert.equal(p.rollRate, 2.6);
  assert.equal(p.pitchAccel, 4);
  assert.equal(p.yawAccel, 3.5);
  assert.equal(p.rollAccel, 6);
  assert.equal(p.reverseFactor, 0.9);
  assert.equal(p.safetyMaxSpeed, 1500);
  assert.equal(p.assistResponse, 0.6);
});

test("FlightParams : copie", () => {
  const a = new FlightParams();
  a.thrustMain = 84;
  const b = new FlightParams();
  b.copyFrom(a);
  assert.equal(b.thrustMain, 84);
});

test("FlightEnv : par défaut, aucune planète", () => {
  const e = new FlightEnv();
  assert.equal(e.planet, -1);
  assert.deepEqual(e.gravity.toArray(), [0, 0, 0]);
  assert.equal(e.airDensity, 0);
  assert.equal(e.altitude, Infinity);
  assert.equal(e.gasDensity, 0);
});

test("PodDemand : remise à zéro", () => {
  const d = new PodDemand();
  d.forward = -1;
  d.main = 1;
  d.reset();
  assert.equal(d.forward, 0);
  assert.equal(d.main, 0);
});

test("Ids.Biome : cinq valeurs", () => {
  assert.equal(Object.keys(Ids.Biome).length, 5);
  assert.equal(Ids.Biome.SNOW, 4);
});

test("liaisons d'entrées construites depuis Cfg.Keys", () => {
  const first = buildBindings();
  const second = buildBindings();
  assert.deepEqual(second, first, "idempotent");
  for (const action of ALL) assert.ok(Array.isArray(first[action]), `action ${action}`);
  assert.deepEqual(first.thrust_forward, [Cfg.Keys.THRUST_FORWARD], "touche physique W = KeyW");
  assert.deepEqual(first.missile, [Cfg.Keys.MISSILE, Cfg.Keys.MISSILE_BUTTON], "R + clic droit");
  assert.deepEqual(first.fire, [Cfg.Keys.FIRE_BUTTON], "clic gauche = tir");
  assert.deepEqual(first.lift_down, [Cfg.Keys.DOWN], "Ctrl gauche = ControlLeft");
  assert.deepEqual(first.boost, [Cfg.Keys.BOOST], "Maj gauche = ShiftLeft");
});
