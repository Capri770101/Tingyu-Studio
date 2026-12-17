import { test } from 'node:test';
import assert from 'node:assert/strict';
import { best, sameMix, addWorks, readLibrary, libraryFile, recordingRefs } from '../../src/core/library.js';

test('a backup preserves every track, the generated score, name and star',()=>{
 const pieces = best.map(({name,mix})=>({name,mix,star:true}));
 const backup=JSON.stringify(libraryFile(pieces));
 const fresh=readLibrary(JSON.parse(backup));
 assert.deepEqual(fresh,pieces);
 fresh[0].mix.rain=.85;
 assert.ok(!sameMix(fresh[0].mix,pieces[0].mix));
 assert.equal(addWorks(fresh,pieces).length,7);
 assert.deepEqual(addWorks(fresh,fresh),fresh);
});
test('invalid backup rejects the whole batch before modifying old works',()=>{
 const old=[...best];
 for (const change of [{rain:NaN},{wind:2},{melody:'0'},{seed:-1},{scene:'ocean'}]){
   const incoming=[best[1],{name:'bad',mix:{...best[0].mix,...change}}];
   assert.throws(()=>addWorks(old,readLibrary(libraryFile(incoming))));
 }
 assert.deepEqual(best,old);
 assert.throws(()=>readLibrary({items:[]}));
 assert.throws(()=>readLibrary(libraryFile([null])));
});
test('only portable fields survive import, distinct mixes may have the same name',()=>{
 const file=libraryFile([{...best[0],other:'memo',mix:{...best[0].mix,volume:.8}},best[0]]);
 const fresh=addWorks([],readLibrary(file));
 assert.equal(fresh.length,1);
 assert.equal(fresh[0].other,undefined);
 assert.equal(fresh[0].mix.volume,undefined);
 assert.equal(addWorks(fresh,[{...fresh[0],mix:best[1].mix}]).length,2);
});

const plain={name:'松林列车',star:true,mix:best[1].mix};
const clip={id:'a'.repeat(64),level:.52,bytes:24044};

test('2.0 backups remain readable and use version 1 until an audio layer is added',()=>{
 const legacy={format:'tingyu-studio',version:1,items:[plain]};
 assert.deepEqual(libraryFile(readLibrary(legacy)),legacy);
 const work={...plain,clip:{...clip,label:'private.wav',start:1}};
 const mixed=libraryFile([plain,work]);
 assert.equal(mixed.version,2);
 assert.deepEqual(readLibrary(JSON.parse(JSON.stringify(mixed))),[plain,{...plain,clip}]);
 assert.throws(()=>readLibrary({...mixed,version:1}));
 assert.throws(()=>readLibrary({...mixed,version:3}));
});

test('bad recording metadata rejects the whole incoming library',()=>{
 for(const change of [
   {id:'0'.repeat(63)},{id:'g'.repeat(64)},{id:null},
   {level:-.01},{level:1.01},{level:NaN},{level:'0'},
   {bytes:43},{bytes:24044.5},{bytes:60*44100*4+45},
 ]){
   const bad={...plain,clip:{...clip,...change}};
   assert.throws(()=>readLibrary(libraryFile([plain,bad])),/录音/);
 }
});

test('work identity includes the recording and its level, storage counts unique audio only',()=>{
 const muted={...plain,clip:{...clip,level:0}};
 const loud={...plain,clip:{...clip,level:1}};
 const other={...plain,clip:{...clip,id:'b'.repeat(64)}};
 const works=addWorks([plain],[plain,muted,loud,other,{...muted,star:false}]);
 assert.deepEqual(works,[muted,loud,other,plain]);
 assert.deepEqual(recordingRefs(works),new Map([[clip.id,clip.bytes],[other.clip.id,clip.bytes]]));
 const inconsistent={...plain,clip:{...clip,bytes:clip.bytes+2}};
 assert.throws(()=>addWorks(works,[inconsistent]),/不一致/);
});

test('the 88 MiB audio budget applies to the merged shelf without counting shared samples twice',()=>{
 const items=Array.from({length:11},(_,i)=>({
   ...plain,clip:{...clip,id:i.toString(16).repeat(64),bytes:8*1024*1024},
 }));
 const shared={...items[0],name:'第二版'};
 assert.equal(addWorks(items,[shared]).length,12);
 assert.throws(()=>addWorks(items,[{...plain,clip:{...clip,id:'f'.repeat(64)}}]),/88 MB/);
 assert.equal(items.length,11);
});
