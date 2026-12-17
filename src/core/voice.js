import { places, initial, parts } from './state.js';

// The text stays on this device. Explicit track settings take precedence over moods.
const soundPlaces = [
  ['coast', /海岬|海边|海岸|海滩|沙滩|海岛|海湾|大海|海上|海面|海洋|落日|日落|灯塔/],
  ['forest', /松林|森林|树林|林间|林中|山林|木屋|雨林|林子|山谷/],
  ['dunes', /沙丘|沙漠|大漠|荒漠|戈壁|月光|星空/]
];
const soundMoods = [
  [/睡前|助眠|睡眠|睡觉|入睡|午睡|催眠|想睡|困了|睡个觉/, { tide: .32, wind: .16, melody: .15, tempo: .14 }],
  [/专注|集中注意力|心流|读书|学习|阅读|看书|写作|工作(?!报告|了|日)|办公|编程|自习|写代码/, { tide: .38, wind: .22, melody: .24, tempo: .46 }],
  [/放松|冥想|静心|发呆|舒缓/, { tide: .46, wind: .25, melody: .38, tempo: .25 }]
];
const soundTracks = {
  tide: '潮汐|海浪|浪花|浪声|海潮|潮声|小溪|溪流|溪水|溪声|流水|水声|河流|沙浪|波涛|波浪|浪(?!漫|费)',
  wind: '海风|松风|夜风|吹风|风(?!景|格|光|险|筝|扇)',
  rain: '下雨|降雨|雨滴|雨水|雨(?!衣|伞|鞋|林)',
  melody: '旋律|音乐|乐曲|琴声|钢琴|乐器|配乐|曲子|乐声',
  clipLevel: '录音|录制的声音',
  tempo: '节奏|速度|节拍|曲速'
};
const soundNames = Object.values(soundTracks).join('|');
const soundKeys = Object.entries(soundTracks).map(([key, names]) => [key, new RegExp('^(?:' + names + ')$')]);
// Keep descriptive track labels intact when an explicit control precedes them.
const soundLabel = '(?:细雨|小雨|大雨|中雨|暴雨|微风|大风|轻音乐)';
const soundTrack = '(?:' + soundLabel + '|' + soundNames + ')(?:的?声音?)?(?:的?音量)?';
const soundGroup = soundTrack + '(?:(?:和|跟|与|还有|、)' + soundTrack + ')*';
const soundOff = '不要有|不需要|不想听|不想要|不要听|别放|别加|没有|不要|去掉|关闭|关掉|关了|关上|取消|停掉|去除|静音|关|无|没';
const soundDown = '减少|减弱|减小|降低|调低|调小|减慢|放慢|调慢|少|减|弱|轻|小|低|慢|柔和|安静|淡';
const soundUp = '增加|增强|加大|调大|调高|加快|调快|提高|多|加|强|大|高|快|响|重';
const soundStep = '(?:一?点点?儿?|一些|些|一点儿)?';
const soundBefore = [
  soundOff, '开启|打开|加上|来点|来点儿|放点|想听|要听|播放|开|有',
  '最大|最小|暴|瓢泼大|倾盆大|细|微|中|柔|狂|毛毛|蒙蒙细|轻轻的|轻柔的|一点点|一点',
  '(?:再|稍微)?(?:' + soundDown + '|' + soundUp + ')' + soundStep
].join('|');
const soundAfter = [
  '(?:调到|改到|调成|调至|设为|设成|设置为|开到|降低到|提高到|减到|加到|到|为)?(?:最大|最小|一半|(?:百分之)?[+-]?\\d+%?)',
  '不要太大|别太大|不要太响|别太响|全开|适中|静音|停了',
  '(?:再|稍微|调|更|变)?(?:' + soundDown + '|' + soundUp + ')(?:\\d+%?|' + soundStep + ')(?!' + soundTrack + ')',
  '(?:' + soundOff + '|打开|开启|开)(?!' + soundTrack + ')'
].join('|');
const soundCommand = new RegExp('(' + soundBefore + ')?(' + soundGroup + ')(?:都|一起)?(' + soundAfter + ')?', 'g');
const soundDecrease = new RegExp(soundDown);
const soundIncrease = new RegExp(soundUp);
const soundMuted = new RegExp('^(?:' + soundOff + '|停了)$');

function soundPercent(_, value) {
  if (value === '一百') return '100%';
  const digit = x => '零一二三四五六七八九'.indexOf(x);
  if (!value.includes('十')) return digit(value) + '%';
  const [tens, ones] = value.split('十');
  return ((tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0)) + '%';
}

