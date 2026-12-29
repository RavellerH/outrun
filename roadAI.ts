export const dt = 1 / 60;
export type Phase = "red" | "amber" | "green";
export function phase(seconds: number, cross = false): Phase {
  const t = ((seconds % 32) + 32) % 32;
  if (cross) return t < 10 ? "green" : t < 13 ? "amber" : "red";
  return t < 16 ? "red" : t < 26 ? "green" : t < 29 ? "amber" : "red";
}
export type Pose = { x: number; z: number; a: number };
type Line = { at: number; cross: boolean };
type Route = { length: number; stops: Line[]; sample: (d: number) => Pose };
function coast(r: number, sign: number): Route {
  const half = 400 + Math.PI * r;
  const stops = [50, 200, 350].flatMap((d) =>
    [0, half].map((offset) => ({ at: offset + d - 16.55, cross: false })),
  );
  return {
    length: half * 2,
    stops,
    sample(d) {
      const other = d >= half;
      const u = d % half,
        t = Math.max(0, u - 400) / r;
      const m = other ? -1 : 1;
      return {
        x: -sign * m * r * Math.cos(t),
        z: m * (u < 400 ? 200 - u : -200 - r * Math.sin(t)),
        a: sign * ((other ? -Math.PI : 0) - t),
      };
    },
  };
}
// Two inner block circuits connect all three cross streets via left turns.
function block(center: number, wide = false): Route {
  const r = wide ? -8 : 6;
  const stops: Line[] = [],
    L = (Math.abs(r) * Math.PI) / 2;
  let length = 0;
  const segments = wide
    ? [
        [-101, 69, 0, 138],
        [-93, -77, -Math.PI / 2, 186],
        [101, -69, -Math.PI, 138],
        [93, 77, -1.5 * Math.PI, 186],
      ]
    : [
        [-89, -63, Math.PI, 126],
        [-83, 69, Math.PI * 1.5, 166],
        [89, 63, 2 * Math.PI, 126],
        [83, -69, Math.PI * 2.5, 166],
      ];
  const paths = segments.map(([x, z, a, len], i) => {
    const base = length;
    stops.push({
      at: base + len - (wide ? (i % 2 ? 14.55 : 10.55) : 4.55),
      cross: i % 2 === 1,
    });
    length += len + L;
    return { base, x, z: z + center, a, len };
  });
  return {
    length,
    stops,
    sample(d) {
      let p = paths[0];
      for (const row of paths) if (row.base <= d) p = row;
      const u = d - p.base,
        line = Math.min(p.len, u),
        a = p.a + (u - line) / r;
      return {
        x: p.x - line * Math.sin(p.a) + r * (Math.cos(a) - Math.cos(p.a)),
        z: p.z - line * Math.cos(p.a) - r * (Math.sin(a) - Math.sin(p.a)),
        a,
      };
    },
  };
}
export const routes = [
  coast(97, 1),
  coast(93, -1),
  block(-75),
  block(75),
  block(-75, true),
];
export function populate(mobile: boolean) {
  return routes.flatMap((path, id) => {
    const count = id === 4 ? 2 : (id < 2 ? 6 : 4) - (mobile ? 1 : 0);
    return Array.from({ length: count }, (_, i) => {
      const d =
        ((i * path.length) / count +
          [137, 92, 105, 419, path.length - 45][id]) %
        path.length;
      const pos = path.sample(d);
      return {
        path,
        id,
        d,
        initial: d,
        v: 7,
        max: id < 2 ? 10 + (i % 3) : 8,
        pass: -1,
        old: pos,
        pos,
        braking: false,
      };
    });
  });
}
export type Driver = ReturnType<typeof populate>[number];
export function advance(drivers: Driver[], seconds: number, player: Pose) {
  for (const car of drivers) {
    const { path, d, pos, v } = car;
    let target = car.max,
      stop = Infinity;
    for (const line of path.stops) {
      const gap = (line.at - d + path.length) % path.length;
      if (car.pass === line.at) {
        if (gap > 45 && gap < path.length - 30) car.pass = -1;
        else continue;
      }
      if (gap > 46) continue;
      const color = phase(seconds, line.cross);
      if (color === "amber" && gap < (v * v) / 7 + 0.3 && v > 1)
        car.pass = line.at;
      else if (color !== "green") stop = Math.min(stop, gap);
    }
    for (const lead of drivers)
      if (lead !== car && lead.path === path) {
        const gap = (lead.d - d + path.length) % path.length;
        stop = Math.min(stop, gap - 7);
      }
    const dx = player.x - pos.x,
      dz = player.z - pos.z;
    const along = -dx * Math.sin(pos.a) - dz * Math.cos(pos.a),
      lateral = dx * Math.cos(pos.a) - dz * Math.sin(pos.a);
    const span = 2.12 + 1.25 * Math.abs(Math.sin(player.a - pos.a));
    if (along > 0 && along < 36 && Math.abs(lateral) < span)
      stop = Math.min(stop, along - 6.5);
    if (car.id > 1) {
      const ahead = path.sample((d + 6) % path.length);
      if (Math.cos(ahead.a - pos.a) < 0.995) target = 4;
    }
    target = Math.min(target, Math.sqrt(2 * 3.1 * Math.max(0, stop)));
    car.braking = target < v - 0.12 || target < 0.4;
    car.v = Math.min(
      Math.max(0, stop) / dt,
      Math.max(v - 5.8 * dt, Math.min(v + 2.3 * dt, target)),
    );
    car.old = pos;
    car.d = (d + car.v * dt) % path.length;
    car.pos = path.sample(car.d);
  }
}
export class Intersection {
  clock = 0;
  stopped = false;
  crossed = false;
  passed = false;
  wait = 0;
  fault = "";
  update(x: number, z: number, a: number, v: number) {
    const bumper =
      z - 2.34 * Math.abs(Math.cos(a)) - 1.06 * Math.abs(Math.sin(a));
    const gap = bumper - 13.4;
    if (this.passed) return "Intersection complete • Clean stop and crossing";
    if (this.fault) return this.fault + " • Retry";
    if (x < -103.15 || x > -98.9 || Math.cos(a) < 0.7)
      this.fault = "Stay in the marked left lane";
    if (gap >= 0 && gap <= 4 && Math.abs(v) < 0.075) {
      this.wait += dt;
      if (!this.stopped && this.wait >= 0.55) {
        this.stopped = true;
        this.clock = 9.4;
      }
    } else this.wait = 0;
    if (!this.crossed && gap < 0) {
      if (!this.stopped || phase(this.clock) !== "green")
        this.fault = "Crossed before green";
      else this.crossed = true;
    }
    if (this.fault) return this.fault + " • Retry";
    if (this.crossed && z < -16) this.passed = true;
    if (this.crossed) return "Continue straight through the junction";
    if (this.stopped)
      return phase(this.clock) === "green"
        ? "Green • Check traffic, then go straight"
        : "Wait behind the line";
    return gap > 4
      ? "Red • Stop before the line · " + Math.round(gap) + " m"
      : "Brake and hold before the line";
  }
}
