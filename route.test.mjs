import assert from "node:assert/strict";
import { Scene } from "three";
import { stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
async function load(file) {
  const code = stripTypeScriptTypes(readFileSync(file, "utf8"))
    .replace('from "./terrain"', 'from "' + terrainURL + '"')
    .replace(
      /from "(three[^"]*)"/g,
      (_, name) => 'from "' + import.meta.resolve(name) + '"',
    );
  return import("data:text/javascript," + encodeURIComponent(code));
}
const terrainURL =
  "data:text/javascript," +
  encodeURIComponent(
    stripTypeScriptTypes(readFileSync("terrain.ts", "utf8")).replace(
      '"three"',
      JSON.stringify(import.meta.resolve("three")),
    ),
  );
const { openworld } = await load("openworld.ts");
const { EdgeSlide } = await load("edge.ts");
globalThis.document = {
  createElement: () => ({
    getContext: () => new Proxy({}, { get: () => () => {} }),
  }),
};
for (const mobile of [true, false]) {
  const walls = [];
  const wall = (x, z, w, d) => walls.push({ x, z, w, d });
  const map = openworld(
    new Scene(),
    () => {},
    wall,
    (x, z) => wall(x, z, 0.6, 0.6),
    mobile,
  );
  const edge = new EdgeSlide();
  function check(x, z) {
    assert.ok(map.onRoad(x, z), "pavement gap at " + x + "," + z);
    assert.equal(edge.resolve(x, z, 0, 20, 0), undefined);
    for (const b of walls)
      assert.ok(
        Math.abs(x - b.x) > b.w / 2 + 1.2 || Math.abs(z - b.z) > b.d / 2 + 1.2,
        "blocked at " + x + "," + z,
      );
  }
  for (const offset of [-3, 3]) {
    for (let z = -390; z <= 830; z++) check(202 + offset, z);
    for (let x = 0; x <= 202; x++) check(x, -390 + offset);
    for (let z = 280; z < 350; z++)
      for (const sign of [-1, 1])
        assert.equal(edge.resolve(offset, z * sign, 0, 20, 0), undefined);
    for (let x = 98; x <= 165; x++) checkExit(x, 75 + offset);
  }
  function checkExit(x, z) {
    assert.equal(edge.resolve(x, z, 0, 20, 0), undefined);
  }
  assert.equal(map.onSurface(0, -440), 0);
  assert.equal(map.onSurface(0, -997), 64);
  assert.equal(map.onRoad(-197, -610), false);
  assert.equal(map.onRoad(0, -965), true);
  assert.equal(map.onRoad(93, -1310), true);
  const routes = [];
  map.drawMap(
    new Proxy(
      {
        beginPath() {
          routes.push([]);
        },
        moveTo(x, z) {
          routes.at(-1).push([x, z]);
        },
        lineTo(x, z) {
          this.moveTo(x, z);
        },
      },
      { get: (obj, key) => obj[key] ?? (() => {}) },
    ),
  );
  for (const points of routes) {
    let maxSlope = 0,
      length = 0;
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i],
        [px, pz] = points[i - 1],
        d = Math.hypot(x - px, z - pz);
      length += d;
      maxSlope = Math.max(
        maxSlope,
        Math.abs(map.onSurface(x, z) - map.onSurface(px, pz)) / d,
      );
      for (const b of walls)
        assert.ok(
          Math.abs(x - b.x) > b.w / 2 + 1.25 ||
            Math.abs(z - b.z) > b.d / 2 + 1.25,
        );
    }
    assert.ok(maxSlope < 0.31);
    console.log(
      "Route metres, max grade",
      Math.round(length),
      maxSlope.toFixed(3),
    );
  }
  console.log("Clear bypass and exits, mobile =", mobile);
}
