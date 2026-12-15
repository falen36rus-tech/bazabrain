// Paint once per theme or viewport change. Only the small snow layer moves.
(() => {
  const root = document.documentElement;
  const scene = document.getElementById('winter-scene');
  if (!scene) return;
  const wire = document.getElementById('lights');
  const snow = document.getElementById('snowfall');
  let previous, frame;
  function paint() {
    const {winter, theme} = root.dataset;
    const dark = theme === 'dark';
    const w = scene.clientWidth, h = scene.clientHeight;
    const key = [winter, theme, w, h].join('/');
    if (previous === key) return;
    previous = key;
    if (winter !== 'true') {
      scene.width = wire.width = 0;
      snow.replaceChildren();
      return;
    }
    let seed = 2027;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function context(canvas) {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      const ctx = canvas.getContext('2d');
      ctx.scale(ratio, ratio);
      return ctx;
    }
    let c = context(scene);
    function dot(x,y,r,color) {
      c.fillStyle = color;
      c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
    }
    function line(x,y,a,b,color,width=1) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(a,b);
      c.strokeStyle=color; c.lineWidth=width; c.stroke();
    }
    function glow(x,y,r) {
      const halo=c.createRadialGradient(x,y,0,x,y,r*5);
      halo.addColorStop(0,'#fffbe6'); halo.addColorStop(.2,'#ffb43188'); halo.addColorStop(1,'#ff9b1800');
      dot(x,y,r*5,halo); dot(x,y,r,'#fff9ce');
    }
    for(let i=0;i<w/3;i++) {
      const x=w*rand(), y=h*rand();
      dot(x,y,rand()*1.8,dark?'#daedff66':'#ffffffcc');
      if(i%27===0) {
        c.save(); c.translate(x,y); c.scale(.3+rand(),.8);
        for(let j=0;j<6;j++) {
          c.rotate(Math.PI/3);
          const ink=dark?'#abd4ff42':'#ffffff98';
          line(0,0,0,20,ink);
          for(const d of [-1,1]) line(0,10,5*d,15,ink);
        }
        c.restore();
      }
    }
    // Mountain ridges, distant firs and snowdrifts.
    for(let layer=0;layer<4;layer++) {
      const base=h*(.74+.067*layer);
      const ridge=x=>base + Math.sin(x/118+layer)*h*.028 + Math.cos(x/69)*h*.012;
      const color=dark?['#1b365c','#102c50','#102544','#213e66']:['#b7d1ef','#a5c5e7','#86add3','#e0efff'];
      if(layer===1 || layer===2) {
        for(let x=0;x<w;x+=6+rand()*12) {
          const y=ridge(x)+14, size=(.07+rand()**3*.25)*h*(.5+Math.abs(x/w-.65));
          for(let t=0;t<42;t++) {
            const spread=size*t/230*(.55+rand()*.45);
            const top=y-size+t*size/42;
            line(x-spread,top+spread*.55,x,top,color[layer],size/28);
            line(x+spread,top+spread*.55,x,top,color[layer],size/28);
          }
        }
      }
      c.beginPath(); c.moveTo(0,h);
      for(let x=0;x<=w+6;x+=5) c.lineTo(x,ridge(x)+(layer===0?rand()*5:0));
      c.lineTo(w,h);
      const drift=c.createLinearGradient(0,base-h*.03,0,h);
      drift.addColorStop(0,dark?'#6992bf':'#fff'); drift.addColorStop(.35,color[layer]); drift.addColorStop(1,dark?'#102446':'#aacbed');
      c.fillStyle=drift; c.fill();
    }
    if(w>820 && h>550) {
      c.save();
      const scale=Math.min(w/1650,h/900,1.3);
      c.translate(w-111*scale,h-370*scale); c.scale(scale,scale);
      for(let tier=8;tier>=0;tier--) {
        const y=24+tier*32, radius=30+tier*12;
        for(let i=0;i<110;i++) {
          const x=(rand()*2-1)*radius;
          const end=y+26+Math.abs(x)*.28+rand()*18;
          line(0,y-18,x,end,['#092e29','#125044','#21634b','#0a403b'][i%4],6);
          for(let j=0;j<13;j++) line(x,end-6,x+rand()*17-9,end+rand()*11,'#194d3b',1.8);
        }
        for(let j=0;j<8;j++){
          const x=(rand()*2-1)*radius*.84;
          for(let k=0;k<12;k++) dot(x+rand()*24-12,y+25+Math.abs(x)*.25+rand()*6,3+rand()*5,k<6?'#abc7e0':'#eef7ff');
        }
        for(let j=-radius;j<=radius;j+=2){
          const a=y+49-17*(j/radius)**2;
          line(j,a,j+2,a,'#ffd77e',1.3);
          if((j+radius)%24===0) glow(j,a,3);
        }
        for(let j=0;j<3;j++){
          const x=(j-1)*radius*.7+rand()*14, a=y+27+rand()*13;
          const ball=c.createRadialGradient(x-3,a-4,0,x,a,10);
          ball.addColorStop(0,'white');ball.addColorStop(.34,j===1?'#ffc653':'#ec3446');ball.addColorStop(1,j===1?'#a95b15':'#810d27');
          dot(x,a,9,ball);
        }
      }
      glow(0,9,12);
      for(let j=0;j<10;j++){
        c.beginPath(); c.moveTo(0,9);
        const point=k=>[Math.sin(k*Math.PI/5)*(k%2?12:29),9-Math.cos(k*Math.PI/5)*(k%2?12:29)];
        c.moveTo(0,9);c.lineTo(...point(j));c.lineTo(...point(j+1));c.fillStyle=j%2?'#ffcd55':'#fff3ac';c.fill();
      }
      for(const [x,y,size,color] of [[-176,291,60,'#b52e42'],[-121,312,43,'#fff5dc'],[43,303,49,'#b71e36']]){
        c.fillStyle=color;c.fillRect(x,y,size,size*.8);c.fillRect(x-2,y,size+4,11);
        c.fillStyle='#edb650';c.fillRect(x+size*.4,y,size*.2,size*.8);
        for(const d of [-1,1]){c.beginPath();c.ellipse(x+size*.5+d*9,y-5,11,4,d*-.5,0,7);c.strokeStyle='#ffce6d';c.lineWidth=3;c.stroke();}
      }
      c.restore();
    }
    c=context(wire);
    const sag=x=>9+9*Math.sin(x/98)**2;
    for(let x=0;x<w;x+=2) line(x,sag(x),x+2,sag(x+2),'#78532c',1.4);
    for(let x=13;x<w;x+=36+rand()*17){
      const y=sag(x);line(x,y,x+1,y+6,'#846328',2);glow(x+1,y+8,2.3+rand()*1.3);
    }
    for(const side of [0,1]){
      c.save();if(side){c.translate(w,0);c.scale(-1,1);}
      for(let i=0;i<260;i++){
        const x=rand()*Math.min(190,w*.19);
        line(x,9,x+rand()*22,8+rand()*36*(1-x/200),['#174534','#33694e','#609273','#dceeff'][i%4],1.6);
      }
      for(let i=0;i<5;i++)dot(5+rand()*43,13+rand()*9,4,'#c83b4d');
      c.restore();
    }
    snow.replaceChildren();
    for(let i=0;i<Math.min(44,w/24);i++) {
      const flake=document.createElement('i');
      const size=2+rand()*4;
      Object.assign(flake.style,{width:size+'px',height:size+'px',left:rand()*100+'%',opacity:.3+rand()*.6,animationDuration:12+rand()*20+'s',animationDelay:-rand()*32+'s'});
      snow.append(flake);
    }
  }
  function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(paint);}
  window.addEventListener('resize',schedule);
  document.addEventListener('designchange',schedule);
  paint();
})();
