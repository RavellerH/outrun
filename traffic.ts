import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { populate, advance, dt, Intersection, phase } from "./roadAI";
import { makeFleet } from "./parkedCars";

export function makeTraffic(
  scene: T.Scene,
  world: R.World,
  mobile: boolean,
  box: (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry?: number,
  ) => void,
) {
  const drivers = populate(mobile),
    { fleet, trim, palette } = makeFleet(drivers.length);
  fleet.frustumCulled = trim.frustumCulled = false;
  scene.add(fleet, trim);
  const bodies = drivers.map((_, i) => {
    fleet.setColorAt(i, new T.Color(palette[(i + 2) % palette.length]));
    const b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    world.createCollider(
      R.ColliderDesc.cuboid(0.94, 0.65, 2.21).setFriction(0),
      b,
    );
    return b;
  });
  const brakes = new T.InstancedMesh(
    new T.BoxGeometry(1.53, 0.085, 0.038),
    new T.MeshBasicMaterial({ color: 0xff2114 }),
    drivers.length,
  );
  brakes.frustumCulled = false;
  const headlights = new T.InstancedMesh(
    new T.BoxGeometry(0.36, 0.12, 0.06),
    new T.MeshBasicMaterial({ color: 0xfff6dc, toneMapped: false }),
    drivers.length * 2,
  );
  headlights.frustumCulled = false;
  const lampMatrix = new T.Matrix4(),
    bright = new T.Color(0xffeeee),
    running = new T.Color(0x8b7777);
  scene.add(brakes, headlights);
  const signs = new T.InstancedMesh(
    new T.CircleGeometry(0.252, 16),
    new T.MeshBasicMaterial(),
    54,
  );
  const signals: boolean[] = [];
  const mat = new T.Matrix4();
  function head(x: number, z: number, angle: number, cross: boolean) {
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    box(0x121d25, x, 5.5, z, 0.76, 1.93, 0.42, angle);
    signals.push(cross);
    for (let j = 0; j < 3; j++)
      signs.setMatrixAt(
        (signals.length - 1) * 3 + j,
        mat
          .makeRotationY(angle)
          .setPosition(x + dx * 0.24, 6.09 - 0.59 * j, z + dz * 0.24),
      );
  }
  for (const s of [-1, 1])
    for (const z of [-150, 0, 150]) {
      const x = 95 * s;
      for (const f of [-1, 1]) {
        // Far-side heads stay visible through the windshield at the stop bar.
        box(0x334451, x - 10 * f, 3.22, z - 10 * f, 0.19, 6.44, 0.19);
        box(0x334451, x - 7 * f, 6.42, z - 10 * f, 6.4, 0.17, 0.17);
        head(x - 4 * f, z - 10 * f, f === 1 ? 0 : Math.PI, false);
      }
      box(0xfffbef, x - 13.4 * s, 0.028, z - 4 * s, 0.35, 0.012, 7.8);
      box(0x334451, x + 10 * s, 6.42, z - 7 * s, 0.17, 0.17, 6.4);
      head(x + 10 * s, z - 4 * s, (-s * Math.PI) / 2, true);
    }
  scene.add(signs);
  let lesson: Intersection | undefined,
    clock = 0,
    last = "",
    tip = "";
  const status = document.getElementById("status")!;
  function reset(training: boolean) {
    document.body.classList.toggle("junction", training);
    lesson = training ? new Intersection() : undefined;
    clock = 0;
    tip = "";
    drivers.forEach((car, i) => {
      car.d = car.initial;
      car.v = 7;
      car.pass = -1;
      car.old = car.pos = car.path.sample(car.d);
      const { x, z, a } = car.pos;
      bodies[i].setTranslation({ x, y: 0.71, z }, true);
      bodies[i].setRotation(
        { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) },
        true,
      );
    });
  }
  function tick(x: number, z: number, a: number, v: number) {
    if (lesson) {
      // Keep the approach red until the learner has stopped, then run the full cycle.
      if (lesson.stopped || lesson.fault) lesson.clock += dt;
      const msg = lesson.update(x, z, a, v);
      clock = lesson.clock;
      status.dataset.signal = lesson.crossed ? "clear" : phase(clock);
      if (msg !== tip) {
        status.textContent = tip = msg;
      }
    } else clock += dt;
    advance(drivers, clock, { x, z, a });
    drivers.forEach(({ pos }, i) => {
      bodies[i].setNextKinematicTranslation({ x: pos.x, y: 0.71, z: pos.z });
      bodies[i].setNextKinematicRotation({
        x: 0,
        y: Math.sin(pos.a / 2),
        z: 0,
        w: Math.cos(pos.a / 2),
      });
    });
  }
  function draw(alpha: number, lit = false) {
    headlights.visible = lit;
    const code = phase(clock) + phase(clock, true);
    if (code !== last) {
      last = code;
      signals.forEach((cross, i) => {
        const active = phase(clock, cross);
        (["red", "amber", "green"] as const).forEach((tone, j) =>
          signs.setColorAt(
            i * 3 + j,
            new T.Color(
              tone === active ? [0xff2626, 0xffc02d, 0x18ff80][j] : 0x303838,
            ),
          ),
        );
      });
      signs.instanceColor!.needsUpdate = true;
    }
    let count = 0;
    drivers.forEach(({ old, pos, braking }, i) => {
      const delta = pos.a - old.a,
        heading = old.a + Math.atan2(Math.sin(delta), Math.cos(delta)) * alpha;
      mat
        .makeRotationY(heading)
        .setPosition(
          old.x + (pos.x - old.x) * alpha,
          0,
          old.z + (pos.z - old.z) * alpha,
        );
      fleet.setMatrixAt(i, mat);
      trim.setMatrixAt(i, mat);
      if (lit) {
        for (const side of [-1, 1]) {
          lampMatrix.copy(mat);
          lampMatrix.elements[12] +=
            side * 0.61 * Math.cos(heading) - Math.sin(heading) * 2.23;
          lampMatrix.elements[14] -=
            side * 0.61 * Math.sin(heading) + Math.cos(heading) * 2.23;
          lampMatrix.elements[13] = 0.68;
          headlights.setMatrixAt(i * 2 + (side + 1) / 2, lampMatrix);
        }
      }
      if (braking || lit) {
        brakes.setColorAt(count, braking ? bright : running);

        mat.elements[12] += Math.sin(heading) * 2.28;
        mat.elements[14] = mat.elements[14] + Math.cos(heading) * 2.28;
        mat.elements[13] = 0.73;
        brakes.setMatrixAt(count++, mat);
      }
    });
    if (lit) headlights.instanceMatrix.needsUpdate = true;
    if (brakes.instanceColor) brakes.instanceColor.needsUpdate = true;
    brakes.count = count;
    brakes.instanceMatrix.needsUpdate =
      fleet.instanceMatrix.needsUpdate =
      trim.instanceMatrix.needsUpdate =
        true;
  }
  return { reset, tick, draw };
}
