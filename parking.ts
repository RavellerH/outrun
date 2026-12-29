import {
  clearance,
  interval,
  reverseBay,
  parallelBay,
  fits,
} from "./parkingMath";
import { furnishLot } from "./parkedCars";
import type { Scene } from "three";

export function parking(
  scene: Scene,
  wall: (x: number, z: number, w: number, d: number) => void,
) {
  const { mark, lot } = furnishLot(scene, wall);
  const sound = document.getElementById("sensorSound") as HTMLInputElement;
  const range = document.getElementById("range")!;
  const retry = document.getElementById("retry")!;
  let audio: AudioContext | undefined,
    voice: OscillatorNode | undefined,
    lastTone = -Infinity;
  let mode = 0,
    contact = false,
    reversed = 0,
    complete = false,
    rest = 0,
    settle = 0,
    readout = "";
  function unlock() {
    if (!sound.checked || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
  }
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
  function quiet() {
    voice?.stop();
    voice = undefined;
    lastTone = -Infinity;
  }
  document.addEventListener("visibilitychange", quiet);
  sound.onchange = () => {
    if (sound.checked) unlock();
    else quiet();
  };
  function beep(d: number) {
    if (
      !audio ||
      audio.state !== "running" ||
      !sound.checked ||
      document.hidden
    )
      return;
    const now = audio.currentTime,
      gap = interval(d);
    if (now - lastTone < gap) return;
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      duration = gap < 0.1 ? 0.089 : 0.061;
    osc.frequency.value = d < 0.27 ? 1120 : 845;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
    gain.gain.setValueAtTime(0.065, now + duration - 0.009);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration);
    voice = osc;
    lastTone = now;
  }
  function reset(selected: number) {
    mode = selected;
    contact = complete = false;
    reversed = rest = settle = 0;
    quiet();
    range.hidden = true;
    readout = "";
    mark(mode === 3 ? reverseBay : mode === 4 ? parallelBay : undefined);
    retry.hidden = mode < 3;
  }
  function step(
    x: number,
    z: number,
    a: number,
    speed: number,
    gear: number,
    steer: number,
    paused: boolean,
    dt: number,
  ) {
    lot.visible = z > 85 && Math.abs(x) < 178;
    if (paused || document.hidden || z < 209 || z > 269 || Math.abs(x) > 46) {
      if (!range.hidden) {
        range.hidden = true;
        quiet();
      }
      return mode >= 3
        ? complete
          ? "Exercise complete"
          : contact
            ? "Contact • Steer clear and continue"
            : "Return to the highlighted space"
        : "";
    }
    const { distance, side } = clearance(x, z, a);
    const moving = Math.abs(speed) > 0.035;
    rest = moving ? 0 : rest + dt;
    if (distance <= 2.5) {
      const caption =
        distance < 0.02 ? "Contact" : side + " • " + distance.toFixed(2) + " m";
      if (caption !== readout) {
        range.textContent = caption;
        readout = caption;
      }
      range.hidden = false;
      range.dataset.level =
        distance < 0.35 ? "red" : distance < 0.8 ? "amber" : "green";
      if (rest < 1.25 && !complete) beep(distance);
    } else if (!range.hidden) {
      range.hidden = true;
      quiet();
    }
    if (mode < 3) return "";
    if (complete)
      return mode === 3 ? "Reverse bay complete" : "Parallel parking complete";
    contact = distance < 0.02;
    if (contact) return "Contact • Steer clear and continue";
    if (speed < -0.035) reversed += -speed * dt;
    const bay = mode === 3 ? reverseBay : parallelBay;
    const yaw = Math.atan2(Math.sin(a), Math.cos(a));
    const aligned = Math.abs(yaw) < 0.105;
    const inside = fits(bay, x, z, a);
    if (inside && aligned && reversed > 2) {
      if (moving) {
        settle = 0;
        return "Brake gently to stop";
      }
      settle += dt;
      if (settle > 0.48) {
        complete = true;
        quiet();
        mark();
        return mode === 3
          ? "Reverse bay complete"
          : "Parallel parking complete";
      }
      return "Hold still";
    }
    settle = 0;
    if (gear > 0 && reversed < 0.1)
      return "Stop and select R • Tap D ⇄ or press G";
    if (Math.abs(speed) > 2.1) return "Slow down for the space";
    if (mode === 3) {
      if (Math.abs(x - bay.x) > 0.32 || !aligned)
        return "Align with the green bay";
      if (z > bay.z + 0.36) return "Move forward slightly";
      if (z > bay.z - 1.6) return "Ease back • Watch the rear distance";
      return "Reverse slowly between the cars";
    }
    if (x > 38.6) return "Check curb clearance";
    if (x < 35.2 && z < 234.5 && Math.abs(yaw) < 0.3)
      return "Reverse slowly • Turn right";
    if (x < 36.4 && yaw < 0.76) return "Guide the rear toward the gap";
    if (yaw > 0.14)
      return steer < 0.05
        ? "Slow down • Turn left to straighten"
        : "Ease back • Watch the curb";
    if (!aligned || Math.abs(x - bay.x) > 0.48)
      return "Align parallel to the curb";
    if (z > bay.z + 1.45) return "Shift to D and move forward";
    return gear > 0
      ? "Stop and select R to move back"
      : "Center between the cars";
  }
  return { reset, step, quiet };
}
