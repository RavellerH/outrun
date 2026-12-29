export type Obstacle = { x: number; z: number; w: number; d: number };
export const reverseBay = { x: -18.5, z: 259, w: 3, d: 5.5 };
export const parallelBay = { x: 38, z: 239, w: 3.2, d: 7.8 };
export const cars: Obstacle[] = [
  [-21.5, 259],
  [-15.5, 259],
  [-27.5, 259],
  [-30.5, 259],
  [12.5, 259],
  [18.5, 259],
  [27.5, 259],
  [-12.5, 219],
  [-18.5, 219],
  [-30.5, 219],
  [9.5, 219],
  [12.5, 219],
  [24.5, 219],
  [33.5, 219],
  [38, 231],
  [38, 246.25],
].map(([x, z]) => ({ x, z, w: 1.94, d: 4.56 }));
export const curbs = [
  { x: 39.78, z: 239, w: 0.32, d: 21 },
  { x: -18.5, z: 262, w: 9, d: 0.32 },
];
export const obstacles = cars.concat(curbs);
export function clearance(x: number, z: number, a: number) {
  const c = Math.cos(a),
    s = Math.sin(a),
    u = Math.abs(c),
    v = Math.abs(s);
  const half = 1.06,
    length = 2.34;
  let distance = Infinity,
    side = "";
  for (const o of obstacles) {
    const dx = o.x - x,
      dz = o.z - z,
      w = o.w / 2,
      d = o.d / 2;
    if (Math.abs(dx) > 6 + w || Math.abs(dz) > 6 + d) continue;
    const lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    // Separating axes detect crossed edges. For disjoint rectangles, a closest
    // vertex on either rectangle projects onto an edge or endpoint of the other.
    if (
      Math.abs(dx) <= w + half * u + length * v &&
      Math.abs(dz) <= d + half * v + length * u &&
      Math.abs(lx) <= half + w * u + d * v &&
      Math.abs(lz) <= length + w * v + d * u
    )
      return { distance: 0, side: "Contact" };
    for (let i = -1; i <= 1; i += 2)
      for (let j = -1; j <= 1; j += 2) {
        const rx = dx - c * i * half - s * j * length,
          rz = dz + s * i * half - c * j * length;
        const ax = Math.sign(rx) * Math.max(0, Math.abs(rx) - w),
          az = Math.sign(rz) * Math.max(0, Math.abs(rz) - d);
        const p = lx + c * i * w - s * j * d,
          q = lz + s * i * w + c * j * d;
        const bx = Math.sign(p) * Math.max(0, Math.abs(p) - half),
          bz = Math.sign(q) * Math.max(0, Math.abs(q) - length);
        const near = Math.min(ax * ax + az * az, bx * bx + bz * bz);
        if (near < distance) {
          distance = near;
          const first = near === ax * ax + az * az;
          const lateral = first ? ax * c - az * s : bx,
            longitudinal = first ? ax * s + az * c : bz;
          side =
            Math.abs(lateral) > Math.abs(longitudinal)
              ? lateral < 0
                ? "Left"
                : "Right"
              : longitudinal < 0
                ? "Front"
                : "Rear";
        }
      }
  }
  return { distance: Math.sqrt(distance), side };
}
export function fits(bay: Obstacle, x: number, z: number, a: number) {
  const c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  return (
    Math.abs(x - bay.x) + 1.06 * c + 2.34 * s <= bay.w / 2 - 0.045 &&
    Math.abs(z - bay.z) + 2.34 * c + 1.06 * s <= bay.d / 2 - 0.045
  );
}
export function interval(distance: number) {
  return distance > 2.5
    ? Infinity
    : distance < 0.27
      ? 0.095
      : 0.13 + 0.64 * (distance / 2.5) ** 1.45;
}
