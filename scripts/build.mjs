// Assemble the editable sources into one file that also runs from file://.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
function asset(name,type){
  return 'data:'+type+';base64,'+readFileSync(join(root,'assets',name)).toString('base64');
}
// The offline page runs one classic script. Load providers before their consumers.
const scripts = [
  'core/state.js', 'core/voice.js', 'core/library.js',
  'audio/audio.js', 'audio/recordings.js', 'audio/train.mjs',
  'ui/icons.js', 'ui/sky.js', 'ui/main.js', 'ui/studio.js', 'ui/clip.js'
];
const code = scripts.map(name => read('src/' + name)
  .replace(/^import .* from '(?:\.\/|\.\.\/core\/)(?:state|audio|library)\.js';\r?$/gm, '')
  .replace(/^export /gm, '')
).join('\n');
const css = ['radio', 'studio', 'clip'].map(name => read('src/ui/' + name + '.css'))
  .join('\n').replace('@font@', asset('serif.woff2','font/woff2'));
let html=read('src/ui/radio.html').replace('/*STYLE*/',()=>css).replace('/*SCRIPTS*/',()=>code);
for(const name of ['coast','forest','dunes']){
  html=html.replace('@'+name+'@',asset(name+'.webp','image/webp'));
}
html=html.replace('</head>','<!-- Noto Serif SC\n'+read('assets/OFL.txt').replaceAll('--','—')+'-->\n</head>');
writeFileSync(join(root,'index.html'),html);
console.log('index.html  '+Math.round(Buffer.byteLength(html)/1024)+' KiB');
