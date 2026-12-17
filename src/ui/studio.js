// Each shelf entry is a snapshot. A listener can keep tuning without overwriting it.
const shelfKey='tingyu-library-v2';
const shelf=$('#shelf');
let pieces=[], readProblem=false, personal=false;
let beforeClip=null, composingClip=null, beforeMix=null, editing=null, pendingRemoval=null, composing=null;
if(!card){
  try{
    const local=localStorage.getItem(shelfKey);
    if(local)pieces=readLibrary(JSON.parse(local));
  }catch{readProblem=true;}
}
const sceneOf=m=>places.find(p=>p.id===m.scene);
function rememberMix(){
  beforeMix=restore(state);
  beforeClip=activeClip;
  $('#undo').hidden=false;
}
function startMix(mix,clip=activeClip){
  rememberMix();
  attachClip(clip);
  index=places.findIndex(p=>p.id===mix.scene);
  state.scene=mix.scene;
  state.mixes[index]={...mix};
  for(const key of parts)delete previous[key];
  elapsed=0;stamp=performance.now();
  showStation();tick();setPlaying(true);
}
$('#undo').onclick=()=>{
  if(!beforeMix)return;
  attachClip(beforeClip);beforeClip=null;
  state={...beforeMix,volume:state.volume};
  index=places.findIndex(p=>p.id===state.scene);
  elapsed=0;stamp=performance.now();
  beforeMix=null;$('#undo').hidden=true;
  showStation();tick();toast('已撤销上次调音');
};
$('#prompt').onclick=()=>{
  $('#requestError').textContent='';
  $('#clipCommand').hidden=!activeClip;
  $('#studio').showModal();$('#words').select();
};
$$('.choices button').forEach(b=>b.onclick=()=>{
  $('#words').value=b.textContent;$('#requestError').textContent='';$('#words').focus();
});
$('#request').onsubmit=e=>{
  e.preventDefault();
  const words=$('#words').value;
  if(!activeClip&&/录音|录制的声音/.test(words)){$('#requestError').textContent='请先在主界面点「导入录音」，再调节这条声音。';return;}
  const result=interpret(words,state.mixes[index],activeClip?.level);
  if(!result){$('#requestError').textContent='没听懂这句，试试「松林，下小雨，关掉旋律」。';return;}
  const {clipLevel,...mix}=result;
  if(!clipLevel&&!parts.some(k=>mix[k]>0)){$('#requestError').textContent='这会关掉所有声音，请保留一个声部。';return;}
  $('#studio').close();startMix(mix,activeClip?{...activeClip,level:clipLevel}:null);
  toast(state.volume?'已调好 · '+sceneOf(mix).title:'已调好，请调高总音量');
};
function writePieces(next){
  if(readProblem)throw new Error('无法读取原有作品，已暂停写入。请检查本地存储。');
  if(card)throw new Error('请将作品配方导入听屿工作室。');
  recordingRefs(next);
  try{localStorage.setItem(shelfKey,JSON.stringify(libraryFile(next)));}
  catch{throw new Error('无法写入，请检查存储权限或可用空间。');}
  pieces=next;
}
async function backup(items,stem,local){
  const blob=new Blob([JSON.stringify(await portableLibrary(items,local),null,2)],{type:'application/json'});
  download(blob,'听屿-'+stem+'.json');
}
function openWriter(item=null){
  editing=item;
  composingClip=item?null:activeClip;
  composing={...(item?item.mix:state.mixes[index])};
  const scene=sceneOf(composing);
  const same=best.find(x=>sameMix(x.mix,composing));
  const suggested=same?.name||scene.title+' · '+(composing.rain>.45?'雨声':composing.melody===0?'自然声':'随想');
  $('#collectTitle').textContent=item?'重命名':card?'保存声音配方':'保存作品';
  $('#cover').style.backgroundImage='linear-gradient(90deg,#081c31b8,transparent),url("'+$('#'+scene.id).src+'")';
  $('#cover b').textContent=scene.title;
  $('#cover small').textContent=parts.map((k,i)=>[scene.water,scene.air,'雨','旋律'][i]+' '+Math.round(100*composing[k])+'%').join('  ·  ');
  $('#workName').value=item?item.name:suggested;
  $('#workNote').textContent=item?'只更改名称，声音保持不变。':card?'下载配方，在听屿的「作品架」里导入即可收藏。':'存入本机的「作品架」，下次可以接着调。';
  if(composingClip)$('#workNote').textContent=card?'配方会包含选中的录音，请妥善保管。':'将保存 '+(composingClip.end-composingClip.start).toFixed(1)+' 秒的录音选段。原文件移动后也能播放。';
  $('#confirmSave').textContent=item?'确认修改':card?'下载配方':'存入作品架';
  $('#workError').textContent='';
  $('#collectBox').showModal();$('#workName').select();
}
$('#collect').onclick=()=>openWriter();
$('#collectBox').onclose=()=>{if(!$('#collectBox').open)composingClip=null;};
$('#collectBox').addEventListener('cancel',e=>{if($('#confirmSave').disabled)e.preventDefault();});
$('#collectForm').onsubmit=async e=>{
  e.preventDefault();
  const name=$('#workName').value.trim();
  if(!name){$('#workError').textContent='给作品取一个名字吧。';return;}
  if($('#confirmSave').disabled)return;
  const work={name,mix:composing,star:editing?.star||false};
  $('#confirmSave').disabled=true;
  $('#collectBox .close').disabled=true;
  try{
    const local=new Map();
    if(editing?.clip)work.clip=editing.clip;
    if(composingClip){
      const {ref,bytes}=await snapshotClip(composingClip);
      if(!$('#collectBox').open)return;
      work.clip=ref;local.set(ref.id,bytes);
    }
    if(card)await backup([work],'声音配方',local);
    else if(editing){
      writePieces(pieces.map(x=>x===editing?work:x));
      $('#query').value='';renderShelf();
      $('#shelfStatus').textContent='已修改作品名';
    }else{
      const next=addWorks(pieces,[work]);
      if(next.length===pieces.length)throw new Error('相同的作品已经在架上了，可以换个名字。');
      if(local.size)await commitWithAudio(next,local);
      else writePieces(next);
      personal=true;
    }
    $('#collectBox').close();
    if(!editing)toast(card?'配方已生成':'已存入作品架');
  }catch(err){$('#workError').textContent=err.message;}
  finally{$('#confirmSave').disabled=$('#collectBox .close').disabled=false;}
};
function action(css,glyph,text,fn){
  const button=document.createElement('button');
  button.className='icon '+css;
  button.title=text;button.setAttribute('aria-label',text);
  const i=document.createElement('i');icon(i,glyph);button.append(i);button.onclick=fn;
  return button;
}
function shelfRow(item){
  const scene=sceneOf(item.mix);
  const row=document.createElement('div');row.className='work';
  const listen=document.createElement('button');listen.className='listen';
  listen.title='播放 '+item.name;listen.setAttribute('aria-label',listen.title);
  const thumb=document.createElement('span');thumb.className='thumb';
  const img=new Image();img.src=$('#'+scene.id).src;img.alt='';
  const playIcon=document.createElement('i');icon(playIcon,'play');
  thumb.append(img,playIcon);
  const meta=document.createElement('span');meta.className='meta';
  const title=document.createElement('b');title.textContent=item.name;
  const note=document.createElement('small');
  const trackNames=[scene.water,scene.air,'雨','旋律'];
  const layers=trackNames.filter((_,i)=>item.mix[parts[i]]).join(' / ');
  note.textContent=item.tag||scene.title+' · '+(item.clip?'含录音'+(layers?' / '+layers:''):(layers||'静音'));
  meta.append(title,note);listen.append(thumb,meta);
  listen.onclick=async()=>{
    let clip=null;
    if(item.clip){
      try{
        $('#shelfStatus').textContent='正在读取已保存的录音…';
        clip=reviveClip(await readSamples(item.clip.id),item.clip.level);
        if(!shelf.open||!row.isConnected)return;
      }catch(err){$('#shelfStatus').textContent=err.message;return;}
    }
    shelf.close();startMix(item.mix,clip);
    toast(state.volume?'正在播放 · '+item.name:'请调高总音量');
  };
  row.append(listen);
  if(personal){
    const heart=action('heart','heart',item.star?'取消收藏':'收藏',()=>{
      try{
        writePieces(pieces.map(x=>x===item?{...x,star:!x.star}:x));
        renderShelf();$('#shelfStatus').textContent=item.star?'已取消收藏':'已收藏，排在作品架前面';
      }catch(err){$('#shelfStatus').textContent=err.message;}
    });
    heart.setAttribute('aria-pressed',String(item.star));
    row.append(heart,action('edit','edit','重命名',()=>openWriter(item)),action('trash','trash','删除',()=>{
      pendingRemoval=item;
      $('#deleteText').textContent='确定从作品架删除「'+item.name+'」吗？此操作无法撤销。';
      $('#deleteBox').showModal();
    }));
  }else{
    const label=document.createElement('span');label.textContent=scene.title;label.className='tag';row.append(label);
  }
  return row;
}
$('#remove').onclick=()=>{
  $('#deleteBox').close();
  try{
    writePieces(pieces.filter(item=>item!==pendingRemoval));renderShelf();
    const id=pendingRemoval.clip?.id;
    if(id&&!recordingRefs(pieces).has(id))dropSamples([id]).catch(()=>$('#shelfStatus').textContent='作品已删除，清理录音文件未完成。');
    $('#shelfStatus').textContent='已删除作品';
  }catch(err){$('#shelfStatus').textContent=err.message;}
  pendingRemoval=null;
};
function renderShelf(){
  $('#mine').setAttribute('aria-pressed',String(personal));
  $('#curated').setAttribute('aria-pressed',String(!personal));
  $('#count').textContent=pieces.length;
  const needle=$('#query').value.trim().toLocaleLowerCase();
  const list=(personal?pieces:best).filter(x=>[x.name,x.tag||'',sceneOf(x.mix).title].some(v=>v.toLocaleLowerCase().includes(needle)));
  if(personal)list.sort((a,b)=>Number(b.star)-Number(a.star));
  $('#works').replaceChildren(...list.map(shelfRow));
  $('#works').hidden=!list.length;
  $('#emptyShelf').hidden=!!list.length;
  $('#emptyShelf h3').textContent=needle?'没有找到这段声音':'还没有保存过作品';
  $('#emptyShelf p').textContent=needle?'换个关键词，或试试风景的名字。':'有了喜欢的声音，就把它放在这里。';
  $('#startCreating').hidden=!!needle;
  $('#shelfStatus').textContent=readProblem?'无法读取作品，已暂停写入。':'';
  $('#backupNotice').hidden=!pieces.some(w=>w.clip);
  $('#backup').disabled=!pieces.length;
}
function switchShelf(mine){
  personal=mine;
  $('#query').value='';renderShelf();$('#works').scrollTop=0;
}
$('#library').onclick=()=>{switchShelf(personal||(!shelf.open&&pieces.length>0));shelf.showModal();};
$('#mine').onclick=()=>switchShelf(true);
$('#curated').onclick=()=>switchShelf(false);
$('#query').oninput=renderShelf;
$('#startCreating').onclick=()=>{shelf.close();openWriter();};
$('#guide').onclick=()=>$('#about').showModal();
$('#trayInfo').hidden=!desktop;
$('#backup').onclick=async()=>{
  try{await backup(pieces,'作品备份-'+new Date().toISOString().slice(0,10));}
  catch(err){$('#shelfStatus').textContent=err.message;}
};
$('#restore').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    if(file.size>128*1024*1024)throw new Error('文件过大，请选择 128 MB 以内的听屿备份。');
    const contents=JSON.parse(await file.text());
    const items=readLibrary(contents);
    const local=await inspectRecordings(contents,items);
    const next=addWorks(pieces,items), n=next.length-pieces.length;
    if(local.size)await commitWithAudio(next,local);
    else if(n)writePieces(next);
    switchShelf(true);
    $('#shelfStatus').textContent='导入 '+n+' 份作品，跳过 '+(items.length-n)+' 份重复作品';
  }catch(err){$('#shelfStatus').textContent=err instanceof SyntaxError?'无法解析文件，请选择听屿导出的 JSON 备份。':err.message;}
};
if(card) {
  $('#library').hidden=true;
  $('#collect span').textContent='保存配方';
  $('#collect').title='下载当前声音配方';
  $('#collect').setAttribute('aria-label','保存配方');
}
document.addEventListener('fullscreenchange',()=>{
  if(desktop&&!document.fullscreenElement&&!$('#leave').hidden)immersive(false);
});
$('#saveBox').addEventListener('cancel',e=>{if($('#download').disabled)e.preventDefault();});

async function commitWithAudio(next,local){
  const existing=pieces;
  if(readProblem)throw new Error('无法读取原有作品，已暂停写入。');
  await storeRecordings(local);
  try{
    if(existing!==pieces)throw new Error('作品架已更新，请重试。');
    writePieces(next);
  }catch(err){
    const keep=recordingRefs(pieces);
    await dropSamples([...local.keys()].filter(id=>!keep.has(id)));
    throw err;
  }
}
