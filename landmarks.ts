import * as T from "three";
type Box = (
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry?: number,
  rz?: number,
  rx?: number,
) => void;
export function landmarks(
  scene: T.Scene,
  box: Box,
  wall: (x: number, z: number, w: number, d: number) => void,
  mobile: boolean,
) {
  let seed = 151;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  // Repeated conifers along the north headland, all crowns in one batch.
  const pines = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 8),
    new T.MeshLambertMaterial(),
    800,
  );
  const pivot = new T.Object3D();
  let n = 0;
  for (let j = 0; j < (mobile ? 92 : 148); j++) {
    const a = rnd() * Math.PI,
      r = 16 + rnd() * 64,
      x = r * Math.cos(a),
      z = -200 - r * Math.sin(a);
    if (z > -209) continue;
    const h = 6 + 10 * rnd();
    box(0x634a38, x, h * 0.18, z, 0.43, h * 0.36, 0.43);
    wall(x, z, 0.48, 0.48);
    for (let i = 0; i < 3; i++) {
      const width = h * (0.225 - 0.038 * i);
      pivot.position.set(x, h * (0.38 + 0.193 * i), z);
      pivot.scale.set(width, h * 0.48, width);
      pivot.rotation.y = a * j;
      pivot.updateMatrix();
      pines.setMatrixAt(n, pivot.matrix);
      pines.setColorAt(
        n++,
        new T.Color([0x214939, 0x315e43, 0x447355][i]).multiplyScalar(
          0.72 + 0.42 * rnd(),
        ),
      );
    }
  }
  pines.count = n;
  pines.castShadow = pines.receiveShadow = true;
  scene.add(pines);
  // Waterfront promenade, jetties and moored sailing boats.
  const sails: number[] = [];
  for (let j = 0; j < 10; j++) {
    const z = 175 - j * 36;
    box(0x79593e, -139, 0.09, z, 38, 0.28, 2.3);
    for (let k = 0; k < 5; k++)
      box(0x4d4238, -124 - 8 * k, 0.02, z, 0.45, 2.25, 0.45);
    for (let k = 0; k < 3; k++) {
      const x = -130 - k * 10,
        zz = z - 8 - rnd() * 3,
        h = 10 + rnd() * 7;
      box(0x153450, x, -0.19, zz, 3, 0.85, 10);
      box(0xe9ece1, x, 0.32, zz, 3.14, 0.34, 10.2);
      box(0xd7d6c5, x, 0.84, zz, 2.5, 0.9, 4.6);
      box(0x233745, x, 1.17, zz, 2.56, 0.36, 3.9);
      box(0xf9e7d6, x, h / 2, zz, 0.11, h, 0.11);
      if (k !== 1)
        sails.push(
          x,
          1.7,
          zz + 0.18,
          x,
          h - 0.3,
          zz + 0.18,
          x + 0.88,
          1.75,
          zz + 4.7,
          x,
          1.7,
          zz - 0.18,
          x,
          h * 0.83,
          zz - 0.18,
          x + 0.54,
          1.7,
          zz - 4.3,
        );
    }
  }
  const cloth = new T.BufferGeometry();
  cloth.setAttribute("position", new T.Float32BufferAttribute(sails, 3));
  cloth.computeVertexNormals();
  scene.add(
    new T.Mesh(
      cloth,
      new T.MeshLambertMaterial({ color: 0xffecd2, side: T.DoubleSide }),
    ),
  );
  // South practice lot, linked to the loop via a short access road.
  box(0x43454b, 0, 0.005, 239, 90, 0.012, 58);
  box(0x43454b, 0, 0.005, 278, 12, 0.012, 29);
  for (const sign of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const x = sign * (8 + i * 3);
      for (const z of [219, 259]) {
        box(0xf1f0db, x, 0.025, z, 0.13, 0.013, 5.6);
        if (i < 11)
          box(
            0xf1f0db,
            x + sign * 1.5,
            0.025,
            z + Math.sign(z - 239) * 2.75,
            3,
            0.013,
            0.14,
          );
      }
    }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 24; j++) {
      const a = ((j + 0.5) * Math.PI) / 24,
        x = 106 * Math.cos(a),
        z = s * (200 + 106 * Math.sin(a));
      if (s > 0 && Math.abs(x) < 10) continue;
      box(0x374855, x, 1.25, z, 0.1, 2.5, 0.1);
      box(0xf6bd36, x, 2.25, z, 0.12, 1.05, 1.32, -a * s);
      for (const k of [-1, 1])
        box(
          0x242a30,
          x - 0.074 * Math.cos(a),
          2.25 + 0.184 * k,
          z - s * 0.074 * Math.sin(a),
          0.05,
          0.17,
          0.67,
          -a * s,
          0,
          -k * 0.65,
        );
    }
  }
  function board(
    x: number,
    z: number,
    heading: number,
    top: string,
    bottom: string,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#075054";
    ctx.fillRect(0, 0, 768, 256);
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#e4eee1";
    ctx.strokeRect(9, 9, 750, 238);
    ctx.fillStyle = "white";
    ctx.font = "bold 78px Arial";
    ctx.fillText(top, 38, 105);
    ctx.fillStyle = "#ffdd77";
    ctx.font = "bold 65px Arial";
    ctx.fillText(bottom, 38, 207);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(6.6, 2.2),
      new T.MeshBasicMaterial({ map }),
    );
    m.position.set(x, 6.6, z + 0.11 * Math.cos(heading));
    m.rotation.y = heading;
    scene.add(m);
    box(0x405064, x, 6.6, z, 6.7, 2.3, 0.17);
    const pole = x + Math.sign(x) * 6;
    box(0x52616a, pole, 3.3, z, 0.21, 6.6, 0.21);
    box(0x52616a, (pole + x) / 2, 6.5, z, 6, 0.19, 0.18);
    wall(pole, z, 0.27, 0.27);
  }
  board(-99.5, 48, 0, "↑   Pine Ridge", "City Center   →");
  board(99.5, -46, Math.PI, "↑   South Park", "Marina   →");
  board(99.5, 176, Math.PI, "↑   Practice Lot", "Follow the bend");
}
