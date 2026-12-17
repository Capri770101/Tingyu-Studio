const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
// Compose a fresh, shareable template. Never carry an incoming note into a new card.
const payloadElement=$('#payload');
const card=JSON.parse(payloadElement.textContent);
payloadElement.textContent='null';
const original='<!doctype html>'+document.documentElement.outerHTML;
const storage='tingyu-mixes-v1';
let saved;
if(!card)try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
let state=restore(card || saved);
const desktop=location.hostname==='studio.tingyu.local';
let storageProblem=false;
let index=places.findIndex(p=>p.id===state.scene);
const audio=new SoundscapeAudio();
let activeClip=null;
const params=()=>({...state.mixes[index],volume:state.volume});
const names={rain:'细雨',melody:'旋律',volume:'总音量'};
const previous={};
let playing=false, elapsed=0, stamp=0, timerEnd=0, seconds=15, cardMode=false, toastJob, awayJob, revision=0;
const redraw=makeSky($('#weather'),$('#signal'),audio,()=>({playing,params:params()}));
function toast(message){
  clearTimeout(toastJob);
  $('#toast').textContent=message;
  $('#toast').classList.add('on');
  toastJob=setTimeout(()=>$('#toast').classList.remove('on'),2200);
}
function persist(){
  // Some browsers share file:// storage. Even after choosing Explore, a received
  // card is a guest session and must never replace the listener's saved mix.
  if (card)return;
  try{localStorage.setItem(storage,JSON.stringify(state))}catch{
    if(!storageProblem)toast('无法保存偏好，请及时备份作品');
    storageProblem=true;
  }
}
function makeControls(){
  for(const [i,p] of places.entries()){
    const b=document.createElement('button');
    b.setAttribute('aria-label',p.title);
    const img=new Image();
    img.src=$('#'+p.id).src;img.alt='';
    const tip=document.createElement('span');
    tip.className='tip';tip.textContent=p.title;
    b.append(img,tip);
    b.onclick=()=>tune(i);
    $('.scenes').append(b);
  }
  for (const key of [...parts,'volume']){
    const div=document.createElement('div');
    div.className='track';div.dataset.part=key;
    div.innerHTML='<div class="head"><button><i data-icon="'+key+'"></i><span></span></button><output for="'+key+'"></output></div><input id="'+key+'" type="range" min="0" max="100" step="1">';
    const input=div.querySelector('input');
    input.oninput=()=>level(key,Number(input.value)/100);
    div.querySelector('button').onclick=()=>{
      const value=params()[key];
      if (value>0)previous[key]=value;
      level(key,value>0?0:previous[key]||0.45);
    };
    $('#mixer').append(div);
  }
  $$('[data-icon]').forEach(el=>icon(el,el.dataset.icon));
}
function level(key,value){
  if(key==='volume')state.volume=value;
  else state.mixes[index][key]=value;
  updateMix();
}
function updateMix(){
  const p=params();
  audio.setParams(p);
  for(const div of $$('.track[data-part]')){
    const key=div.dataset.part;
    const value=Math.round(p[key]*100);
    const name=names[key];
    const b=div.querySelector('button'), slider=div.querySelector('input');
    slider.value=value;
    slider.style.setProperty('--progress',value+'%');
    slider.setAttribute('aria-label',name);
    slider.setAttribute('aria-valuetext',value+'%');
    div.querySelector('output').textContent=value+'%';
    div.querySelector('span').textContent=name;
    b.title=(value?'关闭':'开启')+name;
    b.setAttribute('aria-label',b.title);
    b.classList.toggle('quiet',!value);
    if(key==='volume')icon(div.querySelector('i'),value?'volume':'mute');
  }
  persist();redraw();
}
function showStation(){
  const p=places[index];
  $('#signed').hidden=!document.body.classList.contains('postcard')||!card?.author;
  $('#signed').textContent=$('#signed').hidden?'':'— '+card.author;
  names.tide=p.water;names.wind=p.air;
  $('#title').textContent=p.title;
  $('#number').textContent='0'+(index+1);
  $('#english').textContent=p.english;
  const received=document.body.classList.contains('postcard');
  $('#poem').textContent=received && card.message ? card.message:p.line;
  document.title=p.title+' · 听屿 TINGYU STUDIO';
  $$('#land img').forEach(img=>img.classList.toggle('active',img.id===p.id));
  $$('.scenes button').forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
    for (const node of $$('.caption,h1,#poem'))node.animate([{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:490,easing:'ease-out'});
  }
  updateMix();
}
function tune(i){
  i=(i+places.length)%places.length;
  if(i===index)return;
  $('#undo').hidden=true;
  beforeMix=beforeClip=null;
  index=i;state.scene=places[i].id;
  elapsed=0;stamp=performance.now();
  for(const k of parts)delete previous[k];
  showStation();tick();
}
function displayPlay(){
  const play=$('#play');
  const word=playing?'暂停':'播放';
  play.setAttribute('aria-label',word);play.title=word+' (空格)';
  icon(play.querySelector('i'),playing?'pause':'play');
  redraw();
}
async function setPlaying(want){
  if(want===playing)return true;
  const v=++revision;
  if(!want)elapsed+=(performance.now()-stamp)/1000;
  stamp=performance.now();playing=want;
  displayPlay();
  // Playback may be paused by the timer or tray while animation frames are suspended.
  if(!want&&clipPreviewing)stopClipPreview();
  try{
    if(want)await audio.start(params());
    else await audio.pause();
    if(v!==revision)return false;
    if(want&&(!state.volume||(!parts.some(k=>params()[k])&&!audio.clip?.level))) toast('请打开总音量和至少一种声音');
    return true;
  }catch(error){
    if(v===revision){playing=false;displayPlay();toast(error.message||'无法播放声音');}
    return false;
  }
}
function tick(){
  $('#time').textContent=clock(elapsed+(playing?(performance.now()-stamp)/1000:0));
  if(timerEnd && Date.now()>=timerEnd){
    timerEnd=0;
    setPlaying(false);
    toast('定时已结束，晚安');
  }
  const left=timerEnd?clock(Math.ceil((timerEnd-Date.now())/1000)):'';
  $('#timer span').textContent=left||'定时';
  $('#timer').classList.toggle('running',!!timerEnd);
  if($('#timerBox').open){
    $('#timerNote').textContent=timerEnd?'还剩 '+left+'，到时会自动暂停。':'选好时长后，电台会自动开始播放。';
    $('#cancelTimer').hidden=!timerEnd;
  }
}
async function setTimer(minutes){
  if(!Number.isInteger(minutes)||minutes<1||minutes>180)return;
  $('#timerBox').close();
  if(!await setPlaying(true))return;
  timerEnd=Date.now()+minutes*60000;tick();toast('将在 '+minutes+' 分钟后暂停');
}
function immersive(on){
  document.body.classList.toggle('immersive',on);
  $('#radio').inert=on;
  $('#leave').hidden=!on;
  if(desktop&&on&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});
  if(desktop&&!on&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  if(on){$('#leave').focus({preventScroll:true});wake();}
  else{$('#focus').focus({preventScroll:true});document.body.classList.remove('away');}
}
function wake(){
  if($('#leave').hidden)return;
  document.body.classList.remove('away');
  clearTimeout(awayJob);
  awayJob=setTimeout(()=>document.body.classList.add('away'),2500);
}
function showExport(isCard){
  cardMode=isCard;
  $('#shareClip').checked=false;
  $('#shareChoice').hidden=!activeClip?.level;
  $('#clipNotice').hidden=!activeClip?.level;
  $('#forCard').hidden=!cardMode;$('#forMusic').hidden=cardMode;
  $('#toCard').setAttribute('aria-pressed',String(cardMode));
  $('#toMusic').setAttribute('aria-pressed',String(!cardMode));
  $('#download span').textContent=isCard?'下载声音明信片':'下载 WAV';
  $('#error').textContent='';
  preview();
}
function preview(){
  const p=places[index];
  $('#mini small').textContent=cardMode&&$('#author').value.trim()?'— '+$('#author').value.trim():'';
  $('#mini strong').textContent=p.title;
  $('#mini span').textContent=cardMode?$('#message').value.trim()||p.line:p.english.toUpperCase()+'  /  '+seconds+' 秒';
  $('#mini').style.backgroundImage='linear-gradient(90deg,#081c31a8,transparent),url("'+$('#'+p.id).src+'")';
}
function download(blob,name){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
async function saveFile(){
  const btn=$('#download'), status=btn.querySelector('span');
  const place=places[index];
  const asCard=cardMode;
  const p=params();
  const includeClip=activeClip?.level>0&&(!asCard||$('#shareClip').checked);
  if(asCard&&!includeClip&&activeClip?.level&&!parts.some(k=>p[k]>0)){
    $('#error').textContent='只有录音在播放。请勾选附上录音，或先打开风景里的声音。';return;
  }
  if (!state.volume || (!parts.some(k=>p[k]>0)&&!includeClip)){
    $('#error').textContent='请调高总音量，并至少打开一种声音。';return;
  }
  $('#error').textContent='';
  const actions=$$('#saveBox button,#message,#author');
  actions.forEach(b=>b.disabled=true);
  try{
    if(asCard){
      const data=restore();
      data.scene=place.id;data.volume=state.volume;
      data.mixes[index]=state.mixes[index];
      if(includeClip)data.recording={wav:clipBase64(selectedWav(activeClip)),level:activeClip.level};
      data.author=$('#author').value.trim().slice(0,20);
      data.message=$('#message').value.trim().slice(0,42);
      const tag='<script id="payload" type="application/json">';
      const markup=original.replace(tag+'null<',()=>tag+safePayload(data)+'<');
      if(markup===original)throw new Error('无法写入明信片，请尝试导出音频。');
      download(new Blob([markup],{type:'text/html;charset=utf-8'}),'听屿-'+place.title+'-明信片.html');
    }else{
      const result=await audio.record(seconds,v=>status.textContent='正在合成 '+Math.round(v*100)+'%');
      download(result.blob,result.filename);
    }
    $('#shareClip').checked=false;
    $('#saveBox').close();
    toast(asCard?'声音明信片已生成':'WAV 已生成');
  }catch(error){$('#error').textContent=error.message||'导出失败，请重试';}
  finally{
    actions.forEach(b=>b.disabled=false);
    status.textContent=cardMode?'下载声音明信片':'下载 WAV';
  }
}
makeControls();
document.body.classList.toggle('postcard',Boolean(card));
showStation();
$('#prev').onclick=()=>tune(index-1);
$('#next').onclick=()=>tune(index+1);
$('#play').onclick=()=>setPlaying(!playing);
$('#reset').onclick=()=>{
  rememberMix();state.mixes[index]=initial(index);updateMix();toast('已恢复当前频道的原始混音');
};
$('#shuffle').onclick=()=>{
  rememberMix();state.mixes[index]=randomMix(index);updateMix();toast('已换一段新旋律和混音');
};
$('#timer').onclick=()=>{$('#timerBox').showModal();tick();};
$$('[data-min]').forEach(b=>b.onclick=()=>setTimer(Number(b.dataset.min)));
$('#minutes').onsubmit=e=>{e.preventDefault();setTimer(Number($('#mins').value));};
$('#cancelTimer').onclick=()=>{timerEnd=0;tick();$('#timerBox').close();toast('已取消定时');};
$('#focus').onclick=()=>immersive(true);
$('#leave').onclick=()=>immersive(false);
window.addEventListener('pointermove',wake,{passive:true});
window.addEventListener('pointerdown',wake,{passive:true});
$('#save').onclick=()=>{
  $('#message').placeholder=places[index].line;
  showExport(false);$('#saveBox').showModal();
};
$('#toCard').onclick=()=>showExport(true);
$('#toMusic').onclick=()=>showExport(false);
$('#message').oninput=preview;
$('#author').oninput=preview;
$$('[data-sec]').forEach(b=>b.onclick=()=>{
  seconds=Number(b.dataset.sec);
  $$('[data-sec]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
  preview();
});
$('#download').onclick=saveFile;
$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$$('dialog').forEach(d=>d.onclick=e=>{
  if(e.target!==d||$('#download').disabled||$('#confirmSave').disabled)return;
  const r=d.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
});
$('#explore').onclick=()=>{
  document.body.classList.remove('postcard');
  showStation();$('#play').focus();
};
window.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&!document.body.matches('.immersive,.postcard')&&!$('dialog[open]')){
    event.preventDefault();$('#collect').click();return;
  }
  if(event.ctrlKey||event.altKey||event.metaKey||event.repeat||$('dialog[open]'))return;
  if(event.target.matches('input,textarea'))return;
  const key=event.key;
  if(key==='Escape'&&!$('#leave').hidden){immersive(false);return;}
  if(key.toLowerCase()==='f'){immersive($('#leave').hidden);return;}
  if(key===' ' && (!event.target.closest('button') || event.target.closest('#play'))){
    event.preventDefault();setPlaying(!playing);
  }
  if(document.body.classList.contains('postcard'))return;
  if(!card&&key.toLowerCase()==='l'&&$('#leave').hidden){$('#library').click();return;}
  if(key==='ArrowLeft'||key==='ArrowRight'){
    event.preventDefault();tune(index+(key==='ArrowLeft'?-1:1));
  }
});
document.addEventListener('visibilitychange',tick);
setInterval(tick,300);
