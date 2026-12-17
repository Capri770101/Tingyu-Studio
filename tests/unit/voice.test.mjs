import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, parts } from '../../src/core/state.js';
import { interpret } from '../../src/core/voice.js';

test('scene descriptions select their own sound palette and honor specific changes', () => {
  const mix = interpret('到松林听小雨，关掉旋律', initial(0));
  assert.deepEqual(mix, { ...initial(1), rain: .22, melody: 0 });
  assert.equal(interpret('月光沙丘，夜风强一点', mix).scene, 'dunes');
  assert.equal(interpret('去海边看落日', mix).scene, 'coast');
});

test('partial commands preserve the custom seed, scene and untouched channels', () => {
  const mix = Object.freeze({ ...initial(1), seed: 32331, rain: .64, tide: .47 });
  const changed = interpret('雨再小一点，松风大一点', mix);
  assert.ok(changed.rain < mix.rain && changed.wind > mix.wind);
  assert.deepEqual(changed, { ...mix, rain: changed.rain, wind: changed.wind });
  assert.notEqual(interpret('森林', mix), mix);
  assert.deepEqual(interpret('森林', mix), mix);
});

test('moods allow explicit overrides in either order', () => {
  const sleep = interpret('睡前想听海浪，不要音乐，海风调到 １５％', initial(0));
  assert.ok(sleep.tempo < initial(0).tempo);
  assert.equal(sleep.melody, 0);
  assert.equal(sleep.wind, .15);
  const focus = interpret('溪流 60%，关掉音乐，适合专注工作的森林', initial(2));
  assert.equal(focus.scene, 'forest');
  assert.equal(focus.tide, .6);
  assert.equal(focus.melody, 0);
});

test('group controls, isolation and turning channels back on', () => {
  const rain = interpret('只想听雨声', initial(2));
  assert.ok(rain.rain > 0);
  assert.deepEqual([rain.tide, rain.wind, rain.melody], [0, 0, 0]);
  const next = interpret('雨声关掉，打开夜风和沙浪', rain);
  assert.equal(next.rain, 0);
  assert.ok(next.wind > 0 && next.tide > 0 && next.melody === 0);
  assert.equal(interpret('不要风声和音乐', initial(0)).wind, 0);
  assert.equal(interpret('不要风声和音乐', initial(0)).melody, 0);
});

test('relative adjustments clamp levels, keep tempo separate and support percentages', () => {
  const mix = interpret('雨声 -10%，风声 90%，潮汐调到100%，节奏慢一点', initial(0));
  const next = interpret('海风再大一点，海浪+10%，慢一点', mix);
  assert.equal(next.rain, 0);
  assert.equal(next.wind, 1);
  assert.equal(next.tide, 1);
  assert.ok(next.tempo < mix.tempo && mix.tempo < initial(0).tempo);
  for (const key of [...parts, 'tempo']) assert.ok(next[key] >= 0 && next[key] <= 1);
});

test('unrecognized prompts return null', () => {
  for (const text of ['', '  ', null, '这是什么风格', '天气预报说明天会下雨吗', '给我讲个故事', '鸟鸣', '画一张浪漫的海报', '雨'.repeat(10000)]) {
    assert.equal(interpret(text, initial(0)), null);
  }
});

test('direct and relative levels are distinct, including written percentages', () => {
  const mix = interpret('雨声调到百分之三十五，风声降低到10%，把音乐开到一半', initial(1));
  assert.equal(mix.rain, .35);
  assert.equal(mix.wind, .1);
  assert.equal(mix.melody, .5);
  const changed = interpret('雨声减少10%，风声再加大20%，旋律慢一点', mix);
  assert.equal(changed.rain, .25);
  assert.equal(changed.wind, .3);
  assert.equal(changed.melody, .5);
  assert.ok(changed.tempo < mix.tempo);
});

test('consecutive descriptions apply independently even without punctuation', () => {
  const storm = interpret('大风大雨', initial(0));
  assert.ok(storm.wind > .7 && storm.rain > .7);
  const calm = interpret('微风小雨不要音乐', storm);
  assert.ok(calm.wind < .3 && calm.rain < .3 && !calm.melody);
});

test('showing the control label 细雨 in a command does not override mute or intensity', () => {
  for (const prompt of ['关掉细雨', '不要小雨', '不想听大雨', '去掉细雨和微风']) {
    assert.equal(interpret(prompt, initial(1)).rain, 0, prompt);
  }
  assert.equal(interpret('关闭微风', initial(0)).wind, 0);
  assert.equal(interpret('来点小雨', initial(0)).rain, .22);
  assert.equal(interpret('想听大雨', initial(1)).rain, .78);
});

test('a recording can be isolated, muted or balanced with the soundscape', () => {
  const base = initial(0);
  assert.equal(interpret('只听录音', base), null);
  assert.deepEqual(interpret('只听录音', base, .48),
    { ...base, tide: 0, wind: 0, rain: 0, melody: 0, clipLevel: .48 });
  assert.equal(interpret('只听海浪', base, .55).clipLevel, 0);
  const duet = interpret('只听录音和小雨', base, .38);
  assert.ok(duet.rain > 0 && duet.clipLevel === .38 && !duet.melody && !duet.wind && !duet.tide);
  assert.equal(interpret('关掉录音', base, .33).clipLevel, 0);
  assert.equal(interpret('录音大一点', base, .33).clipLevel, .48);
  assert.equal(interpret('录音调到 30%，关掉旋律', base, .6).clipLevel, .3);
  assert.equal(interpret('到松林听小雨', base, .22).clipLevel, .22);
  assert.equal(interpret('到松林听小雨', base, 0).clipLevel, 0);
  assert.equal(interpret('打开录音', base, 0).clipLevel, .42);
});
