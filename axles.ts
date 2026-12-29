import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export const radius = 0.355;
// Build once, share the same geometry and materials across all four corners.
const pieces: T.BufferGeometry[] = [];
function piece(g: T.BufferGeometry, color: number) {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new T.Color(color),
    n = geo.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute("color", new T.BufferAttribute(col, 3));
  pieces.push(geo);
}
function disc(r: number, d: number, x: number, c: number) {
  piece(
    new T.CylinderGeometry(r, r, d, 40).rotateZ(Math.PI / 2).translate(x, 0, 0),
    c,
  );
}
const profile = [
  [0.24, -0.135],
  [0.315, -0.135],
  [0.35, -0.11],
  [radius, -0.09],
  [radius, 0.09],
  [0.35, 0.11],
  [0.315, 0.135],
  [0.24, 0.135],
  [0.24, -0.135],
];
piece(
  new T.LatheGeometry(
    profile.map(([r, x]) => new T.Vector2(r, x)),
    48,
  ).rotateZ(-Math.PI / 2),
  0x191a1d,
);
disc(0.254, 0.246, 0, 0x13151a);
disc(0.204, 0.01, 0.124, 0x50525a);
disc(0.065, 0.04, 0.141, 0x373d46);
disc(0.035, 0.01, 0.163, 0xc1c6c9);
piece(
  new T.TorusGeometry(0.25, 0.011, 6, 48)
    .rotateY(Math.PI / 2)
    .translate(0.14, 0, 0),
  0x9ca3ae,
);
for (let i = 0; i < 5; i++) {
  const a = i * Math.PI * 0.4;
  for (const s of [-1, 1]) {
    piece(
      new T.BoxGeometry(0.027, 0.213, 0.022)
        .rotateX(s * 0.15)
        .translate(0.14, 0.147, s * 0.029)
        .rotateX(a),
      0xa7afb9,
    );
  }
  piece(
    new T.BoxGeometry(0.012, 0.014, 0.014)
      .translate(0.164, 0.049, 0)
      .rotateX(a),
    0x18191d,
  );
}
piece(
  new T.BoxGeometry(0.006, 0.022, 0.045).translate(0.138, 0.287, 0),
  0xb4b4b0,
);
const wheelGeometry = mergeGeometries(pieces);
const finish = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.56,
  metalness: 0.21,
  side: T.DoubleSide,
});
const liner = new T.CylinderGeometry(0.396, 0.396, 0.055, 40).rotateZ(
  Math.PI / 2,
);
const black = new T.MeshBasicMaterial({ color: 0x08090d });
const pad = new T.BoxGeometry(0.025, 0.126, 0.06);
const red = new T.MeshStandardMaterial({ color: 0xd02119 });
export function axle(x: number, z: number, root: T.Group) {
  const side = Math.sign(x),
    pivot = new T.Group(),
    rotor = new T.Mesh(wheelGeometry, finish);
  rotor.scale.x = side;
  const brake = new T.Mesh(pad, red);
  brake.position.set(side * 0.115, 0, 0.172);
  pivot.add(rotor, brake);
  pivot.position.set(x, radius, z);
  const backing = new T.Mesh(liner, black);
  backing.position.set(0.55 * side, radius, z);
  root.add(pivot, backing);
  return { pivot, rotor, spin: 0, oldSpin: 0, steer: 0, oldSteer: 0 };
}
