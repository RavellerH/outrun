import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  cars,
  curbs,
  reverseBay,
  parallelBay,
  type Obstacle,
} from "./parkingMath";
export function furnishLot(
  scene: T.Scene,
  wall: (x: number, z: number, w: number, d: number) => void,
) {
  const lot = new T.Group();
  scene.add(lot);
  const { fleet, trim, palette } = makeFleet(cars.length);
  cars.forEach(({ x, z, w, d }, i) => {
    const m = new T.Matrix4()
      .makeRotationY(i % 3 === 0 && x !== 38 ? Math.PI : 0)
      .setPosition(x, 0, z);
    fleet.setMatrixAt(i, m);
    trim.setMatrixAt(i, m);
    fleet.setColorAt(i, new T.Color(palette[i % palette.length]));
    wall(x, z, w, d);
  });
  fleet.castShadow = fleet.receiveShadow = trim.castShadow = true;
  lot.add(fleet, trim);
  function slab(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    color: number,
    y: number,
  ) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshLambertMaterial({ color }),
    );
    mesh.position.set(x, y, z);
    lot.add(mesh);
    return mesh;
  }
  for (const { x, z, w, d } of curbs) {
    slab(x, z, w, d, 0.2, 0xe5c57e, 0.102);
    wall(x, z, w, d);
  }
  const b = parallelBay;
  for (const s of [-1, 1]) {
    slab(b.x + (s * b.w) / 2, b.z, 0.105, b.d, 0.01, 0xfffbea, 0.025);
    slab(b.x, b.z + (s * b.d) / 2, b.w, 0.1, 0.01, 0xfffbea, 0.025);
  }
  const highlight = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      color: 0x23ffbe,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    }),
  );
  highlight.rotation.x = -Math.PI / 2;
  lot.add(highlight);
  function mark(bay?: Obstacle) {
    highlight.visible = !!bay;
    if (bay) {
      highlight.position.set(bay.x, 0.045, bay.z);
      highlight.scale.set(bay.w - 0.1, bay.d - 0.1, 1);
    }
  }
  return { mark, lot };
}

export function makeFleet(count: number) {
  const parts: T.BufferGeometry[] = [],
    paint: T.BufferGeometry[] = [];
  function add(geometry: T.BufferGeometry, color: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const c = new T.Color(color),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.deleteAttribute("uv");
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    parts.push(g);
  }
  function block(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), color);
  }
  // Loft the body separately so that the paint varies without tinting glass or lamps.
  function loft(rows: number[][], color?: number) {
    const vertices: number[] = [];
    function pt(row: number[], i: number) {
      const [z, b, t, w, h] = row;
      vertices.push(
        (i === 0 || i === 3 ? -1 : 1) * (i < 2 ? w : h),
        i < 2 ? b : t,
        z,
      );
    }
    for (let k = 1; k < rows.length; k++)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const a = rows[k - 1],
          b = rows[k];
        pt(a, i);
        pt(a, j);
        pt(b, j);
        pt(a, i);
        pt(b, j);
        pt(b, i);
      }
    for (const row of [rows[0], rows.at(-1)!])
      for (const i of [0, 1, 2, 0, 2, 3]) pt(row, i);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    if (color) add(g, color);
    else paint.push(g);
  }
  loft([
    [-2.25, 0.25, 0.68, 0.84, 0.88],
    [-1.83, 0.19, 0.84, 0.94, 0.91],
    [-0.89, 0.18, 0.9, 0.95, 0.91],
    [1.4, 0.2, 0.94, 0.96, 0.91],
    [2.23, 0.25, 0.86, 0.88, 0.9],
  ]);
  loft(
    [
      [-1.2, 0.79, 0.86, 0.86, 0.85],
      [-0.45, 0.81, 1.42, 0.89, 0.72],
      [0.86, 0.83, 1.44, 0.88, 0.73],
      [1.63, 0.87, 0.91, 0.85, 0.85],
    ],
    0x20313f,
  );
  loft([
    [-0.47, 1.4, 1.43, 0.73, 0.72],
    [0.08, 1.43, 1.5, 0.74, 0.71],
    [0.88, 1.42, 1.46, 0.74, 0.72],
  ]);
  block(0x14171c, 0, 0.28, 0, 1.79, 0.2, 4.5);
  block(0x131821, 0, 0.54, -2.262, 0.85, 0.21, 0.04);
  block(0xe4e4db, 0, 0.52, 2.247, 0.47, 0.145, 0.03);
  block(0x272933, 0, 0.036, 0, 1.97, 0.008, 4.58);
  for (const s of [-1, 1]) {
    block(0xdd3024, s * 0.64, 0.713, 2.247, 0.45, 0.15, 0.054);
    block(0xf4ecd4, s * 0.65, 0.6, -2.258, 0.4, 0.135, 0.045);
    block(0x10161b, s * 0.94, 0.99, -0.68, 0.22, 0.105, 0.17);
    for (const z of [-1.44, 1.44]) {
      add(
        new T.CylinderGeometry(0.344, 0.344, 0.23, 16)
          .rotateZ(Math.PI / 2)
          .translate(s * 0.858, 0.36, z),
        0x111418,
      );
      add(
        new T.CylinderGeometry(0.221, 0.221, 0.024, 12)
          .rotateZ(Math.PI / 2)
          .translate(s * 0.974, 0.36, z),
        0x929ba4,
      );
      add(
        new T.CylinderGeometry(0.14, 0.14, 0.026, 10)
          .rotateZ(Math.PI / 2)
          .translate(s * 0.983, 0.36, z),
        0x39424e,
      );
    }
  }
  const fleet = new T.InstancedMesh(
    mergeGeometries(paint),
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.39,
      metalness: 0.19,
    }),
    count,
  );
  const trim = new T.InstancedMesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    count,
  );
  const palette = [
    0xe8e6da, 0x20578b, 0x6a747c, 0xd2a052, 0x2c3945, 0x3b726a, 0xb85e3c,
  ];
  return { fleet, trim, palette };
}
