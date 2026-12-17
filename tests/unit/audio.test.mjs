import test from 'node:test';
import assert from 'node:assert/strict';
import { SoundscapeAudio, encodeWav, makeLoopBuffer } from '../../src/audio/audio.js';

function sample(...channels) {
  return {
    numberOfChannels: channels.length, length: channels[0].length, sampleRate: 44100,
    getChannelData: channel => Float32Array.from(channels[channel]),
  };
}

test('WAV stores stereo PCM format, byte counts and interleaved channels', () => {
  const file = Buffer.from(encodeWav(sample([0, 1, -1], [-0.5, 0.5, 0])));
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  assert.equal(file.readUInt32LE(4), file.length - 8);
  assert.equal(file.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(file.readUInt32LE(16), 16);
  assert.equal(file.readUInt16LE(20), 1);
  assert.equal(file.readUInt16LE(22), 2);
  assert.equal(file.readUInt32LE(24), 44100);
  assert.equal(file.readUInt32LE(28), 176400);
  assert.equal(file.readUInt16LE(32), 4);
  assert.equal(file.readUInt16LE(34), 16);
  assert.equal(file.toString('ascii', 36, 40), 'data');
  assert.equal(file.readUInt32LE(40), 12);
  assert.equal(file.length, 56);
  assert.deepEqual([44, 46, 48, 50, 52, 54].map(i => file.readInt16LE(i)),
    [0, -16384, 32767, 16384, -32768, 0]);
});

test('PCM conversion saturates overload, avoids wraparound, and silences NaN', () => {
  const file = Buffer.from(encodeWav(sample([2.1, -3, NaN, 0.5])));
  assert.equal(file.readUInt16LE(22), 1);
  assert.deepEqual([44, 46, 48, 50].map(i => file.readInt16LE(i)), [32767, -32768, 0, 16384]);
  assert.throws(() => encodeWav(sample([])), RangeError);
  assert.throws(() => encodeWav(sample([0], [0], [0])), RangeError);
});

test('Offline export validates duration before allocating and reports missing Web Audio', async () => {
  const radio = new SoundscapeAudio();
  for (const duration of [NaN, 0, Infinity, 121]) {
    await assert.rejects(radio.record(duration), RangeError);
  }
  if (!globalThis.OfflineAudioContext && !globalThis.webkitOfflineAudioContext) {
    await assert.rejects(radio.record(), /离线音频导出/);
  }
  assert.equal(radio.getAnalyser(), null);
  await radio.pause();
  await radio.dispose();
});

test('loop overlap keeps the seam adjacent and discards samples outside the selection', t => {
  const old = globalThis.AudioBuffer;
  t.after(() => { if (old) globalThis.AudioBuffer = old; else delete globalThis.AudioBuffer; });
  globalThis.AudioBuffer = class {
    constructor(options) {
      Object.assign(this, options);
      this.channels = Array.from({ length: this.numberOfChannels }, () => new Float32Array(this.length));
    }
    getChannelData(i) { return this.channels[i]; }
  };
  const left = Float32Array.from({ length: 44100 * 3 }, (_, i) =>
    i < 44100 || i >= 88200 ? 1 : (i - 44100) / 44100 - 0.5);
  const right = Float32Array.from(left, x => -x);
  const src = sample(left, right);
  const loop = makeLoopBuffer(src, 1, 2);
  assert.equal(loop.numberOfChannels, 2);
  assert.equal(loop.sampleRate, 44100);
  assert.equal(loop.length, 44100 - 3528);
  const l = loop.getChannelData(0);
  const r = loop.getChannelData(1);
  assert.equal(l[0], left[44100 + 3528]);
  assert.equal(l.at(-1), left[44100 + 3527]);
  assert.ok(l.every((value, i) => Math.abs(value) <= 0.5 && value === -r[i]));
  assert.ok(l.every((value, i) => Math.abs(value - l.at(i - 1)) < 0.001));
  const tiny = makeLoopBuffer(sample(left), 0, 0.01);
  assert.equal(tiny.length, 441 - Math.floor(441 / 8));
  assert.ok(tiny.getChannelData(0).every(value => value === 1));
  assert.throws(() => makeLoopBuffer(src, 2, 1), RangeError);
  assert.throws(() => makeLoopBuffer(src, 0, NaN), RangeError);
  assert.throws(() => makeLoopBuffer(null, 0, 1), RangeError);
});

test('clip level can be set before playback and is independent of the channel', async () => {
  const radio = new SoundscapeAudio();
  const clip = sample([0, 0.3, 0]);
  radio.setClip(clip, 2);
  assert.equal(radio.clip.level, 1);
  radio.setClip(clip, 0.42);
  radio.setParams({ scene: 'dunes', seed: 953 });
  assert.equal(radio.clip.level, 0.42);
  assert.equal(radio.clip.buffer, clip);
  radio.setClip(clip, NaN);
  assert.equal(radio.clip.level, 0);
  radio.setClip(null);
  assert.equal(radio.clip, null);
  await radio.dispose();
});
