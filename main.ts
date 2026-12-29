import { splitInstances, viewDistance } from "./cells";
import { weatherSystem } from "./weather";
import meadowUrl from "./scenery/meadow.webp?inline";
import { navigation } from "./navigation";
import { atlas } from "./atlas";
import { elevation } from "./terrain";
import { makeTraffic } from "./traffic";
import { parking } from "./parking";
import { backup, createMirrors } from "./mirrors";
import { signals } from "./signals";
import { preferences } from "./preferences";
import hudStyle from "./hud.css?inline";
const sheet = document.createElement("style");
sheet.textContent = hudStyle;
document.head.append(sheet);
import { Handling } from "./handling";
import { createEffects } from "./effects";
import { createAudio } from "./audio";
import { DriftScore } from "./drift";
import { openworld } from "./openworld";
import { EdgeSlide } from "./edge";
import { CameraRig } from "./cameraRig";
import { landmarks } from "./landmarks";
import { axle, radius } from "./axles";
import { createLook } from "./look";
import { createWheel, limit } from "./wheel";
import carUrl from "./car.glb?inline";
import roadUrl from "./asphalt.jpg?inline";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
const el = (id: string) => document.getElementById(id)!;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(65, 1, 0.1, 1400),
  renderer = new T.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);
renderer.info.autoReset = false;
// Compress sunlit highlights before display conversion, without an extra render target.
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
const mobile = matchMedia("(pointer:coarse)").matches || innerWidth < 850;
let quality = 1,
  frames = 0,
  sample = performance.now(),
  slow = 0;
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(
    quality *
      Math.min(
        devicePixelRatio,
        mobile ? 1.25 : 1.5,
        Math.sqrt(2200000 / (innerWidth * innerHeight)),
      ),
  );
  renderer.setSize(innerWidth, innerHeight);
}
onresize = resize;
resize();
await R.init();
const world = new R.World({ x: 0, y: 0, z: 0 });
function wall(x: number, z: number, w: number, d: number) {
  world.createCollider(
    R.ColliderDesc.cuboid(w / 2, 3, d / 2).setTranslation(x, 1, z),
  );
}
scene.fog = new T.FogExp2(0xd9e1e9, 0.0018);
scene.add(new T.HemisphereLight(0xc9e1ff, 0xb49c81, 1.56));
const light = new T.DirectionalLight(0xffe5bf, 3.06);
light.position.set(-80, 60, -90);
scene.add(light);
const sky = new T.Mesh(
  new T.SphereGeometry(1320, 48, 32),
  new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 v;
float hash(vec2 p){return fract(sin(dot(p,vec2(43.21,97.36)))*43758.545);}
float noise(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
void main(){
vec3 p=normalize(v);float h=max(0.,p.y);float d=distance(p,normalize(vec3(-.32,.16,-1.)));
vec3 c=mix(vec3(.99,.89,.76),vec3(.13,.43,.73),smoothstep(.02,.44,h));
vec2 q=p.xz/(.04+h)*1.45;
float n=noise(q)*.5+noise(q*2.3)*.26+noise(q*5.)*.14+noise(q*12.)*.07+noise(q*30.)*.03;
c=mix(c,mix(vec3(.58,.68,.77),vec3(1.,.98,.91),smoothstep(.48,.76,n)),smoothstep(.48,.63,n)*smoothstep(.04,.16,h));
c+=vec3(.8,.53,.28)*exp(-7.*d)+vec3(.85,.69,.39)*exp(-25.*d);c=mix(c,vec3(1.,1.,.94),1.-smoothstep(.035,.037,d));gl_FragColor=vec4(c,1.);
}`,
  }),
);
scene.add(sky);
const cube = new T.BoxGeometry(),
  mat = new T.MeshStandardMaterial(),
  tmp = new T.Object3D(),
  blocks = new T.InstancedMesh(cube, mat, 40000);
let count = 0,
  seed = 7;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function box(
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
  rz = 0,
  rx = 0,
) {
  tmp.position.set(x, y + elevation(x, z), z);
  tmp.scale.set(w, h, d);
  tmp.rotation.set(rx, ry, rz, "YXZ");
  tmp.updateMatrix();
  blocks.setMatrixAt(count, tmp.matrix);
  blocks.setColorAt(count++, new T.Color(c));
}
const road = 0x393c49;
box(0x308da6, 0, -1, 60, 3600, 1, 3600);
box(0x849769, 0, -0.5, 0, 240, 1, 640);
// Open-world districts: Pine Ridge (north), Harbor Beach (south), Airfield (east).

box(0x8a9a72, 0, -0.5, 630, 840, 1, 620);
box(0x83867c, 510, -0.5, 0, 780, 1, 640);
const asphalt = new T.TextureLoader().load(roadUrl);
asphalt.colorSpace = T.SRGBColorSpace;
asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping;
asphalt.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
mat.onBeforeCompile = (sh) => {
  sh.uniforms.paving = { value: asphalt };
  sh.vertexShader =
    "varying vec3 worldP;\n" +
    sh.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nworldP=(instanceMatrix*vec4(position,1.)).xyz;",
    );
  sh.fragmentShader =
    "uniform sampler2D paving; varying vec3 worldP;\n" +
    sh.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
 vec2 p=worldP.xz;
 if(worldP.y>.002 && worldP.y<.018){
 float dist=length(vec2(p.x,max(0.,abs(p.y)-200.)))-95.;
 if(abs(p.x)<86. && abs(p.y)<162.)dist=mod(p.y+75.,150.)-75.;
 float track=(p.y>209.&&p.y<269.&&abs(p.x)<45.)?1.:smoothstep(.12,.55,abs(abs(mod(dist,4.)-2.)-.86));
 vec3 grain=texture2D(paving,p*.18).rgb;
 diffuseColor.rgb=(vec3(.031,.038,.047)+grain*.56+texture2D(paving,p.yx*.048).rgb*.19)*(.66+.34*track);
 }else if(abs(worldP.y-.08)<.001&&abs(p.x)>104.&&abs(p.x)<116.){
 vec2 tile=fract(p*.55);
 diffuseColor.rgb*=.75+.36*texture2D(paving,p*.12).r+.12*smoothstep(.0,.024,min(tile.x,tile.y));
 }else if(abs(worldP.y)<.001){
 diffuseColor.rgb*=.55+texture2D(paving,p*.14).r;
 }else if(worldP.y>3. && diffuseColor.r<.045 && diffuseColor.b>.08){
 float u=fract((p.x+p.y)*.43);
 diffuseColor.rgb*=mix(.18,1.,smoothstep(.01,.04,u))*(.83+.17*sin(floor((p.x+p.y)*.43)*17.));
 }
 `,
    );
};
for (let i = 0; i < 500; i++)
  box(
    0xffcbb0,
    -122 - rand() * 200,
    -0.47,
    rand() * 800 - 400,
    rand() * 14,
    0.02,
    0.25,
  );
