import { CameraRig } from "./cameraRig";
export function preferences(rig: CameraRig) {
  const get = (id: string) => document.getElementById(id)!;
  const panel = get("cameraSettings");
  const auto = get("automatic") as HTMLInputElement;
  function close() {
    panel.hidden = true;
    get("hudBtn").setAttribute("aria-expanded", "false");
  }
  get("hudBtn").onclick = () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    get("hudBtn").setAttribute("aria-expanded", "true");
  };
  get("closePanel").onclick = close;
  document.addEventListener("pointerdown", (e) => {
    if (e.target !== get("hudBtn") && !panel.contains(e.target as Node))
      close();
  });
  function save(key: string, value: string) {
    try {
      localStorage.setItem("outrun-" + key, value);
    } catch {}
  }
  function load(key: string) {
    try {
      return localStorage.getItem("outrun-" + key);
    } catch {
      return null;
    }
  }
  function slider(id: string, unit: string, apply: (n: number) => void) {
    const input = get(id) as HTMLInputElement;
    input.value = load(id) ?? input.defaultValue;
    function update() {
      get(id + "Value").textContent = input.value + unit;
      apply(input.valueAsNumber);
      save(id, input.value);
    }
    input.oninput = update;
    update();
  }
  slider("driverFov", "°", (n) => (rig.driverFov = n));
  slider("chaseFov", "°", (n) => (rig.chaseFov = n));
  slider("opacity", "%", (n) =>
    document.documentElement.style.setProperty("--hud", String(n / 100)),
  );
  auto.checked = load("auto") !== "false";
  auto.onchange = () => save("auto", String(auto.checked));
  const sound = get("sound") as HTMLInputElement;
  sound.checked = load("sound") !== "false";
  sound.onchange = () => save("sound", String(sound.checked));
  return { auto, panel, close };
}
