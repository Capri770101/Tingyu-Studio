// One graph for live playback and offline rendering, with an optional local loop.
const scores = {
  coast: {
    tonic: 146.8324, scale: [0, 2, 4, 7, 9],
    phrase: [2, 3, 5, null, 4, 3, 1, null, 0, 2, 3, 6, 5, null, 3, null],
    air: 460, surf: 1350, pulse: 0.102, decay: 3.8, brightness: 0.23,
  },
  forest: {
    tonic: 123.4708, scale: [0, 3, 5, 7, 10],
    phrase: [5, 3, 2, null, 0, null, 3, 4, 5, 7, null, 6, 3, 2, null, 0],
    air: 780, surf: 2050, pulse: 0.146, decay: 2.3, brightness: 0.37,
  },
  dunes: {
    tonic: 110, scale: [0, 2, 5, 7, 9],
    phrase: [0, null, 3, null, 4, 6, 5, null, 3, null, 2, 1, 0, null, null, 3],
    air: 305, surf: 830, pulse: 0.076, decay: 4.7, brightness: 0.14,
  },
};

const levels = ['rain', 'wind', 'tide', 'melody', 'tempo', 'volume'];
const defaults = {
  scene: 'coast', seed: 1, rain: 0.2, wind: 0.4, tide: 0.6,
  melody: 0.6, tempo: 0.45, volume: 0.7,
};

function mergeParams(current, patch = {}) {
  const p = { ...current };
  if (Object.hasOwn(scores, patch.scene)) p.scene = patch.scene;
  if (Number.isFinite(patch.seed)) p.seed = patch.seed >>> 0;
  for (const key of levels) {
    if (Number.isFinite(patch[key])) p[key] = Math.min(1, Math.max(0, patch[key]));
  }
  return p;
}

// Independent streams keep the musical phrase stable across device sample rates.
function sequence(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function gain(ctx, amount, destination) {
  const node = ctx.createGain();
  node.gain.value = amount;
  node.connect(destination);
  return node;
}

function smooth(param, target, now, duration = 0.06) {
  param.setTargetAtTime(target, now, duration);
}

function output(ctx, volume, duration) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.8;
  analyser.connect(ctx.destination);

  const envelope = gain(ctx, 0, analyser);
  if (duration) {
    envelope.gain.setValueAtTime(0, 0);
    envelope.gain.linearRampToValueAtTime(1, Math.min(0.35, duration / 5));
    envelope.gain.setValueAtTime(1, duration - Math.min(1.2, duration / 3));
    envelope.gain.linearRampToValueAtTime(0, duration);
  }

  // Leave quiet sounds untouched and round off peaks before they can clip.
  const limiter = ctx.createWaveShaper();
  limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1;
    const a = Math.abs(x);
    return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.37 * Math.tanh((a - 0.6) / 0.37));
  });
  limiter.connect(envelope);
  const master = gain(ctx, volume, limiter);
  return { analyser, envelope, master };
}

function texture(ctx, seed, droplets = false) {
  const random = sequence(seed);
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, 6 * rate, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    if (!droplets) {
      for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
      continue;
    }
    // Short, slightly rising resonances layered over the continuous rain bed.
    for (let drop = 0; drop < 116; drop++) {
      const offset = Math.floor(random() * data.length);
      const pitch = 550 + 2450 * random();
      const level = 0.12 + 0.58 * random() ** 3;
      const length = (0.022 + random() * 0.048) * rate;
      for (let i = 0; i < length; i++) {
        const u = i / length;
        data[(offset + i) % data.length] += level * Math.sin(i * 2 * Math.PI * pitch
          * (1 + 0.21 * u) / rate) * Math.exp(-7 * u) * Math.min(1, u * 25);
      }
    }
  }
  return buffer;
}