// Layered rocky coastline with snow gathered in the upper gullies.
for (let layer = 0; layer < 2; layer++) {
  const ridge = new T.CylinderGeometry(
    1,
    1,
    1,
    mobile ? 212 : 360,
    mobile ? 12 : 26,
    true,
  );
  const pos = ridge.attributes.position,
    tones = [];
  for (let k = 0; k < pos.count; k++) {
    const a = Math.atan2(pos.getX(k), -pos.getZ(k)),
      u = pos.getY(k) + 0.5;
    const g =
      Math.sin(31 * a + u) +
      0.44 * Math.sin(73 * a - u * 2) +
      0.28 * Math.cos(164 * a);
    const d = Math.abs(a + 0.31);
    // Valley passes where the roads leave the bay: the ridge steps back so the
    // open-world districts can run through it.
    const gap =
      Math.exp(-Math.pow(a / 0.46, 2)) +
      Math.exp(-Math.pow((a - 1.72) / 0.44, 2)) +
      Math.exp(-Math.pow((Math.abs(a) - Math.PI) / 0.42, 2));
    const r =
      (Math.abs(a) < 1.15 ? 1400 : 0) +
      (layer ? 500 : 425) +
      u * 108 +
      g * 6 +
      gap * (layer ? 980 : 880);
    const base = layer ? 49 : 25;
    const high = layer ? 139 * Math.exp(-Math.pow(d * 4.9, 1.45)) : 0;
    const y =
      -15 +
      u * (base + high + 16 * Math.sin(a * 6) + 9 * Math.sin(a * 16) + 6 * g) +
      Math.sin(u * 14 + a * 73) * 1.3;
    pos.setXYZ(k, Math.sin(a) * r, y, -Math.cos(a) * r);
    const snow = T.MathUtils.smoothstep(
      y + g * 13 + 8 * Math.sin(a * 170 + u * 5),
      112,
      143,
    );
    const col = new T.Color(layer ? 0x8894af : 0x687b88).multiplyScalar(
      0.9 + 0.08 * g + 0.035 * Math.sin(a * 210 + u * 6),
    );
    col
      .lerp(new T.Color(0xfff5ef), snow)
      .lerp(new T.Color(0xffd7bd), 0.42 * Math.exp(-Math.max(y, 0) / 32));
    tones.push(col.r, col.g, col.b);
  }
  ridge.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  scene.add(
    new T.Mesh(
      ridge,
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        fog: false,
      }),
    ),
  );
}
const edge = new EdgeSlide();
function border(x: number, z: number, w: number, d: number) {
  edge.addBorder(x, z, w, d);
  wall(x, z, w, d);
}
// City walls, opened where the three gate roads leave the bay.
border(-120, 0, 1, 640);
border(120, -127, 1, 386);
border(120, 202, 1, 236);
border(-64.5, 320, 111, 1);
border(64.5, 320, 111, 1);
border(-64.5, -320, 111, 1);
border(64.5, -320, 111, 1);
// Open-world district borders.
border(-640, -880, 1, 1120);
border(640, -880, 1, 1120);
border(0, -1440, 1280, 1);
border(-380, -320, 520, 1);
border(-420, 630, 1, 620);
border(420, 630, 1, 620);
border(-212.25, 940, 415.5, 1);
border(212.25, 940, 415.5, 1);
border(0, 1070, 26, 1);
border(-270, 320, 300, 1);
border(900, 0, 1, 640);
border(770, -320, 260, 1);
border(660, 320, 480, 1);
for (const s of [-1, 1]) {
  box(road, s * 95, 0.005, 0, 18, 0.01, 400);
  if (s > 0) {
    // East gate: break the sidewalk and curb for the airfield road.
    box(0xdbd1bf, 110, 0.04, -67, 12, 0.08, 266);
    box(0xdbd1bf, 110, 0.04, 142, 12, 0.08, 116);
    box(0xe8d6bb, 119, 0.42, -127, 1, 0.85, 386);
    box(0xe8d6bb, 119, 0.42, 202, 1, 0.85, 236);
  } else {
    box(0xdbd1bf, s * 110, 0.04, 0, 12, 0.08, 400);
    box(0xe8d6bb, s * 119, 0.42, 0, 1, 0.85, 640);
  }
  for (let z = -198; z < 200; z += 6) {
    if (Math.abs(z - Math.round(z / 150) * 150) < 11) continue;
    if (s > 0 && Math.abs(z - 75) < 10) continue;
    for (const k of [-1, 1]) {
      box(0xfcedcd, s * 95 + k * 4, 0.024, z, 0.118, 0.012, 2.95);
      box(0xf7bd56, s * 95 + k * 0.137, 0.022, z, 0.105, 0.012, 6.01);
    }
    for (const k of [-1, 1])
      box(0xffffff, s * 95 + k * 8, 0.025, z, 0.16, 0.02, 6.01);
  }
  for (let i = 0; i < 120; i++) {
    let a = ((i + 0.5) * Math.PI) / 120;
    for (const [r, w, c, y] of [
      [95, 18, road, 0.005],
      [87, 0.18, 0xffffff, 0.023],
      [103, 0.18, 0xffffff, 0.023],
      [95, 0.19, 0xffca54, 0.023],
      [91, 0.12, 0xfcedcd, 0.023],
      [99, 0.12, 0xfcedcd, 0.023],
    ]) {
      if ((r === 91 || r === 99) && i % 2) continue;
      if (s > 0 && Math.abs(r * Math.cos(a)) < 6 && r === 87) continue;
      box(
        c,
        r * Math.cos(a),
        y,
        s * (200 + r * Math.sin(a)),
        w,
        0.012,
        r * 0.027,
        -a * s,
      );
    }
  }
}
for (const z of [-150, 0, 150]) {
  box(road, 0, 0.012, z, 190, 0.008, 16);
  for (const side of [-1, 1]) {
    for (const a of [-95, 95])
      box(0xfffbee, a - side * 4, 0.028, z + side * 13.4, 7.82, 0.012, 0.35);
    for (let x = -82; x <= 82; x += 6)
      box(0xfffbee, x, 0.026, z + side * 4, 2.95, 0.012, 0.12);
  }
  for (let x = -82; x <= 82; x += 6) box(0xffcd61, x, 0.025, z, 3, 0.01, 0.17);
  for (const x of [-95, 95])
    for (const s of [-1, 1])
      for (let j = -7; j <= 7; j += 2)
        box(0xeeeeee, x + j, 0.025, z + s * 11, 1, 0.01, 3);
}
// Share one curved, split-leaf canopy across every roadside palm.
const leaves: number[] = [],
  colors: number[] = [];
const subdivisions = mobile ? 7 : 14;
for (let i = 0; i < (mobile ? 12 : 17); i++) {
  const a = i * 2.4,
    len = 2.8 + Math.sin(i) * 0.65,
    tilt = (i % 5) * 0.5;
  function leaf(u: number, w: number) {
    const r = u * len + Math.abs(w) * 0.5;
    leaves.push(
      r * Math.cos(a) + w * Math.sin(a),
      u * (3.6 - tilt) - 3.2 * u * u - Math.abs(w) * 0.6,
      r * Math.sin(a) - w * Math.cos(a),
    );
    colors.push(0.025 + 0.05 * u, 0.12 + 0.17 * u, 0.036 + 0.03 * u);
  }
  for (let j = 0; j < subdivisions; j++) {
    const t = j / subdivisions,
      b = t + 1 / subdivisions,
      w = Math.sin(Math.PI * (t + 0.04)) * 0.57;
    for (const sign of [-1, 1]) {
      leaf(t, 0);
      leaf(b, 0);
      leaf(b, sign * w);
      leaf(t, 0);
      leaf(b, sign * w);
      leaf(t + 0.015, sign * w * 0.93);
    }
  }
}
const geoLeaves = new T.BufferGeometry();
geoLeaves.setAttribute("position", new T.Float32BufferAttribute(leaves, 3));
geoLeaves.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
geoLeaves.computeVertexNormals();
const crowns = new T.InstancedMesh(
  geoLeaves,
  new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  512,
);
const trunks = new T.InstancedMesh(
  new T.CylinderGeometry(0.13, 0.3, 1, 9),
  new T.MeshStandardMaterial({ color: 0x805f47 }),
  512,
);
let trees = 0;
function palm(x: number, z: number) {
  const h = 7 + rand() * 6;
  wall(x, z, 0.6, 0.6);
  tmp.position.set(x, h / 2, z);
  tmp.rotation.set(0, 0, 0);
  tmp.scale.set(1, h, 1);
  tmp.updateMatrix();
  trunks.setMatrixAt(trees, tmp.matrix);
  tmp.position.set(x, h, z);
  tmp.rotation.y = rand() * 6;
  tmp.scale.setScalar(0.9 + rand() * 0.42);
  tmp.updateMatrix();
  crowns.setMatrixAt(trees++, tmp.matrix);
}
for (let z = -300; z < 310; z += 22) {
  palm(-112, z);
  if (Math.abs(z + 5 - 75) >= 12) palm(112, z + 5);
}
for (let z = -190; z <= 190; z += 20) {
  if (Math.abs(z - Math.round(z / 150) * 150) < 19) continue;
  for (let x = -70; x <= 70; x += 28) {
    const h = 6 + rand() ** 2 * 59,
      w = 19 + rand() * 5;
    if (Math.abs(x) === 70) {
      wall(x, z, 21, 17.8);
      continue;
    }
    wall(x, z, w, 17);
    box(
      [0x52637a, 0xf2c4aa, 0x987c82, 0x667789][Math.floor(rand() * 4)],
      x,
      h / 2,
      z,
      w,
      h,
      17,
    );
    box(0xc0b6ae, x, h + 0.25, z, w + 0.6, 0.5, 17.6);
    box(0x566073, x, h + 1, z, 7, 2, 6);
    for (let y = 2; y < h - 1; y += 3.6)
      for (let s of [-1, 1]) {
        box(0x29445c, x, y, z + s * 8.51, w - 0.8, 2.1, 0.08);
        box(0x29445c, x + (s * w) / 2, y, z, 0.08, 2.1, 16);
        for (let k = -6; k <= 6; k += 3)
          if (rand() < 0.32)
            box(0xffd096, x + s * (w / 2 + 0.06), y, z + k, 0.12, 1.8, 2);
      }
  }
  palm(-84, z);
  palm(84, z);
}
import("./district")
  .then((m) => m.district(scene, light, wall, mobile))
  .catch((err) => console.error("District unavailable", err));
