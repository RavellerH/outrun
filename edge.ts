// The curved city rails and straight district walls share a slide response.
// Called after each 60 Hz physics step. Keep ordinary traffic contacts in Rapier.
export class EdgeSlide {
  cooldown = 0;

  borders: { x: number; z: number; w: number; d: number }[] = [];
  addBorder(x: number, z: number, w: number, d: number) {
    this.borders.push({ x, z, w: w / 2, d: d / 2 });
  }

  resolve(x: number, z: number, angle: number, speed: number, turn: number) {
    if (this.cooldown) this.cooldown--;
    for (const b of this.borders) {
      const dx = x - b.x,
        dz = z - b.z;
      if (Math.abs(dx) > b.w + 2.6 || Math.abs(dz) > b.d + 2.6) continue;
      const rx = Math.max(-b.w, Math.min(b.w, dx)) - dx;
      const rz = Math.max(-b.d, Math.min(b.d, dz)) - dz;
      const distance = Math.hypot(rx, rz);
      if (distance < 0.001) continue;
      const contact = this.slide(
        x,
        z,
        angle,
        speed,
        turn,
        rx / distance,
        rz / distance,
        distance,
      );
      if (contact) return contact;
    }
    // Open sidewalks, gate roads and the terrain outside the rails stay accessible.
    if (Math.abs(z) < 200 || Math.abs(x) < 10) return;
    const dz = z - Math.sign(z) * 200;
    const r = Math.hypot(x, dz);
    if (r < 102 || r > 108) return;
    const side = r > 105 ? -1 : 1;
    return this.slide(
      x,
      z,
      angle,
      speed,
      turn,
      (side * x) / r,
      (side * dz) / r,
      Math.abs(105 - r),
    );
  }

  private slide(
    x: number,
    z: number,
    angle: number,
    speed: number,
    turn: number,
    nx: number,
    nz: number,
    gap: number,
  ) {
    const forward = -Math.sin(angle) * nx - Math.cos(angle) * nz;
    const right = Math.cos(angle) * nx - Math.sin(angle) * nz;
    // Rounded chassis support plus clearance for the curved rail.
    const limit = 0.32 + 0.76 * Math.abs(right) + 1.96 * Math.abs(forward);
    if (gap >= limit) return;
    x -= nx * (limit - gap);
    z -= nz * (limit - gap);
    const sign = Math.sign(speed);
    const hit = forward * sign;
    if (hit > 0) {
      // Charge the impact once. Sustained rubbing costs a little speed per second.
      const retained = this.cooldown ? 1 : 1 - 0.54 * hit * hit;
      this.cooldown = 15;
      const along = -right * sign;
      const dir =
        Math.abs(along) < 0.001
          ? Math.sign(turn) * sign || 1
          : Math.sign(along);
      const tx = -nz * dir,
        tz = nx * dir;
      const before = Math.abs(speed);
      speed *= retained * 0.999;
      // The physics step has already moved the car partway along the rail.
      const extra = (Math.abs(speed) - before * Math.abs(along)) / 60;
      x += tx * extra;
      z += tz * extra;
      const target = Math.atan2(-tx * sign, -tz * sign);
      const delta = Math.atan2(
        Math.sin(target - angle),
        Math.cos(target - angle),
      );
      const maxYaw = Math.min(0.078, before * 0.013);
      angle += Math.max(-maxYaw, Math.min(maxYaw, delta));
      // Turning broadside can briefly swing the outside corner into the rail.
      const clearance =
        0.32 +
        0.76 * Math.abs(Math.cos(angle) * nx - Math.sin(angle) * nz) +
        1.96 * Math.abs(Math.sin(angle) * nx + Math.cos(angle) * nz);
      const push = Math.max(0, clearance - limit);
      x -= nx * push;
      z -= nz * push;
    }
    return { x, z, angle, speed };
  }
}
