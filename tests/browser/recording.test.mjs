import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {encodeWav} from '../../src/audio/audio.js';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const out=resolve(process.env.TINGYU_CHECK_DIR||'./checks');
fs.mkdirSync(out,{recursive:true});
const fileURL=path=>pathToFileURL(resolve(path)).href;
const file=name=>resolve(out,name);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
const issues=[];

// The middle two seconds contain a 440 Hz tone. The two guard tones make it
// possible to tell whether any audio outside the selected range is audible.
function fixture(){
  const sampleRate=44100, length=sampleRate*4;
  const data=Float32Array.from({length},(_,i)=>{
    const t=i/sampleRate, hz=t<1?1100:t<3?440:1600;
    return .45*Math.sin(2*Math.PI*t*hz);
  });
  const packet=encodeWav({sampleRate,length,numberOfChannels:1,getChannelData:()=>data});
  return {name:'private-test-tone.wav',mimeType:'audio/wav',buffer:Buffer.from(packet)};
}

async function fresh(path='index.html'){
  // Separate profiles prevent the backup test from falling back to local data.
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1360,height:860}});
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>{console.error(error);issues.push(error.message)});
  page.on('request',req=>{if(/^https?:/.test(req.url()))issues.push('External request '+req.url())});
  await page.goto(fileURL(path));
  return page;
}
async function download(page,button,name){
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:20000}),page.click(button)]);
  await d.saveAs(file(name));
  return fs.readFileSync(file(name));
}
async function change(page,selector,value){
  await page.waitForSelector(selector,{state:'attached'});
  await page.locator(selector).evaluate((slider,v)=>{
    slider.value=String(v);
    for(const type of ['input','change'])slider.dispatchEvent(new Event(type,{bubbles:true}));
  },value);
  assert.equal(Number(await page.inputValue(selector)),value,selector);
}
async function snapshot(page,name){
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:file(name+'.jpg'),type:'jpeg',quality:93,animations:'disabled',fullPage:true});
}
async function restoreMix(page){
  await page.click('#library');
  await page.click('#mine');
  await page.locator('.work .listen').filter({hasText:'回声验证'}).click();
  await page.waitForFunction(()=>document.querySelector('#clipLevel')?.value==='38');
  await page.waitForSelector('#play[aria-label="暂停"]');
}
async function exportClip(page,name){
  for(const part of ['tide','wind','rain','melody'])await change(page,'#'+part,0);
  await change(page,'#volume',64);
  await page.click('#save');
  await page.click('#toMusic');
  await page.click('[data-sec="15"]');
  const bytes=await download(page,'#download',name);
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  const rate=bytes.readUInt32LE(24);
  assert.equal(rate,44100);
  assert.equal(bytes.readUInt16LE(22),2);
  assert.equal(bytes.length,44+4*rate*15);
  // Measure 100 ms windows across several loops, excluding the output fades.
  // A correctly trimmed loop contains the reference tone and no guard tones.
  const size=rate/10;
  function strength(start,hz){
    let a=0,b=0;
    for(let i=0;i<size;i++){
      const value=bytes.readInt16LE(44+4*(start+i));
      const phase=2*Math.PI*i*hz/rate;
      a+=value*Math.cos(phase);b+=value*Math.sin(phase);
    }
    return 2*Math.hypot(a,b)/size;
  }
  const levels=[];
  for(let s=10;s<130;s++){
    const start=s*size;
    levels.push(strength(start,440));
    assert.ok(Math.max(strength(start,1100),strength(start,1600))<100,'Guard tone leaked outside trim');
  }
  assert.ok(levels.filter(x=>x>400).length>110,'Expected the recording to loop throughout the WAV');
  return levels.sort((a,b)=>a-b)[60];
}
async function card(page,include,message,name){
  await page.click('#save');
  await page.click('#toCard');
  assert.equal(await page.isChecked('#shareClip'),false,'Sharing must be opt-in for every postcard');
  if(include)await page.check('#shareClip');
  await page.fill('#message',message);
  const html=(await download(page,'#download',name)).toString('utf8');
  const raw=html.match(/<script id="payload" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(raw,'Missing postcard payload');
  const payload=JSON.parse(raw);
  assert.equal(payload.message,message);
  assert.ok(!html.includes('private-test-tone'),'Original recording name leaked');
  if(include){
    const wav=Buffer.from(payload.recording.wav,'base64');
    assert.equal(wav.readUInt32LE(40)/wav.readUInt32LE(28),2,'Unexpected audio duration on postcard');
    assert.equal(payload.recording.level,.38);
  }
  else{
    assert.equal(payload.recording,undefined);
    assert.ok(raw.length<4096,'Unexpected audio in postcard payload');
    assert.ok(!html.includes('录音分享专用留言'),'Old message leaked');
  }
}

try{
  const page=await fresh();
  await page.click('#clipButton');
  await page.setInputFiles('#clipFile',{name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('invalid')});
  await page.waitForFunction(()=>document.querySelector('#clipError')?.textContent.includes('无法读取'));
  await page.setInputFiles('#clipFile',fixture());
  await page.waitForFunction(()=>Number(document.querySelector('#clipEnd')?.value)===4);
  await change(page,'#clipStart',1);await change(page,'#clipEnd',3);
  await page.click('#clipPreview');
  await page.waitForSelector('#play[aria-label="暂停"]');
  await page.click('#clipPreview');
  await page.waitForSelector('#play[aria-label="播放"]');
  await page.click('#clipApply');
  await page.waitForSelector('#play[aria-label="暂停"]');
  await change(page,'#clipLevel',38);
  await page.click('#prompt');
  await page.click('#clipCommand');await page.click('#apply');
  assert.equal(await page.inputValue('#clipLevel'),'40');
  assert.equal(await page.inputValue('#melody'),'0');
  assert.ok(Number(await page.inputValue('#rain'))>0);
  await page.click('#undo');
  assert.equal(await page.inputValue('#clipLevel'),'38');
  await page.click('#clipMute');
  assert.equal(await page.inputValue('#clipLevel'),'0');
  await page.click('#clipMute');
  assert.equal(await page.inputValue('#clipLevel'),'38');
  // Closing the editor during a preview should restore the previous mix.
  await page.click('#clipButton');
  await change(page,'#clipStart',0);await change(page,'#clipGain',85);
  await page.click('#clipPreview');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#clipBox',{state:'hidden'});
  assert.equal(await page.inputValue('#clipLevel'),'38');
  assert.equal(await page.getAttribute('#play','aria-label'),'暂停');
  for(const title of ['回声验证','共享片段']){
    await page.click('#collect');
    await page.fill('#workName',title);
    await page.click('#confirmSave');
    await page.waitForSelector('#collectBox',{state:'hidden'});
  }
  await page.reload();
  await restoreMix(page);
  await page.click('#library');
  const backup=await download(page,'#backup','recording-backup.json');
  const packet=JSON.parse(backup.toString('utf8'));
  const recordings=Object.values(packet.recordings||{});
  assert.equal(packet.items.length,2);
  assert.equal(recordings.length,1,'Missing or duplicated recording');
  assert.ok(!backup.includes('private-test-tone'),'Original recording name leaked into backup');
  const trimmed=Buffer.from(recordings[0],'base64');
  assert.equal(trimmed.toString('ascii',0,4),'RIFF');
  assert.equal(trimmed.readUInt32LE(40)/trimmed.readUInt32LE(28),2,'Untrimmed samples stored');
  await page.locator('.work').filter({hasText:'共享片段'}).locator('.trash').click();
  await page.click('#remove');
  const single=JSON.parse((await download(page,'#backup','recording-single.json')).toString());
  assert.equal(single.items.length,1);
  assert.deepEqual(single.recordings,packet.recordings,'Deleting a work removed a recording still in use');
  await page.click('#shelf .close');
  const baseline=await exportClip(page,'recording-restored.wav');
  await change(page,'#clipLevel',19);
  const quieter=await exportClip(page,'recording-quieter.wav');
  assert.ok(Math.abs(quieter/baseline-.5)<.02,'Recording volume must affect WAV output');
  await page.click('#clipButton');
  await page.click('#clipRemove');
  await page.waitForSelector('#clipLevel',{state:'hidden'});
  await page.click('#library');
  await page.click('.trash');await page.click('#remove');
  await page.waitForFunction(async()=>{
    const db=await openRecordings();
    return await new Promise(resolve=>{
      const count=db.transaction('samples').objectStore('samples').count();
      count.onsuccess=()=>resolve(count.result===0);
    });
  });
  await page.close();

  const migrated=await fresh();
  await migrated.click('#library');
  const missing={...packet,recordings:{}};
  await migrated.setInputFiles('#file',{name:'missing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(missing))});
  await migrated.waitForFunction(()=>document.querySelector('#shelfStatus')?.textContent.includes('缺少'));
  assert.equal(await migrated.textContent('#count'),'0');
  const corrupt=structuredClone(packet);
  const id=packet.items[0].clip.id;
  trimmed[100]^=1;
  corrupt.recordings[id]=trimmed.toString('base64');
  await migrated.setInputFiles('#file',{name:'corrupt.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(corrupt))});
  await migrated.waitForFunction(()=>document.querySelector('#shelfStatus')?.textContent.includes('校验'));
  assert.equal(await migrated.textContent('#count'),'0','Corrupted backup changed the library');
  await migrated.setInputFiles('#file',file('recording-backup.json'));
  await migrated.waitForSelector('.work .listen:has-text("回声验证")');
  await migrated.click('#shelf .close');
  await migrated.reload();
  await restoreMix(migrated);
  const restored=await exportClip(migrated,'recording-migrated.wav');
  assert.ok(Math.abs(restored/baseline-1)<.02,'Restoring backup changed the recording');
  await migrated.click('#save');
  await migrated.click('#toCard');
  await migrated.click('#download');
  assert.ok((await migrated.textContent('#error')).includes('录音'),'A private postcard would be silent');
  await migrated.click('#saveBox .close');
  // Keep one background layer audible when exporting privacy-first cards.
  await change(migrated,'#tide',20);
  await card(migrated,false,'只有潮声','recording-private.html');
  await card(migrated,true,'录音分享专用留言','recording-shared.html');
  await card(migrated,false,'再寄一封','recording-reset.html');
  const recipient=await fresh(file('recording-shared.html'));
  await recipient.click('#explore');
  await recipient.waitForSelector('#clipLevel');
  const shared=await exportClip(recipient,'recording-received.wav');
  assert.ok(shared>400,'Shared audio not audible');
  await change(recipient,'#tide',20);
  await card(recipient,false,'转赠听屿','recording-forwarded.html');
  await recipient.close();await migrated.close();

  const demo=await fresh();
  await demo.click('#clipButton');
  await demo.click('#clipDemo');
  await demo.waitForFunction(()=>Number(document.querySelector('#clipEnd')?.value)===22);
  await snapshot(demo,'recording-train');
  await demo.setViewportSize({width:390,height:844});
  await snapshot(demo,'recording-train-mobile');
  const wave=await demo.locator('#clipWave').boundingBox();
  const mid=wave.y+wave.height/2;
  await demo.mouse.move(wave.x+3,mid);
  await demo.mouse.down();
  await demo.mouse.move(wave.x+wave.width/4,mid,{steps:4});
  await demo.mouse.up();
  assert.ok(Math.abs(Number(await demo.inputValue('#clipStart'))-5.5)<=.1,'Waveform drag did not adjust start');
  await change(demo,'#clipEnd',18);
  await snapshot(demo,'recording-selection-mobile');
  await demo.click('#clipApply');
  await demo.waitForSelector('#clipLevel');
  await demo.waitForSelector('#toast.on',{state:'hidden'});
  await snapshot(demo,'recording-main-mobile');
  assert.ok(await demo.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
  await demo.click('#next');
  assert.equal(await demo.inputValue('#clipLevel'),'64');
  assert.ok(await demo.isVisible('#clipLevel'));
  await demo.click('#prev');
  await demo.click('#clipButton');await demo.click('#clipPreview');
  await demo.waitForSelector('#clipCursor');
  // Simulate a pause from the Windows tray. Do not resume a canceled preview.
  await demo.evaluate(()=>document.querySelector('#play').click());
  await demo.waitForSelector('#clipCursor',{state:'hidden'});
  await demo.keyboard.press('Escape');
  await demo.waitForSelector('#play[aria-label="播放"]');
  await demo.click('#play');
  await demo.click('#shuffle');
  for(const width of [320,360,430,540,641,761,810,960,1024]){
    await demo.setViewportSize({width,height:720});
    assert.ok(await demo.evaluate(()=>{
      const left=document.querySelector('.scenes').getBoundingClientRect();
      const right=document.querySelector('.options').getBoundingClientRect();
      return document.documentElement.scrollWidth<=innerWidth && (left.right<=right.left||left.bottom<=right.top) &&
        [...document.querySelectorAll('.track .head')].every(el=>el.scrollWidth<=el.clientWidth+1);
    }),'Mixer layout at '+width);
  }
  await demo.setViewportSize({width:1360,height:860});
  await snapshot(demo,'recording-main');
  assert.deepEqual(issues,[]);
  console.log('PASS recording import, preview, drag, trim, loop, gain, reload, deduplication, backup integrity, migration, WAV, postcard privacy, mobile');
}finally{await browser.close()}
