import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { selectedWav, clipLayout, clipHash, clipBase64, unbaseClip, inspectRecordings } from '../../src/audio/recordings.js';

function source(sampleRate=24000,numberOfChannels=1,seconds=1){
  const length=sampleRate*seconds;
  const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
  return {sampleRate,numberOfChannels,length,getChannelData:i=>channels[i]};
}

test('only the selected frames, with both channels intact, determine saved bytes',async()=>{
  const src=source(44100,2,2);
  const a=22050,b=66150;
  const left=src.getChannelData(0),right=src.getChannelData(1);
  left[a]=1; right[a]=-1; left[b-1]=-.5; right[b-1]=.5;
  const take={source:src,start:.5,end:1.5,label:'private.wav',level:.3};
  const wav=selectedWav(take);
  assert.deepEqual(clipLayout(wav),{sampleRate:44100,numberOfChannels:2,length:b-a});
  assert.equal(wav.byteLength,44+4*(b-a));
  const pcm=Buffer.from(wav);
  assert.deepEqual([44,46,pcm.length-4,pcm.length-2].map(i=>pcm.readInt16LE(i)),
    [32767,-32768,-16384,16384]);
  left.fill(1,0,a); right.fill(-1,b);
  assert.deepEqual(selectedWav({...take,label:'changed.mp3',level:0}),wav);
  assert.equal(await clipHash(wav),createHash('sha256').update(pcm).digest('hex'));
});

test('trim limits include exactly half a second and sixty seconds',()=>{
  const src=source(24000,1,61);
  const trim=(start,end)=>selectedWav({source:src,start,end});
  assert.deepEqual(clipLayout(trim(.1,.6)),{sampleRate:24000,numberOfChannels:1,length:12000});
  assert.equal(clipLayout(trim(1,61)).length,60*24000);
  for(const [start,end] of [[-.1,1],[2,1],[0,.49],[.9,61],[61,62],[NaN,1]]){
    assert.throws(()=>trim(start,end));
  }
});

test('reject damaged WAV headers and truncated payloads before audio reconstruction',()=>{
  const wav=selectedWav({source:source(),start:0,end:1});
  for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
    const broken=wav.slice(0);
    new Uint8Array(broken)[offset]^=1;
    assert.throws(()=>clipLayout(broken),/录音/);
  }
  for(const invalid of [null,new ArrayBuffer(43),wav.slice(0,-2)]){
    assert.throws(()=>clipLayout(invalid),/录音/);
  }
});

test('two works with different levels restore one shared mono recording',async()=>{
  const src=source();
  src.getChannelData(0)[11999]=.75;
  const wav=selectedWav({source:src,start:0,end:.5});
  const id=await clipHash(wav),encoded=clipBase64(wav);
  assert.equal(encoded,Buffer.from(wav).toString('base64'));
  assert.deepEqual(unbaseClip(encoded),wav);
  const items=[0,1].map(level=>({clip:{id,bytes:wav.byteLength,level}}));
  const restored=await inspectRecordings({recordings:{[id]:encoded}},items);
  assert.deepEqual(restored,new Map([[id,wav]]));
  assert.deepEqual(await inspectRecordings({version:1},[{}]),new Map());
});

test('missing, malformed, size-mismatched or modified audio invalidates the whole import',async()=>{
  const wav=selectedWav({source:source(),start:0,end:1});
  const other=wav.slice(0);
  new Uint8Array(other)[44]^=1;
  const id=await clipHash(wav),otherId=await clipHash(other);
  const first={clip:{id,bytes:wav.byteLength,level:.2}};
  const recordings={[id]:clipBase64(wav)};
  const restore=(audio,bytes=other.byteLength)=>inspectRecordings(
    {recordings:{...recordings,[otherId]:audio}},[first,{clip:{id:otherId,bytes,level:.8}}]
  );
  await assert.rejects(restore(undefined),/缺少录音/);
  await assert.rejects(restore('***'),/无法读取/);
  await assert.rejects(restore(clipBase64(other),other.byteLength+2),/校验/);
  await assert.rejects(restore(clipBase64(wav)),/校验/);
  assert.equal((await restore(clipBase64(other))).size,2);
});
