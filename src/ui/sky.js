// The drawings are 2400 × 1350. Match the cover crop to place lights on the landmarks.
function makeSky(canvas, visualizer, audio, getState) {
  const g=canvas.getContext('2d'), bars=visualizer.getContext('2d');
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const samples=new Uint8Array(512);
  let w=0,h=0,scale=0,ox=0,oy=0,small=false;
  const points=Array.from({length:620},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
  let t=0,last=-100,wind=0,pulse=0;
  function fit(){
    const rect=canvas.getBoundingClientRect();
    w=rect.width;h=rect.height;
    small=matchMedia('(max-width:760px)').matches;
    const dpi=Math.min(1.5,devicePixelRatio||1);
    canvas.width=w*dpi;
    canvas.height=h*dpi;
    scale=Math.max(w/2400,h/1350);
    ox=(w-scale*2400)*(small?.72:.65);
    oy=(h-scale*1350)*(small?.5:.53);
    g.setTransform(dpi*scale,0,0,dpi*scale,dpi*ox,dpi*oy);
    paint(0,true);
  }
  function glow(x,y,r,color,alpha){
    const gradient=g.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,'transparent');
    g.globalAlpha=alpha;g.fillStyle=gradient;
    g.fillRect(x-r,y-r,r*2,r*2);
  }
  function signal(playing){
    const analyser=playing?audio.getAnalyser():null;
    if(analyser)analyser.getByteTimeDomainData(samples);
    bars.clearRect(0,0,232,70);
    bars.lineCap='round';bars.lineWidth=3.5;
    const count=32;
    for(let i=0;i<count;i++){
      let height=0;
      if(analyser&&!calm.matches) {
        let sum=0;
        for(let k=0;k<16;k++)sum+=(samples[i*16+k]-128)**2;
        height=Math.min(30,1+Math.sqrt(sum/16)*1.21);
      } else {
        height=2+Math.pow(Math.sin(i*24.71),2)*Math.abs(Math.cos(i*0.28))*18;
      }
      bars.strokeStyle=playing?'#fff1cc':'#fff5e2b5';
      bars.beginPath();bars.moveTo(3+i*7.2,35-height);bars.lineTo(3+i*7.2,35+height);bars.stroke();
    }
  }
  function paint(dt,force=false){
    const {params:p,playing}=getState();
    if(!force&&calm.matches)return;
    t+=dt;wind+=dt*(.23+p.wind*2.3);pulse+=dt*(.45+p.tempo*.8);
    g.clearRect(0,0,2400,1350);
    g.globalCompositeOperation='screen';
    if(p.scene==='coast'){
      const lum=.27+.64*Math.pow(.5+.5*Math.cos(pulse*1.87),4);
      glow(1854,452,46+lum*45,'#ffba50',lum);
      glow(1854,452,18,'#fff69d',.84);
      glow(1452,640,230,'#ffb757',.12+.05*Math.sin(t*.45));
    } else if(p.scene==='forest'){
      glow(1822,872,123,'#ffc26a',.2+.04*Math.sin(pulse*1.9));
    } else {
      glow(1622,441,223,'#aacfff',.14+.06*Math.sin(t*.41));
      for (const [x,y,z,b] of points.slice(0,160)){
        g.fillStyle='#fff4ce';g.globalAlpha=Math.pow(0.5+0.5*Math.sin(t*(z+.3)+53*b),7)*.77;
        g.beginPath();g.arc(x*2400,y*550,1.1+z*2,0,Math.PI*2);g.fill();
      }
    }
    if(p.scene!=='dunes'){
      const forest=p.scene==='forest';
      for(let i=0;i<165;i++){
        const [x,y,z,b]=points[i], d=(y*y);
        const xx=(forest?1551:1452)+(x-.5)*(325+780*d)+Math.sin(t*.8+b*71)*18;
        const yy=(forest?917:871)+d*(forest?240:311);
        g.globalAlpha=p.tide*(.6+.4*(1-d))*Math.pow(.5+.5*Math.sin(5*z+42*b+t*(1+p.tide*2)),3)*.89;
        g.fillStyle='#ffdf89';
        g.fillRect(xx,yy,4+(5+d*45)*z,1.1+d*2.6);
      }
    }
    for(let i=0;i<90;i++){
      const [x,y,z,b]=points[i];
      const xx=((x*2400+wind*(17+23*z))%2470)-35;
      const yy=440+y*775+27*Math.sin(t*.45+b*48);
      g.globalAlpha=p.wind*.42*Math.pow(.5+.5*Math.sin(t*.6+z*70),2);
      g.fillStyle='#ffefbb';g.beginPath();g.ellipse(xx,yy,1.3+z*4,1.3+z,0,0,Math.PI*2);g.fill();
    }
    if(p.rain>0){
      g.globalCompositeOperation='source-over';g.globalAlpha=.25*p.rain;
      g.fillStyle='#142c4a';g.fillRect(0,0,2400,1350);
      g.globalCompositeOperation='screen';
      for(let i=0;i<points.length*p.rain;i++){
        const [x,y,z,b]=points[i];
        const yy=(y*1380+t*(680+510*z))%1380-30;
        const xx=((x*2800-yy*p.wind*.24+2800)%2800);
        g.strokeStyle='#d6ecff';g.globalAlpha=.075+.22*b;g.lineWidth=1+z*1.35;
        g.beginPath();g.moveTo(xx,yy);g.lineTo(xx-p.wind*(4+6*z),yy+19+z*20);g.stroke();
      }
    }
    g.globalAlpha=1;g.globalCompositeOperation='source-over';
    signal(playing);
  }
  function frame(ms){
    if(!document.hidden && ms-last>=33){
      paint(Math.min(.1,(ms-last)/1000));
      last=ms;
    }
    requestAnimationFrame(frame);
  }
  new ResizeObserver(fit).observe(canvas);
  fit();requestAnimationFrame(frame);
  return ()=>paint(0,true);
}
