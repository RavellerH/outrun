import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import asset0 from "./city/building-a.glb?inline";
import asset1 from "./city/building-c.glb?inline";
import asset2 from "./city/building-h.glb?inline";
import asset3 from "./city/building-skyscraper-a.glb?inline";
import asset4 from "./city/building-skyscraper-e.glb?inline";
import asset5 from "./city/tree_detailed.glb?inline";
import asset6 from "./city/tree_oak.glb?inline";
import asset7 from "./city/light-curved.glb?inline";
import asset9 from "./city/construction-cone.glb?inline";
import asset10 from "./city/sign-highway-detailed.glb?inline";
const sources = [
  asset0,
  asset1,
  asset2,
  asset3,
  asset4,
  asset5,
  asset6,
  asset7,
  asset9,
  asset10,
];
export async function district(
  scene: T.Scene,
  light: T.DirectionalLight,
  wall: (x: number, z: number, w: number, d: number) => void,
  mobile: boolean,
) {
  const loader = new GLTFLoader();
  const models = await Promise.all(
    sources.map(async (url) => (await loader.loadAsync(url)).scene),
  );
  const batches: T.Matrix4[][] = models.map(() => []);
  const colors: T.Color[][] = models.map(() => []);
  function place(
    id: number,
    x: number,
    z: number,
    h: number,
    yaw = 0,
    w = 0,
    d = 0,
    tint = 0xffffff,
  ) {
    const mesh = models[id],
      bounds = new T.Box3().setFromObject(mesh),
      size = bounds.getSize(new T.Vector3()),
      center = bounds.getCenter(new T.Vector3());
    const scale = h / size.y;
    const transform = new T.Matrix4()
      .makeRotationY(yaw)
      .scale(
        new T.Vector3(w ? w / size.x : scale, scale, d ? d / size.z : scale),
      );
    transform.multiply(
      new T.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z),
    );
    transform.setPosition(x, 0, z);
    batches[id].push(transform);
    colors[id].push(new T.Color(tint));
  }
  for (const side of [-1, 1]) {
    let j = 0;
    for (let z = -190; z <= 190; z += 20) {
      if (Math.abs(z - 150 * Math.round(z / 150)) < 19) continue;
      const i = [0, 3, 2, 1, 4, 1, 2, 3, 0, 2, 1, 4][
        (j + (side === 1 ? 2 : 0)) % 12
      ];
      const h = [22, 16, 23, 45, 58][i];
      place(
        i,
        side * 70,
        z,
        h,
        (-side * Math.PI) / 2,
        17.8,
        21,
        [0xc3d1dc, 0xffefd7, 0xe7e0dd][j % 3],
      );
      if ((!mobile || j % 2 === 0) && !(side === 1 && Math.abs(z - 75) < 16))
        place(5 + (j % 2), side * 109, z + 1, 5 + (j % 4), j, 0, 0, 0x9ab697);
      place(6 - (j % 2), side * 83, z - 4, 5 + (j % 3), j, 0, 0, 0x92b696);
      wall(side * 83, z - 4, 0.6, 0.6);
      j++;
    }
    for (let z = -190; z < 200; z += 32) {
      if (side === 1 && Math.abs(z - 75) < 14) continue;
      place(7, side * 105.8, z, 7.6, (side * Math.PI) / 2);
      wall(side * 105.8, z, 0.25, 0.25);
    }

    place(9, side * 111, 212, 5.8, Math.PI / 2);
    for (let k = 0; k < 6; k++)
      place(8, side * 103.4, side * 65 + k * 2.3, 0.74);
  }
  models.forEach((model, i) => {
    model.updateMatrixWorld(true);
    model.traverse((m) => {
      if (!(m instanceof T.Mesh) || !batches[i].length) return;
      const batch = new T.InstancedMesh(
        m.geometry,
        m.material,
        batches[i].length,
      );
      batches[i].forEach((mat, j) => {
        batch.setMatrixAt(j, mat.clone().multiply(m.matrixWorld));
        batch.setColorAt(j, colors[i][j]);
      });
      batch.castShadow = batch.receiveShadow = true;
      scene.add(batch);
    });
  });
  // Vary the silhouettes without adding a draw call for each tree.
  const canopy = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, mobile ? 0 : 1),
    new T.MeshLambertMaterial({ flatShading: true }),
    512,
  );
  const temp = new T.Object3D();
  let n = 0;
  for (const i of [5, 6])
    for (const transform of batches[i]) {
      const origin = new T.Vector3().setFromMatrixPosition(transform);
      const bounds = new T.Box3()
        .setFromObject(models[i])
        .applyMatrix4(transform);
      const h = bounds.max.y;
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4 + origin.z;
        const r = h * (k === 7 ? 0 : 0.182);
        temp.position.set(
          origin.x + Math.sin(a) * r,
          h * (k === 7 ? 0.93 : 0.64 + 0.12 * Math.sin(a * 3)),
          origin.z + Math.cos(a) * r,
        );
        temp.rotation.set(a, a * 3, a * 0.78);
        temp.scale.set(h * 0.195, h * 0.225, h * 0.17);
        temp.updateMatrix();
        canopy.setMatrixAt(n, temp.matrix);
        canopy.setColorAt(
          n++,
          new T.Color([0x416c37, 0x315c3d, 0x548346, 0x284f31][k % 4]),
        );
      }
    }
  canopy.count = n;
  canopy.castShadow = canopy.receiveShadow = true;
  scene.add(canopy);
  light.shadow.needsUpdate = true;
}
