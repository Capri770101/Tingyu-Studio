// Synthetic field-recording example. A locomotive and seven carriages pass
// from left to right. Only the generated stereo samples leave this function.
export function distantTrain(context) {
  // The distant sound has little energy above 4 kHz. A fixed rate keeps this
  // example small and reproducible whatever the listener's output device.
  const rate = 24000, duration = 22;
  const buffer = context.createBuffer(2, duration * rate, rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const tau = Math.PI * 2, sin = Math.sin;
  let seed = 0x4266ab;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function fade(x) {
    const v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  }
  // Damped bands for the body of the train and the hiss at the wheels.
  function band(hz, q) {
    const w = tau * hz / rate, a = sin(w) / (2 * q);
    const b = a / (1 + a), c = 2 * Math.cos(w) / (1 + a), d = (1 - a) / (1 + a);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => {
      const y = b * (x - x2) + c * y1 - d * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    };
  }
  const rumble = band(89, 1.6), shell = band(238, 2.6);
  const rush = band(550, .91), wheels = band(1520, 1.8);
  const airL = band(850, 1.2), airR = band(910, 1.15);
  const breath = band(1070, 1.8);
  let phase = 0;
  for (let i = 0; i < left.length; i++) {
    const t = i / rate;
    const x = (t - 8.45) / 1.72, distance = Math.sqrt(1 + x * x);
    const direction = x / distance;
    phase += tau * (1 - .068 * direction) / rate;
    const engine = (1 + .17 * sin(phase * 6.3)) / distance;
    const train = fade((t + .6) / 8.8) * fade((21.8 - t) / 7.5);
    const body = train * (.94 + .06 * sin(tau * t / .94));
    const n = noise();
    const low = (rumble(n) * 1.4 + shell(n) * .73) * (.6 * engine + body);
    const rails = (rush(n) * .39 + wheels(n) * .13) * body;
    const motor = engine * (.049 * sin(phase * 61.5) + .024 * sin(phase * 123.2));
    // Two long, breathing whistle notes, with a small drop as air pressure falls.
    const whistle = (time, length) => fade(time / .17) * fade((length - time) / .32);
    const pressure = whistle(t - 2.45, 2.1) + .79 * whistle(t - 5.24, 1.32);
    const bend = .11 * sin(tau * t * 4.6) + 1.85 * pressure;
    const a = phase * 219 + bend, b = phase * 292.7 + bend * 1.19;
    const horn = pressure * (1 + .042 * sin(tau * 6.1 * t)) *
      (.083 * sin(a) + .068 * sin(b) + .036 * sin(2 * a) + .025 * sin(2 * b)
       + .012 * sin(3 * a) + .009 * sin(3 * b) + .043 * breath(n));
    const pan = (t - 11.7) / Math.sqrt(7 + (t - 11.7) ** 2);
    left[i] = (low + rails) * (1 - .24 * pan) + (motor + horn) * (1 - .34 * direction)
      + body * .18 * airL(noise());
    right[i] = (low + rails) * (1 + .24 * pan) + (motor + horn) * (1 + .34 * direction)
      + body * .18 * airR(noise());
  }
  // Axles hit two rail joints in sequence. The end of one carriage and the
  // start of the next make the characteristic two closely spaced pairs.
  for (let car = 0; car < 8; car++) {
    for (const axle of [0, .102, .655, .757]) {
      const time = 7.69 + .94 * car + axle + .005 * noise();
      for (const joint of [0, 1]) {
        const start = Math.round((time + joint * .437) * rate);
        const level = (.82 + .15 * noise()) * (joint ? .62 : 1);
        const pitch = tau * (1 + .044 * noise());
        const metal = band(1080 + 95 * noise(), 1.7);
        for (let k = 0; k < rate * .28; k++) {
          const u = k / rate;
          const clack = level * fade(u / .003) * (
            .162 * sin(pitch * 132 * u) * Math.exp(-28 * u)
            + .098 * sin(pitch * 362 * u) * Math.exp(-36 * u)
            + .042 * sin(pitch * 793 * u) * Math.exp(-21 * u)
            + .53 * metal(noise()) * Math.exp(-60 * u));
          left[start + k] += clack * (joint ? .69 : 1);
          right[start + k] += clack * (joint ? 1 : .78);
        }
      }
    }
  }
  // Diffuse reflections from the far hillside. Fade both ends for looping.
  let tailL = 0, tailR = 0, peak = 0, energy = 0;
  for (let i = 0; i < left.length; i++) {
    const edge = fade(i / rate / 1.32) * fade((left.length - 1 - i) / rate / 2.3);
    tailL += .24 * (.26 * (right[i - 4909] || 0) + .19 * (left[i - 7951] || 0) - tailL);
    tailR += .23 * (.28 * (left[i - 3701] || 0) + .17 * (right[i - 8963] || 0) - tailR);
    const l = left[i] = edge * (left[i] + tailL);
    const r = right[i] = edge * (right[i] + tailR);
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    energy += l * l + r * r;
  }
  const gain = Math.min(.74 / peak, .132 / Math.sqrt(energy / (2 * left.length)));
  for (let i = 0; i < left.length; i++) {
    left[i] *= gain;
    right[i] *= gain;
  }
  return buffer;
}
