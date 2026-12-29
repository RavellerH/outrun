// Procedural engine, tire and wind audio. No samples: two oscillators carry
// the exhaust note, filtered noise adds squeal and wind, and a fake six-speed
// gearbox gives the revs their rise-and-drop character.
export function createAudio() {
  let ctx: AudioContext | undefined;
  let master: GainNode | undefined;
  let engine: OscillatorNode | undefined;
  let sub: OscillatorNode | undefined;
  let engineFilter: BiquadFilterNode | undefined;
  let engineGain: GainNode | undefined;
  let windGain: GainNode | undefined;
  let squealGain: GainNode | undefined;
  let rumbleGain: GainNode | undefined;
  const gearTops = [9, 17, 25, 32, 38, 44];
  function noiseBuffer(context: AudioContext) {
    const buffer = context.createBuffer(
      1,
      context.sampleRate * 2,
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.5 + last * 3;
    }
    return buffer;
  }
  function build() {
    const Context =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 55;
    sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 27.5;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 520;
    engineFilter.Q.value = 1.6;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;
    engine.connect(engineFilter);
    sub.connect(subGain).connect(engineFilter);
    engineFilter.connect(engineGain).connect(master);
    engine.start();
    sub.start();
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx);
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    const squeal = ctx.createBufferSource();
    squeal.buffer = noiseBuffer(ctx);
    squeal.loop = true;
    const squealFilter = ctx.createBiquadFilter();
    squealFilter.type = "bandpass";
    squealFilter.frequency.value = 1350;
    squealFilter.Q.value = 5.5;
    const squealTrim = ctx.createGain();
    squealTrim.gain.value = 2.2;
    squealGain = ctx.createGain();
    squealGain.gain.value = 0;
    squeal
      .connect(squealFilter)
      .connect(squealTrim)
      .connect(squealGain)
      .connect(master);
    squeal.start();
    const rumble = ctx.createBufferSource();
    rumble.buffer = noiseBuffer(ctx);
    rumble.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 190;
    const rumbleTrim = ctx.createGain();
    rumbleTrim.gain.value = 1.8;
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    rumble
      .connect(rumbleFilter)
      .connect(rumbleTrim)
      .connect(rumbleGain)
      .connect(master);
    rumble.start();
  }
  function set(param: AudioParam, value: number, time = 0.04) {
    if (!ctx) return;
    param.setTargetAtTime(value, ctx.currentTime, time);
  }
  return {
    unlock() {
      if (!ctx) build();
      if (ctx && ctx.state === "suspended") void ctx.resume();
    },
    step(
      dt: number,
      s: {
        enabled: boolean;
        speed: number;
        throttle: number;
        braking: boolean;
        drift: number;
        slide: number;
        loose: boolean;
        rain: number;
        wet: number;
        racing: boolean;
        paused: boolean;
      },
    ) {
      if (!ctx || !master) return;
      if (!s.enabled || s.paused) {
        set(master.gain, 0, 0.08);
        return;
      }
      set(master.gain, 0.55, 0.08);
      const v = Math.abs(s.speed);
      let gear = 0;
      while (gear < gearTops.length - 1 && v > gearTops[gear]) gear++;
      const top = gearTops[gear];
      const rev = Math.min(1, v / top);
      const rpm = s.speed < -0.3 ? Math.min(1, v / 4) : Math.max(0.1, rev);
      const target = 48 + rpm * 168 + s.throttle * 26 + (s.racing ? 12 : 0);
      set(engine!.frequency, target, 0.05);
      set(sub!.frequency, target * 0.5, 0.05);
      set(engineFilter!.frequency, 420 + rpm * 720 + s.throttle * 520, 0.06);
      set(engineGain!.gain, 0.085 + s.throttle * 0.11, 0.06);
      set(
        windGain!.gain,
        Math.min(
          0.15,
          (v / 44) ** 2 * 0.12 +
            s.rain * 0.048 +
            s.wet * Math.min(1, v / 22) * 0.035,
        ),
        0.12,
      );
      set(
        squealGain!.gain,
        s.loose
          ? 0.004
          : Math.min(
              0.11,
              s.slide * 0.12 * (1 - s.wet * 0.58) + s.drift * 0.05,
            ),
        0.05,
      );
      set(
        rumbleGain!.gain,
        s.loose ? Math.min(0.12, 0.015 + v * 0.004) : 0,
        0.08,
      );
      void dt;
    },
    silence() {
      if (!ctx || !master) return;
      set(master.gain, 0, 0.05);
    },
  };
}
