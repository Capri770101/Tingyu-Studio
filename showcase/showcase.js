// The waveform comes from the same 30-second mix as the preview audio.
const el = selector => document.querySelector(selector);
const audio = el('#audio');
const seek = el('#seek');
const toggle = el('#toggle');
const tracks = [...document.querySelectorAll('[data-track]')];
let scene = 'coast';

function drawBars() {
  const levels = peaks[scene];
  el('#bars').replaceChildren(...levels.map((level, i) => {
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bar.setAttribute('x', i * 4 + 1);
    bar.setAttribute('y', (100 - level) / 2);
    bar.setAttribute('width', 2.3);
    bar.setAttribute('height', level);
    bar.setAttribute('rx', 1);
    return bar;
  }));
}

function updateTime() {
  const seconds = Math.min(audio.currentTime, 30);
  const text = '00:' + String(Math.floor(seconds)).padStart(2, '0');
  el('#elapsed').textContent = text;
  seek.value = seconds;
  seek.setAttribute('aria-valuetext', text + ' / 00:30');
  const bars = el('#bars').children;
  for (let i = 0; i < bars.length; i++) {
    bars[i].classList.toggle('heard', i < seconds / 30 * bars.length);
  }
}

function updatePlay() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('playing', playing);
  toggle.setAttribute('aria-label', (playing ? '暂停' : '试听') + el('#name').textContent);
}

function reportError() {
  el('#warning').textContent = '音频未能播放。请完整解压网页包，或直接进入工作室。';
}

async function play() {
  el('#warning').textContent = '';
  try {
    await audio.play();
  } catch (error) {
    // Switching tracks can cancel a previous play request.
    if (error.name !== 'AbortError') reportError();
  }
}

tracks.forEach((button, index) => button.addEventListener('click', () => {
  if (button.dataset.track === scene) return;
  const resume = !audio.paused && !audio.ended;
  scene = button.dataset.track;
  document.body.dataset.scene = scene;
  const title = button.querySelector('b').textContent;
  el('#name').textContent = title;
  el('#song').textContent = '试听 · ' + title;
  el('#english').textContent = button.dataset.title;
  el('#number').textContent = '0' + (index + 1);
  el('#art').src = button.querySelector('img').src;
  tracks.forEach(track => track.setAttribute('aria-pressed', track === button));
  el('#warning').textContent = '';
  audio.src = 'media/' + scene + '.mp3';
  audio.load();
  drawBars();
  updateTime();
  updatePlay();
  if (resume) play();
}));

toggle.addEventListener('click', () => audio.paused ? play() : audio.pause());
seek.addEventListener('input', () => {
  audio.currentTime = seek.valueAsNumber;
  updateTime();
});
audio.addEventListener('timeupdate', updateTime);
audio.addEventListener('pause', updatePlay);
audio.addEventListener('play', updatePlay);
audio.addEventListener('ended', () => {
  audio.currentTime = 0;
  updateTime();
  updatePlay();
});
audio.addEventListener('error', reportError);
window.addEventListener('pagehide', () => audio.pause());
drawBars();
updateTime();

const steps = [...document.querySelectorAll('[data-shot]')];
const shot = el('#shot');
steps.forEach(button => button.addEventListener('click', () => {
  steps.forEach(item => item.setAttribute('aria-pressed', item === button));
  shot.src = '../docs/' + button.dataset.shot + '.jpg';
  shot.alt = button.dataset.alt;
}));

const zoom = el('#zoom');
el('.preview').addEventListener('click', () => {
  el('#zoom img').src = shot.src;
  el('#zoom img').alt = shot.alt;
  zoom.showModal();
});
el('#zoom button').addEventListener('click', () => zoom.close());
zoom.addEventListener('click', event => {
  if (event.target === zoom) zoom.close();
});

// A file: page already ships with the single-file studio, which Chrome
// may open instead of downloading when accessed from a different path.
if (location.protocol === 'file:') {
  const tip = document.createElement('p');
  tip.className = 'local';
  tip.textContent = '单文件版在解压目录的 index.html。';
  el('.download').replaceWith(tip);
}