function makeIsland(ctx, master, initial) {
  let p = initial;
  const score = scores[p.scene];
  const random = sequence(p.seed ^ 0x76c06d);
  const now = ctx.currentTime;
  const mix = gain(ctx, 0, master);
  smooth(mix.gain, 1.65, now, 0.13);
  const buses = {};
  for (const name of ['wind', 'rain', 'tide', 'melody']) buses[name] = gain(ctx, p[name], mix);
  const sources = new Set();

  function play(source, start = now, end, offset) {
    sources.add(source);
    source.onended = () => sources.delete(source);
    if (offset === undefined) source.start(start);
    else source.start(start, offset);
    if (end !== undefined) source.stop(end);
  }

  function lfo(target, hz, depth) {
    const wave = ctx.createOscillator();
    wave.frequency.value = hz;
    wave.connect(gain(ctx, depth, target));
    play(wave);
  }

  const noise = texture(ctx, p.seed);
  function layer(destination, level, offset, type, hz, resonance) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = resonance;
    const amp = gain(ctx, level, destination);
    source.connect(filter).connect(amp);
    play(source, now, undefined, offset);
    return { filter, amp };
  }

  const wind = layer(buses.wind, 0.47, 0.13, 'bandpass', score.air, 0.97);
  lfo(wind.filter.frequency, 0.045, score.air * 0.42);
  lfo(wind.amp.gain, 0.073, 0.17);
  lfo(wind.amp.gain, 0.133, 0.073);
  const surf = layer(buses.tide, 0.45, 2.43, 'lowpass', score.surf, -3);
  lfo(surf.amp.gain, score.pulse, 0.29);
  lfo(surf.amp.gain, 0.061, 0.084);
  lfo(surf.filter.frequency, score.pulse, score.surf * 0.62);
  const wash = layer(buses.tide, 0.09, 1.2, 'bandpass', 2400, 0.69);
  lfo(wash.amp.gain, score.pulse * 1.02, 0.086);

  const rain = layer(buses.rain, 0.23, 4.67, 'bandpass', 3880, 0.85);
  lfo(rain.amp.gain, 0.226, 0.027);
  const drops = ctx.createBufferSource();
  drops.buffer = texture(ctx, p.seed ^ 0xcafe, true);
  drops.loop = true;
  drops.connect(gain(ctx, 0.39, buses.rain));
  play(drops);

  // A quiet open fifth, with slightly different breath rates in each voice.
  for (const [ratio, level, rate, pan] of [
    [1, 0.093, 0.073, -0.21], [1.4983, 0.046, 0.058, 0.31], [2.004, 0.026, 0.102, -0.42],
  ]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = score.tonic * ratio;
    const position = ctx.createStereoPanner();
    position.pan.value = pan;
    const amplitude = gain(ctx, level, buses.melody);
    osc.connect(position).connect(amplitude);
    lfo(amplitude.gain, rate, level * 0.45);
    play(osc);
  }

  const notes = gain(ctx, 1, buses.melody);
  for (const [seconds, level, pan] of [[0.32, 0.23, -0.55], [0.68, 0.12, 0.58]]) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = seconds;
    const position = ctx.createStereoPanner();
    position.pan.value = pan;
    notes.connect(delay).connect(position).connect(gain(ctx, level, buses.melody));
  }

  function chime(time, pitch, volume, pan) {
    const position = ctx.createStereoPanner();
    position.pan.value = pan;
    position.connect(notes);
    for (const [ratio, level, sustain] of [
      [1, 1, 1], [2.006, score.brightness, 0.47], [3.995, 0.076, 0.27],
    ]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = pitch * ratio;
      const amp = gain(ctx, 0, position);
      const end = time + score.decay * sustain;
      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(volume * level, time + 0.024);
      amp.gain.exponentialRampToValueAtTime(0.00004, end);
      osc.connect(amp);
      play(osc, time, end + 0.01);
    }
  }

  let next = now + 0.24;
  let step = 0;
  let transposition = 0;
  return {
    update(params) {
      p = params;
      for (const [name, bus] of Object.entries(buses)) smooth(bus.gain, p[name], ctx.currentTime);
    },
    schedule(until) {
      // After browser throttling, resume in the present instead of replaying missed notes.
      if (next < ctx.currentTime) next = ctx.currentTime + 0.03;
      while (next < until) {
        const beat = step % score.phrase.length;
        if (beat === 0) transposition = Math.floor(random() * 3);
        const base = score.phrase[beat];
        if (base !== null) {
          const degree = base + transposition + (random() < 0.16 ? 1 : 0);
          const semitones = score.scale[degree % 5] + 12 * Math.floor(degree / 5);
          chime(next, score.tonic * 2 ** (1 + semitones / 12),
            0.122 + random() * 0.059, random() - 0.5);
        }
        next += (1.48 - 1.04 * p.tempo) * (step % 2 ? 0.94 : 1.06);
        step++;
      }
    },
    release() {
      const time = ctx.currentTime;
      smooth(mix.gain, 0, time, 0.085);
      for (const source of sources) source.stop(time + 0.65);
    },
  };
}

