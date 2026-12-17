import { places, parts } from './state.js';

const mixKeys = [...parts,'tempo'];
export const best = [
  ['退潮后的长椅',0,'放松 · 海浪与轻琴',8192,.77,.21,0,.43,.31],
  ['窗外的自习室',1,'专注 · 雨声与溪流',5804,.38,.18,.74,0,.42],
  ['星星还没睡',2,'睡前 · 夜风与钟音',2103,.15,.25,0,.27,.09],
  ['灯塔来信',0,'散步 · 晴空下的旋律',6873,.37,.31,0,.86,.73],
  ['穿过湿漉漉的松林',1,'阅读 · 林间小雨',2467,.49,.4,.29,.34,.34],
  ['沙海独行',2,'静心 · 风与流沙',3291,.71,.6,0,0,.16]
].map(([name,i,tag,seed,tide,wind,rain,melody,tempo])=>({
  name,tag,mix:{scene:places[i].id,seed,tide,wind,rain,melody,tempo}
}));
export const sameMix=(a,b)=>a.scene===b.scene && a.seed===b.seed && mixKeys.every(k=>a[k]===b[k]);
export const libraryFile=items=>({format:'tingyu-studio',version:items.some(w=>w.clip)?2:1,items});
export const sameRecording=(a,b)=>a?.id===b?.id && a?.level===b?.level;
export function recordingRefs(items){
  const refs=new Map();
  for(const {clip} of items)if(clip){
    if(refs.has(clip.id)&&refs.get(clip.id)!==clip.bytes)throw new Error('录音信息不一致。');
    refs.set(clip.id,clip.bytes);
  }
  if([...refs.values()].reduce((s,v)=>s+v,0)>88*1024*1024)throw new Error('录音合计超过 88 MB，请先备份并整理作品架。');
  return refs;
}
export function readLibrary(data){
  if(data?.format!=='tingyu-studio'||![1,2].includes(data.version)||!Array.isArray(data.items)||data.items.length>1000)
    throw new Error('请选择听屿导出的作品备份或配方文件。');
  return data.items.map(item=>{
    const m=item?.mix;
    if(!item||typeof item.name!=='string'||!item.name.trim()||item.name.length>32
      ||!places.some(x=>x.id===m?.scene)||!Number.isSafeInteger(m.seed)||m.seed<0||m.seed>0xffffffff
      ||!mixKeys.every(k=>Number.isFinite(m[k])&&m[k]>=0&&m[k]<=1))throw new Error('作品数据有误，原有作品已保留。');
    const mix={scene:m.scene,seed:m.seed};
    for(const key of mixKeys)mix[key]=m[key];
    const savedWork={name:item.name.trim(),star:item.star===true,mix};
    if(item.clip!=null){
      const {id,level,bytes}=item.clip;
      if(data.version!==2||typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||
        !Number.isInteger(bytes)||bytes<44||bytes>60*44100*4+44||
        !Number.isFinite(level)||level<0||level>1)throw new Error('录音信息有误，原有作品已保留。');
      savedWork.clip={id,level,bytes};
    }
    return savedWork;
  });
}
export function addWorks(old, incoming){
  const result=[...old], added=[];
  for(const item of incoming){
    if(!result.some(x=>x.name===item.name&&sameMix(x.mix,item.mix)&&sameRecording(x.clip,item.clip))){
      added.push(item);
      result.push(item);
    }
  }
  if(result.length>1000)throw new Error('作品架最多可存 1000 份，请先备份并整理。');
  recordingRefs(result);
  return [...added,...old];
}
