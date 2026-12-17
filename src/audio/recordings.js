// Only selected samples cross the boundary into a saved work, card or backup.
// Encode new header + PCM, without file name, tags or data outside the selection.
import { encodeWav, makeLoopBuffer } from './audio.js';
import { recordingRefs, libraryFile } from '../core/library.js';
export function selectedWav(clip){
  const {source,start,end}=clip;
  const {sampleRate,numberOfChannels}=source;
  const a=Math.round(start*sampleRate),b=Math.min(source.length,Math.round(end*sampleRate));
  if(a<0 || b-a<sampleRate/2 || b-a>60*sampleRate)throw new Error('选取的录音应在 0.5 到 60 秒之间。');
  return encodeWav({sampleRate,numberOfChannels,length:b-a,getChannelData:i=>source.getChannelData(i).subarray(a,b)});
}
export function clipBase64(bytes){
  const view=new Uint8Array(bytes);
  let data='';
  for(let i=0;i<view.length;i+=16384)data+=String.fromCharCode(...view.subarray(i,i+16384));
  return btoa(data);
}
export function unbaseClip(text){
  if(typeof text!=='string'||text.length>14112100)throw new Error('缺少录音数据或文件过大。');
  let raw;
  try{raw=atob(text);}catch{throw new Error('录音无法读取，请检查文件。');}
  const view=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)view[i]=raw.charCodeAt(i);
  return view.buffer;
}
export function clipLayout(bytes){
  const invalid=()=>{throw new Error('录音不完整，请使用原始备份。');};
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<44)invalid();
  const d=new DataView(bytes),u16=n=>d.getUint16(n,true),u32=n=>d.getUint32(n,true);
  const numberOfChannels=u16(22),sampleRate=u32(24),length=(bytes.byteLength-44)/(2*numberOfChannels);
  if(d.getUint32(0)!==0x52494646||d.getUint32(8)!==0x57415645||d.getUint32(12)!==0x666d7420||
    d.getUint32(36)!==0x64617461||u32(4)!==bytes.byteLength-8||u32(16)!==16||u16(20)!==1||
    u16(34)!==16||u32(40)!==bytes.byteLength-44||![1,2].includes(numberOfChannels)||
    u16(32)!==numberOfChannels*2||u32(28)!==sampleRate*numberOfChannels*2||
    ![24000,44100].includes(sampleRate)||!Number.isInteger(length)||length<sampleRate/2||length>60*sampleRate)invalid();
  return {sampleRate,numberOfChannels,length};
}
function reviveClip(bytes,level){
  const shape=clipLayout(bytes),view=new DataView(bytes);
  const source=new AudioBuffer(shape);
  for(let c=0;c<shape.numberOfChannels;c++){
    const channel=source.getChannelData(c);
    for(let i=0;i<shape.length;i++){
      const value=view.getInt16(44+2*(i*shape.numberOfChannels+c),true);
      channel[i]=value/(value<0?32768:32767);
    }
  }
  const end=shape.length/shape.sampleRate;
  return {source,level,start:0,end,label:'已保存的录音',buffer:makeLoopBuffer(source,0,end)};
}
export async function clipHash(bytes){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function snapshotClip(clip){
  const bytes=selectedWav(clip),id=await clipHash(bytes);
  return {ref:{id,bytes:bytes.byteLength,level:clip.level},bytes};
}
let recordingDatabase;
function openRecordings(){
  if(!recordingDatabase)recordingDatabase=new Promise((resolve,reject)=>{
    const req=indexedDB.open('tingyu-recordings',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('samples');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(new Error('无法打开录音库，请检查本机存储权限。'));
  });
  return recordingDatabase;
}
async function samplesTransaction(mode,action){
  const db=await openRecordings();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('samples',mode);
    const result=action(tx.objectStore('samples'));
    tx.oncomplete=()=>resolve(result?.result);
    tx.onabort=()=>reject(new Error('无法保存录音，请检查磁盘空间或本地存储权限。'));
  });
}
async function readSamples(id){
  const bytes=await samplesTransaction('readonly',store=>store.get(id));
  clipLayout(bytes);
  if(await clipHash(bytes)!==id)throw new Error('录音数据已损坏，请重新导入备份。');
  return bytes;
}
async function storeRecordings(entries){
  if(!entries.size)return;
  await samplesTransaction('readwrite',store=>{for(const [id,bytes] of entries)store.put(bytes,id);});
}
async function dropSamples(ids){
  if(ids.length)await samplesTransaction('readwrite',store=>{for(const id of ids)store.delete(id);});
}
async function portableLibrary(items,local=new Map()){
  const file=libraryFile(items);
  if(file.version===2){
    file.recordings={};
    for(const [id] of recordingRefs(items)){
      file.recordings[id]=clipBase64(local.get(id)??await readSamples(id));
    }
  }
  return file;
}
export async function inspectRecordings(data,items){
  const result=new Map();
  for(const [id,size] of recordingRefs(items)){
    const bytes=unbaseClip(data.recordings?.[id]);
    clipLayout(bytes);
    if(bytes.byteLength!==size||await clipHash(bytes)!==id)throw new Error('录音校验未通过，原有作品未改动。');
    result.set(id,bytes);
  }
  return result;
}