for (const side of [-1, 1]) {
  for (let z = -199; z < 200; z += 2) {
    if (side > 0 && Math.abs(z - 75) < 10) continue;
    box(0xb5ac9f, side * 104.12, 0.09, z, 0.25, 0.18, 1.97);
    if (z % 8 === -7) box(0xffef9a, side * 102.8, 0.045, z, 0.16, 0.05, 0.12);
  }
  for (let j = 0; j < 50; j++) {
    const a = (Math.PI * (j + 0.5)) / 50;
    const post = (
      r: number,
      y: number,
      c: number,
      w: number,
      h: number,
      d: number,
    ) =>
      box(
        c,
        r * Math.cos(a),
        y,
        side * (200 + r * Math.sin(a)),
        w,
        h,
        d,
        -a * side,
      );
    if (Math.abs(105 * Math.cos(a)) < 7) continue;
    post(105, 0.42, 0x525969, 0.18, 0.84, 0.18);
    post(105, 0.67, 0xc3c9ce, 0.12, 0.31, 6.64);
    // EdgeSlide handles the rail continuously between posts.
  }
}
landmarks(scene, box, wall, mobile);
const meadow = new T.TextureLoader().load(meadowUrl);
meadow.wrapS = meadow.wrapT = T.RepeatWrapping;
const open = openworld(scene, box, wall, palm, mobile, meadow);
let updateScenery: ((x: number, z: number) => void) | undefined;
import("./scenery")
  .then((m) => m.scenery(scene, open.sceneryItems, mobile))
  .then((update) => {
    updateScenery = update;
  })
  .catch(console.error);
const effects = createEffects(scene, mobile);
const audio = createAudio();
crowns.count = trunks.count = trees;
const traffic = makeTraffic(scene, world, mobile, box);
blocks.count = count;
scene.add(blocks, crowns, trunks);
// Only bake stationary geometry once, keeping the moving car's contact shadow separate.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
light.castShadow = true;
light.position.set(-108, 157, -302);
Object.assign(light.shadow.camera, {
  left: -320,
  right: 320,
  top: 335,
  bottom: -335,
  near: 1,
  far: 800,
});
light.shadow.camera.updateProjectionMatrix();
light.shadow.mapSize.setScalar(
  Math.min(renderer.capabilities.maxTextureSize, mobile ? 1024 : 2048),
);
light.shadow.bias = mobile ? -0.00165 : -0.00086;
light.shadow.normalBias = 0.09;
light.shadow.radius = 1.45;
light.shadow.autoUpdate = false;
light.shadow.needsUpdate = true;
blocks.castShadow =
  crowns.castShadow =
  trunks.castShadow =
  blocks.receiveShadow =
    true;

for (const batch of [blocks, crowns, trunks]) splitInstances(scene, batch, 115);
for (const o of [...scene.children])
  if (o instanceof T.InstancedMesh && o.name === "forest")
    splitInstances(scene, o, 240);
const cull = viewDistance(scene);
const car = new T.Group(),
  cockpit = new T.Group();
scene.add(car, cockpit);
const red = 0xdb182d,
  black = 0x111521,
  glass = 0x1c3245;