function soundLevel(action, value, fallback) {
  const number = action.match(/[+-]?\d+/);
  if (number) {
    const target = Number(number[0]) / 100;
    if (/^[+-]/.test(number[0])) return value + target;
    if (/到|为|至|成/.test(action)) return target;
    if (soundDecrease.test(action)) return value - target;
    if (soundIncrease.test(action)) return value + target;
    return target;
  }
  if (/不要太|别太/.test(action)) return .2;
  if (soundMuted.test(action)) return 0;
  if (/最大|全开/.test(action)) return 1;
  if (/最小/.test(action)) return .05;
  if (/暴|狂|瓢泼|倾盆/.test(action)) return .95;
  if (/一半|中/.test(action)) return .5;
  if (/^(细|微|柔|毛毛|蒙蒙细|轻|小|淡|弱|轻轻的|轻柔的|一点点|一点)$/.test(action)) return .22;
  if (/^(大|强|重)$/.test(action)) return .78;
  const delta = action.includes('点点') ? .06 : .15;
  if (soundDecrease.test(action)) return value - delta;
  if (soundIncrease.test(action)) return value + delta;
  return value || fallback || .42;
}

export function interpret(text, currentMix, clipLevel) {
  if (typeof text !== 'string' || text.length > 512) return null;
  const input = text.normalize('NFKC').replace(/\s+/g, '')
    .replace(/百分之(一百|[一二三四五六七八九]?十[一二三四五六七八九]?|[零一二三四五六七八九])/g, soundPercent)
    .replace(/(来点儿?|打开|开启|想听|播放|要听|有)(?=细雨|小雨|大雨|中雨|暴雨|微风|大风|轻音乐)/g, (word, _, i, sentence) =>
      /不|没|无|别/.test(sentence[i - 1] || '') ? word : '')
    .replace(/风雨交加/g, '大风，大雨');
  if (!input || /天气预报|下雨[吗么]|雨伞|几点了/.test(input)) return null;
  const scene = soundPlaces.find(([, pattern]) => pattern.test(input))?.[0];
  const index = places.findIndex(p => p.id === (scene || currentMix?.scene));
  const defaults = initial(Math.max(index, 0));
  const mix = currentMix?.scene === defaults.scene ? { ...currentMix } : { ...defaults };
  // The local recording follows the listener across channels. The caller
  // separates its level from the landscape before persisting preferences.
  const withClip = Number.isFinite(clipLevel);
  if (withClip) mix.clipLevel = clipLevel;
  const tracks = withClip ? [...parts, 'clipLevel'] : parts;
  const mood = soundMoods.find(([pattern]) => pattern.test(input));
  if (mood) Object.assign(mix, mood[1]);
  let recognized = !!(scene || mood);
  const clampLevel = value => Math.min(100, Math.max(0, Math.round(value * 100))) / 100;
  const only = /只(?:想听|想要|需要|保留|留下|听|要|留|有|放)/.test(input);
  const mentioned = new Set();
  for (const clause of input.split(/[,。;!?！？，]|然后|但是|不过/)) {
    let hasTrack = false;
    for (const [, before, group, after] of clause.matchAll(soundCommand)) {
      const instruction = after || before || '';
      for (const [name] of group.matchAll(new RegExp(soundNames, 'g'))) {
        let key = soundKeys.find(([, pattern]) => pattern.test(name))[0];
        if (key === 'clipLevel' && !withClip) return null;
        if (key === 'melody' && /快|慢/.test(instruction)) key = 'tempo';
        if (!instruction && key === 'tempo') continue;
        mentioned.add(key);
        mix[key] = clampLevel(soundLevel(instruction, mix[key], defaults[key]));
        hasTrack = recognized = true;
      }
    }
    if (hasTrack) continue;
    const tempo = clause.match(/(?:再|稍微|更)?(?:快|慢)一?点点?|加快|放慢|减慢|快些|慢些/);
    if (tempo) {
      mix.tempo = clampLevel(soundLevel(tempo[0], mix.tempo, defaults.tempo));
      recognized = true;
    }
    if (/安静一?点|轻一?点|小声一?点|声音小一?点|柔和一?点/.test(clause)) {
      for (const key of tracks) mix[key] = clampLevel(mix[key] * .7);
      recognized = true;
    }
  }
  if (only && tracks.some(key => mentioned.has(key))) {
    for (const key of tracks) if (!mentioned.has(key)) mix[key] = 0;
  }
  return recognized ? mix : null;
}
