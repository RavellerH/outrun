import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import assert from "node:assert/strict";
const source = stripTypeScriptTypes(readFileSync("roadAI.ts", "utf8"));
const { routes, phase, advance, populate, Intersection } = await import(
  "data:text/javascript," + encodeURIComponent(source)
);
for (let i = 0; i < 320; i++)
  assert.ok(phase(i / 10) === "red" || phase(i / 10, true) === "red");
for (const route of routes) {
  for (let d = 0; d < route.length; d += 0.4) {
    const a = route.sample(d),
      b = route.sample((d + 0.4) % route.length);
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.4) < 0.01);
  }
}
for (const mobile of [false, true]) {
  const cars = populate(mobile);
  let stopped = 0,
    passed = 0,
    violations = 0,
    min = Infinity;
  for (let i = 0; i < 7200; i++) {
    const t = i / 60,
      prev = cars.map((c) => c.d);
    advance(cars, t, { x: 400, z: 400, a: 0 });
    cars.forEach((c, j) => {
      if (c.v < 0.02) stopped++;
      for (const line of c.path.stops) {
        if (prev[j] <= line.at && c.d > line.at + 0.00000001) {
          passed++;
          if (phase(t, line.cross) === "red") violations++;
        }
      }
      for (let k = 0; k < j; k++) {
        const o = cars[k].pos;
        min = Math.min(min, Math.hypot(o.x - c.pos.x, o.z - c.pos.z));
      }
    });
  }
  console.log({ mobile, passed, stopped, violations, min });
  assert.ok(stopped > 0 && passed > 10 && min > 2.5);
  assert.equal(violations, 0);
}
const bad = new Intersection();
bad.update(-101, 13, 0, 4);
assert.ok(bad.fault);
const good = new Intersection();
for (let i = 0; i < 40; i++) good.update(-101, 17, 0, 0);
assert.ok(good.stopped);
good.clock = 17;
good.update(-101, 12, 0, 3);
good.update(-101, -18, 0, 6);
assert.ok(good.passed);
console.log("PASS: traffic routes, signal timing and intersection lesson");
const R = (await import("@dimforge/rapier3d-compat")).default;
await R.init();
const world = new R.World({ x: 0, y: 0, z: 0 });
world.createCollider(R.ColliderDesc.cuboid(0.3, 1, 12).setTranslation(0, 0, 0));
const body = world.createRigidBody(
  R.RigidBodyDesc.dynamic().lockRotations().setTranslation(-2, 0, 10),
);
const bumper = world.createCollider(
  R.ColliderDesc.roundCuboid(0.76, 0.46, 1.96, 0.24)
    .setFriction(0)
    .setFrictionCombineRule(R.CoefficientCombineRule.Min),
  body,
);
const angle = -0.115;
body.setRotation(
  { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) },
  true,
);
let speed = 8,
  hits = 0;
for (let i = 0; i < 90; i++) {
  body.setLinvel(
    { x: -Math.sin(angle) * speed, y: 0, z: -Math.cos(angle) * speed },
    true,
  );
  world.step();
  world.contactPairsWith(bumper, () => hits++);
  const v = body.linvel();
  speed = -v.x * Math.sin(angle) - v.z * Math.cos(angle);
}
assert.ok(hits > 0 && body.translation().z < 2 && speed > 1);
console.log("PASS: glancing contact continued along barrier", hits, speed);
world.free();
