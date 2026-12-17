export const places = [
  { id:'coast', title:'落日海岬', english:'Sunset Cape', line:'海风翻过灯塔，晚霞落进潮汐。', water:'潮汐', air:'海风', seed:827, rain:0, wind:0.32, tide:0.65, melody:0.72, tempo:0.39 },
  { id:'forest', title:'雾隐松林', english:'Pine Hollow', line:'雾停在树梢，木屋里亮着一盏灯。', water:'溪流', air:'松风', seed:301, rain:0.54, wind:0.35, tide:0.28, melody:0.58, tempo:0.51 },
  { id:'dunes', title:'月光沙丘', english:'Lunar Dunes', line:'月亮升起，沙丘的背面洒满星光。', water:'沙浪', air:'夜风', seed:957, rain:0, wind:0.5, tide:0.19, melody:0.74, tempo:0.24 }
];
export const parts = ['tide','wind','rain','melody'];
export function initial(i) {
  const p = places[i];
  return { scene:p.id, seed:p.seed, tempo:p.tempo, ...Object.fromEntries(parts.map(k=>[k,p[k]])) };
}
const valid = v => Number.isFinite(v) && v >= 0 && v <= 1;
export function restore(saved) {
  const i = places.findIndex(p => p.id === saved?.scene);
  const mixes = places.map((p,index)=>{
    const result = initial(index);
    const item = saved?.mixes?.[index];
    if (item?.scene===p.id) {
      for (const k of [...parts,'tempo']) if(valid(item[k])) result[k]=item[k];
      if(Number.isSafeInteger(item.seed) && item.seed >= 0 && item.seed<=0xffffffff) result.seed=item.seed;
    }
    return result;
  });
  return {scene:places[Math.max(i,0)].id,volume:valid(saved?.volume)?saved.volume:0.64,mixes};
}
export function randomMix(i) {
  const p=initial(i);
  const vary=(v,span)=>Math.max(0,Math.min(100,Math.round(100*(v+span*(Math.random()-.5)))))/100;
  for(const k of parts) p[k]=vary(p[k],0.78);
  p.rain=vary(0.24,0.73);
  p.melody=Math.max(0.28,p.melody);
  p.tempo=vary(p.tempo,0.43);
  p.seed=Math.floor(Math.random()*0xffffffff);
  return p;
}
// Only embed data as text. A postcard cannot supply elements or executable script.
export function safePayload(value) {
  return JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
}
export function clock(s){
  const t=Math.max(0,Math.floor(s));
  return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
}
