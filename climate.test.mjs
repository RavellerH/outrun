import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import assert from "node:assert/strict";
const load = (file) =>
  import(
    "data:text/javascript," +
      encodeURIComponent(stripTypeScriptTypes(readFileSync(file, "utf8")))
  );
const { Climate } = await load("climate.ts");
const { Handling } = await load("handling.ts");
const climate = new Climate();
let day = false,
  night = false,
  rain = false,
  clearAfterRain = false;
for (let i = 0; i < 720 * 60; i++) {
  climate.step(1 / 60, "Cycle", "Dynamic", "Auto", "Auto");
  day ||= climate.daylight > 0.95;
  night ||= climate.daylight < 0.1 && climate.lights;
  rain ||= climate.rain > 0.95 && climate.lights && climate.sweep > 0.8;
  clearAfterRain ||= rain && climate.rain < 0.01 && climate.wet > 0.1;
}
assert.ok(day && night && rain && clearAfterRain);
assert.ok(Math.abs(climate.hour - 15) < 1e-5);
for (let i = 0; i < 120; i++)
  climate.step(1 / 60, "Night", "Rain", "Off", "Off");
assert.equal(climate.sweep, 0);
assert.equal(climate.lights, false);
function brake(wet) {
  const car = new Handling();
  car.speed = 60 / 3.6;
  let meters = 0;
  for (let i = 0; car.speed > 0 && i < 600; i++) {
    car.step(car.speed, car.lateral, 0, 0, true, false, false, false, 0, wet);
    meters += car.speed / 60;
  }
  assert.equal(car.speed, 0);
  return meters;
}
const dry = brake(0),
  wet = brake(1);
assert.ok(wet > dry && dry > 0);
console.log(
  "Simulated 60 km/h braking, dry / wet metres",
  dry.toFixed(1),
  wet.toFixed(1),
);
for (const moisture of [0, 1])
  for (const initial of [4, 8, 15, 22, 35]) {
    const car = new Handling();
    car.speed = initial;
    const step = (turn) =>
      car.step(
        car.speed,
        car.lateral,
        turn,
        0,
        false,
        false,
        false,
        false,
        0,
        moisture,
      );
    for (let i = 0; i < 48; i++) step(0.38);
    assert.ok(car.rate > 0);
    for (let i = 0; i < 90; i++) step(0);
    assert.ok(Math.abs(car.rate) < 0.01 && Math.abs(car.lateral) < 0.04);
  }
console.log("PASS: weather cycle, controls, grip and steering recovery");
