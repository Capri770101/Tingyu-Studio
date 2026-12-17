// The active loop is independent of channel presets. Opening an editor creates
// a draft. Preview temporarily replaces the live loop until Apply or Cancel.
const clipBox=$('#clipBox');
const clipTrack=document.createElement('div');
clipTrack.id='clipTrack';clipTrack.className='track';clipTrack.hidden=true;
clipTrack.innerHTML='<div class="head"><button id="clipMute"><i></i><span>录音</span></button><output for="clipLevel"></output></div><input type="range" min="0" max="100" id="clipLevel" aria-label="录音音量">';
$('#mixer').insertBefore(clipTrack,$('[data-part="volume"]'));
icon($('#clipMute i'),'recording');
let clipDraft=null,clipPeaks=[],clipRevision=0,clipPreviewing=false,wasOn=false,previewStart=0;
let previewFrame=0;
let clipHandle='',previousLevel=.55;
function attachClip(clip){
  if(clip?.source!==activeClip?.source)previousLevel=clip?.level||.55;
  else if(activeClip?.level&&!clip?.level)previousLevel=activeClip.level;
  activeClip=clip;
  audio.setClip(clip?.buffer||null,clip?.level||0);
  clipTrack.hidden=!clip;
  $('#mixer').classList.toggle('withClip',!!clip);
  const label=clip?'编辑录音':'导入录音';
  $('#clipButton span').textContent=label;
  $('#clipButton').title=label;
  $('#clipButton').setAttribute('aria-label',label);
  $('#clipButton').classList.toggle('loaded',!!clip);
  if(clip){
    const pct=Math.round(100*clip.level);
    $('#clipLevel').value=pct;
    $('#clipLevel').style.setProperty('--progress',pct+'%');
    $('#clipLevel').setAttribute('aria-valuetext',pct+'%');
    $('#clipTrack output').textContent=pct+'%';
    $('#clipMute').classList.toggle('quiet',!pct);
    $('#clipMute').title=pct?'关闭录音':'开启录音';
    $('#clipMute').setAttribute('aria-label',$('#clipMute').title);
  }
}
$('#clipLevel').oninput=e=>{if(activeClip)attachClip({...activeClip,level:Number(e.target.value)/100});};
$('#clipMute').onclick=()=>{
  if(!activeClip)return;
  attachClip({...activeClip,level:activeClip.level?0:previousLevel});
};
function measureClip(source){
  const count=200;
  const result=new Float32Array(count);
  let peak=.001;
  for(let i=0;i<source.numberOfChannels;i++){
    const track=source.getChannelData(i);
    for(let j=0;j<count;j++){
      let m=0;
      for(let k=Math.floor(j*track.length/count),end=Math.floor((j+1)*track.length/count);k<end;k++)m=Math.max(m,Math.abs(track[k]));
      result[j]=Math.max(m,result[j]);peak=Math.max(m,peak);
    }
  }
  return result.map(v=>Math.pow(v/peak,.71));
}
function paintClip(){
  if(!clipDraft)return;
  const {source,start,end}=clipDraft;
  const canvas=$('#clipWave'),ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height;
  const a=start/source.duration*w,b=end/source.duration*w;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#fed3a415';ctx.fillRect(a,0,b-a,h);
  ctx.lineCap='round';ctx.lineWidth=3.1;
  for(let i=0;i<clipPeaks.length;i++){
    const x=(i+.5)*w/clipPeaks.length;
    const v=Math.max(1.3,clipPeaks[i]*(h*.4));
    ctx.strokeStyle=x>=a&&x<=b?'#ffd19a':'#76939b';
    ctx.beginPath();ctx.moveTo(x,h/2-v);ctx.lineTo(x,h/2+v);ctx.stroke();
  }
  for(const x of [Math.max(3,a),Math.min(w-3,b)]){
    ctx.fillStyle='#ffe8c6';ctx.fillRect(x-2,0,4,h);
    ctx.beginPath();ctx.roundRect(Math.min(w-15,Math.max(1,x-7)),h/2-21,14,42,5);ctx.fill();
  }
}
function refreshDraft(){
  const {source,start,end,level}=clipDraft;
  $('#clipSpan').textContent='选中 '+(end-start).toFixed(1)+' 秒';
  $('#clipInfo').textContent='共 '+source.duration.toFixed(1)+' 秒 · '+(source.numberOfChannels===1?'单声道':'立体声');
  for(const [id,value] of [['clipStart',start],['clipEnd',end],['clipGain',Math.round(100*level)]]){
    const el=$('#'+id);
    const limit=id==='clipGain'?100:Math.floor(source.duration*10+.00001)/10;
    el.max=limit;el.value=value;
    el.style.setProperty('--progress',100*value/limit+'%');
    const text=id==='clipGain'?value+'%':value.toFixed(1)+' 秒';
    el.setAttribute('aria-valuetext',text);
    el.nextElementSibling.textContent=text;
  }
  paintClip();
}
function showDraft(clip){
  clipDraft=clip?{...clip,buffer:null}:null;
  $('#clipEmpty').hidden=!!clip;$('#clipEditor').hidden=!clip;
  $('#clipError').textContent='';
  $('#clipRemove').hidden=!activeClip;
  if(!clip)return;
  $('#clipName').textContent=clip.label;
  $('#clipApply').textContent=activeClip?'更新并播放':'加入并播放';
  clipPeaks=measureClip(clip.source);refreshDraft();
}
function showClipBox(){
  if(clipBox.open)return;
  showDraft(activeClip);clipBox.showModal();
}
$('#clipButton').onclick=showClipBox;
$('#clipBrowse').onclick=$('#clipReplace').onclick=()=>$('#clipFile').click();
function previewButton(on){
  cancelAnimationFrame(previewFrame);
  clipPreviewing=on;
  $('#clipPreview span').textContent=on?'停止试听':'试听混音';
  icon($('#clipPreview i'),on?'pause':'play');
  $('#clipCursor').hidden=!on;
}
function stopClipPreview(){
  if(!clipPreviewing)return;
  previewButton(false);
  if(!wasOn)setPlaying(false);
  audio.setClip(activeClip?.buffer||null,activeClip?.level||0);
}
function updateCaret(){
  if(!clipPreviewing||!clipDraft)return;
  if(!playing){stopClipPreview();return;}
  const time=audio.ctx.currentTime-previewStart;
  $('#clipCursor').style.left=(clipDraft.start+time%clipDraft.buffer.duration)*100/clipDraft.source.duration+'%';
  previewFrame=requestAnimationFrame(updateCaret);
}
function getLoop(){
  const d=clipDraft;
  if(!d.buffer)d.buffer=makeLoopBuffer(d.source,d.start,d.end);
  return d;
}
$('#clipPreview').onclick=async()=>{
  if(clipPreviewing){stopClipPreview();return;}
  if(!state.volume||!clipDraft.level){$('#clipError').textContent='请调高录音音量和总音量。';return;}
  $('#clipError').textContent='';
  const d=getLoop();wasOn=playing;
  audio.setClip(d.buffer,d.level);previewButton(true);
  if(await setPlaying(true)){
    if(clipPreviewing&&clipDraft===d){previewStart=audio.ctx.currentTime;updateCaret();}
  }else stopClipPreview();
};
function setBoundary(which,value){
  if(!clipDraft)return;
  stopClipPreview();
  const d=clipDraft;
  const total=Math.floor(d.source.duration*10+.00001);
  let a=Math.round(d.start*10),b=Math.round(d.end*10);
  const n=Math.round(value*10);
  if(which==='clipStart'){
    a=Math.max(0,Math.min(total-5,n));b=Math.min(a+600,Math.max(a+5,b));
  }else{
    b=Math.max(5,Math.min(total,n));a=Math.max(b-600,Math.min(b-5,a));
  }
  d.start=a/10;d.end=b/10;d.buffer=null;refreshDraft();
}
for(const el of [$('#clipStart'),$('#clipEnd')])el.oninput=()=>setBoundary(el.id,Number(el.value));
$('#clipGain').oninput=e=>{
  $('#clipError').textContent='';
  clipDraft.level=Number(e.target.value)/100;
  if(clipPreviewing)audio.setClip(clipDraft.buffer,clipDraft.level);
  refreshDraft();
};
function pointerSeconds(e){
  const bounds=$('#clipWave').getBoundingClientRect();
  return (e.clientX-bounds.left)/bounds.width*clipDraft.source.duration;
}
$('#clipWave').onpointerdown=e=>{
  const t=pointerSeconds(e);
  clipHandle=Math.abs(t-clipDraft.start)<Math.abs(t-clipDraft.end)?'clipStart':'clipEnd';
  e.currentTarget.setPointerCapture(e.pointerId);setBoundary(clipHandle,t);
};
$('#clipWave').onpointermove=e=>{
  if(clipHandle&&e.currentTarget.hasPointerCapture(e.pointerId))setBoundary(clipHandle,pointerSeconds(e));
};
$('#clipWave').onlostpointercapture=()=>{clipHandle='';};
function readingClip(busy){
  $('#clipEmpty').inert=$('#clipEditor').inert=busy;
  $('#clipApply').disabled=$('#clipPreview').disabled=busy;
  clipBox.setAttribute('aria-busy',String(busy));
}
async function loadRecording(file){
  const token=++clipRevision;
  stopClipPreview();
  $('#clipError').textContent='正在读取声音…';
  readingClip(true);
  try{
    if(file&&(!file.size||file.size>24*1024*1024))throw new Error('请选择非空且不超过 24 MB 的录音文件。');
    const ctx=new OfflineAudioContext(2,1,44100);
    let source;
    if(file){
      try{source=await ctx.decodeAudioData(await file.arrayBuffer());}
      catch{throw new Error('无法读取这段声音，请换用可播放的 WAV 或 MP3 文件。');}
    }else{
      source=distantTrain(ctx);
    }
    if(source.duration<.5||source.duration>180.001)throw new Error('请选择 0.5 秒到 3 分钟的录音。');
    if(source.numberOfChannels>2)throw new Error('请选择单声道或立体声录音。');
    if(token!==clipRevision||!clipBox.open)return;
    const end=Math.min(60,Math.floor(source.duration*10+.00001)/10);
    showDraft({source,start:0,end,level:file ? .45 : .64,label:file?file.name:'远处的列车',buffer:null});
  }catch(err){if(token===clipRevision)$('#clipError').textContent=err.message;}
  finally{if(token===clipRevision)readingClip(false);}
}
$('#clipDemo').onclick=()=>loadRecording(null);
$('#clipFile').onchange=e=>{
  const file=e.target.files[0];e.target.value='';if(file)loadRecording(file);
};
for(const name of ['dragover','drop'])document.addEventListener(name,e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();
  if(name==='dragover'||document.body.matches('.immersive,.postcard')||$('dialog[open]:not(#clipBox)'))return;
  showClipBox();
  if(e.dataTransfer.files.length===1)loadRecording(e.dataTransfer.files[0]);
  else $('#clipError').textContent='一次请选择一段录音。';
});
clipBox.onclose=()=>{
  if(clipBox.open)return;
  clipRevision++;stopClipPreview();clipDraft=null;clipPeaks=[];
  readingClip(false);
};
$('#clipApply').onclick=()=>{
  const clip=getLoop();rememberMix();previewButton(false);attachClip(clip);
  clipBox.close();setPlaying(true);
  toast(state.volume&&clip.level?'录音已加入 · 保存作品即可保留':'已加入，请调高录音音量和总音量');
};
$('#clipRemove').onclick=()=>{
  stopClipPreview();rememberMix();attachClip(null);clipBox.close();toast('已从当前混音移除录音');
};
if(card?.recording){
  try{
    const {level,wav}=card.recording;
    if(!Number.isFinite(level)||level<0||level>1)throw new Error();
    attachClip(reviveClip(unbaseClip(wav),level));
  }catch{toast('随信录音读取失败，仍可播放风景声。');}
}
