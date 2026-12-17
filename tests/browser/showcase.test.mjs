import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {extname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const issues=[];

// Chromium treats separate file:// pages as different origins for download.
// Exercise the hosted version with a loopback server and the same local files.
async function checkDownload(browser){
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
    '.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
  const server=createServer((request,response)=>{
    const path=request.url.split('?')[0];
    if(!/^\/(?:index\.html|(?:showcase\/(?:media\/)?|docs\/|assets\/)[\w-]+\.\w+)$/.test(path)){
      response.writeHead(404).end();
      return;
    }
    try{
      const data=readFileSync(path.slice(1));
      response.writeHead(200,{'Content-Type':types[extname(path)],'Content-Length':data.length});
      response.end(data);
    }catch{
      response.writeHead(404).end();
    }
  });
  await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done)});
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    const page=await browser.newPage({acceptDownloads:true});
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>issues.push(error.message));
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url.startsWith(origin+'/'))return route.continue();
      issues.push('External request '+url);
      return route.abort();
    });
    await page.goto(origin+'/showcase/index.html');
    const [download]=await Promise.all([
      page.waitForEvent('download'),
      page.locator('a.download[download]').click()
    ]);
    assert.equal(download.suggestedFilename(),'听屿工作室.html');
    const downloaded=readFileSync(await download.path());
    assert.ok(downloaded.equals(readFileSync('index.html')),'Downloaded studio differs from index.html');
    await page.close();
  }finally{
    server.close();
    server.closeAllConnections();
  }
}

async function checkLocal(browser){
  const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>issues.push(error.message));
  page.on('request',request=>{
    if(/^https?:/.test(request.url()))issues.push('External request '+request.url());
  });
  await page.goto(pathToFileURL(resolve('showcase/index.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('a.download[download]').isVisible(),false);
  assert.match(await page.locator('#start .local').textContent(),/index\.html/);
  for(const [width,height] of [[320,640],[360,740],[390,844],[412,860],[768,1024],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height});
    const content=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth));
    assert.ok(content<=width,'At '+width+' px the showcase is '+content+' px wide');
  }

  assert.ok(await page.locator('#audio').evaluate(el=>el.paused),'No autoplay on load');
  await page.click('#toggle');
  for(const id of ['coast','forest','dunes']){
    const choice=page.locator('button[data-track="'+id+'"]');
    if(id!=='coast')await choice.click();
    await page.waitForFunction(id=>{
      const audio=document.querySelector('#audio');
      return audio.currentSrc.endsWith('/media/'+id+'.mp3')&&!audio.paused&&audio.currentTime>0.1;
    },id);
    assert.ok(await page.locator('#audio').evaluate(el=>Math.abs(el.duration-30)<0.15),'Duration for '+id);
    assert.equal(await choice.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('button[data-track][aria-pressed=true]').count(),1);
    assert.equal(await page.locator('#name').textContent(),await choice.locator('b').textContent());
    await page.waitForFunction(id=>{
      const cover=document.querySelector('#art');
      return cover.src.endsWith('/'+id+'.webp')&&cover.naturalWidth>0;
    },id);
  }
  await page.click('#toggle');
  await page.waitForFunction(()=>document.querySelector('#audio').paused);
  const seek=page.locator('#seek');
  await seek.fill('10');
  await seek.press('ArrowRight');
  await page.waitForFunction(()=>{
    const audio=document.querySelector('#audio');
    return !audio.seeking&&audio.paused&&Math.abs(audio.currentTime-10.1)<0.03;
  });
  assert.equal(await page.locator('#elapsed').textContent(),'00:10');
  const bars=await page.locator('#bars rect.heard').count();
  assert.ok(bars>0&&bars<await page.locator('#bars rect').count(),'Waveform should indicate partial progress');
  assert.equal(await page.locator('#warning').textContent(),'');

  for(const shot of ['editor','forest-train','forest-card']){
    const step=page.locator('button[data-shot="'+shot+'"]');
    await step.click();
    await page.waitForFunction(id=>{
      const image=document.querySelector('#shot');
      return image.currentSrc.endsWith('/'+id+'.jpg')&&image.naturalWidth>0;
    },shot);
    assert.equal(await step.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#shot').getAttribute('alt'),await step.getAttribute('data-alt'));
    await page.click('.preview');
    await page.waitForSelector('#zoom[open]');
    await page.waitForFunction(id=>{
      const image=document.querySelector('#zoom img');
      return image.currentSrc.endsWith('/'+id+'.jpg')&&image.naturalWidth>0;
    },shot);
    await page.click('#zoom button');
    await page.waitForSelector('#zoom',{state:'hidden'});
  }

  await page.locator('header a.action').click();
  await page.waitForSelector('#volume');
  assert.equal(page.url(),pathToFileURL(resolve('index.html')).href);
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
  await checkDownload(browser);
  await checkLocal(browser);
  assert.deepEqual(issues,[]);
  console.log('PASS showcase offline layouts, three MP3s, switching, pause, seek, screenshots, zoom, studio navigation and hosted single-file download');
}finally{
  await browser.close();
}
