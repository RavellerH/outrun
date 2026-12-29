export const limit = 4 * Math.PI;
export function delta(current: number, previous: number) {
  const diff = current - previous;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}
export function createWheel() {
  const control = document.getElementById("wheel")!,
    rim = document.getElementById("rim")!,
    label = document.getElementById("degrees")!;
  let id: number | null = null,
    value = 0,
    last: number | null = null,
    delay = 0;
  function pointer(e: PointerEvent) {
    const b = control.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2;
    if (Math.hypot(x, y) < b.width * 0.13) {
      last = null;
      return;
    }
    const a = Math.atan2(y, x);
    if (last !== null)
      value = Math.max(-limit, Math.min(limit, value + delta(a, last)));
    last = a;
  }
  control.onpointerdown = (e) => {
    if (id !== null) return;
    id = e.pointerId;
    control.setPointerCapture(id);
    last = null;
    pointer(e);
  };
  control.onpointermove = (e) => {
    if (id === e.pointerId) pointer(e);
  };
  control.onlostpointercapture = (e) => {
    if (id === e.pointerId) {
      id = null;
      last = null;
      delay = 5;
    }
  };
  control.oncontextmenu = (e) => e.preventDefault();
  let shown = Infinity;
  function display(v: number) {
    if (v === shown) return;
    shown = v;
    rim.style.transform = "rotate(" + v + "rad)";
    const deg = Math.round((v * 180) / Math.PI);
    label.textContent = (deg > 0 ? "+" : "") + deg + "°";
  }
  function reset() {
    id = null;
    last = null;
    value = delay = 0;
    display(0);
  }
  function input(key: number, speed = 0) {
    const velocity = Math.abs(speed);
    if (id === null) {
      if (key) {
        // Holding a key winds the wheel progressively, with finer input at speed.
        const target = (-key * limit) / (1 + 0.004 * velocity * velocity);
        const rate = (value * target < 0 ? 930 : 625) / (1 + 0.017 * velocity);
        const step = (rate * Math.PI) / 10800;
        const remaining = target - value;
        // Rate-limited wind-up that eases into the stop instead of hitting it flat.
        const travel = Math.min(
          step,
          Math.max(Math.abs(remaining) * 0.4, 0.002),
          Math.abs(remaining),
        );
        value += Math.sign(remaining) * travel;
        if (Math.abs(target - value) < 0.01) value = target;
        delay = 0;
      } else if (delay > 0) delay--;
      else {
        // Proportional self-centering keeps the release smooth at every speed.
        const k = (0.088 + 0.002 * velocity) * Math.min(1, velocity / 3);
        if (k > 0) {
          value -= value * k;
          if (Math.abs(value) < 0.004) value = 0;
        }
      }
    }
    return -value / limit;
  }
  return {
    reset,
    input,
    render: () => display(value),
  };
}
