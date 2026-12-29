import * as T from "three";
// Group fixed instances spatially so camera and mirror frustums can reject distant geometry.
export function splitInstances(
  scene: T.Scene,
  mesh: T.InstancedMesh,
  size: number,
) {
  const cells = new Map<number, number[]>();
  const m = new T.Matrix4(),
    c = new T.Color();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const key =
      m.getMaxScaleOnAxis() > size
        ? -Infinity
        : Math.floor(m.elements[12] / size) * 256 +
          Math.floor(m.elements[14] / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(i);
  }
  for (const [key, list] of cells) {
    const batch = new T.InstancedMesh(
      mesh.geometry,
      mesh.material,
      list.length,
    );
    list.forEach((i, j) => {
      mesh.getMatrixAt(i, m);
      batch.setMatrixAt(j, m);
      if (mesh.instanceColor) {
        mesh.getColorAt(i, c);
        batch.setColorAt(j, c);
      }
    });
    batch.castShadow = mesh.castShadow;
    batch.receiveShadow = mesh.receiveShadow;
    batch.computeBoundingSphere();
    if (Number.isFinite(key)) batch.userData.cell = true;
    scene.add(batch);
  }
  scene.remove(mesh);
}
export function viewDistance(scene: T.Scene) {
  const cells = scene.children.filter(
    (o) => o.userData.cell,
  ) as T.InstancedMesh[];
  return (x: number, z: number, range: number) => {
    for (const part of cells) {
      const { center, radius } = part.boundingSphere!;
      part.visible =
        (center.x - x) ** 2 + (center.z - z) ** 2 < (range + radius) ** 2;
    }
  };
}
