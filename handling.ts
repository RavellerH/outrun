// Inputs and velocities are sampled at 60 Hz. Positive steering is left.
export class Handling {
  throttle = 0;
  brake = 0;
  rate = 0;
  speed = 0;
  lateral = 0;
  steer = 0;
  drift = 0;
  reset() {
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
    const friction = loose ? 4.5 : 9.15;
    // The handbrake locks the rear at parking speeds and breaks traction above
    // walking pace so it can rotate the car into a slide.
    const handbrakeDrift = handbrake && v >= 7;
    this.drift +=
      (Number(handbrakeDrift) - this.drift) * (handbrakeDrift ? 0.09 : 0.06);
    const stop = Math.min(
      friction,
      this.brake * (handbrake ? (handbrakeDrift ? 3.1 : 9.2) : 5.65),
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
    const drive = forward + (brakingNow || !gas ? 0 : thrust / 60);
    this.speed = Math.max(
      -4,
      Math.min(
        44,
        Math.sign(drive) * Math.max(0, Math.abs(drive) - slowing / 60),
      ),
    );
    const speedAbs = Math.abs(this.speed);
    // At walking speed use the wheelbase directly. At speed the tire force
    // available for cornering falls as more grip goes into braking.
    const reserved = Math.min(0.97, Math.abs(thrust - stop) / friction);
    const grip =
      friction *
      Math.sqrt(1 - reserved * reserved) *
      (handbrake && !handbrakeDrift ? 0.68 : 1);
    // Speed-sensitive steering lock: full lock for car parks, a much narrower
    // angle at speed so the available grip is spread across the whole input
    // range instead of saturating just off centre.
    const lock = Math.min(
      0.53,
      Math.atan((7 * grip * 2.74) / Math.max(1, speedAbs * speedAbs)),
    );
    // Easing the actual wheel angle stops the front tires snapping between
    // lock steps and gives the yaw rate target a smooth ramp.
    this.steer += (turn * lock - this.steer) * (speedAbs < 3 ? 0.45 : 0.28);
    const kinematic = (this.speed * Math.tan(this.steer)) / 2.74;
    // Sliding rears give up lateral grip, so the yaw target grows while the
    // handbrake is held and the car keeps rotating past the grip limit.
    const budget = grip * (1 - 0.52 * this.drift);
    const maximum = budget / Math.max(0.2, v);
    const desired =
      maximum * Math.tanh(kinematic / maximum) * (1 + 0.85 * this.drift);
    // Second-order response: steering ease feeds a damped yaw rate, so turn-in
    // and weight transfer feel progressive rather than switching on and off.
    this.rate +=
      (desired - this.rate) *
      (v < 2 ? 0.5 : handbrakeDrift ? 0.26 : loose ? 0.12 : 0.2);
    if (Math.abs(this.speed) < 0.035) this.rate = 0;
    // At low speed the rear axle follows its own heading without lateral slip.
    const slip = Math.min(
      0.92,
      v * v * (loose ? 0.0027 : 0.00095) + this.drift * 0.05,
    );
    const targetSide = -1.46 * this.rate * (1 - slip);
    this.lateral +=
      (targetSide - side) *
      (v < 3 ? 0.85 : loose ? 0.16 : 0.39 - this.drift * 0.2);
    if (!this.rate && v < 0.05) {
      this.lateral = 0;
      this.drift = 0;
    }
  }
}
