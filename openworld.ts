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
  const ground = highlands(scene, mobile);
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
      stripe(10, "#987951");
      stripe(8, "#bc9364");
      stripe(4, "#a37c52");
      stripe(2.4, "#ba9466");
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
  tint(new T.ConeGeometry(2.0, 3.4, 7).translate(0, 2.9, 0), 0x1f4a33);
  tint(new T.ConeGeometry(1.5, 3.0, 7).translate(0, 4.7, 0), 0x24583c);
  tint(new T.ConeGeometry(0.95, 2.5, 7).translate(0, 6.5, 0), 0x2c6a48);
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
  const target = mobile ? 290 : 610;
  for (let i = 0; i < 1600 && spots.length < target; i++)
    addPine(-630 + rand() * 1260, -1430 + rand() * 1070);
  const pines = new T.InstancedMesh(
    pineGeo,
    new T.MeshLambertMaterial({ vertexColors: true }),
    spots.length,
  );
  const dummy = new T.Object3D();
  spots.forEach((p, i) => {
    dummy.position.set(p.x, elevation(p.x, p.z), p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    pines.setMatrixAt(i, dummy.matrix);
  });
  pines.castShadow = pines.receiveShadow = true;
  scene.add(pines);
  // Distant ridges and islands.
  const peaks: [number, number, number, number, number][] = [
    [-170, -1290, 240, 210, 0x7b8aa0],
    [110, -1360, 280, 260, 0x74839a],
    [320, -1230, 190, 170, 0x8291a6],
    [-360, -1190, 180, 150, 0x7f8ea4],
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
  return { onRoad, onSurface, spawns, drawMap };
}