const partMaterials = new Map<number, T.MeshStandardMaterial>();
function part(
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
  parent = car,
) {
  let material = partMaterials.get(c);
  if (!material) {
    material = new T.MeshStandardMaterial({
      color: c,
      roughness: 0.32,
      metalness: 0.16,
    });
    partMaterials.set(c, material);
  }
  const m = new T.Mesh(cube, material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.rotation.x = angle;
  parent.add(m);
  return m;
}
// A cross-section through the body, mirrored across the centerline.
function shell(rows: number[][], color: number, shine: number) {
  const vertices: number[] = [],
    faces: number[] = [];
  rows.forEach(([z, w, base, top], i) => {
    const h = top - base;
    const profile = [
      [-0.9, 0],
      [-1, 0.3],
      [-0.99, 0.68],
      [-0.88, 0.91],
      [-0.69, 0.98],
      [0, 1],
      [0.69, 0.98],
      [0.88, 0.91],
      [0.99, 0.68],
      [1, 0.3],
      [0.9, 0],
    ];
    for (let j = 0; j < 11; j++) {
      const [u, v] = profile[j];
      vertices.push(w * u, base + v * h, z);
      const k = i * 11 + j;
      if (i && j) faces.push(k - 12, k - 1, k, k - 12, k, k - 11);
      if (j > 1 && (i === 0 || i === rows.length - 1))
        faces.push(i * 11, k - 1, k);
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const m = new T.MeshStandardMaterial({
    color,
    side: T.DoubleSide,
    metalness: 0.22,
    roughness: 0.24,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
 vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 vec3 skyTint=mix(vec3(.07,.09,.16),vec3(1.,.71,.52),smoothstep(.0,.18,r.y));
 skyTint=mix(skyTint,vec3(.19,.42,.8),smoothstep(.18,.85,r.y));
 outgoingLight+=skyTint*(.12+edge)*${shine.toFixed(2)};
 #include <opaque_fragment>`,
    );
  };
  car.add(new T.Mesh(geo, m));
}
shell(
  [
    [-2.35, 0.85, 0.19, 0.56],
    [-2.1, 1, 0.18, 0.74],
    [-1.42, 1.07, 0.19, 0.92],
    [-0.65, 1, 0.2, 0.89],
    [0.42, 1, 0.19, 0.91],
    [1.3, 1.12, 0.18, 1.03],
    [1.98, 1.08, 0.2, 0.99],
    [2.27, 1.01, 0.26, 0.89],
  ],
  0xb70923,
  0.63,
);
shell(
  [
    [-1.24, 0.84, 0.82, 0.86],
    [-0.3, 0.855, 0.84, 1.32],
    [0.18, 0.85, 0.84, 1.39],
    [0.75, 0.82, 0.85, 1.34],
    [1.72, 0.83, 0.86, 0.98],
  ],
  0x081323,
  0.72,
);
shell(
  [
    [-0.31, 0.73, 1.29, 1.33],
    [0.2, 0.78, 1.34, 1.415],
    [0.77, 0.75, 1.3, 1.36],
  ],
  red,
  0.55,
);
part(black, 0, 0.28, 2.25, 1.67, 0.19, 0.12);
part(black, 0, 0.69, 2.27, 1.96, 0.195, 0.04);
part(black, 0, 1.12, 2.05, 2.13, 0.045, 0.26, 0.08);
part(0xfff2cd, 0, 0.48, 2.28, 0.4, 0.145, 0.035);
const lamps: T.MeshStandardMaterial[] = [];
for (const s of [-1, 1]) {
  part(red, s * 0.78, 1.14, 1.2, 0.105, 0.09, 1.05, 0.36);
  part(black, s * 1.11, 1, -0.55, 0.27, 0.11, 0.22);
  part(black, s * 0.63, 1.02, 2, 0.055, 0.19, 0.11);
  part(black, s * 1.055, 1.13, 2.055, 0.035, 0.14, 0.34);
  for (let j = 0; j < 2; j++) {
    part(0xb1b8c5, s * (0.67 + j * 0.155), 0.31, 2.33, 0.14, 0.105, 0.06);
    part(black, s * (0.67 + j * 0.155), 0.31, 2.365, 0.11, 0.078, 0.02);
  }
  for (const [x, y, w, rot] of [
    [0.35, 0.692, 0.701, 0],
    [0.796, 0.727, 0.215, 0.34],
    [0.9, 0.67, 0.14, -0.38],
  ]) {
    const strip = part(0xff0635, s * x, y, 2.305, w, 0.038, 0.024);
    strip.rotation.z = rot * s;
    lamps.push(strip.material);
  }
}
const shade = document.createElement("canvas");
shade.width = shade.height = 128;
const brush = shade.getContext("2d")!;
brush.filter = "blur(7px)";
brush.fillStyle = "#080813";
brush.fillRect(16, 14, 96, 100);
const shadow = new T.Mesh(
  new T.PlaneGeometry(2.9, 5.8),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(shade),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.045;
car.add(shadow);
// Right-hand drive. Keep the windshield clear above the instrument binnacle.
const leather = 0x151923,
  alloy = 0x818b96;
function trim(
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt = 0,
) {
  return part(c, x, y, z, w, h, d, tilt, cockpit);
}
trim(black, 0, 1.005, -1.16, 2.25, 0.32, 0.42);
trim(leather, 0, 1.105, -1.1, 2.22, 0.113, 0.45, 0.06);
trim(alloy, 0, 1.08, -0.862, 2.21, 0.016, 0.015);
trim(red, 0, 0.985, -1.86, 2.02, 0.09, 1.08, 0.08);
for (const side of [-1, 1]) {
  trim(leather, side * 0.94, 1.475, -0.93, 0.085, 0.09, 1.21, -0.78);
  trim(black, side * 0.975, 1, -0.54, 0.12, 0.36, 1.3);
  trim(red, side * 0.956, 1.15, -0.53, 0.075, 0.019, 0.93);
  for (let i = 0; i < 4; i++)
    trim(
      0x07090f,
      0.37 + side * 0.36,
      1.125 + i * 0.019,
      -0.87,
      0.135,
      0.012,
      0.029,
    );
}
const screen = document.createElement("canvas");
screen.width = 640;
screen.height = 192;
const dash = screen.getContext("2d")!,
  dashTexture = new T.CanvasTexture(screen);
dashTexture.colorSpace = T.SRGBColorSpace;
trim(black, 0.37, 1.257, -1.02, 0.56, 0.195, 0.105);
const cluster = new T.Mesh(
  new T.PlaneGeometry(0.53, 0.159),
  new T.MeshBasicMaterial({ map: dashTexture }),
);
cluster.position.set(0.37, 1.26, -0.958);
cockpit.add(cluster);
let reading = -999,
  prevAngle = 0,
  prevBlink = 0;
function instruments(km: number) {
  const degrees = Math.round(-turn * 720);
  const blink = signal.blink();
  if (reading === km && degrees === prevAngle && blink === prevBlink) return;
  prevBlink = blink;
  reading = km;
  prevAngle = degrees;
  dash.fillStyle = "#060c16";
  dash.fillRect(0, 0, 640, 192);
  dash.textAlign = "center";
  for (const [cx, val] of [
    [112, Math.abs(km) / 160],
    [528, Math.abs(degrees) / 720],
  ]) {
    dash.lineWidth = 12;
    for (const [i, c] of [
      [1, "#1f3447"],
      [val, "#5ff8df"],
    ] as const) {
      dash.beginPath();
      dash.arc(cx, 107, 76, 0.76 * Math.PI, (0.76 + i * 1.48) * Math.PI);
      dash.strokeStyle = c;
      dash.stroke();
    }
    dash.font = "bold 30px Arial";
    dash.fillStyle = "#c4d9ed";
    dash.fillText(cx === 112 ? "SPEED" : degrees + "°", cx, 118);
  }
  dash.fillStyle = "white";
  dash.font = "bold italic 95px Arial";
  dash.fillText(String(Math.abs(km)), 320, 116);
  dash.fillStyle = "#72f9df";
  dash.font = "bold 28px Arial";
  const gear =
    Math.abs(km) < 20
      ? 1
      : Math.abs(km) < 45
        ? 2
        : Math.abs(km) < 78
          ? 3
          : Math.abs(km) < 112
            ? 4
            : Math.abs(km) < 142
              ? 5
              : 6;
  dash.fillText((direction < 0 ? "R" : "D" + gear) + "   KM/H", 320, 158);
  if (blink) {
    dash.fillStyle = "#61ff94";
    dash.font = "bold 70px Arial";
    dash.fillText(blink < 0 ? "←" : "→", 320 + blink * 122, 76);
  }
  dashTexture.needsUpdate = true;
}
trim(black, 0, 0.57, -0.89, 2.25, 0.82, 0.13);
const steering = new T.Group();
steering.position.set(0.37, 1.09, -0.616);
steering.rotation.x = -0.19;
cockpit.add(steering);
function ring(r: number, t: number, c: number) {
  const m = new T.Mesh(
    new T.TorusGeometry(r, t, 10, 64),
    new T.MeshStandardMaterial({ color: c }),
  );
  steering.add(m);
}
ring(0.186, 0.023, 0x101219);
ring(0.167, 0.003, alloy);
for (const a of [0, Math.PI, -Math.PI / 2]) {
  const spoke = part(
    alloy,
    0.106 * Math.cos(a),
    0.106 * Math.sin(a),
    0,
    0.15,
    0.038,
    0.022,
    0,
    steering,
  );
  spoke.rotation.z = a;
  part(
    black,
    0.106 * Math.cos(a),
    0.106 * Math.sin(a),
    0.009,
    0.139,
    0.029,
    0.018,
    0,
    steering,
  ).rotation.z = a;
}
const hub = new T.Mesh(
  new T.CylinderGeometry(0.07, 0.077, 0.057, 32),
  new T.MeshStandardMaterial({ color: leather }),
);
hub.rotation.x = Math.PI / 2;
steering.add(hub);
part(0xe4ecfa, 0, 0, 0.032, 0.047, 0.01, 0.006, 0, steering);
part(red, 0, 0.186, 0, 0.018, 0.046, 0.046, 0, steering);
const paints: T.MeshPhysicalMaterial[] = [];
const fallback = car.children.filter((o) => o !== shadow);
const climate = weatherSystem(scene, sky, light, car, cockpit, mat, mobile);

// Bake the dusk sky into a small environment map so the clear coat mirrors
// warm horizon light, a blue zenith and a hot sun instead of a grey studio.
function sunsetEnvironment() {
  const envScene = new T.Scene();
  const geo = new T.SphereGeometry(60, 32, 16);
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 v;void main(){vec3 p=normalize(v);float h=max(0.,p.y);
vec3 c=mix(vec3(1.35,.9,.55),vec3(.4,.58,1.05),smoothstep(0.,.55,h));
c=mix(c,vec3(.2,.34,.72),smoothstep(.45,1.,h));
vec3 s=normalize(vec3(-.32,.14,-1.));
c+=vec3(6.,4.2,2.4)*pow(max(0.,dot(p,s)),140.);
c+=vec3(1.,.6,.35)*pow(max(0.,dot(p,s)),6.);
gl_FragColor=vec4(c,1.);}`,
  });
  envScene.add(new T.Mesh(geo, mat));
  const floor = new T.Mesh(
    new T.CircleGeometry(60, 24),
    new T.MeshBasicMaterial({ color: 0x4c4a52 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  envScene.add(floor);
  const pm = new T.PMREMGenerator(renderer);
  const texture = pm.fromScene(envScene, 0.02, 0.1, 100, { size: 128 }).texture;
  pm.dispose();
  geo.dispose();
  mat.dispose();
  floor.geometry.dispose();
  (floor.material as T.Material).dispose();
  return texture;
}
new GLTFLoader().load(
  carUrl,
  (g) => {
    const model = g.scene;
    const reflections = sunsetEnvironment();
    model.traverse((o) => {
      if (o instanceof T.Mesh) {
        const paint = o.material as T.MeshStandardMaterial;
        // Clear-coated paint reads as metallic lacquer under the sunset sky.
        const gloss = new T.MeshPhysicalMaterial({
          name: paint.name,
          color: paint.color.clone().setRGB(0.88, 0.076, 0.048),
          map: paint.map,
          normalMap: paint.normalMap,
          normalScale: paint.normalScale && paint.normalScale.clone(),
          roughnessMap: paint.roughnessMap,
          metalnessMap: paint.metalnessMap,
          aoMap: paint.aoMap,
          alphaMap: paint.alphaMap,
          vertexColors: paint.vertexColors,
          side: paint.side,
          roughness: 0.28,
          metalness: 0.4,
          clearcoat: 1,
          clearcoatRoughness: 0.07,
          envMap: reflections,
          envMapIntensity: 0.53,
        });
        // Remove the baked tire and spoke surfaces from the single-piece coupe.
        gloss.onBeforeCompile = (shader) => {
          shader.vertexShader =
            "varying vec3 shellPos;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\nshellPos=position*vec3(-2.54,2.43,-2.43)+vec3(0.,.668,0.);",
            );
          shader.fragmentShader =
            "varying vec3 shellPos;\n" +
            shader.fragmentShader.replace(
              "#include <clipping_planes_fragment>",
              "#include <clipping_planes_fragment>\nvec2 arch=shellPos.yz-vec2(.36,shellPos.z<0.?-1.28:1.46); if(abs(shellPos.x)>.54 && dot(arch,arch)<.156816)discard;",
            );
        };
        paints.push(gloss);
        o.material = gloss;
        paint.dispose();
      }
    });
    model.rotation.y = Math.PI;
    model.scale.set(2.54, 2.43, 2.43);
    model.position.y = 0.668;
    car.remove(...fallback);
    car.add(model);
    lamps.length = 0;
    // Fit separate animated lighting and a diffuser to the single-piece mesh.
    part(black, 0, 0.76, 2.284, 1.04, 0.13, 0.08);
    part(black, 0, 0.29, 2.22, 1.13, 0.155, 0.08);
    for (const side of [-1, 1]) {
      const panel = part(black, side * 0.696, 0.765, 2.2, 0.51, 0.151, 0.113);
      panel.rotation.y = side * 0.31;
      for (let j = 0; j < 3; j++) {
        const led = part(
          0xff1838,
          side * (0.565 + j * 0.133),
          0.775,
          2.315 - j * 0.043,
          0.112,
          0.06,
          0.022,
        );
        led.rotation.y = side * 0.31;
        lamps.push(led.material);
      }
      for (let j = 0; j < 3; j++)
        part(black, side * (0.16 + j * 0.18), 0.267, 2.27, 0.026, 0.159, 0.09);
      for (const r of [0.104, 0.079]) {
        const tip = new T.Mesh(
          new T.CylinderGeometry(r, r, 0.14, 24),
          new T.MeshStandardMaterial({ color: r > 0.08 ? 0x858990 : 0x080811 }),
        );
        tip.rotation.x = Math.PI / 2;
        tip.position.set(side * 0.756, 0.354, r > 0.08 ? 2.161 : 2.166);
        car.add(tip);
      }
    }
    const plate = document.createElement("canvas");
    plate.width = 256;
    plate.height = 80;
    const ink = plate.getContext("2d")!;
    ink.fillStyle = "#101423";
    ink.fillRect(0, 0, 256, 80);
    ink.fillStyle = "#ffe9a0";
    ink.font = "bold 50px Arial";
    ink.textAlign = "center";
    ink.fillText("OUTRUN", 128, 58);
    const decal = new T.Mesh(
      new T.PlaneGeometry(0.47, 0.147),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(plate) }),
    );
    decal.position.set(0, 0.525, 2.302);
    car.add(decal);
  },
  undefined,
  () => console.warn("Using fallback coupe"),
);
const body = world.createRigidBody(R.RigidBodyDesc.dynamic().lockRotations());
world.createCollider(
  R.ColliderDesc.roundCuboid(0.76, 0.46, 1.96, 0.24)
    .setFriction(0)
    .setFrictionCombineRule(R.CoefficientCombineRule.Min),
  body,
);
const lessons = parking(scene, wall);
const wheel = createWheel();
const keys = new Set<string>();
let angle = 0,
  speed = 0,
  turn = 0,
  inside = false,
  paused = false;
// Fixed-step bicycle model. Tire forces converge toward a rolling trajectory
// instead of overriding the velocity direction on every steering input.
const ride = {
  pitch: 0,
  roll: 0,
  lift: 0,
  grade: 0,
  base: 0,
  dp: 0,
  dr: 0,
  dy: 0,
  rate: 0,

  lastSpeed: 0,
};

const handling = new Handling(),
  rig = new CameraRig();
const mirrors = createMirrors(mobile),
  signal = signals(car),
  prefs = preferences(rig);
const guides = el("guides") as HTMLCanvasElement;
let rear = false;
function setRear(value: boolean) {
  rear = value;
  document.body.classList.toggle("backing", rear);
  el("rear").setAttribute("aria-pressed", String(rear));
  el("rear").textContent = rear ? "Front · B" : "Rear · B";
  look.reset();
}
el("rear").onclick = () => setRear(!rear);
const prev = {
  x: -101,
  z: 113,
  a: 0,
  yaw: 0,
  t: 0,
  r: 0,
  p: 0,
  rl: 0,
  l: 0,
};
const contact = new T.Group();
scene.add(contact);
contact.add(shadow);
const tires = [-1.28, 1.46].flatMap((z) =>
  [-0.86, 0.86].map((x) => {
    const patch = shadow.clone();
    patch.scale.set(0.22, 0.146, 1);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.036, z);
    contact.add(patch);
    return { x, z, patch, ...axle(x, z, contact), height: 0, oldHeight: 0 };
  }),
);
function onLot(x: number, z: number) {
  return (
    (Math.abs(x) < 45 && z >= 210 && z <= 268) ||
    (Math.abs(x) < 6 && z > 268 && z < 293)
  );
}
function sampleRoad(x: number, z: number) {
  const d = Math.abs(Math.hypot(x, Math.max(0, Math.abs(z) - 200)) - 95);
  if (
    onLot(x, z) ||
    d <= 9 ||
    (Math.abs(x) < 95 &&
      Math.abs(z) < 159 &&
      Math.abs(z - 150 * Math.round(z / 150)) < 8)
  )
    return 0.011;
  if (Math.abs(z) < 200 && Math.abs(x) >= 104 && Math.abs(x) < 116) return 0.08;
  return open.onSurface(x, z);
}
function suspension(
  x: number,
  z: number,
  a: number,
  accel: number,
  lateral: number,
) {
  const s = Math.sin(a),
    c = Math.cos(a);
  let ground = 0,
    lean = 0,
    slope = 0;
  for (const t of tires) {
    const height = sampleRoad(x + t.x * c + t.z * s, z - t.x * s + t.z * c);
    t.oldHeight = t.height;
    t.height = height;
    ground += height * 0.25;
    lean += (Math.sign(t.x) * height) / 3.44;
    slope -= (Math.sign(t.z) * height) / 5.48;
  }
  // Critically damped springs for the sprung mass; tires follow the road directly.
  const base = elevation(x, z);
  ride.lift += base - ride.base;
  ride.base = base;
  ride.grade = Math.atan(slope);
  const pitch = ride.grade + T.MathUtils.clamp(accel, -10, 7) * 0.0026;
  const roll = Math.atan(lean) - T.MathUtils.clamp(lateral, -11, 11) * 0.0032;
  ride.dp += ((pitch - ride.pitch) * 147 - 19 * ride.dp) / 60;
  ride.dr += ((roll - ride.roll) * 129 - 17 * ride.dr) / 60;
  ride.dy += ((ground - ride.lift) * 205 - 22 * ride.dy) / 60;
  ride.pitch += ride.dp / 60;
  ride.roll += ride.dr / 60;
  ride.lift += ride.dy / 60;
}

let view = 0;
const look = createLook(renderer.domElement, () => view !== 0);
const views = ["Chase", "Cockpit", "Hood", "Bumper"];
renderer.domElement.onwheel = (e) => {
  if (view === 0) {
    e.preventDefault();
    rig.zoom = T.MathUtils.clamp(rig.zoom + Math.sign(e.deltaY) * 0.5, -2, 3);
  }
};
el("motion").onclick = () => {
  rig.steady = !rig.steady;
  el("motion").textContent = rig.steady ? "Steady" : "Dynamic";
};
el("motion").textContent = rig.steady ? "Steady" : "Dynamic";
function switchCamera() {
  if (rear) {
    setRear(false);
    return;
  }
  view = (view + 1) % views.length;
  inside = view === 1;
  document.body.classList.toggle("cabin", inside);
  el("cam").textContent = views[view] + " · C";
  rig.reset();
  look.reset();
}
const gates = [
  [-99, -166],
  [0, -299],
  [99, -166],
  [99, 165],
  [0, 299],
  [-99, 165],
  [-99, 113],
];
let racing = false,
  gate = 0,
  elapsed = 0,
  yaw = 0;
const bestKey = "outrun-best-lap";
let bestLap = (() => {
  try {
    return Number(localStorage.getItem(bestKey) || 0) || 0;
  } catch {
    return 0;
  }
})();
type Shot = {
  x: number;
  y: number;
  z: number;
  q: { x: number; y: number; z: number; w: number };
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  speed: number;
  turn: number;
  direction: number;
  yaw: number;
  prev: { x: number; z: number; a: number; yaw: number };
  ride: typeof ride & {};
  elapsed: number;
  gate: number;
  racing: boolean;
  status: string;
  tires: {
    spin: number;
    oldSpin: number;
    steer: number;
    oldSteer: number;
    height: number;
    oldHeight: number;
  }[];
  handling: {
    throttle: number;
    brake: number;
    rate: number;
    speed: number;
    lateral: number;
    steer: number;
    drift: number;
    frontSlip: number;
    rearSlip: number;
    slip: number;
    lateralAcceleration: number;
  };
  drift: {
    chain: number;
    time: number;
    idle: number;
    mult: number;
    total: number;
  };
};
const history: Shot[] = [];
let rewinding = false;
let rewindHeld = false;
const beacon = new T.Group();
scene.add(beacon);
for (const side of [-1, 1]) {
  const flag = new T.Mesh(
    new T.BoxGeometry(0.65, 5, 0.14),
    new T.MeshBasicMaterial({ color: 0x31ffd3 }),
  );
  flag.position.set(side * 8, 2.5, 0);
  beacon.add(flag);
}
function bestText() {
  return bestLap ? "Best " + bestLap.toFixed(2) + " s" : "No best lap yet";
}
function guide(message?: string) {
  beacon.visible = racing;
  const [x, z] = gates[gate];
  beacon.position.set(x, 0, z);
  beacon.rotation.y = x === 0 ? Math.PI / 2 : 0;
  el("run").textContent = racing ? "Free roam" : "Time trial";
  el("best").textContent = bestText();
  if (message) {
    el("status").textContent = message;
    return;
  }
  if (racing)
    el("status").textContent =
      (elapsed
        ? "Time " + elapsed.toFixed(1) + " s"
        : "Ready  Accelerate to start") +
      "  " +
      bestText();
}
el("run").onclick = () => {
  racing = !racing;
  reset();
};
let fxSlide = 0,
  fxLoose = false,
  brakingNow = false;
const driftScore = new DriftScore();
const driftBestKey = "outrun-drift-best";
try {
  driftScore.best = Number(localStorage.getItem(driftBestKey) || 0) || 0;
} catch {}
const driftHud = el("drift"),
  driftChainEl = el("driftChain"),
  driftMultEl = el("driftMult"),
  driftTotalEl = el("driftTotal");
let bankFlash = 0,
  bankPoints = 0,
  shownDriftKey = "";
let direction = 1;
let messageTimer = 0;
function shift() {
  if (paused) return;
  const v = body.linvel();
  if (Math.hypot(v.x, v.z) > 0.035 || keys.has("KeyW")) {
    el("notice").textContent = "Release gas and stop before shifting";
    clearTimeout(messageTimer);
    messageTimer = window.setTimeout(
      () => (el("notice").textContent = ""),
      2100,
    );
    return;
  }
  direction *= -1;
  setRear(direction < 0 && prefs.auto.checked);
  handling.throttle = 0;
  reading = -999;
  el("notice").textContent = "";
}
el("gear").onclick = shift;
let lastParking = "";
const startMenu = el("start") as HTMLSelectElement;
const rewindBtn = el("rewind");
const starts: [number, number, number?][] = [
  [-101, 113],
  [-101, -186],
  [-9.5, 242],
  [-18.5, 249],
  [34.8, 232],
  [-101, 58],
  ...open.spawns.map((s): [number, number, number] => [s.x, s.z, s.a]),
];
startMenu.onchange = () => {
  startMenu.blur();
  keys.clear();
  reset();
};
function snapshot(): Shot {
  const p = body.translation();
  const q = body.rotation();
  const v = body.linvel();
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    q: { x: q.x, y: q.y, z: q.z, w: q.w },
    vx: v.x,
    vy: v.y,
    vz: v.z,
    angle,
    speed,
    turn,
    direction,
    yaw,
    prev: { ...prev },
    ride: { ...ride },
    elapsed,
    gate,
    racing,
    status: el("status").textContent || "",
    tires: tires.map((t) => ({
      spin: t.spin,
      oldSpin: t.oldSpin,
      steer: t.steer,
      oldSteer: t.oldSteer,
      height: t.height,
      oldHeight: t.oldHeight,
    })),
    handling: {
      throttle: handling.throttle,
      brake: handling.brake,
      rate: handling.rate,
      speed: handling.speed,
      lateral: handling.lateral,
      steer: handling.steer,
      drift: handling.drift,
      frontSlip: handling.frontSlip,
      rearSlip: handling.rearSlip,
      slip: handling.slip,
      lateralAcceleration: handling.lateralAcceleration,
    },
    drift: {
      chain: driftScore.chain,
      time: driftScore.time,
      idle: driftScore.idle,
      mult: driftScore.mult,
      total: driftScore.total,
    },
  };
}
function restore(s: Shot) {
  body.setTranslation({ x: s.x, y: s.y, z: s.z }, true);
  body.setRotation(s.q, true);
  body.setLinvel({ x: s.vx, y: s.vy, z: s.vz }, true);
  angle = s.angle;
  speed = s.speed;
  turn = s.turn;
  direction = s.direction;
  yaw = s.yaw;
  Object.assign(prev, s.prev);
  Object.assign(ride, s.ride);
  elapsed = s.elapsed;
  gate = s.gate;
  racing = s.racing;
  startMenu.disabled = racing;
  Object.assign(handling, s.handling);
  Object.assign(driftScore, s.drift);
  tires.forEach((t, i) => Object.assign(t, s.tires[i]));
  edge.cooldown = 0;
  el("status").textContent = s.status;
  guide();
  if (s.status) el("status").textContent = s.status;
}
function reset() {
  mirrors.invalidate();
  setRear(false);
  signal.select(0);
  lastParking = "";
  history.length = 0;
  rewinding = false;
  rewindHeld = false;
  rewindBtn.hidden = true;
  startMenu.disabled = racing;
  const mode = racing ? 0 : startMenu.selectedIndex;
  const parkingLesson = mode >= 3 && mode <= 5;
  traffic.reset(mode === 5);
  lessons.reset(parkingLesson ? (mode === 5 ? 0 : mode) : 0);
  el("retry").hidden = !parkingLesson;
  const [sx, sz, sa = 0] = starts[racing ? 0 : startMenu.selectedIndex];
  handling.reset();
  edge.cooldown = 0;
  rig.reset();
  direction = 1;
  reading = -999;
  el("notice").textContent = "";
  look.reset();
  wheel.reset();
  Object.assign(prev, {
    x: sx,
    z: sz,
    a: sa,
    yaw: sa,
    t: 0,
    r: 0,
    p: 0,
    rl: 0,
    l: sampleRoad(sx, sz),
  });
  Object.assign(ride, {
    pitch: 0,
    roll: 0,
    lift: sampleRoad(sx, sz),
    base: elevation(sx, sz),
    grade: 0,
    dp: 0,
    dr: 0,
    dy: 0,
    rate: 0,

    lastSpeed: 0,
  });
  for (const t of tires) {
    t.height = t.oldHeight = sampleRoad(
      sx + t.x * Math.cos(sa) + t.z * Math.sin(sa),
      sz - t.x * Math.sin(sa) + t.z * Math.cos(sa),
    );
    t.spin = t.oldSpin = t.steer = t.oldSteer = 0;
  }
  gate = elapsed = 0;
  fxSlide = 0;
  fxLoose = false;
  brakingNow = false;
  driftScore.reset();
  bankFlash = 0;
  bankPoints = 0;
  driftHud.hidden = true;
  shownDriftKey = "";
  effects.clear();
  yaw = sa;
  guide();
  angle = sa;
  speed = turn = 0;
  body.setTranslation({ x: sx, y: 0.75, z: sz }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setRotation(
    { x: 0, y: Math.sin(sa / 2), z: 0, w: Math.cos(sa / 2) },
    true,
  );
}
reset();
el("cam").onclick = switchCamera;
el("reset").onclick = reset;
el("retry").onclick = () => {
  keys.clear();
  reset();
};
rewindBtn.onpointerdown = (e) => {
  e.preventDefault();
  rewindHeld = true;
};
rewindBtn.onlostpointercapture = () => {
  rewindHeld = false;
};
rewindBtn.onpointerup =
  rewindBtn.onpointercancel =
  rewindBtn.onpointerleave =
    () => {
      rewindHeld = false;
    };
function pause() {
  paused = !paused;
  lessons.quiet();
  keys.clear();
  wheel.reset();
  turn = 0;
  el("pause").textContent = paused ? "Resume" : "Ⅱ";
}
el("pause").onclick = pause;
const codes: Record<string, string> = {
  ArrowUp: "KeyW",
  ArrowDown: "KeyS",
  ArrowLeft: "KeyA",
  ArrowRight: "KeyD",
};
onkeydown = (e) => {
  if (e.code === "Escape" && !prefs.panel.hidden) {
    prefs.close();
    return;
  }
  if (
    e.target instanceof HTMLSelectElement ||
    e.target instanceof HTMLInputElement
  )
    return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey) climate.cycle(e.code);
  if (e.code === "KeyQ") signal.select(-1);
  if (e.code === "KeyE") signal.select(1);
  if (e.code === "KeyB") setRear(!rear);
  if (e.code === "KeyR") reset();
  if (e.code === "KeyC") switchCamera();
  if (e.code === "KeyG") shift();
  if (e.code === "KeyF") look.center();
  if (e.code === "Escape") pause();
  if (e.code === "KeyZ") rewindHeld = true;
  keys.add(codes[e.code] || e.code);
  audio.unlock();
};
document.addEventListener("pointerdown", () => audio.unlock(), true);
onkeyup = (e) => {
  if ((codes[e.code] || e.code) === "KeyZ") rewindHeld = false;
  keys.delete(codes[e.code] || e.code);
};
onblur = () => {
  lessons.quiet();
  keys.clear();
  wheel.reset();
  turn = 0;
  rewindHeld = false;
};
document.querySelectorAll<HTMLButtonElement>("[data-k]").forEach((b) => {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    keys.add(b.dataset.k!);
    b.classList.add("on");
  };
  b.onlostpointercapture = () => {
    keys.delete(b.dataset.k!);
    b.classList.remove("on");
  };
  b.oncontextmenu = (e) => e.preventDefault();
});
const held = (k: string) => Number(keys.has(k));
function tick() {
  const v = body.linvel();
  speed = -v.x * Math.sin(angle) - v.z * Math.cos(angle);
  const gas = held("KeyW") * direction,
    handbrake = !!held("Space"),
    pedals = !!held("KeyS") || gas * speed < 0,
    brake = pedals || handbrake;
  const p = body.translation();
  Object.assign(prev, {
    x: p.x,
    z: p.z,
    a: angle,
    yaw,
    t: turn,
    r: ride.rate,
    p: ride.pitch,
    rl: ride.roll,
    l: ride.lift,
  });
  if (racing && (elapsed || gas > 0)) {
    elapsed += 1 / 60;
    const [gx, gz] = gates[gate],
      dist = Math.hypot(gx - p.x, gz - p.z);
    el("status").textContent =
      "Gate " +
      (gate + 1) +
      " / 7   •   " +
      Math.round(dist) +
      " m   •   " +
      elapsed.toFixed(1) +
      " s   •   " +
      bestText();
    if (dist < 9) {
      if (++gate === gates.length) {
        const finished = elapsed;
        if (!bestLap || finished < bestLap) {
          bestLap = finished;
          try {
            localStorage.setItem(bestKey, String(bestLap));
          } catch {}
        }
        racing = false;
        startMenu.disabled = false;
        gate = 0;
        elapsed = 0;
        guide(
          "Lap complete   •   " +
            finished.toFixed(2) +
            " s   •   " +
            bestText(),
        );
      } else guide();
    }
  }
  const off =
    !onLot(p.x, p.z) &&
    Math.abs(Math.hypot(p.x, Math.max(0, Math.abs(p.z) - 200)) - 95) > 9 &&
    !(
      Math.abs(p.x) < 95 &&
      Math.abs(p.z - 150 * Math.round(p.z / 150)) < 8 &&
      Math.abs(p.z) < 160
    ) &&
    !open.onRoad(p.x, p.z);
  turn = wheel.input(held("KeyA") - held("KeyD"), speed);
  handling.step(
    speed,
    v.x * Math.cos(angle) - v.z * Math.sin(angle),
    turn,
    gas,
    pedals,
    handbrake,
    off,
    racing,
    ride.grade,
    climate.state.wet,
  );
  const steeringAngle = handling.steer,
    side = handling.lateral;
  speed = handling.speed;
  ride.rate = handling.rate;
  // How hard the tires are sliding: used for skid marks, smoke and squeal.
  fxSlide = T.MathUtils.clamp(
    (handling.slip - 0.052) * 6.4 + handling.drift * 0.62,
    0,
    1,
  );
  fxLoose = off;
  brakingNow = !!brake;
  const priorBest = driftScore.best;
  const banked = driftScore.step(
    1 / 60,
    speed,
    handling.drift,
    Math.atan2(Math.abs(side), Math.max(0.1, Math.abs(speed))),
    off,
  );
  if (banked) {
    bankPoints = banked;
    bankFlash = 1.6;
  }
  if (driftScore.best > priorBest) {
    try {
      localStorage.setItem(driftBestKey, String(driftScore.best));
    } catch {}
  }
  signal.step(turn, speed, ride.rate);
  angle += ride.rate / 60;

  body.setRotation(
    { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) },
    true,
  );
  body.setLinvel(
    {
      x: -Math.sin(angle) * speed + side * Math.cos(angle),
      y: 0,
      z: -Math.cos(angle) * speed - side * Math.sin(angle),
    },
    true,
  );
  traffic.tick(p.x, p.z, angle, speed);
  world.step();
  const stepped = body.translation();
  const slide = edge.resolve(stepped.x, stepped.z, angle, speed, turn);
  if (slide) {
    angle = slide.angle;
    speed = slide.speed;
    body.setTranslation({ x: slide.x, y: stepped.y, z: slide.z }, true);
    body.setRotation(
      { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) },
      true,
    );
    body.setLinvel(
      { x: -Math.sin(angle) * speed, y: 0, z: -Math.cos(angle) * speed },
      true,
    );
  }
  const end = body.translation(),
    mid = (angle + prev.a) * 0.5;
  suspension(
    end.x,
    end.z,
    angle,
    (speed - ride.lastSpeed) * 60,
    handling.lateralAcceleration,
  );
  ride.lastSpeed = speed;
  const travel = -(end.x - p.x) * Math.sin(mid) - (end.z - p.z) * Math.cos(mid);
  const across = (end.x - p.x) * Math.cos(mid) - (end.z - p.z) * Math.sin(mid);
  for (const tire of tires) {
    tire.oldSteer = tire.steer;
    tire.oldSpin = tire.spin;
    // Ackermann geometry: the inside front wheel follows a tighter turn.
    const tangent = Math.tan(steeringAngle);
    tire.steer =
      tire.z < 0 ? Math.atan(tangent / (1 + (tire.x * tangent) / 2.74)) : 0;
    const da = angle - prev.a;
    const distance =
      (travel + tire.x * da) * Math.cos(tire.steer) -
      (across + tire.z * da) * Math.sin(tire.steer);
    tire.spin -= (distance / radius) * (tire.z > 0 ? 1 - handling.drift : 1);
  }
  yaw += (angle - yaw) * 0.12;
}
const ctx = (el("map") as HTMLCanvasElement).getContext("2d")!;
function drawRoads(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.roundRect(-95, -295, 190, 590, 95);
  for (let j of [-150, 0, 150]) {
    ctx.moveTo(-95, j);
    ctx.lineTo(95, j);
  }
  ctx.strokeStyle = "#afbace";
  ctx.lineWidth = 12;
  ctx.moveTo(0, 295);
  ctx.lineTo(0, 265);
  ctx.rect(-42, 214, 84, 49);
  ctx.stroke();
  open.drawMap(ctx);
}
const chart = document.createElement("canvas");
chart.width = mobile ? 810 : 1620;
chart.height = mobile ? 1300 : 2600;
const chartCtx = chart.getContext("2d")!;
chartCtx.scale(chart.width / 1620, chart.height / 2600);
chartCtx.translate(680, 1480);
drawRoads(chartCtx);
const gps = navigation(scene, open.routes, sampleRoad);
atlas(
  drawRoads,
  pause,
  () => paused,
  () => ({ ...body.translation(), angle }),
  gps,
);
function map(x: number, z: number) {
  ctx.clearRect(0, 0, 300, 300);
  ctx.save();
  ctx.translate(150, 150);
  ctx.rotate(angle);
  ctx.translate(-x, -z);
  ctx.fillStyle = "#165270";
  ctx.fillRect(-1200, -320, 1080, 640);
  ctx.drawImage(chart, -680, -1480, 1620, 2600);
  gps.draw(ctx, false);
  if (racing) {
    const [gx, gz] = gates[gate],
      d = Math.max(1, Math.hypot(gx - x, gz - z) / 130);
    ctx.fillStyle = "#ffd453";
    ctx.beginPath();
    ctx.arc(x + (gx - x) / d, z + (gz - z) / d, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#51ffcb";
  ctx.fill(new Path2D("M150 129L164 168L150 161L136 168Z"));
}
let time = performance.now(),
  acc = 0;
let shownSpeed = -1,
  shownGear = 0;

function updateParking(x: number, z: number, heading: number, dt: number) {
  if (!racing && startMenu.selectedIndex >= 6) {
    if (lastParking) {
      lastParking = "";
      el("status").textContent = "";
    }
    return;
  }
  const lesson = lessons.step(
    x,
    z,
    heading,
    speed,
    direction,
    turn,
    paused,
    dt,
  );
  if (!racing && startMenu.selectedIndex === 5) return;
  if (!racing && startMenu.selectedIndex >= 3) {
    if (lesson !== lastParking) {
      lastParking = lesson;
      el("status").textContent = lesson;
    }
    return;
  }
  const active = !racing && startMenu.selectedIndex === 2 && onLot(x, z);
  let message = "";
  if (active) {
    const lane = Math.abs(x);
    const bayX =
      9.5 + 3 * T.MathUtils.clamp(Math.round((lane - 9.5) / 3), 0, 10);
    const bayZ = z < 239 ? 219 : 259;
    const c = Math.abs(Math.cos(heading)),
      s = Math.abs(Math.sin(heading));
    // Project the car's oriented footprint onto both axes of the nearest bay.
    const fitsWidth = Math.abs(lane - bayX) + 1.09 * c + 2.37 * s <= 1.43;
    const fitsDepth = Math.abs(z - bayZ) + 2.37 * c + 1.09 * s <= 2.68;
    message = "Stop inside a marked bay";
    if (fitsWidth && fitsDepth)
      message =
        Math.abs(speed) < 0.035 ? "Parked inside the lines" : "Brake to stop";
    else if (Math.abs(z - bayZ) < 3.6)
      message = !fitsWidth
        ? "Check your alignment"
        : "Check your stopping position";
  }
  if (lastParking !== message) {
    lastParking = message;
    if (!racing) el("status").textContent = message;
  }
}
function frame(t: number) {
  const dt = T.MathUtils.clamp((t - time) / 1000, 0, 0.1);
  acc += dt;
  time = t;
  while (acc >= 1 / 60) {
    if (!paused) {
      if (rewindHeld && history.length) {
        rewinding = true;
        for (let i = 0; i < 4 && history.length; i++) restore(history.pop()!);
      } else {
        rewinding = false;
        if (!racing || elapsed || held("KeyW") || Math.abs(speed) > 0.1) {
          history.push(snapshot());
          if (history.length > 600) history.splice(0, history.length - 600);
        }
        tick();
      }
    }
    acc -= 1 / 60;
  }
  rewindBtn.hidden = !history.length;
  const pos = body.translation(),
    alpha = paused ? 1 : T.MathUtils.clamp(acc * 60, 0, 1);
  const x = T.MathUtils.lerp(prev.x, pos.x, alpha),
    z = T.MathUtils.lerp(prev.z, pos.z, alpha);
  const heading = T.MathUtils.lerp(prev.a, angle, alpha),
    follow = T.MathUtils.lerp(prev.yaw, yaw, alpha),
    steerIn = T.MathUtils.lerp(prev.t, turn, alpha),
    yawRate = T.MathUtils.lerp(prev.r, ride.rate, alpha),
    pitch = T.MathUtils.lerp(prev.p, ride.pitch, alpha),
    roll = T.MathUtils.lerp(prev.rl, ride.roll, alpha),
    lift = T.MathUtils.lerp(prev.l, ride.lift, alpha);
  traffic.draw(
    alpha,
    climate.state.daylight < 0.68 || climate.state.rain > 0.18,
  );
  contact.position.set(x, 0, z);
  contact.rotation.y = heading;

  const terrainPitch = Math.atan(
      (tires[0].height + tires[1].height - tires[2].height - tires[3].height) /
        5.48,
    ),
    terrainRoll = Math.atan(
      (tires[1].height + tires[3].height - tires[0].height - tires[2].height) /
        3.44,
    );
  shadow.rotation.set(terrainPitch - Math.PI / 2, 0, terrainRoll, "ZXY");
  shadow.position.y = sampleRoad(x, z) + 0.023;
  for (const t of tires) {
    const height = T.MathUtils.lerp(t.oldHeight, t.height, alpha);
    t.patch.position.y = height + 0.024;
    t.pivot.position.y = height + radius / Math.cos(terrainPitch);
    t.pivot.rotation.order = "ZXY";
    t.pivot.rotation.z = terrainRoll;
    t.pivot.rotation.y = T.MathUtils.lerp(t.oldSteer, t.steer, alpha);
    t.rotor.rotation.x = T.MathUtils.lerp(t.oldSpin, t.spin, alpha);
    t.patch.rotation.set(terrainPitch - Math.PI / 2, 0, terrainRoll, "ZXY");
    t.patch.rotation.y = t.pivot.rotation.y;
  }
  for (const o of [car, cockpit]) {
    o.position.set(x, lift - 0.0165, z);
    o.rotation.set(pitch, heading, roll, "YXZ");
  }

  cockpit.visible = inside;
  wheel.render();
  if (inside) {
    steering.rotation.z = steerIn * limit;
    instruments(Math.round(speed * 3.6));
  }
  const { pan, tilt } = look.step(dt, !paused && Math.abs(speed) > 0.55);
  car.visible = view === 0 || view === 2;
  contact.visible = view === 0;
  rig.update(
    camera,
    world,
    view,
    cockpit,
    dt,
    speed,
    yawRate,
    pitch,
    roll,
    heading,
    follow,
    pan,
    tilt,
    handling.drift,
  );
  effects.update(paused ? 0 : dt, {
    x,
    z,
    heading,
    speed,
    frontSlip: handling.frontSlip,
    rearSlip: handling.rearSlip + handling.drift * 0.19,
    slide: fxSlide,
    loose: fxLoose,
    wet: climate.state.wet,
    sample: sampleRoad,
  });
  audio.step(paused ? 0 : dt, {
    enabled: (el("sound") as HTMLInputElement).checked,
    speed,
    throttle: handling.throttle,
    braking: brakingNow,
    drift: handling.drift,
    slide: fxSlide,
    loose: fxLoose,
    rain: climate.state.rain,
    wet: climate.state.wet,
    racing,
    paused,
  });
  if (bankFlash > 0) bankFlash = Math.max(0, bankFlash - dt);
  const chainShown = Math.round(driftScore.chain);
  const driftKey = `${chainShown}|${bankFlash > 0 ? bankPoints : 0}|${driftScore.total}|${driftScore.best}|${driftScore.mult.toFixed(1)}`;
  if (driftKey !== shownDriftKey) {
    shownDriftKey = driftKey;
    const scoreLine =
      "SKILL SCORE " +
      driftScore.total.toLocaleString() +
      "  ·  BEST " +
      driftScore.best.toLocaleString();
    if (chainShown > 8) {
      driftHud.hidden = false;
      driftHud.classList.remove("bank");
      driftChainEl.textContent = chainShown.toLocaleString();
      driftMultEl.textContent = "×" + driftScore.mult.toFixed(1);
      driftTotalEl.textContent = scoreLine;
    } else if (bankFlash > 0 && bankPoints > 0) {
      driftHud.hidden = false;
      driftHud.classList.add("bank");
      driftChainEl.textContent = "DRIFT +" + bankPoints.toLocaleString();
      driftMultEl.textContent = "";
      driftTotalEl.textContent = scoreLine;
    } else {
      driftHud.hidden = true;
    }
  }
  climate.update(paused ? 0 : dt, inside && !rear, brakingNow);
  for (const p of paints)
    p.envMapIntensity =
      0.075 + 0.455 * climate.state.daylight * (1 - 0.55 * climate.state.cloud);
  for (const lamp of lamps)
    lamp.emissive.set(
      brakingNow ? 0xff9985 : climate.state.lights ? 0xe90010 : 0x500005,
    );
  sky.position.copy(camera.position);
  gps.update({ x, z, angle: heading }, t);
  updateScenery?.(x, z);
  map(x, z);
  updateParking(x, z, heading, dt);
  const km = Math.round(Math.abs(speed) * 3.6);
  if (km !== shownSpeed || direction !== shownGear) {
    shownGear = direction;
    shownSpeed = km;
    el("speed").textContent = String(km);
    el("gear").textContent = direction < 0 ? "R" : "D";
    document.querySelector("progress")!.value = km;
  }
  cull(x, z, Math.min(890, 2 / (scene.fog as T.FogExp2).density));
  renderer.info.reset();
  mirrors.capture(
    renderer,
    scene,
    car,
    cockpit,
    contact,
    x,
    z,
    heading,
    t,
    inside && !rear,
    !paused &&
      (z < 220 || Math.abs(speed) > 0.01 || Math.abs(ride.rate) > 0.002),
    quality,
  );
  if (rear) {
    cockpit.visible = car.visible = contact.visible = false;
    backup(camera, x, z, heading, handling.steer, guides);
    camera.position.y += lift - 2.32 * Math.sin(pitch);
    camera.rotation.x -= pitch;
    sky.position.copy(camera.position);
  }
  renderer.render(scene, camera);
  if (rewinding) {
    renderer.autoClear = false;
    ctx.save();
    ctx.fillStyle = "#5fe8ff18";
    ctx.fillRect(0, 0, 300, 300);
    ctx.restore();
    renderer.autoClear = true;
    el("notice").textContent = "Rewinding… hold Z / Rewind";
  } else if (el("notice").textContent.startsWith("Rewinding")) {
    el("notice").textContent = "";
  }
  mirrors.draw(renderer, rear);
  frames++;
  if (t - sample >= 2500) {
    const fps = (1000 * frames) / (t - sample);
    if (!paused && !document.hidden) {
      slow = fps < 38 ? slow + 1 : 0;
      const next =
        slow >= 2
          ? Math.max(0.55, quality - 0.15)
          : fps > 56
            ? Math.min(1, quality + 0.05)
            : quality;
      if (next !== quality) {
        quality = next;
        resize();
        slow = 0;
      }
      if (location.search.includes("stats"))
        console.info(
          Math.round(fps) +
            " fps, " +
            renderer.domElement.width +
            "px, " +
            renderer.info.render.triangles +
            " triangles",
        );
    }
    sample = t;
    frames = 0;
  }
  requestAnimationFrame(frame);
}
el("load").remove();
requestAnimationFrame(frame);
