import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { elevation } from "./terrain";
import tree from "./scenery/tree_pineTallA_detailed.glb?inline";
import bush from "./scenery/plant_bushDetailed.glb?inline";
import warning from "./scenery/road-sign-warning.glb?inline";
import rock from "./scenery/rock_07.bin?inline";
import rockMap from "./scenery/rock_07.webp?inline";
import grass from "./scenery/grass_bermuda_01.bin?inline";
import grassMap from "./scenery/grass_bermuda_01.webp?inline";
import concrete from "./scenery/concrete_road_barrier.bin?inline";
import concreteMap from "./scenery/concrete_road_barrier.webp?inline";

export type Placement = {
  kind: number;
  x: number;
  z: number;
  h: number;
  yaw: number;
  tint: number;
  y: number;
};
// Compact local mesh format: vertex count, interleaved position/normal/UV, 16-bit triangles.
async function scanned(data: string, image: string, foliage = false) {
  const [buffer, map] = await Promise.all([
    fetch(data).then((r) => r.arrayBuffer()),
    new T.TextureLoader().loadAsync(image),
  ]);
  const count = new Uint32Array(buffer, 0, 1)[0];
  const attrs = new T.InterleavedBuffer(
    new Float32Array(buffer, 4, count * 8),
    8,
  );
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.InterleavedBufferAttribute(attrs, 3, 0));
  geo.setAttribute("normal", new T.InterleavedBufferAttribute(attrs, 3, 3));
  geo.setAttribute("uv", new T.InterleavedBufferAttribute(attrs, 2, 6));
  geo.setIndex(
    new T.BufferAttribute(new Uint16Array(buffer, 4 + count * 32), 1),
  );
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const mat = new T.MeshLambertMaterial({
    map,
    side: foliage ? T.DoubleSide : T.FrontSide,
  });
  if (foliage) {
    // Recover the blade tint lost when dark UV gutters enter distant mip levels.
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const h = Math.max(0, Math.min(1, attrs.array[i * 8 + 1] * 9));
      colors.set([0.095 + 0.32 * h, 0.13 + 0.38 * h, 0.035 + 0.14 * h], i * 3);
    }
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    mat.vertexColors = true;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        "diffuseColor.rgb *= .84 + texture2D(map,vMapUv).rgb;",
      );
    };
  }
  return new T.Mesh(geo, mat);
}
export async function scenery(
  scene: T.Scene,
  items: Placement[],
  mobile: boolean,
) {
  const loader = new GLTFLoader();
  const glb = async (url: string) => (await loader.loadAsync(url)).scene;
  const assets = await Promise.all([
    scanned(grass, grassMap, true),
    scanned(rock, rockMap),
    scanned(concrete, concreteMap),
    glb(tree),
    glb(bush),
    glb(warning),
  ]);
  const groups = assets.map((asset, kind) => {
    asset.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(asset),
      center = bounds.getCenter(new T.Vector3());
    const normalize = new T.Matrix4().makeTranslation(
      -center.x,
      -bounds.min.y,
      -center.z,
    );
    const height = bounds.max.y - bounds.min.y;
    const placements = items.filter((i) => i.kind === kind);
    const instances = placements.map((p) => {
      const scale = p.h / height;
      const w = kind === 0 ? 1.45 : kind === 4 ? 1.18 : 1;
      const m = new T.Matrix4()
        .makeRotationY(p.yaw)
        .scale(new T.Vector3(scale * w, scale, scale * w));
      m.setPosition(p.x, elevation(p.x, p.z) + p.y, p.z).multiply(normalize);
      return { m, color: new T.Color(p.tint), x: p.x, z: p.z };
    });
    // Each cell is one draw radius wide, so at most nine cells are relevant.
    const range = [
      mobile ? 46 : 72,
      mobile ? 155 : 220,
      370,
      mobile ? 235 : 355,
      mobile ? 84 : 128,
      230,
    ][kind];
    const bins = new Map<number, typeof instances>();
    for (const p of instances) {
      const key = Math.floor(p.x / range) * 256 + Math.floor(p.z / range);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key)!.push(p);
    }
    const capacity = Array.from(bins.values(), (b) => b.length)
      .sort((a, b) => b - a)
      .slice(0, 9)
      .reduce((a, b) => a + b, 0);
    const parts: { batch: T.InstancedMesh; matrix: T.Matrix4 }[] = [];
    asset.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, capacity);
      batch.count = 0;
      batch.frustumCulled = false;
      batch.receiveShadow = true;
      batch.castShadow = false;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      parts.push({ batch, matrix: mesh.matrixWorld.clone() });
      scene.add(batch);
    });
    return { bins, parts, range };
  });
  const transform = new T.Matrix4();
  let lastX = Infinity,
    lastZ = Infinity;
  return (x: number, z: number) => {
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < 64) return;
    lastX = x;
    lastZ = z;
    for (const { bins, parts, range } of groups) {
      let n = 0;
      const cx = Math.floor(x / range),
        cz = Math.floor(z / range);
      for (let i = cx - 1; i <= cx + 1; i++)
        for (let j = cz - 1; j <= cz + 1; j++) {
          const cell = bins.get(i * 256 + j);
          if (!cell) continue;
          for (const p of cell) {
            const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d2 > range * range) continue;
            for (const { batch, matrix } of parts) {
              transform.multiplyMatrices(p.m, matrix);
              batch.setMatrixAt(n, transform);
              batch.setColorAt(n, p.color);
            }
            n++;
          }
        }
      for (const { batch } of parts) {
        batch.count = n;
        batch.visible = n > 0;
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, n * 16);
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) {
          batch.instanceColor.clearUpdateRanges();
          batch.instanceColor.addUpdateRange(0, n * 3);
          batch.instanceColor.needsUpdate = true;
        }
      }
    }
  };
}
