import * as T from "three";
import type { Climate } from "./climate";

// The blades and water film share the same inclined glass coordinates.
export function windscreen(cockpit: T.Group, mobile: boolean) {
  const glass = new T.Group();
  glass.position.set(0, 1.17, -1.32);
  glass.rotation.x = 0.71;
  cockpit.add(glass);
  const bladeMaterial = new T.MeshStandardMaterial({
    color: 0x111820,
    roughness: 0.65,
  });
  const pivots = [-0.24, 0.8].map((x) => {
    const pivot = new T.Group();
    pivot.position.set(x, 0, 0.013);
    for (const [start, end, w] of [
      [0.0, 0.47, 0.014],
      [0.18, 0.92, 0.029],
    ]) {
      const blade = new T.Mesh(
        new T.BoxGeometry(end - start, w, 0.014),
        bladeMaterial,
      );
      blade.position.set(-(end + start) * 0.5, 0, 0.01);
      pivot.add(blade);
    }
    glass.add(pivot);
    return pivot;
  });
  const c = document.createElement("canvas");
  c.width = mobile ? 512 : 896;
  c.height = c.width / 2;
  const g = c.getContext("2d")!,
    scale = c.width / 2.14;
  const tex = new T.CanvasTexture(c);
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;
  const film = new T.Mesh(
    new T.PlaneGeometry(2.14, 1.07),
    new T.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  film.position.y = 0.535;
  glass.add(film);
  let elapsed = 0,
    last = 0.035,
    water = 0;
  return (dt: number, state: Climate, inside: boolean) => {
    const angle = 0.035 + state.sweep * 1.66;
    for (const pivot of pivots) pivot.rotation.z = -angle;
    if (!inside) {
      if (water) {
        g.clearRect(0, 0, c.width, c.height);
        water = 0;
        tex.needsUpdate = true;
      }
      last = angle;
      return;
    }
    elapsed += dt;
    if (elapsed < 1 / (mobile ? 22 : 32) || !dt) return;
    const delta = elapsed;
    elapsed = 0;
    if (state.rain < 0.01 && water === 0) {
      last = angle;
      film.visible = false;
      return;
    }
    film.visible = true;
    g.globalCompositeOperation = "destination-out";
    g.fillStyle =
      "rgba(0,0,0," +
      Math.min(1, delta * (state.rain < 0.01 ? 0.7 : 0.22)) +
      ")";
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-over";
    if (state.rain > 0.01) water = 7;
    else water = Math.max(0, water - delta);
    for (
      let i = 0;
      i < delta * state.rain * (mobile ? 280 : 550) && state.rain > 0.01;
      i++
    ) {
      const x = Math.random() * c.width,
        y = Math.random() * c.height,
        r = (0.0015 + Math.random() ** 3 * 0.009) * scale;
      g.fillStyle = "rgba(13,32,48,.41)";
      g.beginPath();
      g.ellipse(x, y, r, r * 1.32, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(222,244,255,.78)";
      g.beginPath();
      g.arc(x - r * 0.23, y - r * 0.52, r * 0.48, 0, Math.PI * 2);
      g.fill();
    }
    if (angle !== last) {
      g.globalCompositeOperation = "destination-out";
      g.strokeStyle = "black";
      g.lineWidth = 0.76 * scale;
      for (const pivot of pivots) {
        g.beginPath();
        g.arc(
          c.width / 2 + pivot.position.x * scale,
          c.height,
          0.55 * scale,
          Math.PI + Math.min(angle, last) - 0.025,
          Math.PI + Math.max(angle, last) + 0.025,
        );
        g.stroke();
      }
      g.globalCompositeOperation = "source-over";
    }
    last = angle;
    tex.needsUpdate = true;
  };
}
