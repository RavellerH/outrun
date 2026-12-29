import * as T from "three";
export function signals(car: T.Group) {
  let active = 0,
    armed = false,
    elapsed = 0,
    travel = 0;
  const controls = [
    document.getElementById("leftSignal")!,
    document.getElementById("rightSignal")!,
  ];
  const pairs = [-1, 1].map((side) => {
    const lights = new T.Group();
    const amber = new T.MeshBasicMaterial({ color: 0xffa313 });
    for (const [x, y, z, w, a] of [
      [0.916, 0.77, 2.2, 0.16, 0.33],
      [0.85, 0.588, -1.969, 0.25, -0.55],
      [1.033, 0.63, -1.02, 0.09, -1.44],
    ]) {
      const lamp = new T.Mesh(new T.BoxGeometry(w, 0.056, 0.052), amber);
      lamp.position.set(side * x, y, z);
      lamp.rotation.y = a * side;
      lights.add(lamp);
    }
    car.add(lights);
    return lights;
  });
  function select(s: number) {
    active = active === s ? 0 : s;
    armed = false;
    elapsed = travel = 0;
    controls.forEach((c, i) =>
      c.setAttribute("aria-pressed", String(active === i * 2 - 1)),
    );
    paint();
  }
  function paint() {
    const on = elapsed % 0.78 < 0.39;
    controls.forEach((c, i) => {
      const lit = on && active === i * 2 - 1;
      if (pairs[i].visible !== lit) {
        pairs[i].visible = lit;
        c.classList.toggle("flash", lit);
      }
    });
  }
  controls.forEach((c, i) => (c.onclick = () => select(i * 2 - 1)));
  select(0);
  return {
    select,
    blink: () => (elapsed % 0.78 < 0.39 ? active : 0),
    step(turn: number, speed: number, rate: number) {
      if (!active) return;
      elapsed += 1 / 60;
      if (turn * active < -0.055 && Math.abs(speed) > 0.3) armed = true;
      if (armed) travel += Math.abs(rate) / 60;
      if (armed && travel > 0.13 && turn * active > -0.018) select(0);
      paint();
    },
  };
}