/** Bake a short overlap into a fresh buffer. Never access audio outside the selection. */
export function makeLoopBuffer(source, startSec = 0, endSec = source?.duration) {
  if (![1, 2].includes(source?.numberOfChannels) || !Number.isFinite(startSec) ||
      !Number.isFinite(endSec)) throw new RangeError('请选择有效的单声道或双声道片段');
  const { sampleRate, numberOfChannels } = source;
  const start = Math.max(0, Math.round(startSec * sampleRate));
  const end = Math.min(source.length, Math.round(endSec * sampleRate));
  const size = end - start;
  if (size < 16) throw new RangeError('请选择更长的声音片段');

  // Rotate the loop by the overlap. Its last and first samples are neighbours
  // in the input, avoiding a hard jump even when the clip has a DC offset.
  const overlap = Math.min(Math.round(0.08 * sampleRate), Math.floor(size / 8));
  const length = size - overlap;
  const result = new AudioBuffer({ length, sampleRate, numberOfChannels });
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const input = source.getChannelData(ch);
    const output = result.getChannelData(ch);
    output.set(input.subarray(start + overlap, end - overlap));
    for (let i = 0; i < overlap; i++) {
      const weight = 0.5 - 0.5 * Math.cos(Math.PI * i / (overlap - 1));
      output[length - overlap + i] = input[end - overlap + i] * (1 - weight)
        + input[start + i] * weight;
    }
  }
  return result;
}

// This source belongs to the master bus so changing scenery never restarts it.
function playClip(ctx, master, clip, fadeIn) {
  const source = ctx.createBufferSource();
  source.buffer = clip.buffer;
  source.loop = true;
  const bus = gain(ctx, fadeIn ? 0 : clip.level, master);
  source.connect(bus);
  source.onended = () => { source.disconnect(); bus.disconnect(); };
  if (fadeIn) smooth(bus.gain, clip.level, ctx.currentTime, 0.025);
  source.start();
  return { source, bus };
}

