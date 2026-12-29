import { elevation } from "./terrain";
export function atlas(
  draw: (g: CanvasRenderingContext2D) => void,
  pause: () => void,
  paused: () => boolean,
  pose: () => { x: number; z: number; angle: number },
) {
  const mini = document.getElementById("map")!;
  const panel = document.createElement("dialog");
  panel.id = "atlas";
  panel.innerHTML =
    '<div><strong>SUNSET BAY</strong><button autofocus>Close ×</button></div><canvas width="900" height="1350"></canvas><div><span>● You</span> Road <b>━ Dirt trail</b></div>';
  document.body.append(panel);
  const canvas = panel.querySelector("canvas")!,
    g = canvas.getContext("2d")!;
  let resume = false;
  function toggle() {
    if (panel.open) {
      panel.close();
      if (resume) pause();
      return;
    }
    resume = !paused();
    if (resume) pause();
    const { x, z, angle } = pose();
    panel.showModal();
    g.save();
    g.fillStyle = "#102939";
    g.fillRect(0, 0, 900, 1350);
    g.translate(387, 765);
    g.scale(0.5, 0.5);
    g.fillStyle = "#314c4a";
    g.fillRect(-120, -320, 1020, 640);
    g.fillRect(-420, 320, 840, 620);
    for (let i = -640; i < 640; i += 10)
      for (let j = -1440; j < -320; j += 10) {
        const h = Math.floor(elevation(i, j) / 10);
        g.fillStyle = "hsl(" + (158 - h * 6) + " 24% " + (23 + h * 2) + "%)";
        g.fillRect(i, j, 10, 10);
      }
    draw(g);
    g.font = "bold 37px Arial";
    g.textAlign = "center";
    g.lineWidth = 9;
    g.strokeStyle = "#102333";
    g.fillStyle = "#fff";
    for (const [name, u, v] of [
      ["Highland Loop", 0, -1360],
      ["Summit", 0, -1030],
      ["Pine Ridge", -260, -420],
      ["Marina", -300, 20],
      ["Airfield", 644, -32],
      ["Harbor Beach", 0, 774],
      ["N ↑", 775, -1340],
    ] as const) {
      g.strokeText(name, u, v);
      g.fillText(name, u, v);
    }
    g.translate(x, z);
    g.rotate(-angle);
    g.fillStyle = "#52ffce";
    g.lineJoin = "round";
    const arrow = new Path2D("M0 -39L26 28L0 17L-26 28Z");
    g.stroke(arrow);
    g.fill(arrow);
    g.restore();
  }
  panel.querySelector("button")!.onclick = toggle;
  panel.oncancel = (e) => {
    e.preventDefault();
    toggle();
  };
  mini.title = "Full map (M)";
  mini.tabIndex = 0;
  mini.setAttribute("role", "button");
  mini.setAttribute("aria-label", "Full map");
  mini.onclick = toggle;
  mini.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    }
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "KeyM" || (panel.open && e.code === "Escape")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) toggle();
      } else if (panel.open) e.stopImmediatePropagation();
    },
    true,
  );
}
