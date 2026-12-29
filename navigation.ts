import * as T from "three";
import { network, distance, type Point } from "./gps";

export function navigation(
  scene: T.Scene,
  roads: Parameters<typeof network>[0],
  height: (x: number, z: number) => number,
) {
  const graph = network(roads);
  type Node = ReturnType<typeof graph.nearest>;
  let goal: Node | undefined,
    start: Node | undefined,
    nextUpdate = 0;
  const status = document.createElement("output");
  status.id = "gpsDistance";
  status.hidden = true;
  document.body.append(status);
  const path: Node[] = [];
  const geo = new T.BufferGeometry(),
    positions = new T.BufferAttribute(new Float32Array(600 * 3), 3),
    uv = new T.BufferAttribute(new Float32Array(600 * 2), 2);
  geo.setAttribute("position", positions.setUsage(T.DynamicDrawUsage));
  geo.setAttribute("uv", uv.setUsage(T.DynamicDrawUsage));
  const indices = [];
  for (let i = 0; i < 598; i += 2)
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  geo.setIndex(indices);
  const strip = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `varying vec3 roadPos;varying vec2 v;void main(){roadPos=position;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 roadPos;varying vec2 v;void main(){
 float x=abs(v.x);
 float arrow=1.-smoothstep(.42,.55,abs(mod(-v.y+1.25*x,6.)-3.));
 float edge=1.-smoothstep(.84,1.,x);
 float fade=1.-smoothstep(95.,135.,length(cameraPosition-roadPos));
 float core=1.-smoothstep(.15,.23,x);
 vec3 color=mix(vec3(.01,.68,.98),vec3(.85,1.,.98),arrow);
 gl_FragColor=vec4(color,fade*edge*(.14+.84*max(arrow,.74*core)));
 }`,
    }),
  );
  strip.material.forceSinglePass = true;
  strip.visible = false;
  strip.frustumCulled = false;
  scene.add(strip);
  const marker = new T.Mesh(
    new T.OctahedronGeometry(1.15),
    new T.MeshBasicMaterial({ color: 0xffcb40, toneMapped: false }),
  );
  marker.visible = false;
  scene.add(marker);
  // Offset left of the centerline, fading the offset on narrow access roads.
  function lane(i: number) {
    const p = path[i],
      a = path[Math.max(0, i - 2)],
      b = path[Math.min(path.length - 1, i + 2)];
    const radius = Math.hypot(p.x, Math.max(0, Math.abs(p.z) - 200));
    const offset =
      Math.abs(radius - 95) < 2
        ? 6
        : p.z > 935 || (p.z > 210 && p.z < 274 && Math.abs(p.x) < 42)
          ? 0
          : 2.1;
    const k = offset / Math.max(1, distance(a, b));
    return { x: p.x + (b.z - a.z) * k, z: p.z - (b.x - a.x) * k };
  }
  function ribbon() {
    let count = 0,
      travel = 0;
    for (let i = 0; i + 1 < path.length && travel < 135; i++) {
      const a = lane(i),
        b = lane(i + 1),
        d = distance(a, b),
        steps = Math.ceil(d);
      if (!d) continue;
      const dx = (b.x - a.x) / d,
        dz = (b.z - a.z) / d;
      for (let j = 0; j < steps; j++) {
        const u = j / steps;
        for (const side of [-1, 1]) {
          const x = a.x + dx * d * u + side * dz * 1.05,
            z = a.z + dz * d * u - side * dx * 1.05;
          positions.setXYZ(count, x, height(x, z) + 0.105, z);
          uv.setXY(
            count++,
            side,
            path[i].distance * (1 - u) + path[i + 1].distance * u,
          );
        }
      }
      travel += d;
    }
    geo.setDrawRange(0, Math.max(0, count / 2 - 1) * 6);
    positions.needsUpdate = uv.needsUpdate = true;
    strip.visible = count > 2;
  }
  let arrivedUntil = 0;
  function clear() {
    document.body.classList.remove("routing");
    goal = start = undefined;
    path.length = 0;
    strip.visible = marker.visible = false;
    status.hidden = true;
    arrivedUntil = 0;
  }
  function update(p: Point & { angle?: number }, now: number) {
    if (!goal) {
      if (arrivedUntil && now > arrivedUntil) {
        status.hidden = true;
        arrivedUntil = 0;
      }
      return;
    }
    if (now < nextUpdate) return;
    nextUpdate = now + 100;
    if (distance(p, goal) < 11) {
      clear();
      status.textContent = "Arrived";
      status.hidden = false;
      arrivedUntil = now + 3000;
      return;
    }
    const n = graph.nearest(p);
    if (n !== start) {
      start = n;
      path.length = 0;
      for (let a: Node | undefined = n; a; a = a.next) path.push(a);
      ribbon();
    }
    const meters = n.distance + distance(n, p);
    const ahead = path[Math.min(path.length - 1, 5)],
      heading = p.angle ?? 0;
    const backwards =
      p.angle !== undefined &&
      (ahead.x - n.x) * Math.sin(heading) +
        (ahead.z - n.z) * Math.cos(heading) >
        8;
    status.textContent =
      (backwards ? "Turn around  ·  " : "GPS  ·  ") +
      (meters >= 1000
        ? (meters / 1000).toFixed(2) + " km"
        : Math.round(meters) + " m");
    status.hidden = false;
  }
  function set(p: Point, from: Point) {
    clear();
    goal = graph.target(p);
    document.body.classList.add("routing");
    marker.position.set(goal.x, height(goal.x, goal.z) + 3, goal.z);
    marker.visible = true;
    nextUpdate = 0;
    update(from, performance.now());
  }
  function draw(g: CanvasRenderingContext2D, full: boolean) {
    if (!goal) return;
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    for (const n of path) {
      g.lineTo(n.x, n.z);
      if (!full && start && start.distance - n.distance > 225) break;
    }
    g.strokeStyle = "#003352";
    g.lineWidth = full ? 27 : 18;
    g.stroke();
    g.strokeStyle = "#23dbff";
    g.lineWidth = full ? 16 : 11;
    g.stroke();
    g.fillStyle = "#ffd054";
    g.strokeStyle = "#142839";
    g.lineWidth = full ? 7 : 4;
    g.beginPath();
    g.arc(goal.x, goal.z, full ? 24 : 12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }
  return {
    set,
    draw,
    update,
    clear,
    get label() {
      return goal ? status.textContent : arrivedUntil ? "Arrived" : "";
    },
  };
}
