import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import assert from "node:assert/strict";
const source = stripTypeScriptTypes(readFileSync("edge.ts", "utf8"));
const { EdgeSlide } = await import(
  "data:text/javascript," + encodeURIComponent(source)
);

function run(x, z, angle, speed, frames) {
  const edge = new EdgeSlide();
  edge.addBorder(105.5, 0, 1, 400);
  for (let i = 0; i < frames; i++) {
    x -= (Math.sin(angle) * speed) / 60;
    z -= (Math.cos(angle) * speed) / 60;
    const contact = edge.resolve(x, z, angle, speed, 0);
    if (contact) ({ x, z, angle, speed } = contact);
    assert.ok(Math.hypot(x, Math.max(0, Math.abs(z) - 200)) < 104);
  }
  return { x, z, angle, speed };
}
const scrape = run(103.6, 0, -0.11, 20, 60);
assert.ok(scrape.speed > 18 && scrape.z < -18);
const direct = run(102.6, 0, -Math.PI / 2, 20, 60);
assert.ok(direct.speed > 8 && direct.speed < 10 && Math.abs(direct.z) > 7);
const reverse = run(103.6, 0, Math.PI - 0.12, -4, 60);
assert.ok(reverse.speed < -3.5 && reverse.z < -3);
const bend = run(-101, -186, 0, 20, 360);
assert.ok(bend.speed > 15 && bend.x > -65 && bend.z < -275);
assert.equal(run(103.93, 0, 0, 0, 60).speed, 0);
assert.ok(run(103.6, 0, 0.3, 10, 60).x < 101);
console.log("Edge slide checks passed");