/** Encode an AudioBuffer into interleaved signed 16-bit little-endian PCM. */
export function encodeWav(buffer) {
  const { numberOfChannels: count, sampleRate, length } = buffer;
  if (![1, 2].includes(count) || !Number.isInteger(sampleRate) || sampleRate <= 0 ||
      !Number.isInteger(length) || length <= 0) throw new RangeError('音频格式无效');
  const channels = Array.from({ length: count }, (_, i) => buffer.getChannelData(i));
  const bytes = length * count * 2;
  const wav = new ArrayBuffer(44 + bytes);
  const data = new DataView(wav);
  const label = (offset, text) => {
    for (let i = 0; i < text.length; i++) data.setUint8(offset + i, text.charCodeAt(i));
  };
  label(0, 'RIFF');
  data.setUint32(4, bytes + 36, true);
  label(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, count, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * count * 2, true);
  data.setUint16(32, count * 2, true);
  data.setUint16(34, 16, true);
  label(36, 'data');
  data.setUint32(40, bytes, true);
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (const channel of channels) {
      const v = Math.max(-1, Math.min(1, channel[i] || 0));
      data.setInt16(offset, Math.round(v * (v < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return wav;
}

export class SoundscapeAudio {
  constructor() {
    this.params = { ...defaults };
    this.clip = null;
    this.clipTrack = null;
    this.command = 0;
  }

  async start(params) {
    const id = ++this.command;
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new Error('当前浏览器不支持声音合成，请使用新版浏览器');
      this.ctx = new Context();
    }
    const ctx = this.ctx;
    await ctx.resume();
    if (this.command !== id) return;
    this.setParams(params);
    if (!this.out) {
      this.out = output(ctx, this.params.volume);
      this.island = makeIsland(ctx, this.out.master, this.params);
      this.activeParams = this.params;
    }
    this.syncClip();
    smooth(this.out.envelope.gain, 1, ctx.currentTime, 0.068);
    clearInterval(this.timer);
    const tick = () => this.island.schedule(ctx.currentTime + (globalThis.document?.hidden ? 15 : 1.35));
    tick();
    this.timer = setInterval(tick, 200);
  }

  async pause() {
    const id = ++this.command;
    const ctx = this.ctx;
    clearInterval(this.timer);
    if (!ctx || ctx.state === 'suspended') return;
    if (this.out) {
      smooth(this.out.envelope.gain, 0, ctx.currentTime, 0.025);
      await new Promise(resolve => setTimeout(resolve, 165));
    }
    if (this.command === id) await ctx.suspend();
  }

  setParams(patch) {
    const p = this.params = mergeParams(this.params, patch);
    // Keep only parameters while paused. Build at most one fresh graph on resume.
    if (!this.out || this.ctx.state === 'suspended') return;
    const prev = this.activeParams;
    this.activeParams = p;
    if (p.volume !== prev.volume) smooth(this.out.master.gain, p.volume, this.ctx.currentTime, 0.035);
    if (prev.seed !== p.seed || prev.scene !== p.scene) {
      this.island.release();
      this.island = makeIsland(this.ctx, this.out.master, p);
    } else {
      this.island.update(p);
    }
  }

  setClip(buffer, level = 1) {
    this.clip = buffer ? { buffer, level: Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0 } : null;
    this.syncClip();
  }

  syncClip() {
    if (!this.out) return;
    const ctx = this.ctx;
    const track = this.clipTrack;
    const live = ctx.state === 'running';
    if (track && track.source.buffer === this.clip?.buffer) {
      if (live) smooth(track.bus.gain, this.clip.level, ctx.currentTime, 0.022);
      else track.bus.gain.setValueAtTime(this.clip.level, ctx.currentTime);
      return;
    }
    if (track) {
      if (live) smooth(track.bus.gain, 0, ctx.currentTime, 0.025);
      track.source.stop(ctx.currentTime + (live ? 0.2 : 0));
      this.clipTrack = null;
    }
    if (this.clip && live) this.clipTrack = playClip(ctx, this.out.master, this.clip, true);
  }

  setVolume(value) { this.setParams({ volume: value }); }
  getAnalyser() { return this.out?.analyser ?? null; }

  async record(seconds = 15, onProgress = () => {}) {
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 120) {
      throw new RangeError('录音时长应在 1 到 120 秒之间');
    }
    if (this.recording) throw new Error('正在生成上一段音频');
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!Offline) throw new Error('当前浏览器不支持离线音频导出，请使用新版浏览器');
    const p = { ...this.params };
    const clip = this.clip;
    const procedural = p.rain || p.tide || p.wind || p.melody;
    if (!p.volume || !(procedural || clip?.level)) {
      throw new Error('请调高音量，并至少打开一种声音');
    }
    let monitor;
    this.recording = true;
    try {
      onProgress(0);
      const rate = 44100;
      const ctx = new Offline(2, Math.round(seconds * rate), rate);
      const { master } = output(ctx, p.volume, seconds);
      if (procedural) makeIsland(ctx, master, p).schedule(seconds);
      if (clip?.level) playClip(ctx, master, clip, false);
      onProgress(0.04);
      monitor = setInterval(() => onProgress(0.04 + 0.9 * Math.min(1, ctx.currentTime / seconds)), 40);
      const buffer = await ctx.startRendering();
      clearInterval(monitor);
      onProgress(0.96);
      const blob = new Blob([encodeWav(buffer)], { type: 'audio/wav' });
      onProgress(1);
      return { blob, filename: 'TINGYU-' + p.scene + '-' + p.seed + '-' + seconds + 's.wav' };
    } finally {
      clearInterval(monitor);
      this.recording = false;
    }
  }

  dispose() {
    this.command++;
    clearInterval(this.timer);
    const ctx = this.ctx;
    this.ctx = this.island = this.out = null;
    this.clipTrack = this.clip = null;
    return ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve();
  }
}
