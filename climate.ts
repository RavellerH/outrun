export class Climate {
  time = 0;
  hour = 15;
  rain = 0;
  wet = 0;
  cloud = 0;
  daylight = 1;
  warmth = 0;
  lights = false;
  wiper = 0;
  sweep = 0;
  step(
    dt: number,
    period: string,
    weather: string,
    lamps: string,
    blades: string,
  ) {
    this.time += dt;
    // Twelve real minutes per day, with fixed time presets for practice.
    if (period === "Cycle") this.hour = (this.hour + dt / 30) % 24;
    else this.hour = period === "Night" ? 23 : period === "Sunset" ? 18 : 12;
    const sun = Math.cos(((this.hour - 12) * Math.PI) / 12);
    this.daylight = Math.min(1, Math.max(0, (sun + 0.16) / 0.36));
    this.warmth = Math.max(0, 1 - Math.abs(sun) * 3.2);
    const phase = this.time % 210;
    const target =
      weather === "Dynamic"
        ? phase >= 75 && phase < 144
          ? 1
          : 0
        : Number(weather === "Rain");
    const cloud =
      weather === "Dynamic"
        ? phase < 44 || phase > 174
          ? 0
          : phase < 75
            ? 0.68
            : phase < 144
              ? 1
              : 0.64
        : weather === "Cloudy"
          ? 0.7
          : target;
    const ease = (a: number, b: number, k: number) =>
      a + (b - a) * (1 - Math.exp(-dt * k));
    this.rain = ease(this.rain, target, weather === "Dynamic" ? 0.32 : 2);
    this.cloud = ease(this.cloud, cloud, weather === "Dynamic" ? 0.16 : 1.6);
    this.wet = ease(this.wet, this.rain, this.wet < this.rain ? 0.68 : 0.064);
    this.lights =
      lamps === "Auto"
        ? this.daylight < 0.68 || this.rain > 0.18
        : lamps === "On";
    const rate =
      blades === "Auto"
        ? this.rain > 0.08
          ? 0.48 + 0.47 * this.rain
          : 0
        : blades === "Fast"
          ? 1.35
          : blades === "Slow"
            ? 0.55
            : 0;
    if (rate) this.wiper = (this.wiper + dt * rate) % 1;
    else if (this.wiper > 0)
      this.wiper = this.wiper + dt >= 1 ? 0 : this.wiper + dt;
    this.sweep = (1 - Math.cos(this.wiper * 2 * Math.PI)) * 0.5;
  }
}
