import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const load = async (file) =>
  import(
    "data:text/javascript," +
      encodeURIComponent(stripTypeScriptTypes(readFileSync(file, "utf8")))
  );
const { Handling } = await load("handling.ts");
const { clearance, interval, fits, reverseBay, parallelBay } =
  await load("parkingMath.ts");
assert.ok(fits(reverseBay, -18.5, 259, 0));
assert.ok(!fits(reverseBay, -17.6, 259, 0));
assert.ok(!fits(reverseBay, -18.5, 259, 0.5));
assert.equal(clearance(-15.5, 259, 0).distance, 0);
assert.equal(clearance(-18.5, 259, 0).side, "Rear");
assert.ok(Math.abs(clearance(-18.5, 259, 0).distance - 0.5) < 0.001);
assert.ok(
  interval(0.2) < interval(0.7) &&
    interval(0.7) < interval(2) &&
    !isFinite(interval(3)),
);
function simulate(start, moves) {
  const h = new Handling();
  let x = start,
    z = 232,
    a = 0,
    gap = Infinity;
  for (const [input, frames] of moves) {
    for (let i = 0; i < frames + 120; i++) {
      h.step(
        h.speed,
        h.lateral,
        input,
        i < frames ? -1 : 0,
        i >= frames,
        false,
        false,
        false,
      );
      a += h.rate / 60;
      x += (-Math.sin(a) * h.speed + h.lateral * Math.cos(a)) / 60;
      z += (-Math.cos(a) * h.speed - h.lateral * Math.sin(a)) / 60;
      gap = Math.min(gap, clearance(x, z, a).distance);
    }
  }
  return {
    x,
    z,
    a,
    gap,
    ok: fits(parallelBay, x, z, a) && Math.abs(a) < 0.105 && gap > 0.02,
  };
}
for (const frames of [123, 126]) {
  const result = simulate(34.8, [
    [-1, frames],
    [1, frames],
  ]);
  assert.ok(result.ok && result.gap > 0.35);
}
assert.equal(
  simulate(34.8, [
    [-1, 150],
    [1, 150],
  ]).ok,
  false,
);
console.log(
  "PASS: proximity, beeps, bumper clearance, parking fit and parallel turning path",
);
