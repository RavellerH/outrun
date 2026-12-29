import * as T from "three";
import R from "@dimforge/rapier3d-compat";
export class CameraRig {
  driverFov = 68;
  chaseFov = 55;
  zoom = 0;
  steady = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private grade = 0;
  private range = 8.35;
  private lead = 0;
  private pace = 0;
  private acceleration = 0;
  private time = 0;
  private ray = new R.Ray({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 });
  reset() {
    this.grade = 0;
    this.range = 8.35;
    this.acceleration = this.pace = this.lead = 0;
  }
  update(
    camera: T.PerspectiveCamera,
    world: R.World,
    view: number,
    cockpit: T.Group,
    dt: number,
    speed: number,
    rate: number,
    pitch: number,
    roll: number,
    heading: number,
    follow: number,
    pan: number,
    tilt: number,
    drift = 0,
  ) {
    const { x, z } = cockpit.position;
    const inside = view !== 0;
    this.time += dt;
    this.grade = T.MathUtils.damp(
      this.grade,
      pitch * Math.cos(pan) - roll * Math.sin(pan),
      8,
      dt,
    );
    if (this.steady) {
      rate = pitch = roll = speed = drift = 0;
      follow = heading;
    }
    this.pace = T.MathUtils.damp(this.pace, Math.abs(speed) / 44, 4, dt);
    const aim = speed > 0 ? Math.min(0.15, Math.max(-0.15, rate * 0.195)) : 0;
    this.lead = T.MathUtils.damp(this.lead, aim, 5, dt);
    this.acceleration = T.MathUtils.damp(this.acceleration, pitch, 5.5, dt);
    const portrait = Math.max(0, 1 - camera.aspect);
    camera.fov = inside
      ? this.driverFov + this.pace * 2 + drift * 1.5
      : this.chaseFov + this.pace * 9 + portrait * 14 + drift * 4;
    camera.updateProjectionMatrix();
    if (inside) {
      camera.position
        .set(
          view === 1 ? 0.37 : 0,
          view === 1 ? 1.48 : view === 2 ? 1.23 : 0.61,
          view === 1
            ? 0.07 + this.acceleration * 0.68
            : view === 2
              ? -1.12
              : -2.4,
        )
        .applyQuaternion(cockpit.quaternion)
        .add(cockpit.position);
      camera.rotation.set(
        -0.075 + this.grade * 0.88 + tilt,
        heading + pan + this.lead * 0.55,
        roll * 0.29,
        "YXZ",
      );
      return;
    }
    const orbit = follow + pan,
      elevation = 0.158 + tilt - this.grade * 0.83;
    const desired =
      8.05 +
      this.zoom +
      this.pace * 0.68 +
      this.acceleration * 4 +
      portrait * 1.5 +
      drift * 0.45;
    // Road vibration: deterministic multi-frequency jitter that grows with pace.
    const shake = this.pace * this.pace * 0.02;
    const bob =
      Math.sin(this.time * 27.3) * 0.6 + Math.sin(this.time * 43.1) * 0.4;
    const targetY = 1.3 + cockpit.position.y;
    const dir = this.ray.dir;
    dir.x = Math.sin(orbit) * Math.cos(elevation);
    dir.y = Math.sin(elevation);
    dir.z = Math.cos(orbit) * Math.cos(elevation);
    Object.assign(this.ray.origin, { x, y: 1.3, z });
    const hit = world.castRay(
      this.ray,
      desired + 0.35,
      true,
      R.QueryFilterFlags.ONLY_FIXED,
    );
    const safe = hit ? Math.max(1.15, hit.timeOfImpact - 0.34) : desired;
    this.range = Math.min(safe, T.MathUtils.damp(this.range, safe, 5.8, dt));
    // Raise the camera over the roof when reversing close to walls.
    const rise = Math.max(0, 4.5 - this.range) * 0.48;
    camera.position.set(
      x + dir.x * this.range,
      targetY + dir.y * this.range + rise + bob * shake,
      z + dir.z * this.range,
    );
    camera.rotation.set(
      -Math.atan2(dir.y * this.range + rise, this.range * Math.cos(elevation)) +
        bob * shake * 0.12,
      orbit + (heading - follow) * 0.46 + this.lead * (0.36 + drift * 0.3),
      roll * (0.09 + drift * 0.06) + bob * shake * 0.5,
      "YXZ",
    );
  }
}
