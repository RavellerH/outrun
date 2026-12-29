// Inputs and velocities are sampled at 60 Hz. Positive steering is left.
export class Handling {
  throttle = 0;
  brake = 0;
  rate = 0;
  speed = 0;
  lateral = 0;
  steer = 0;
  drift = 0;
  frontSlip = 0;
  rearSlip = 0;
  slip = 0;
  lateralAcceleration = 0;
  reset() {
    this.frontSlip = this.rearSlip = this.slip = this.lateralAcceleration = 0;
    this.throttle =
      this.brake =
      this.rate =
      this.speed =
      this.lateral =
      this.steer =
      this.drift =
        0;
  }
  step(
    forward: number,
    side: number,
    turn: number,
    gas: number,
    braking: boolean,
    handbrake: boolean,
    loose: boolean,
    trial: boolean,
    grade = 0,
    wet = 0,
  ) {
    const v = Math.abs(forward);
    const brakingNow = braking || handbrake;
    // Ease into pedal pressure, with a faster release so light taps stay useful.
    // The handbrake alone does not cut throttle, so gas plus handbrake keeps a
    // power slide alive like a real drift entry.
    const target = braking ? 0 : gas;
    this.throttle +=
      (target - this.throttle) * (braking ? 0.65 : gas ? 0.083 : 0.26);
    this.brake +=
      (Number(brakingNow) - this.brake) * (brakingNow ? 0.19 : 0.39);
    // Long gearing: torque tapers toward the top speed instead of pulling flat.
    const power = gas > 0 ? 1 - 0.22 * Math.min(1, v / 44) ** 2 : 1;
    const thrust =
      this.throttle * (gas < 0 ? 2.18 : trial ? 6.85 : 4.8) * power;
    const friction = (loose ? 4.5 : 9.15) * (1 - wet * (loose ? 0.22 : 0.29));
    // The handbrake locks the rear at parking speeds and breaks traction above
    // walking pace so it can rotate the car into a slide.
    const handbrakeDrift = handbrake && v >= 7;
    this.drift +=
      (Number(handbrakeDrift) - this.drift) * (handbrakeDrift ? 0.09 : 0.06);
    const stop = Math.min(
      friction,
      this.brake *
        (1 - wet * 0.22) *
        (handbrake ? (handbrakeDrift ? 3.1 : 9.2) : 5.65),
    );
    // Lifting off the throttle adds a little engine braking.
    const coast = !gas && !brakingNow ? 0.5 + 0.03 * v : 0;
    const drag =
      (loose ? 0.95 + 0.095 * v + 0.002 * v * v : 0.46 + 0.0021 * v * v) +
      coast;
    // Hill hold close to rest. Gravity follows signed travel in reverse.
    const gravity =
      9.81 * Math.sin(grade) * Math.sign(forward) * Math.min(1, v / 1.4);
    const slowing = drag + stop + gravity;
    const drive =
      forward +
      (brakingNow || !gas
        ? 0
        : (Math.sign(thrust) * Math.min(friction * 0.88, Math.abs(thrust))) /
          60);
    this.speed = Math.max(
      -4,
      Math.min(
        44,
        Math.sign(drive) * Math.max(0, Math.abs(drive) - slowing / 60),
      ),
    );
    // Dynamic bicycle, lateral velocity positive to the right, yaw positive left.
    // Distances measured from the chassis origin to the rendered tire axles.
    const front = 1.28,
      rear = 1.46,
      base = front + rear;
    const u = this.speed,
      pace = Math.abs(u);
    // Preserve the steering ratio around centre. Limit only the large inputs at speed.
    const limit = Math.min(0.53, 0.035 + 36 / (pace * pace + 1));
    const aim = turn * 0.53;
    const wheelAngle = limit * Math.tanh(aim / limit);
    const blend = Math.max(0, Math.min(1, (u - 3) / 4));
    this.steer +=
      (aim + (wheelAngle - aim) * blend - this.steer) * (0.45 - 0.19 * blend);
    const parkingRate = (u * Math.tan(this.steer)) / base;
    if (blend === 0) {
      this.rate = parkingRate;
      this.lateral = -rear * parkingRate;
      this.frontSlip = this.rearSlip = this.slip = 0;
      this.lateralAcceleration = parkingRate * u;
      if (pace < 0.035) {
        this.rate = this.lateral = this.drift = 0;
      }
      return;
    }
    const longitudinal = brakingNow
      ? -stop
      : gas
        ? Math.min(thrust, friction * 0.88)
        : 0;
    const frontLoad = rear / base - (longitudinal * 0.48) / (9.81 * base);
    const combined =
      friction * Math.sqrt(Math.max(0.09, 1 - (longitudinal / friction) ** 2));
    const maxF = combined * frontLoad,
      maxR = combined * (1 - frontLoad) * (1 - 0.48 * this.drift);
    let yaw = this.rate,
      right = side,
      scrub = 0,
      force = 0;
    // Substeps stabilize the stiff lateral response at urban speeds.
    for (let i = 0; i < 3; i++) {
      const af = this.steer + Math.atan2(right - front * yaw, u);
      const ar = Math.atan2(right + rear * yaw, u);
      const f = maxF * Math.tanh((af * 61) / maxF);
      const r = maxR * Math.tanh((ar * 72) / maxR);
      force = f * Math.cos(this.steer) + r;
      const yawAccel = (front * f * Math.cos(this.steer) - rear * r) / 1.72;
      yaw += (yawAccel - yaw * (0.7 + this.drift * 0.55)) / 180;
      const yawLimit = (friction * (1 + this.drift * 0.48)) / u;
      yaw = Math.max(-yawLimit, Math.min(yawLimit, yaw));
      right += (yaw * u - force) / 180;
      this.frontSlip = Math.abs(af) * blend;
      this.rearSlip = Math.abs(ar) * blend;
      scrub = Math.max(Math.abs(af), Math.abs(ar));
    }
    this.lateralAcceleration = force;
    this.rate = parkingRate + (yaw - parkingRate) * blend;
    this.lateral = -rear * parkingRate + (right + rear * parkingRate) * blend;
    this.slip = blend * scrub;
    // Energy lost as the contact patches scrub across the road.
    this.speed = Math.max(
      0,
      u - Math.min(3.5, Math.abs(force) * this.slip) / 60,
    );
  }
}
