import { elevation, highlands } from "./terrain";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type BoxFn = (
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
) => unknown;
type WallFn = (x: number, z: number, w: number, d: number) => void;
type Pave = {
  cx: number;
  cz: number;
  hw: number;
  hl: number;
  c: number;
  s: number;
  kind: "road" | "lot" | "runway" | "pier" | "sand" | "trail";
};
const ROAD = 0x393c49;
const LINE = 0xfffbee;
const YELLOW = 0xffcd61;

export function openworld(
  scene: T.Scene,
  box: BoxFn,
  wall: WallFn,
  palm: (x: number, z: number) => void,
  mobile: boolean,
  meadow?: T.Texture,
) {
  const paves: Pave[] = [];
  let seed = 1337;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const bins = new Map<number, Pave[]>();
  function register(
    kind: Pave["kind"],
    cx: number,
    cz: number,
    width: number,
    length: number,
    ry = 0,
  ) {
    paves.push({
      cx,
      cz,
      hw: width / 2,
      hl: length / 2,
      c: Math.cos(ry),
      s: Math.sin(ry),
      kind,
    });
    const p = paves[paves.length - 1];
    const rx = Math.abs(p.c) * p.hw + Math.abs(p.s) * p.hl + 4,
      rz = Math.abs(p.s) * p.hw + Math.abs(p.c) * p.hl + 4;
    for (
      let i = Math.floor((cx - rx) / 40);
      i <= Math.floor((cx + rx) / 40);
      i++
    )
      for (
        let j = Math.floor((cz - rz) / 40);
        j <= Math.floor((cz + rz) / 40);
        j++
      ) {
        const key = i * 256 + j;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key)!.push(p);
      }
  }
  function local(p: Pave, x: number, z: number) {
    const dx = x - p.cx,
      dz = z - p.cz;
    return { x: dx * p.c - dz * p.s, z: dx * p.s + dz * p.c };
  }
  function near(x: number, z: number, pad = 0) {
    let loose: Pave | undefined;
    for (const p of bins.get(Math.floor(x / 40) * 256 + Math.floor(z / 40)) ??
      []) {
      const l = local(p, x, z);
      if (Math.abs(l.x) <= p.hw + pad && Math.abs(l.z) <= p.hl + pad) {
        if (p.kind !== "trail" && p.kind !== "sand") return p;
        loose = p;
      }
    }
    return loose;
  }

  function road(
    cx: number,
    cz: number,
    width: number,
    length: number,
    ry = 0,
    marks: "none" | "center" | "dash" = "center",
  ) {
    box(ROAD, cx, 0.005, cz, width, 0.01, length, ry);
    register("road", cx, cz, width, length, ry);
    const c = Math.cos(ry),
      s = Math.sin(ry);
    const at = (lx: number, lz: number): [number, number] => [
      cx + lx * c + lz * s,
      cz - lx * s + lz * c,
    ];
    const edge = width / 2 - 0.6;
    for (const side of [-1, 1]) {
      const [x, z] = at(side * edge, 0);
      box(LINE, x, 0.022, z, 0.15, 0.012, Math.max(1, length - 1), ry);
    }
    if (marks === "center") {
      box(YELLOW, cx, 0.023, cz, 0.18, 0.012, Math.max(1, length - 1), ry);
      if (width >= 18)
        for (const lane of [-width / 4, width / 4])
          for (let lz = -length / 2 + 4; lz < length / 2 - 2; lz += 9) {
            const [x, z] = at(lane, lz);
            box(LINE, x, 0.022, z, 0.13, 0.012, 3, ry);
          }
    } else if (marks === "dash") {
      for (let lz = -length / 2 + 3; lz < length / 2 - 2; lz += 8) {
        const [x, z] = at(0, lz);
        box(LINE, x, 0.022, z, 0.14, 0.012, 3.2, ry);
      }
    }
  }
  function lot(
    cx: number,
    cz: number,
    width: number,
    length: number,
    ry = 0,
    kind: Pave["kind"] = "lot",
  ) {
    box(ROAD, cx, 0.005, cz, width, 0.01, length, ry);
    register(kind, cx, cz, width, length, ry);
  }

  // ---------------- North: Pine Ridge Pass ----------------
  road(0, -372, 18, 136, 0, "center");
  const curve = new T.CatmullRomCurve3(
    [
      [0, -440],
      [-52, -520],
      [-28, -610],
      [46, -690],
      [22, -790],
      [-8, -880],
      [0, -981],
    ].map(([x, z]) => new T.Vector3(x, 0, z)),
  );
  const ground = highlands(scene, mobile, meadow);
  const routes: { points: T.Vector3[]; dirt: boolean }[] = [];
  function route(path: T.CatmullRomCurve3, dirt = false) {
    const n = Math.ceil(path.getLength() / 6);
    const points = path.getSpacedPoints(n);
    routes.push({ points, dirt });
    for (let i = 1; i <= n; i++) {
      const a = points[i - 1],
        b = points[i];
      register(
        dirt ? "trail" : "road",
        (a.x + b.x) / 2,
        (a.z + b.z) / 2,
        dirt ? 9 : 15,
        a.distanceTo(b) + 1,
        Math.atan2(b.x - a.x, b.z - a.z),
      );
    }
    ground.lineJoin = "round";
    ground.lineCap = "round";
    ground.beginPath();
    points.forEach((p, i) =>
      i ? ground.lineTo(p.x, p.z) : ground.moveTo(p.x, p.z),
    );
    function stripe(w: number, c: string, dash: number[] = []) {
      ground.setLineDash(dash);
      ground.lineWidth = w;
      ground.strokeStyle = c;
      ground.stroke();
    }
    if (dirt) {
      stripe(10, "#927149");
      stripe(9, "#ad7856");
      stripe(7.7, "#be8a62");
      for (const width of [7, 5.6, 3.1, 1.9]) {
        stripe(width, "#905c41");
        stripe(width - 0.46, "#b78059");
      }
      stripe(1.3, "#b88c62", [7, 3, 2, 6]);
    } else {
      stripe(17, "#988f79");
      stripe(15, "#424650");
      stripe(13.8, "#e6e4cf");
      stripe(13.2, "#424650");
      stripe(0.32, "#ffd66a", [4, 6]);
    }
    ground.setLineDash([]);
  }
  function path(points: number[][]) {
    return new T.CatmullRomCurve3(
      points.map(([x, z]) => new T.Vector3(x, 0, z)),
    );
  }
  route(
    path([
      [-52, -520],
      [-197, -610],
      [-124, -758],
      [-282, -914],
      [-135, -965],
      [0, -965],
    ]),
    true,
  );
  route(
    path([
      [46, -690],
      [228, -810],
      [165, -957],
      [244, -1158],
      [93, -1310],
    ]),
    true,
  );
  route(
    path([
      [-28, -610],
      [-225, -541],
      [-458, -622],
      [-546, -791],
      [-378, -870],
      [-504, -981],
      [-463, -1140],
      [-274, -1288],
      [93, -1310],
      [391, -1262],
      [530, -1066],
      [381, -954],
      [493, -811],
      [310, -667],
      [46, -690],
    ]),
  );
  route(curve);
  lot(0, -997, 44, 32);
  // Summit lodge.
  box(0x5b4636, 30, 3.2, -1000, 16, 6.4, 12);
  box(0x4a382c, 30, 6.55, -1000, 16.8, 0.35, 12.8);
  box(0x3b2c26, 25.7, 7.35, -1000, 9.8, 0.34, 13.4, 0, 0.62);
  box(0x3b2c26, 34.3, 7.35, -1000, 9.8, 0.34, 13.4, 0, -0.62);
  box(0x2a211c, 38.05, 1.5, -1000, 0.2, 3, 2.2);
  box(0x3b2c26, 30, 8.6, -1003, 0.9, 2.6, 0.9);
  for (const x of [24.4, 28.4, 31.6, 35.6]) {
    box(0xffd58a, x, 3.4, -993.95, 2.4, 1.5, 0.12);
    box(0xffd58a, x, 3.4 + 2.2 * 0, -1006.05, 2.4, 1.5, 0.12);
  }
  wall(30, -1000, 16, 12);
  // Summit rail facing the valley.
  for (let x = -21; x <= 21; x += 3) {
    box(0x525969, x, 0.5, -1012.6, 0.14, 1, 0.14);
  }
  box(0xb5ac9f, 0, 0.98, -1012.6, 43, 0.12, 0.14);

  const sign = (text: string, x: number, z: number, ry: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#14563d";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#f4f1e6";
    g.lineWidth = 8;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = "#fffdf4";
    g.font = "bold 62px Arial";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 256, 68);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const board = new T.Mesh(
      new T.PlaneGeometry(6.4, 1.6),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
    );
    board.position.set(x, 4.4, z);
    board.rotation.y = ry;
    scene.add(board);
    for (const o of [-2.6, 2.6])
      box(
        0x8a9099,
        x + Math.cos(ry) * o,
        1.9,
        z - Math.sin(ry) * o,
        0.16,
        3.8,
        0.16,
      );
  };
  sign("PINE RIDGE PASS", 13.5, -352, 0);
  sign("HARBOR BEACH", 13, 366, Math.PI);
  sign("AIRFIELD", 126, 60.5, -Math.PI / 2);

  // ---------------- South: Harbor Beach ----------------
  road(0, 605, 20, 602, 0, "center");
  road(-196, 830, 16, 372, Math.PI / 2, "center");
  road(196, 830, 16, 372, Math.PI / 2, "center");
  box(0xe6d3a3, 0, 0.0008, 884, 840, 0.0016, 104);
  register("sand", 0, 884, 840, 104);
  lot(0, 922, 40, 32);
  // Wooden pier and viewing deck.
  box(0x8c6b4b, 0, 0.035, 991, 9, 0.07, 106);
  register("pier", 0, 991, 9, 106);
  box(0x8c6b4b, 0, 0.035, 1057, 26, 0.07, 26);
  register("pier", 0, 1057, 26, 26);
  for (let z = 946; z < 1044; z += 7) {
    box(0x71563d, 0, 0.071, z, 8.7, 0.012, 0.22);
    for (const side of [-1, 1]) {
      box(0x6a5038, side * 4.3, 0.6, z, 0.18, 0.18, 0.18);
      box(0xd9cdb8, side * 4.3, 1.08, z, 0.12, 0.12, 0.12);
    }
  }
  for (const side of [-1, 1]) {
    box(0xd9cdb8, side * 4.3, 1.08, 991, 0.1, 0.1, 104);
    wall(side * 4.7, 991, 0.5, 106);
  }
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1]) {
      const z = 1048 + i * 5,
        x = side * 12.6;
      box(0x6a5038, x, 0.6, z, 0.18, 0.18, 0.18);
      box(0xd9cdb8, x, 1.08, z, 0.12, 0.12, 0.12);
    }
  for (const side of [-1, 1]) {
    box(0xd9cdb8, side * 12.6, 1.08, 1057, 0.1, 0.1, 26);
    box(0x9aa2ab, 0, 2.1, 1057, 22, 0.3, 0.3);
    box(0x9aa2ab, side * 12.6, 1.4, 1057, 0.22, 2.8, 0.22);
    wall(side * 13.2, 1057, 0.5, 26);
  }
  for (let i = 0; i < 4; i++)
    box(0x525969, 0, 0.7, 1044 + i * 0.5, 26, 0.9, 0.22);
  // Beachfront shops.
  for (const side of [-1, 1]) {
    const shops: [number, number, number, number][] = [
      [598, 0xf2d6b3, 26, 9],
      [662, 0x9fc5c9, 24, 12],
      [726, 0xf0b9a0, 28, 8],
    ];
    for (const [z, c, w, h] of shops) {
      box(c, side * 30, h / 2, z, 22, h, w);
      box(0x6c5b4d, side * 30, h + 0.3, z, 22.7, 0.6, w + 0.7);
      box(0xd9573f, side * 18.6, 3.4, z, 1.6, 0.22, w - 2);
      box(0x29445c, side * 18.92, 2.1, z - w * 0.28, 0.1, 2.2, 4);
      box(0x29445c, side * 18.92, 2.1, z + w * 0.28, 0.1, 2.2, 4);
      box(0x243a4d, side * 18.9, 1.2, z, 0.12, 2.4, 1.8);
      for (let k = 0; k < 3; k++)
        box(
          0x29445c,
          side * 18.92,
          5.5,
          z - w * 0.3 + k * (w * 0.3),
          0.1,
          1.5,
          3,
        );
      wall(side * 30, z, 22, w);
    }
  }
  // Lifeguard tower and beach umbrellas.
  box(0xf2e3c8, 70, 2.5, 898, 3.4, 2.4, 3.4);
  box(0x29445c, 68.3, 2.8, 898, 0.1, 1.1, 2.6);
  box(0x29445c, 71.7, 2.8, 898, 0.1, 1.1, 2.6);
  box(0xd9573f, 70, 4.15, 898, 4.8, 0.26, 4.8);
  box(0x8c6b4b, 72.6, 0.7, 898, 1.5, 0.16, 2.2, 0, 0.7);
  wall(70, 898, 3.4, 3.4);
  for (const [x, z, c] of [
    [-46, 876, 0xd9573f],
    [-24, 892, 0x3f8fb0],
    [34, 884, 0xf2c14e],
    [58, 872, 0x6aa56b],
    [96, 908, 0xd97f8a],
    [-70, 902, 0x4f9d8a],
  ] as const) {
    box(0xd9cdb8, x, 1.2, z, 0.1, 2.4, 0.1);
    box(c, x, 2.42, z, 2.8, 0.16, 2.8, 0.5);
  }
  // Boulevards and beachfront palms.
  for (let z = 350; z <= 790; z += 36) {
    palm(-13.6, z);
    palm(13.6, z + 12);
  }
  for (let x = -356; x <= 356; x += 38) {
    if (Math.abs(x) < 16) continue;
    palm(x, 846 + rand() * 4);
  }

  // ---------------- East: Airfield ----------------
  road(392, 75, 18, 576, Math.PI / 2, "center");
  lot(690, 33, 380, 50, 0, "runway");
  lot(560, 95, 190, 22);
  lot(560, 62, 110, 8);
  // Runway paint.
  for (const side of [-1, 1])
    box(LINE, 690, 0.022, 33 + side * 24.3, 379, 0.012, 0.35);
  for (let x = 530; x <= 850; x += 24) box(LINE, x, 0.022, 33, 12, 0.012, 0.9);
  for (const x of [507, 873])
    for (let k = -4; k <= 4; k++)
      box(LINE, x, 0.022, 33 + k * 5, 18, 0.012, 2.2);
  const numbers = (text: string, x: number, rot: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const g = canvas.getContext("2d")!;
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = "#f7f4ea";
    g.font = "bold 190px Arial";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 138);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(16, 16),
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      }),
    );
    m.rotation.set(-Math.PI / 2, 0, rot);
    m.position.set(x, 0.024, 33);
    scene.add(m);
  };
  numbers("09", 536, -Math.PI / 2);
  numbers("27", 844, Math.PI / 2);
  // Warehouses flanking the entry road.
  const sheds: [number, number, number, number, number][] = [
    [150, 44, 0x9aa3ad, 40, 11],
    [232, 44, 0xb7b0a4, 34, 14],
    [320, 44, 0x8d99a3, 44, 9],
    [396, 44, 0xa9a299, 30, 12],
    [170, 108, 0xb0a79a, 40, 10],
    [262, 108, 0x97a0a8, 36, 13],
    [352, 108, 0xa79c90, 42, 9],
  ];
  for (const [x, z, c, w, h] of sheds) {
    const face = z < 75 ? 1 : -1;
    box(c, x, h / 2, z, w, h, 20);
    box(0x5e646d, x, h + 0.3, z, w + 0.8, 0.6, 20.8);
    box(0x29445c, x, h - 1.5, z + face * 10.08, w - 6, 1.2, 0.1);
    for (let k = -1; k <= 1; k++) {
      box(0x30363f, x + k * (w / 3.4), 2.6, z + face * 10.05, 5, 4.4, 0.14);
      box(0xd7d2c6, x + k * (w / 3.4), 4.95, z + face * 10.12, 5.4, 0.16, 0.2);
    }
    wall(x, z, w, 20);
  }
  // Hangar, tower and containers.
  box(0xa9b2bc, 600, 6, 130, 70, 12, 40);
  box(0x818b96, 600, 12.4, 130, 71, 0.8, 41);
  box(0x39414c, 600, 5, 109.9, 42, 9.6, 0.2);
  for (let k = 0; k < 6; k++)
    box(0x2c333d, 600, 1 + k * 1.5, 109.78, 40, 0.12, 0.1);
  box(0x29445c, 575, 9.4, 109.96, 16, 1.4, 0.1);
  box(0x29445c, 625, 9.4, 109.96, 16, 1.4, 0.1);
  wall(600, 130, 70, 40);
  box(0xc9c4bb, 505, 11, 122, 6, 22, 6);
  wall(505, 122, 6, 6);
  box(0x2b4a63, 505, 23.4, 122, 9.4, 3.4, 9.4);
  box(0xd9d4cb, 505, 25.4, 122, 10.2, 0.5, 10.2);
  box(0x9aa2ab, 505, 28.4, 122, 0.24, 5.6, 0.24);
  box(0xd9573f, 505, 31.3, 122, 0.5, 0.3, 0.5);
  const boxes: [number, number, number][] = [
    [686, 116, 0xb5543f],
    [686, 119.2, 0x3f6f8f],
    [699, 116.6, 0xd9a13c],
    [699, 119.8, 0x5d8a5b],
    [712, 117, 0x8f979f],
    [686, 117.2, 0x6d7f92],
  ];
  boxes.forEach(([x, z, c], i) => {
    box(c, x, 1.35 + (i === 5 ? 2.7 : 0), z, 12, 2.6, 2.5, i % 2 ? 0.06 : 0);
  });
  wall(699, 118, 40, 6);

  // Eastern bypass through the gap between the two rows of hangars.
  // Leave the intersection centers unstriped.
  road(102, -390, 14, 186, Math.PI / 2);
  lot(202, -390, 14, 14);
  road(202, -157, 14, 452);
  road(202, 453, 14, 738);
  for (let z = -355; z < 805; z += 32) {
    if (Math.abs(z - 75) < 65) continue;
    for (const side of [-1, 1]) {
      box(0xe0ded2, 202 + side * 7.8, 0.38, z, 0.16, 0.76, 0.16);
      box(0xf9ac43, 202 + side * 7.8, 0.64, z, 0.18, 0.13, 0.18);
    }
  }

  // ---------------- Scenery ----------------
  const pineParts: T.BufferGeometry[] = [];
  const tint = (g: T.BufferGeometry, color: number) => {
    const geo = g.index ? g.toNonIndexed() : g;
    const c = new T.Color(color),
      n = geo.getAttribute("position").count,
      arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    geo.setAttribute("color", new T.BufferAttribute(arr, 3));
    pineParts.push(geo);
  };
  tint(
    new T.CylinderGeometry(0.16, 0.3, 2.4, 6).translate(0, 1.2, 0),
    0x5c4636,
  );
  // Crossed, alpha-tested boughs provide fine silhouettes at low triangle cost.
  const foliage = document.createElement("canvas");
  foliage.width = 384;
  foliage.height = 640;
  const needles = foliage.getContext("2d")!;
  let state = 275;
  const sample = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 105; i++) {
    const t = i / 105,
      y = 563 - 547 * t;
    const direction = i % 2 ? 1 : -1;
    const length = (1 - t * 0.93) * 165 * (0.48 + 0.62 * sample());
    const slope = 0.08 + 0.44 * sample() - 0.24 * t;
    needles.strokeStyle = "#473a27";
    needles.lineWidth = 2;
    needles.beginPath();
    needles.moveTo(192, y);
    needles.lineTo(192 + direction * length, y + length * slope);
    needles.stroke();
    for (let j = 0; j < 42; j++) {
      const u = sample(),
        x = 192 + direction * length * u,
        v = y + length * slope * u;
      const size = (1.1 - t * 0.58) * (1 - 0.55 * u) * (12 + sample() * 41);
      needles.fillStyle = [
        "#233a26",
        "#324b27",
        "#40572a",
        "#526f36",
        "#698641",
      ][Math.min(4, Math.floor(sample() * 2.6 + t + u))];
      needles.beginPath();
      needles.moveTo(x - direction * 6, v + 3);
      needles.lineTo(x + direction * size * 0.55, v + size * (sample() - 0.25));
      needles.lineTo(x + direction * size, v - size * sample() * 0.84);
      needles.lineTo(x + direction * size * 0.43, v - size * 0.42);
      needles.lineTo(x, v - 3);
      needles.fill();
    }
  }
  const branches = new T.CanvasTexture(foliage);
  branches.colorSpace = T.SRGBColorSpace;
  const panels = mergeGeometries(
    [0, 1, 2].map((k) =>
      new T.PlaneGeometry(5.7, 8.4)
        .translate(0, 4.91, 0)
        .rotateY((k * Math.PI) / 3),
    ),
  )!;
  const pineGeo = mergeGeometries(pineParts)!;
  const spots: { x: number; z: number; s: number; r: number }[] = [];
  const addPine = (x: number, z: number) => {
    if (near(x, z, 3.5)) return;
    if (Math.abs(x - 30) < 15 && Math.abs(z + 1000) < 14) return;
    if (x < -634 || x > 634 || z < -1434 || z > -326) return;
    spots.push({ x, z, s: 0.8 + rand() * 0.7, r: rand() * Math.PI * 2 });
    wall(x, z, 0.8, 0.8);
  };
  for (let i = 0; i < 26; i++) {
    const t = 0.06 + (0.88 * i) / 25,
      p = curve.getPoint(t),
      tan = curve.getTangent(t),
      nx = tan.z,
      nz = -tan.x;
    for (const side of [-1, 1]) {
      if (rand() < 0.7) {
        const off = side * (12 + rand() * 9);
        addPine(p.x + nx * off, p.z + nz * off);
      }
    }
  }
  // Scatter groves on both sides of the mountain roads.
  for (const route of routes)
    for (let i = 2; i < route.points.length; i += mobile ? 5 : 3) {
      const p = route.points[i],
        q = route.points[i - 1],
        d = p.distanceTo(q);
      const offset = (rand() > 0.5 ? 1 : -1) * (12 + rand() * 14);
      addPine(
        p.x + (offset * (p.z - q.z)) / d,
        p.z - (offset * (p.x - q.x)) / d,
      );
    }
  const target = mobile ? 450 : 880;
  for (let i = 0; i < 1600 && spots.length < target; i++)
    addPine(-630 + rand() * 1260, -1430 + rand() * 1070);
  const sceneryItems: {
    kind: number;
    x: number;
    z: number;
    h: number;
    yaw: number;
    tint: number;
    y: number;
  }[] = [];
  function detail(
    kind: number,
    x: number,
    z: number,
    h: number,
    yaw: number,
    tint = 0xffffff,
    y = 0,
  ) {
    sceneryItems.push({ kind, x, z, h, yaw, tint, y });
  }
  // Soft contact shade is part of the static ground texture, never drawn per frame.
  function shade(x: number, z: number, w: number, d: number, alpha: number) {
    ground.save();
    ground.translate(x, z);
    ground.rotate(-0.345);
    for (let i = 0; i < 3; i++) {
      ground.fillStyle = "rgba(17,32,43," + alpha + ")";
      ground.beginPath();
      ground.ellipse(
        0,
        0,
        w * (1 - i * 0.22),
        d * (1 - i * 0.2),
        0,
        0,
        Math.PI * 2,
      );
      ground.fill();
    }
    ground.restore();
  }
  function treeShadow(x: number, z: number, s: number) {
    shade(x, z, 1.9 * s, 1.7 * s, 0.16);
    ground.save();
    ground.translate(x, z);
    ground.rotate(-0.345);
    ground.scale(s, s);
    for (let layer = 0; layer < 3; layer++) {
      ground.fillStyle = ["#24354722", "#16283d38", "#15263c46"][layer];
      ground.beginPath();
      ground.moveTo(0, 0);
      for (const side of [1, -1]) {
        for (let j = 0; j <= 12; j++) {
          const k = side === 1 ? j : 12 - j;
          const width =
            (2.8 - 0.16 * k) * (1 - layer * 0.13) * (k % 2 ? 0.71 : 1);
          ground.lineTo(side * width, 3 + k * 1.04);
        }
        if (side === 1) ground.lineTo(0, 17);
      }
      ground.closePath();
      ground.fill();
    }
    ground.restore();
  }
  const grassColors = [0xd4df94, 0xaccb75, 0xffecac, 0xafd386];
  function tuft(x: number, z: number, y = 0) {
    detail(
      0,
      x,
      z,
      0.15 + rand() * 0.25,
      rand() * 6.28,
      grassColors[Math.floor(rand() * 4)],
      y - 0.034,
    );
  }
  for (const { points, dirt } of routes) {
    for (let i = 1; i < points.length; i++) {
      const p = points[i],
        a = points[i - 1],
        d = p.distanceTo(a);
      const nx = (p.z - a.z) / d,
        nz = (a.x - p.x) / d;
      for (const sign of [-1, 1]) {
        const verge = dirt ? 5.1 : 8.7;
        const offset = sign * (verge + rand() * 1.7);
        const x = p.x + nx * offset,
          z = p.z + nz * offset;
        if (near(x, z, 0.3)) continue;
        for (let k = 0; k < (mobile ? 8 : 16); k++) {
          const along = (rand() - 0.5) * 5.8,
            across = rand() * 2.8 * sign;
          const gx = x + nz * along + nx * across,
            gz = z - nx * along + nz * across;
          if (!near(gx, gz, 0.1)) tuft(gx, gz);
        }
        if (rand() < 0.26) {
          detail(4, x, z, 0.48 + rand() * 0.92, rand() * 6.28, 0x9eb379, -0.1);
          shade(x, z, 0.94, 1.45, 0.14);
        }
        const outer = sign * (verge + 3 + rand() * 11),
          rx = p.x + nx * outer,
          rz = p.z + nz * outer;
        if (near(rx, rz, 3.7) || (Math.abs(rz + 997) < 23 && Math.abs(rx) < 48))
          continue;
        if (rand() < 0.17) {
          const h = 0.7 + rand() * 2.5;
          detail(1, rx, rz, h, rand() * 6.28, 0xe2dbc8, -h * 0.29);
          shade(rx + 0.27 * h, rz + 0.55 * h, h * 1.1, h * 1.55, 0.19);
          if (h > 1.5) wall(rx, rz, h * 0.87, h * 0.87);
        } else if (rand() < 0.22) {
          const h = 6 + rand() * 8;
          detail(3, rx, rz, h, rand() * 6.28, 0x52572a, -0.18);
          wall(rx, rz, 0.56, 0.56);
          treeShadow(rx, rz, h / 8.4);
        }
        if (!dirt && i % 36 === 18 && sign === 1 && !near(x, z, 1.05)) {
          detail(5, x, z, 2.45, Math.atan2(nz, -nx), 0xfff6e9, -0.06);
          shade(x + 0.6, z + 1.6, 0.35, 2.2, 0.16);
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let z = -192; z < 194; z += 3.1) {
      if (
        Math.abs(z - 150 * Math.round(z / 150)) < 14 ||
        (side > 0 && Math.abs(z - 75) < 14)
      )
        continue;
      detail(
        4,
        side * 84.3,
        z,
        0.64 + rand() * 0.41,
        rand() * 6.28,
        0x8dad64,
        -0.08,
      );
      for (let k = 0; k < 4; k++)
        tuft(side * (84 + rand() * 1.5), z + rand() * 2);
    }
    for (let z = 366; z < 804; z += 2.7) {
      const x = side * (11.4 + rand() * 1.3);
      if (rand() < 0.55)
        detail(4, x, z, 0.85 + rand() * 0.55, rand() * 6, 0xb1bc69, -0.14);
      for (let k = 0; k < 4; k++) tuft(x + rand(), z + rand() * 2);
    }
    for (let i = 0; i < 35; i++) {
      const x = side * (24 + i * 11.2);
      detail(
        1,
        x,
        934 + rand() * 6,
        0.8 + rand() * 2.6,
        rand() * 6,
        0xffeace,
        -0.46,
      );
    }
  }
  for (const x of [131, 305, 406, 599]) {
    for (let k = 0; k < 7; k++) detail(2, x + k * 1.72, 63, 0.9, 0, 0xf9f4e9);
    wall(x + 5.16, 63, 12, 0.62);
  }
  for (let z = -300; z < 810; z += 3.5) {
    if (Math.abs(z - 75) < 64) continue;
    for (const s of [-1, 1]) {
      const x = 202 + s * (8.2 + rand() * 1.7);
      for (let k = 0; k < 4; k++) tuft(x + rand(), z + rand() * 2);
      if (rand() < 0.08) detail(4, x, z, 1.1, rand() * 6, 0xacba75, -0.1);
    }
  }
  const pines = new T.InstancedMesh(
    pineGeo,
    new T.MeshLambertMaterial({ vertexColors: true }),
    spots.length,
  );
  const groves = sceneryItems.filter((p) => p.kind === 3);
  const leaves = new T.InstancedMesh(
    panels,
    new T.MeshLambertMaterial({
      map: branches,
      alphaTest: 0.38,
      side: T.DoubleSide,
    }),
    spots.length + groves.length,
  );
  const dummy = new T.Object3D();
  spots.forEach((p, i) => {
    treeShadow(p.x, p.z, p.s);
    dummy.position.set(p.x, elevation(p.x, p.z), p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    pines.setMatrixAt(i, dummy.matrix);
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(
      i,
      new T.Color([0xf4ffdc, 0xb3d1ba, 0xffedbd, 0xe3eac2][i % 4]),
    );
  });
  pines.castShadow = pines.receiveShadow = true;
  groves.forEach((p, i) => {
    dummy.position.set(p.x, elevation(p.x, p.z) - 0.24, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(p.h / 7.7, p.h / 8.15, p.h / 7.7);
    dummy.updateMatrix();
    leaves.setMatrixAt(i + spots.length, dummy.matrix);
    leaves.setColorAt(i + spots.length, new T.Color(0xc2d7bd));
  });
  pines.name = leaves.name = "forest";
  scene.add(pines, leaves);
  // Folded foothills at the outer edge of the northern valley.
  const ranges = new T.PlaneGeometry(4200, 1, mobile ? 210 : 340, 22);
  const rp = ranges.attributes.position,
    tones = [];
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i),
      t = rp.getY(i) + 0.5;
    const crest =
      187 +
      40 * Math.cos(x * 0.012) +
      15 * Math.cos(x * 0.037) +
      7 * Math.sin(x * 0.097);
    const folds =
      Math.sin(x * 0.041 + t * 4) + 0.55 * Math.sin(x * 0.081 - t * 3);
    const h = -10 + t * crest + folds * t * 6;
    rp.setXYZ(i, x, h, -1452 - 294 * t - 10 * folds * t);
    const c = new T.Color(0x425347)
      .lerp(new T.Color(0x67677a), t)
      .lerp(
        new T.Color(0xfff6ec),
        T.MathUtils.smoothstep(h + 14 * folds, 191, 222),
      );
    tones.push(c.r, c.g, c.b);
  }
  ranges.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  ranges.computeVertexNormals();
  scene.add(
    new T.Mesh(
      ranges,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    ),
  );
  // Distant ridges and islands.
  const peaks: [number, number, number, number, number][] = [
    [1280, -40, 170, 110, 0x5c6c85],
    [1350, 180, 150, 90, 0x62718a],
    [150, 1290, 220, 90, 0x567f78],
    [-240, 1340, 190, 70, 0x5c857c],
  ];
  for (const [x, z, r, h, c] of peaks) {
    const body = new T.Mesh(
      new T.ConeGeometry(r, h, mobile ? 7 : 10, 1),
      new T.MeshLambertMaterial({ color: c, flatShading: true }),
    );
    body.position.set(x, h / 2 - 6, z < -1100 ? z - 440 : z);
    scene.add(body);
    const cap = new T.Mesh(
      new T.ConeGeometry(r * 0.38, h * 0.34, mobile ? 7 : 10, 1),
      new T.MeshLambertMaterial({ color: 0xf1ece6, flatShading: true }),
    );
    cap.position.set(x, h * 0.83 - 6, z < -1100 ? z - 440 : z);
    scene.add(cap);
  }

  const spawns = [
    { x: -4.5, z: -346, a: 0 },
    { x: -4.5, z: 610, a: Math.PI },
    { x: 556, z: 33, a: -Math.PI / 2 },
    { x: -6, z: -988, a: Math.PI },
    { x: 93, z: -1310, a: Math.PI / 2 },
  ];

  function onRoad(x: number, z: number) {
    const p = near(x, z, 0);
    return !!p && p.kind !== "sand" && p.kind !== "trail";
  }
  function onSurface(x: number, z: number) {
    if (z < -320) return elevation(x, z);
    const p = near(x, z, 0);
    return p && p.kind === "pier" ? 0.071 : 0;
  }
  function drawMap(ctx: CanvasRenderingContext2D) {
    for (const p of paves) {
      if (p.kind === "sand" || (p.cz < -440 && p.hl < 7)) continue;
      ctx.save();
      ctx.translate(p.cx, p.cz);
      ctx.rotate(-Math.atan2(p.s, p.c));
      ctx.fillStyle = p.kind === "pier" ? "#c9a077" : "#afbace";
      ctx.fillRect(-p.hw, -p.hl, p.hw * 2, p.hl * 2);
      ctx.restore();
    }
    for (const r of routes) {
      ctx.beginPath();
      ctx.strokeStyle = r.dirt ? "#ffb961" : "#c5d3dc";
      ctx.lineWidth = r.dirt ? 10 : 15;
      r.points.forEach((p, i) =>
        i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z),
      );
      ctx.stroke();
    }
  }
  return { onRoad, onSurface, spawns, drawMap, routes, sceneryItems };
}
