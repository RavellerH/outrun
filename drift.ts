// Arcade skill scoring for slides: points accumulate while the car is drifting,
// a multiplier climbs with sustained angle, and the chain banks when the car
// hooks up for a moment.
export class DriftScore {
  chain = 0;
  time = 0;
  idle = 0;
  mult = 1;
  total = 0;
  best = 0;
  reset() {
    this.chain = 0;
    this.time = 0;
    this.idle = 0;
    this.mult = 1;
  }
  // Returns banked points when a chain ends, otherwise 0.
  step(dt: number, speed: number, drift: number, slipAngle: number, loose: boolean) {
    const v = Math.abs(speed);
    const angle = Math.min(1, Math.max(drift, (slipAngle - 0.2) * 2.5));
    const sliding = v > 7 && angle > 0.22;
    if (sliding) {
      this.time += dt;
      this.idle = 0;
      this.mult = 1 + Math.min(4, this.time * 0.45);
      this.chain += v * dt * (loose ? 3.5 : 9.5) * this.mult * angle;
      return 0;
    }
    if (this.chain > 0) {
      this.idle += dt;
      if (this.idle > 1.05) {
        const bank = Math.round(this.chain);
        if (bank >= 25) {
          this.total += bank;
          if (bank > this.best) this.best = bank;
          this.reset();
          return bank;
        }
        this.reset();
      }
    }
    return 0;
  }
}
