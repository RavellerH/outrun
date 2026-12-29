export type Point = { x: number; z: number };
type Node = Point & { links: Map<Node, number>; distance: number; next?: Node };
type Road = { points: Point[]; dirt: boolean };
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.z - b.z);

// Build a reverse shortest-path tree only when the destination changes.
// Rejoining after a detour then needs just a nearest-node lookup.
export function network(mountains: Road[]) {
  const nodes: Node[] = [];
  const cells = new Map<number, Node[]>();
  function link(a: Node, b: Node) {
    if (a === b) return;
    const length = distance(a, b);
    a.links.set(b, length);
    b.links.set(a, length);
  }
  function add(p: Point) {
    const i = Math.floor(p.x / 6),
      j = Math.floor(p.z / 6),
      key = i * 1024 + j;
    const nearby: Node[] = [];
    for (let x = i - 1; x <= i + 1; x++)
      for (let z = j - 1; z <= j + 1; z++) {
        for (const n of cells.get(x * 1024 + z) ?? []) {
          const d = distance(n, p);
          if (d < 0.6) return n;
          if (d <= 4.6) nearby.push(n);
        }
      }
    const node: Node = { x: p.x, z: p.z, links: new Map(), distance: Infinity };
    for (const n of nearby) link(node, n);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(node);
    nodes.push(node);
    return node;
  }
  function path(points: Point[]) {
    let last = add(points[0]);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        steps = Math.ceil(distance(a, b) / 4);
      for (let k = 1; k <= steps; k++) {
        const n = add({
          x: a.x + ((b.x - a.x) * k) / steps,
          z: a.z + ((b.z - a.z) * k) / steps,
        });
        link(last, n);
        last = n;
      }
    }
  }
  function line(...points: number[][]) {
    path(points.map(([x, z]) => ({ x, z })));
  }
  for (const side of [-1, 1]) {
    line([95 * side, -200], [95 * side, 200]);
    path(
      Array.from({ length: 81 }, (_, k) => ({
        x: 95 * Math.cos((k * Math.PI) / 80),
        z: side * (200 + 95 * Math.sin((k * Math.PI) / 80)),
      })),
    );
  }
  for (const z of [-150, 0, 150]) line([-95, z], [95, z]);
  line([0, -295], [0, -440]);
  line([0, -981], [0, -999]);
  line([0, 239], [0, 1059]);
  line([-37, 239], [33, 239]);
  line([-379, 830], [379, 830]);
  line([0, -390], [202, -390], [202, 830]);
  line([95, 75], [560, 75], [560, 33]);
  line([505, 33], [876, 33]);
  line([470, 95], [650, 95]);
  line([560, 75], [560, 95]);
  for (const road of mountains) path(road.points);
  function nearest(p: Point) {
    let closest = nodes[0],
      best = Infinity;
    for (const n of nodes) {
      const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2;
      if (d < best) {
        best = d;
        closest = n;
      }
    }
    return closest;
  }
  function target(p: Point) {
    const goal = nearest(p);
    for (const n of nodes) {
      n.distance = Infinity;
      n.next = undefined;
    }
    goal.distance = 0;
    const queue = [goal],
      pending = new Set(queue);
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i];
      pending.delete(n);
      for (const [neighbor, length] of n.links) {
        const candidate = n.distance + length;
        if (candidate >= neighbor.distance) continue;
        neighbor.distance = candidate;
        neighbor.next = n;
        if (!pending.has(neighbor)) {
          pending.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    return goal;
  }
  return { nodes, nearest, target };
}
