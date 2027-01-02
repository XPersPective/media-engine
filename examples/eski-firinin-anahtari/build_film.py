from pathlib import Path
import sys
import subprocess
import os
import json

ROOT = Path(__file__).resolve().parents[2]
gate = ROOT / "core" / "authorize-script.mjs"
subprocess.run(["node", str(gate), "film", *sys.argv[1:]], check=True)
ASSETS = ROOT / "engines" / "canvas2d"
BUILD = ROOT / "outputs" / "anahtar_build"

with open(os.path.join(BUILD, "audio_data.json"), "r", encoding="utf-8") as f:
    audio = json.load(f)

with open(os.path.join(ASSETS, "core.js"), "r", encoding="utf-8") as f:
    core_js = f.read()
with open(os.path.join(ASSETS, "studio.js"), "r", encoding="utf-8") as f:
    studio_js = f.read()
with open(os.path.join(ASSETS, "cels.js"), "r", encoding="utf-8") as f:
    cels_js = f.read()
with open(os.path.join(ASSETS, "LICENSE"), "r", encoding="utf-8") as f:
    mit_lic = f.read().replace("-->", "-- >")

dialogue_json = json.dumps(audio["dialogue"], ensure_ascii=False)
env_json = json.dumps(audio["env"], ensure_ascii=False)

HTML_TEMPLATE = r"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Eski Fırının Anahtarı · Sesli Sinematik Animatik</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#090b0f;display:grid;place-items:center;height:100dvh;overflow:hidden;font-family:system-ui,sans-serif}
  main{position:relative;width:min(100vw,200dvh)}
  #c{width:100%!important;height:auto!important;display:block;background:#120c08}
  #controls{position:absolute;inset:auto 0 0;display:flex;align-items:center;gap:10px;padding:5% 3% 2.2%;background:linear-gradient(transparent,#050403d9);opacity:0;transition:opacity .28s;color:#ffefcf;font:12px system-ui;font-variant-numeric:tabular-nums;pointer-events:none}
  #controls.on,#controls:focus-within,#controls:hover,main:hover #controls{opacity:1;pointer-events:auto}
  button{color:inherit;border:none;background:none;cursor:pointer;font-size:18px;padding:4px;min-width:28px}
  #time{flex:1;min-width:60px;height:3px;accent-color:#f6ba67;cursor:pointer}
  #counter{white-space:nowrap}
  .bar{display:none!important}
</style>
</head>
<body>
<main>
  <canvas id="c" width="1280" height="640" aria-label="Eski Fırının Anahtarı — Sesli Sinematik 2D Animatik"></canvas>
  <div id="controls">
    <button id="go" aria-label="Oynat / Duraklat">❚❚</button>
    <button id="re" aria-label="Baştan">↻</button>
    <input id="time" type="range" min="0" max="491" value="0" aria-label="Kare">
    <span id="counter">0:00 / 0:20</span>
  </div>
</main>
<!--
__MIT_LIC__
-->
<script>
__CORE_JS__
</script>
<script>
__STUDIO_JS__
</script>
<script>
__CELS_JS__
</script>
<script>
(function(){
'use strict';
const AUDIO_DIALOGUE = __DIALOGUE_JSON__;
const ENV = __ENV_JSON__;

const W = 1280, H = 640, FPS = 24, TOTAL = 492;
const INK = '#2b1810';
const PI = Math.PI;
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => { x = clamp(x); return x < 0.5 ? 4*x*x*x : 1 - Math.pow(-2*x+2, 3)/2; };
function rng(seed){ let a = seed|0; return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }

// Deterministic grain canvas (generated once!)
const grainC = document.createElement('canvas'); grainC.width = grainC.height = 256;
{ const gx = grainC.getContext('2d'), im = gx.createImageData(256, 256), gr = rng(1884);
  for(let i=0;i<im.data.length;i+=4){ const v = 100 + gr()*155; im.data[i]=v; im.data[i+1]=v-4; im.data[i+2]=v-10; im.data[i+3]=255; }
  gx.putImageData(im, 0, 0);
}

// ---------- Hand-shaped helper paths ----------
function inkStroke(ctx, lw=2.6, col=INK){
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineJoin='round'; ctx.lineCap='round'; ctx.stroke();
}
function fillInk(ctx, fill, lw=2.4, col=INK){
  ctx.fillStyle = fill; ctx.fill(); if(lw>0) inkStroke(ctx, lw, col);
}
function lg(ctx, x0, y0, x1, y1, stops){
  const g = ctx.createLinearGradient(x0,y0,x1,y1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}
function rg(ctx, x, y, r0, r1, stops){
  const g = ctx.createRadialGradient(x,y,r0,x,y,r1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}

// ---------- Lip-sync mouth (4 visemes driven by actual 24fps audio RMS!) ----------
function drawTalkingMouth(ctx, x, y, w, open, smile=0.45, color='#6c2f27', lipColor='#9e4d41', lw=2.1){
  ctx.save(); ctx.translate(x, y);
  if(open < 0.08){
    // Soft resting smile
    ctx.beginPath();
    ctx.moveTo(-w*0.52, -smile*3);
    ctx.quadraticCurveTo(0, smile*9, w*0.52, -smile*3.4);
    inkStroke(ctx, lw, lipColor);
    ctx.beginPath(); ctx.moveTo(-w*0.26, smile*4.5); ctx.quadraticCurveTo(0, smile*6.2, w*0.26, smile*4.3);
    ctx.strokeStyle='rgba(70,25,20,0.28)'; ctx.lineWidth=1.4; ctx.stroke();
  } else {
    // Open talking shape (E/A/O) — save outer path cleanly before clipping teeth/tongue!
    const isO = open > 0.62;
    const mw = isO ? w * 0.62 : w * (0.82 + open * 0.14);
    const mh = w * (0.18 + open * 0.52);
    const mouthPath = () => {
      ctx.beginPath();
      ctx.moveTo(-mw*0.55, -mh*0.1);
      ctx.quadraticCurveTo(0, -mh*0.55 - smile*1.5, mw*0.55, -mh*0.1);
      ctx.quadraticCurveTo(0, mh*0.95, -mw*0.55, -mh*0.1);
      ctx.closePath();
    };
    mouthPath();
    ctx.fillStyle = color; ctx.fill();
    ctx.save(); mouthPath(); ctx.clip();
    ctx.fillStyle = '#f2e8da';
    ctx.fillRect(-mw*0.45, -mh*0.55, mw*0.9, mh*0.32);
    ctx.fillStyle = '#c86c61';
    ctx.beginPath(); ctx.ellipse(0, mh*0.62, mw*0.36, mh*0.32, 0, 0, PI*2); ctx.fill();
    ctx.restore();
    mouthPath();
    inkStroke(ctx, lw*0.9, '#3e1a15');
  }
  ctx.restore();
}

// ---------- Natural painterly bakery background (cached once!) ----------
const bgCache = document.createElement('canvas'); bgCache.width = W; bgCache.height = H;
function buildBakeryCache(){
  const ctx = bgCache.getContext('2d'); const R = rng(777);
  // Warm plaster wall base
  ctx.fillStyle = lg(ctx, 0, 0, 0, H, [[0,'#c6a374'],[0.52,'#b89162'],[1,'#8c6844']]);
  ctx.fillRect(0, 0, W, H);
  // Watercolor blotches on plaster
  for(let i=0;i<55;i++){
    ctx.fillStyle = i%2 ? `rgba(115,74,40,${0.03+R()*0.05})` : `rgba(248,225,180,${0.04+R()*0.06})`;
    ctx.beginPath(); ctx.ellipse(R()*W, R()*H*0.85, 45+R()*160, 28+R()*90, R()*PI, 0, PI*2); ctx.fill();
  }
  // Exposed rustic stone patches
  const patches = [[210,120],[640,95],[930,190],[890,410],[470,290]];
  const stoneCols = ['#b08660','#9f7652','#bd956d','#936c4c'];
  for(const [px,py] of patches){
    for(let i=0;i<11;i++){
      const sw=40+R()*54, sh=20+R()*16, sx=px+(R()-0.5)*190, sy=py+(R()-0.5)*120;
      ctx.beginPath(); ctx.roundRect(sx, sy, sw, sh, 6);
      fillInk(ctx, stoneCols[Math.floor(R()*4)], 1.6, 'rgba(65,40,22,0.5)');
      ctx.beginPath(); ctx.moveTo(sx+6,sy+4); ctx.lineTo(sx+sw-10,sy+4);
      ctx.strokeStyle='rgba(255,236,200,0.28)'; ctx.lineWidth=2; ctx.stroke();
    }
  }
  // Ceiling timber beams
  ctx.fillStyle='#3b2416'; ctx.fillRect(0,0,W,34);
  ctx.beginPath(); ctx.rect(0,22,W,34); fillInk(ctx, '#563621', 2.4);
  for(let x=60;x<W;x+=280){ ctx.beginPath(); ctx.rect(x,0,58,64); fillInk(ctx, '#492d1b', 2.2); }

  // Wooden floor planks
  ctx.fillStyle = lg(ctx, 0, 500, 0, H, [[0,'#744f32'],[1,'#472e1c']]);
  ctx.fillRect(0, 500, W, H-500);
  ctx.beginPath(); ctx.moveTo(0,500); ctx.lineTo(W,500); inkStroke(ctx, 2.8);
  const fy=[500,524,552,586,626,650];
  for(let i=1;i<fy.length;i++){
    ctx.beginPath(); ctx.moveTo(0,fy[i]); ctx.lineTo(W,fy[i]); inkStroke(ctx, 1.5, 'rgba(35,20,10,0.55)');
    for(let x=60+(i*110)%220;x<W;x+=280){ ctx.beginPath(); ctx.moveTo(x,fy[i-1]); ctx.lineTo(x-12,fy[i]); inkStroke(ctx, 1.3, 'rgba(35,20,10,0.4)'); }
  }
  // Flour dusting near oven & counter
  for(let i=0;i<18;i++){
    ctx.fillStyle=`rgba(246,238,220,${0.08+R()*0.13})`;
    ctx.beginPath(); ctx.ellipse(260+R()*520, 515+R()*95, 22+R()*50, 4+R()*7, 0, 0, PI*2); ctx.fill();
  }

  // Hanging peels
  ctx.save(); ctx.translate(310,492); ctx.rotate(-0.07);
  ctx.beginPath(); ctx.roundRect(-6,-280,12,285,5); fillInk(ctx,'#8c6239',2);
  ctx.beginPath(); ctx.roundRect(-34,-390,68,120,28); fillInk(ctx,'#a67849',2.2);
  ctx.restore();
  ctx.save(); ctx.translate(362,492); ctx.rotate(-0.03);
  ctx.beginPath(); ctx.roundRect(-5,-250,10,255,4); fillInk(ctx,'#7d5631',2);
  ctx.beginPath(); ctx.roundRect(-18,-315,36,70,12); fillInk(ctx,'#94693e',2);
  ctx.restore();

  // Wall shelf + jars + hanging pan
  ctx.beginPath(); ctx.roundRect(425, 195, 235, 16, 4); fillInk(ctx,'#6e4a2d',2.4);
  [448,622].forEach(x=>{ ctx.beginPath(); ctx.moveTo(x,211); ctx.lineTo(x,246); ctx.lineTo(x+22,211); ctx.closePath(); fillInk(ctx,'#593a22',2); });
  // Jars
  [[445,42,56],[498,38,68],[552,36,48]].forEach(([jx,jw,jh])=>{
    ctx.beginPath(); ctx.roundRect(jx,195-jh,jw,jh,7); fillInk(ctx,'rgba(225,232,226,0.78)',2);
    ctx.fillStyle='#ede1c8'; ctx.beginPath(); ctx.roundRect(jx+4,195-jh*0.62,jw-8,jh*0.58,4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(jx-2,195-jh-10,jw+4,12,3); fillInk(ctx,'#9c9d9f',1.8);
  });
  // Clay bowl
  ctx.beginPath(); ctx.ellipse(618, 178, 34, 18, 0, 0, PI); ctx.closePath(); fillInk(ctx,'#985d38',2);
  // Hanging skillet
  ctx.beginPath(); ctx.roundRect(512, 222, 6, 46, 3); fillInk(ctx,'#6a6d75',1.8);
  ctx.beginPath(); ctx.arc(515, 294, 28, 0, PI*2); fillInk(ctx,'#72757e',2.4);
  ctx.fillStyle='#969aa3'; ctx.beginPath(); ctx.arc(515, 294, 20, 0, PI*2); ctx.fill();

  // Oak bakery counter
  ctx.beginPath(); ctx.rect(410, 355, 345, 165); fillInk(ctx,'#785334',2.6);
  [[428,374],[590,374]].forEach(([dx,dy])=>{
    ctx.beginPath(); ctx.roundRect(dx,dy,146,128,4); fillInk(ctx,'#825b39',2);
    ctx.beginPath(); ctx.roundRect(dx+12,dy+12,122,104,3); inkStroke(ctx,1.4,'rgba(45,25,12,0.5)');
  });
  ctx.beginPath(); ctx.roundRect(398, 340, 370, 22, 4); fillInk(ctx,'#996d46',2.5);
  // Artisan bread loaf
  ctx.save(); ctx.translate(470,340);
  ctx.beginPath(); ctx.ellipse(0,-22,56,28,0,0,PI*2); fillInk(ctx,'#c48138',2.4);
  ctx.fillStyle='#d99d56'; ctx.beginPath(); ctx.ellipse(-6,-31,38,14,0,0,PI*2); ctx.fill();
  [-24,-2,20].forEach(ox=>{ ctx.beginPath(); ctx.moveTo(ox-8,-36); ctx.quadraticCurveTo(ox,-28,ox+8,-16); inkStroke(ctx,4,'#f0cd8b'); });
  ctx.restore();
  // Woven basket
  ctx.save(); ctx.translate(585,340);
  ctx.beginPath(); ctx.arc(0,-54,42,PI,0); inkStroke(ctx,8,INK); inkStroke(ctx,4.5,'#c4965b');
  ctx.beginPath(); ctx.moveTo(-48,-54); ctx.lineTo(48,-54); ctx.lineTo(38,0); ctx.lineTo(-38,0); ctx.closePath(); fillInk(ctx,'#ad7d45',2.2);
  for(let y=-44;y<0;y+=11){ ctx.beginPath(); ctx.moveTo(-44,y); ctx.lineTo(44,y); inkStroke(ctx,1.2,'rgba(70,40,18,0.55)'); }
  ctx.restore();
  // Linen-covered flour jar
  ctx.save(); ctx.translate(682,340);
  ctx.beginPath(); ctx.roundRect(-26,-70,52,70,8); fillInk(ctx,'rgba(222,232,226,0.78)',2);
  ctx.fillStyle='#f3ece0'; ctx.beginPath(); ctx.roundRect(-22,-48,44,44,5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-32,-68); ctx.quadraticCurveTo(0,-92,32,-68); ctx.lineTo(28,-56); ctx.quadraticCurveTo(0,-52,-28,-56); ctx.closePath(); fillInk(ctx,'#e6d2a4',2);
  ctx.restore();

  // Brick wood-fired oven (left side; flames drawn live per frame!)
  ctx.beginPath(); ctx.rect(-10, 355, 290, 165); fillInk(ctx,'#a46442',2.8);
  for(let r=0;r<5;r++){
    const yy=355+r*33; ctx.beginPath(); ctx.moveTo(0,yy); ctx.lineTo(280,yy); inkStroke(ctx,1.4,'rgba(48,25,14,0.45)');
    for(let x=(r%2)*28;x<280;x+=56){ ctx.beginPath(); ctx.moveTo(x,yy); ctx.lineTo(x,yy+33); inkStroke(ctx,1.4,'rgba(48,25,14,0.45)'); }
  }
  // Wood storage arch
  ctx.beginPath(); ctx.moveTo(54,520); ctx.lineTo(54,435); ctx.arc(134,435,80,PI,0); ctx.lineTo(214,520); ctx.closePath(); fillInk(ctx,'#1b100a',2.6);
  [[82,502],[132,502],[182,502],[106,466],[158,466],[132,434]].forEach(([lx,ly])=>{
    ctx.beginPath(); ctx.arc(lx,ly,21,0,PI*2); fillInk(ctx,'#b88e5f',2);
    ctx.beginPath(); ctx.arc(lx,ly,11,0,PI*2); inkStroke(ctx,1.2,'#7c5634');
  });
  // Hearth slab
  ctx.beginPath(); ctx.roundRect(-10, 330, 305, 28, 4); fillInk(ctx,'#948b7e',2.6);
  // Oven dome
  ctx.beginPath(); ctx.moveTo(-10,330); ctx.bezierCurveTo(-10,70,275,70,275,330); ctx.closePath(); fillInk(ctx,'#b7744d',2.8);
  // Chimney neck
  ctx.beginPath(); ctx.moveTo(45,130); ctx.quadraticCurveTo(60,65,45,0); ctx.lineTo(205,0); ctx.quadraticCurveTo(190,65,205,130); ctx.closePath(); fillInk(ctx,'#a96944',2.6);
  // Plaster highlights on dome
  ctx.fillStyle='rgba(232,202,162,0.55)'; ctx.beginPath(); ctx.ellipse(52,190,48,26,0.35,0,PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(225,245,36,48,-0.25,0,PI*2); ctx.fill();
  // Firebox brick arch frame
  ctx.beginPath(); ctx.moveTo(64,330); ctx.lineTo(64,265); ctx.arc(134,265,70,PI,0); ctx.lineTo(204,330);
  inkStroke(ctx, 26, INK); inkStroke(ctx, 21, '#925436');

  // Heavy paneled wooden door (right side; golden glow drawn live!)
  ctx.beginPath(); ctx.rect(1030, 30, 260, 560); fillInk(ctx,'#543720',2.8);
  ctx.beginPath(); ctx.rect(1046, 46, 234, 540);
  ctx.fillStyle = lg(ctx, 1046, 0, 1280, 0, [[0,'#7e5534'],[1,'#563922']]); ctx.fill(); inkStroke(ctx,2.6);
  [[1070,76],[1172,76],[1070,310],[1172,310]].forEach(([px,py])=>{
    ctx.beginPath(); ctx.roundRect(px,py,86,204,4); fillInk(ctx,'rgba(45,26,14,0.18)',2);
    ctx.beginPath(); ctx.roundRect(px+10,py+10,66,184,3); inkStroke(ctx,1.4,'rgba(40,22,10,0.45)');
  });
  // Brass plate + knob
  ctx.beginPath(); ctx.roundRect(1062, 290, 26, 78, 8); fillInk(ctx,'#a68332',2);
  ctx.beginPath(); ctx.arc(1075, 314, 15, 0, PI*2);
  ctx.fillStyle = rg(ctx, 1070, 309, 2, 16, [[0,'#f6dd84'],[1,'#84621d']]); ctx.fill(); inkStroke(ctx,2.2);

  // Flour sack left foreground
  ctx.save(); ctx.translate(42,568);
  ctx.beginPath(); ctx.moveTo(-66,0); ctx.bezierCurveTo(-84,-68,-64,-128,-32,-142); ctx.quadraticCurveTo(0,-158,34,-142);
  ctx.bezierCurveTo(68,-124,80,-62,64,0); ctx.closePath(); fillInk(ctx,'#d2bf98',2.6);
  ctx.beginPath(); ctx.ellipse(0,-142,26,8,0,0,PI*2); fillInk(ctx,'#ede3cc',2);
  ctx.restore();
}
buildBakeryCache();

function drawOvenFire(ctx, t){
  const fl = 1 + 0.14*Math.sin(t*9.2) + 0.08*Math.sin(t*19.7);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(64,330); ctx.lineTo(64,265); ctx.arc(134,265,70,PI,0); ctx.lineTo(204,330); ctx.closePath();
  ctx.fillStyle = rg(ctx, 134, 320, 6, 125*fl, [[0,'#ffd27a'],[0.45,'#c94f1e'],[1,'#180b06']]);
  ctx.fill(); ctx.clip();
  for(let i=0;i<7;i++){
    const x=84+i*17, n=Math.sin(t*6.4+i*1.8)*0.5+Math.sin(t*12.3+i*0.9)*0.3;
    const h=66+28*n+(i===3?22:0)-Math.abs(i-3)*6, sw=Math.sin(t*4.5+i)*7;
    const fCol=(col,hh,ww)=>{
      ctx.beginPath(); ctx.moveTo(x-ww,328);
      ctx.bezierCurveTo(x-ww*1.1,328-hh*0.45,x+sw-ww*0.3,328-hh*0.75,x+sw,328-hh);
      ctx.bezierCurveTo(x+sw+ww*0.3,328-hh*0.75,x+ww*1.1,328-hh*0.45,x+ww,328);
      ctx.closePath(); ctx.fillStyle=col; ctx.fill();
    };
    fCol('#e5531d', h, 16); fCol('#ffa12d', h*0.72, 11); fCol('#ffe98e', h*0.44, 6);
  }
  // Glowing logs
  ctx.beginPath(); ctx.moveTo(74,324); ctx.lineTo(192,308); inkStroke(ctx,14,'#382015'); inkStroke(ctx,3,'#ff7f2c');
  ctx.beginPath(); ctx.moveTo(82,308); ctx.lineTo(196,324); inkStroke(ctx,13,'#462819');
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(64,330); ctx.lineTo(64,265); ctx.arc(134,265,70,PI,0); ctx.lineTo(204,330); inkStroke(ctx,2.8);
}

function drawKeyholeGlow(ctx, glow){
  if(glow <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.fillStyle = rg(ctx, 1075, 344, 3, 180*glow+40, [[0,`rgba(255,228,150,${0.92*glow})`],[0.35,`rgba(255,190,95,${0.42*glow})`],[1,'rgba(255,170,70,0)']]);
  ctx.fillRect(880, 140, 380, 420);
  // Thin sliver along door seam
  ctx.strokeStyle = `rgba(255,224,148,${0.95*glow})`; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(1046, 46); ctx.lineTo(1046, 586); ctx.stroke();
  ctx.restore();
  // Bright keyhole shape
  ctx.fillStyle = `rgba(255,236,170,${0.4+0.6*glow})`;
  ctx.beginPath(); ctx.arc(1075,342,4.5,0,PI*2); ctx.moveTo(1072,344); ctx.lineTo(1070,356); ctx.lineTo(1080,356); ctx.lineTo(1078,344); ctx.fill();
}

// ---------- Ornate forged iron key ----------
function drawKey(ctx, x, y, scale=1, rot=0.18, glint=0){
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  // Outer bow ring
  ctx.beginPath(); ctx.arc(0,0,18,0,PI*2); ctx.strokeStyle=INK; ctx.lineWidth=11; ctx.stroke();
  ctx.strokeStyle='#5c5c66'; ctx.lineWidth=6.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,18,PI*1.05,PI*1.65); ctx.strokeStyle='#c5c5d4'; ctx.lineWidth=2; ctx.stroke();
  // Decorative collar
  ctx.beginPath(); ctx.roundRect(-8,16,16,9,3); fillInk(ctx,'#676773',2);
  // Shaft & teeth
  ctx.beginPath(); ctx.roundRect(-4.5,24,9,78,3); fillInk(ctx,'#595963',2.2);
  ctx.beginPath(); ctx.rect(4,72,21,8); ctx.rect(4,86,15,9); fillInk(ctx,'#52525c',2.2);
  // Warm amber firelight edge highlight
  ctx.beginPath(); ctx.moveTo(-2,28); ctx.lineTo(-2,94); ctx.strokeStyle='rgba(255,212,140,0.72)'; ctx.lineWidth=1.8; ctx.stroke();
  if(glint > 0.02){
    ctx.save(); ctx.translate(-9,-10); ctx.rotate(glint*0.8);
    ctx.fillStyle=`rgba(255,248,215,${glint})`;
    for(let i=0;i<4;i++){ ctx.rotate(PI/2); ctx.beginPath(); ctx.moveTo(0,-2.5); ctx.lineTo(22*glint,0); ctx.lineTo(0,2.5); ctx.fill(); }
    ctx.restore();
  }
  ctx.restore();
}

// ---------- Painterly NENE (consistent identity across P01..P06 & refs!) ----------
function drawNene(ctx, x, y, sc, opts){
  const { facing=-1, view='side', talk=0, smile=0.55, blink=0, tilt=0, t=0, reachKey=0, headOnly=false } = opts || {};
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  const br = Math.sin(t*1.9)*0.008;
  const skin='#ecc29d', skinSh='#d7a57e', sweater='#61402d', apron='#ae473a', apronSh='#8d342a', hair='#b8b8be', hairHi='#dadce0';

  if(!headOnly){
    ctx.save(); ctx.scale(1, 1+br);
    // Contact shadow on wooden floor
    ctx.fillStyle='rgba(25,12,6,0.34)'; ctx.beginPath(); ctx.ellipse(0, 315, 78, 12, 0, 0, PI*2); ctx.fill();
    // Dress / lower skirt
    ctx.beginPath(); ctx.moveTo(-58,95); ctx.quadraticCurveTo(-72,210,-68,310); ctx.lineTo(68,310); ctx.quadraticCurveTo(72,210,58,95); ctx.closePath();
    fillInk(ctx,'#423c42',2.8);
    // Warm sweater torso
    ctx.beginPath(); ctx.moveTo(-26,-4); ctx.quadraticCurveTo(-68,4,-76,46); ctx.quadraticCurveTo(-82,118,-62,135);
    ctx.lineTo(62,135); ctx.quadraticCurveTo(82,118,76,46); ctx.quadraticCurveTo(68,4,26,-4); ctx.closePath();
    fillInk(ctx, lg(ctx,-70,0,70,0,[[0,'#764e36'],[0.55,sweater],[1,'#472e20']]), 2.8);
    // Baker's terracotta apron
    ctx.beginPath(); ctx.moveTo(-36,42); ctx.lineTo(36,42); ctx.lineTo(44,126); ctx.quadraticCurveTo(72,205,64,296);
    ctx.lineTo(-64,296); ctx.quadraticCurveTo(-72,205,-44,126); ctx.closePath();
    fillInk(ctx, lg(ctx,-60,40,60,290,[[0,'#c45747'],[0.6,apron],[1,apronSh]]), 2.6);
    // Apron straps + waist tie + pocket + flour dust
    ctx.beginPath(); ctx.moveTo(-34,42); ctx.lineTo(-22,2); ctx.moveTo(34,42); ctx.lineTo(22,2); inkStroke(ctx,7,INK); inkStroke(ctx,4,apron);
    ctx.beginPath(); ctx.roundRect(-48,120,96,12,4); fillInk(ctx,apronSh,2);
    ctx.beginPath(); ctx.ellipse(-10,136,13,7,0.4,0,PI*2); fillInk(ctx,apronSh,1.8);
    ctx.beginPath(); ctx.ellipse(10,136,13,7,-0.4,0,PI*2); fillInk(ctx,apronSh,1.8);
    ctx.beginPath(); ctx.roundRect(-28,176,56,48,5); ctx.fillStyle='rgba(85,20,16,0.18)'; ctx.fill(); inkStroke(ctx,1.8,'rgba(60,20,16,0.5)');
    // Subtle flour smudge
    ctx.fillStyle='rgba(250,242,226,0.22)'; ctx.beginPath(); ctx.ellipse(-18,162,24,10,-0.2,0,PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16,225,20,16,0.3,0,PI*2); ctx.fill();

    // Reaching arm (to screen left when facing=-1)
    ctx.save();
    const reachAng = reachKey > 0 ? lerp(0.1, -0.45, reachKey) : 0.14;
    ctx.translate(facing*52, 42);
    ctx.rotate(facing * reachAng);
    ctx.beginPath(); ctx.moveTo(-14,0); ctx.quadraticCurveTo(facing*32,48,facing*72,62); ctx.lineTo(facing*64,90); ctx.quadraticCurveTo(facing*14,82,-18,32); ctx.closePath();
    fillInk(ctx, sweater, 2.6);
    // Warm amber rim light on forearm
    ctx.beginPath(); ctx.moveTo(facing*62,64); ctx.quadraticCurveTo(facing*92,58,facing*112,62); inkStroke(ctx,18,INK); inkStroke(ctx,13.5,skin);
    ctx.beginPath(); ctx.ellipse(facing*118,62,15,11,0,0,PI*2); fillInk(ctx,skin,2.2);
    ctx.restore();
    ctx.restore();
  }

  // Neck
  ctx.beginPath(); ctx.roundRect(-16,-28,32,34,10); fillInk(ctx, skinSh, 2.2);

  // Head group
  ctx.save(); ctx.translate(0, -34); ctx.rotate(tilt);
  // Silver bun (back)
  ctx.beginPath(); ctx.arc(facing*-36, -68, 25, 0, PI*2); fillInk(ctx, '#a6a7ad', 2.4);
  ctx.beginPath(); ctx.arc(facing*-36, -68, 15, 0.2, 4.3); inkStroke(ctx,1.5,'rgba(75,75,82,0.55)');
  // Hair back volume
  ctx.beginPath(); ctx.ellipse(facing*-8, -38, 46, 48, 0, 0, PI*2); fillInk(ctx, hair, 2.5);
  // Ears
  if(view==='front'){
    ctx.beginPath(); ctx.ellipse(-42,-30,8,12,0,0,PI*2); fillInk(ctx,skin,2);
    ctx.beginPath(); ctx.ellipse(42,-30,8,12,0,0,PI*2); fillInk(ctx,skin,2);
  }
  // Face shape (warm amber key light on side facing oven!)
  ctx.beginPath(); ctx.ellipse(0, -30, 41, 48, 0, 0, PI*2);
  fillInk(ctx, lg(ctx, -40, -50, 42, 0, [[0,'#f6d4b2'],[0.6,skin],[1,skinSh]]), 2.6);
  // Hair front swept bangs with strands
  ctx.beginPath(); ctx.moveTo(-43,-24); ctx.bezierCurveTo(-48,-76,-14,-90,10,-86); ctx.bezierCurveTo(38,-82,48,-58,42,-22);
  ctx.quadraticCurveTo(22,-58,0,-60); ctx.quadraticCurveTo(-24,-62,-43,-24); ctx.closePath();
  fillInk(ctx, lg(ctx,-40,-80,40,-30,[[0,hairHi],[0.6,hair],[1,'#8f9199']]), 2.4);
  ctx.strokeStyle='rgba(75,76,84,0.42)'; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.moveTo(-24,-74); ctx.quadraticCurveTo(-34,-50,-38,-32); ctx.moveTo(0,-80); ctx.quadraticCurveTo(-18,-62,-28,-48); ctx.moveTo(20,-76); ctx.quadraticCurveTo(30,-56,36,-34); ctx.stroke();
  // Warm fire rim highlight on hair edge
  ctx.beginPath(); ctx.arc(-4,-40,42,PI*0.9,PI*1.32); ctx.strokeStyle='rgba(255,205,130,0.65)'; ctx.lineWidth=2.6; ctx.stroke();

  // Gentle cheeks
  ctx.fillStyle='rgba(218,108,90,0.22)';
  const eo = 1 - clamp(blink);
  const fx = view==='front' ? 0 : facing*9;
  ctx.beginPath(); ctx.ellipse(fx-21, -18, 9, 5.5, 0, 0, PI*2); ctx.ellipse(fx+21, -18, 9, 5.5, 0, 0, PI*2); ctx.fill();
  // Eyes + kind wrinkles
  [fx-15, fx+15].forEach(ex=>{
    ctx.beginPath(); ctx.ellipse(ex, -31, 5.5, 5.2*eo+0.5, 0, 0, PI*2); ctx.fillStyle='#2a1912'; ctx.fill();
    if(eo>0.35){
      ctx.fillStyle='#ffe2ad'; ctx.beginPath(); ctx.arc(ex-1.8, -33, 1.8, 0, PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ex+1.2, -33.6, 1.0, 0, PI*2); ctx.fill();
    }
    // soft crow's feet & under-eye fold
    ctx.strokeStyle='rgba(90,50,35,0.42)'; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.arc(ex, -27, 8, 0.2*PI, 0.8*PI); ctx.stroke();
    // gentle silver eyebrows lifted slightly when talking
    const by = -44 - talk*2.8;
    ctx.beginPath(); ctx.moveTo(ex-9, by+1); ctx.quadraticCurveTo(ex, by-4.5, ex+9, by+1);
    inkStroke(ctx, 2.8, '#85868e');
  });
  // Nose
  ctx.beginPath(); ctx.moveTo(fx-1, -30); ctx.quadraticCurveTo(fx+(view==='front'?5:facing*8), -14, fx-2, -11); inkStroke(ctx, 2.1, '#8c5a40');
  // Lip-synced talking mouth!
  drawTalkingMouth(ctx, fx, -1, 24, talk, smile, '#682d25', '#9e4b3f', 2.2);
  ctx.restore();
  ctx.restore();
}

// ---------- Painterly ALI (consistent identity across P01..P06 & refs!) ----------
function drawAli(ctx, x, y, sc, opts){
  const { talk=0, smile=0.5, blink=0, tilt=0, lookY=-0.2, t=0, headOnly=false } = opts || {};
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  const br = Math.sin(t*2.3+1)*0.01;
  const skin='#f2caa5', skinSh='#daa880', shirt='#5880b8', vest='#2c436f', cap='#785234', hair='#2d1e15';

  if(!headOnly){
    ctx.save(); ctx.scale(1, 1+br);
    // Floor contact shadow
    ctx.fillStyle='rgba(25,12,6,0.34)'; ctx.beginPath(); ctx.ellipse(0, 212, 54, 10, 0, 0, PI*2); ctx.fill();
    // Trousers
    ctx.beginPath(); ctx.rect(-34,116,68,94); fillInk(ctx,'#383d48',2.6);
    ctx.beginPath(); ctx.moveTo(0,126); ctx.lineTo(0,210); inkStroke(ctx,1.8);
    // Blue shirt + collar
    ctx.beginPath(); ctx.moveTo(-24,0); ctx.quadraticCurveTo(-48,4,-50,36); ctx.lineTo(-46,122); ctx.lineTo(46,122); ctx.lineTo(50,36); ctx.quadraticCurveTo(48,4,24,0); ctx.closePath();
    fillInk(ctx, lg(ctx,-45,0,45,0,[[0,'#759ed4'],[0.55,shirt],[1,'#3e6092']]), 2.6);
    // Knitted navy vest
    ctx.beginPath(); ctx.moveTo(-18,12); ctx.lineTo(0,58); ctx.lineTo(18,12); ctx.lineTo(44,24); ctx.lineTo(42,126); ctx.lineTo(-42,126); ctx.lineTo(-44,24); ctx.closePath();
    fillInk(ctx, lg(ctx,-40,12,40,120,[[0,'#3b578a'],[0.6,vest],[1,'#1e2f50']]), 2.6);
    // Reaching sleeve right
    ctx.beginPath(); ctx.moveTo(28,24); ctx.quadraticCurveTo(64,34,92,16); ctx.lineTo(96,38); ctx.quadraticCurveTo(62,58,24,48); ctx.closePath(); fillInk(ctx,shirt,2.4);
    ctx.beginPath(); ctx.ellipse(98,26,12,9.5,-0.2,0,PI*2); fillInk(ctx,skin,2.2);
    ctx.restore();
  }

  // Neck (overlaps cleanly behind both jaw & shirt collar)
  ctx.beginPath(); ctx.roundRect(-13,-40,26,52,10); fillInk(ctx,skinSh,2.2);
  // Head group (tilts slightly up looking at Nene!)
  ctx.save(); ctx.translate(0,-28); ctx.rotate(tilt);
  // Back hair under cap
  ctx.beginPath(); ctx.moveTo(-34,-38); ctx.quadraticCurveTo(-40,-8,-24,0); ctx.lineTo(-4,-6); ctx.lineTo(-4,-42); ctx.closePath(); fillInk(ctx,hair,2.2);
  // Face
  ctx.beginPath(); ctx.ellipse(4,-34,36,39,0,0,PI*2);
  fillInk(ctx, lg(ctx,-32,-60,36,-8,[[0,'#f8d9ba'],[0.65,skin],[1,skinSh]]), 2.6);
  // Ear
  ctx.beginPath(); ctx.ellipse(-28,-32,7.5,11,0,0,PI*2); fillInk(ctx,skin,2);
  // Hair bangs
  ctx.beginPath(); ctx.moveTo(-10,-62); ctx.lineTo(2,-48); ctx.lineTo(12,-60); ctx.lineTo(22,-46); ctx.lineTo(30,-60); ctx.closePath(); fillInk(ctx,hair,1.8);
  // Brown wool flat cap (iconic silhouette!)
  ctx.beginPath(); ctx.moveTo(-38,-50); ctx.bezierCurveTo(-42,-96,36,-102,48,-54); ctx.quadraticCurveTo(6,-46,-38,-50); ctx.closePath();
  fillInk(ctx, lg(ctx,-36,-92,42,-50,[[0,'#986b45'],[0.6,cap],[1,'#523721']]), 2.6);
  ctx.beginPath(); ctx.moveTo(14,-52); ctx.quadraticCurveTo(46,-56,64,-47); ctx.quadraticCurveTo(54,-40,22,-44); ctx.closePath(); fillInk(ctx,'#5e3e26',2.2);
  // Warm rim light on cap
  ctx.beginPath(); ctx.arc(-4,-58,36,PI*1.05,PI*1.45); ctx.strokeStyle='rgba(255,208,132,0.65)'; ctx.lineWidth=2.4; ctx.stroke();

  // Warm cheek blush
  ctx.fillStyle='rgba(225,108,90,0.25)'; ctx.beginPath(); ctx.ellipse(26,-22,7,4.5,0,0,PI*2); ctx.fill();
  // Eyes with amber firelight catchlight
  const eo = 1 - clamp(blink);
  [[2,-34],[22,-34]].forEach(([ex,ey])=>{
    ctx.beginPath(); ctx.ellipse(ex, ey+lookY*3, 5.2, 6.6*eo+0.5, 0, 0, PI*2); ctx.fillStyle='#241610'; ctx.fill();
    if(eo>0.35){
      ctx.fillStyle='#ffdf9f'; ctx.beginPath(); ctx.arc(ex+1.6, ey+lookY*3-2, 2.0, 0, PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ex-1.2, ey+lookY*3-2.6, 1.0, 0, PI*2); ctx.fill();
    }
    const by = ey - 12 - talk*2.2;
    ctx.beginPath(); ctx.moveTo(ex-6,by); ctx.quadraticCurveTo(ex,by-3.5,ex+6,by); inkStroke(ctx,2.5,hair);
  });
  // Nose
  ctx.beginPath(); ctx.moveTo(32,-32); ctx.quadraticCurveTo(42,-24,33,-20); inkStroke(ctx,2.0,'#8a593f');
  // Lip-synced mouth
  drawTalkingMouth(ctx, 18, -10, 18, talk, smile, '#682c25', '#99483d', 2.0);
  ctx.restore();
  ctx.restore();
}

// ---------- Floating flour/dust motes ----------
const motes = Array.from({length:48}, (_,i)=>{ const r=rng(500+i); return {x:r()*W,y:r()*H,r:1.2+r()*2.4,sp:10+r()*18,ph:r()*10,a:0.15+r()*0.3}; });
function drawAtmosphere(ctx, t, flicker, grainShift){
  ctx.save();
  ctx.globalCompositeOperation='screen';
  // Warm amber firelight wash from oven
  ctx.fillStyle = rg(ctx, 180, 315, 20, 620*flicker, [[0,`rgba(255,155,62,${0.34*flicker})`],[0.5,`rgba(235,120,42,${0.12*flicker})`],[1,'rgba(0,0,0,0)']]);
  ctx.fillRect(0, 0, W, H);
  // Subtle floating dust motes catching light
  for(const m of motes){
    const mx=(m.x+Math.sin(t*0.5+m.ph)*24+t*5)%W;
    const my=((m.y-t*m.sp)%H+H)%H;
    const warm=clamp(1-mx/900);
    ctx.fillStyle=`rgba(255,${Math.round(218+warm*25)},${Math.round(165-warm*20)},${m.a*(0.5+0.5*Math.sin(t*1.8+m.ph))})`;
    ctx.beginPath(); ctx.arc(mx,my,m.r,0,PI*2); ctx.fill();
  }
  ctx.restore();
  // Soft cinematic vignette
  const vg=ctx.createRadialGradient(W/2,H*0.48,H*0.28,W/2,H*0.48,H*0.92);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(16,8,4,0.52)');
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
  // Paper/film grain
  ctx.save(); ctx.globalCompositeOperation='overlay'; ctx.globalAlpha=0.05;
  ctx.translate((grainShift*37)%256, (grainShift*89)%256);
  ctx.fillStyle=ctx.createPattern(grainC,'repeat'); ctx.fillRect(-256,-256,W+512,H+512);
  ctx.restore();
}

// ---------- Shot renderer (6 Hollywood composed shots!) ----------
const PREVIZ = {
  version: 2.1,
  title: "Eski Fırının Anahtarı",
  fps: FPS,
  frames: TOTAL,
  width: W,
  height: H,
  source: "İlk yüklenen fırın/nine/çocuk/anahtar sahnesinden uyarlanan sesli Türkçe 2D sinematik animatik.",
  intent: "Dedenin bıraktığı eski anahtar bir eşya değil, karanlık gecelerde devredilen sıcak bir ışıktır.",
  style: "Warm painterly 2D illustrated animation. Hand-shaped tapered dark espresso ink contours, subtle cold-press paper grain. Palette: terracotta apron, amber wood-oven firelight (2200K), warm cream plaster, aged oak timber, cool slate shadow bounce (5200K).",
  axis: "180° eksen kilidi: Fırın ve Ali solda, Nene sağda, ağır ahşap kapı en sağda. P02 ve P05 Nene’ye, P04 Ali’ye bakış eşleşmesiyle kesilir.",
  avoid: "Keep Nene's silver bun, red apron, Ali's tilted flat cap, blue shirt and navy vest, oven shape and iron key design identical across all shots. No modern electric fixtures, no extra characters, no sudden camera jumps.",
  refs: [
    { id: "nene-side", title: "Nene · yarım boy", role: "identity", prompt: "Warm elderly baker grandmother, silver hair tied in a neat high bun, gentle crow's-feet wrinkles, kind brown eyes, brown knitted cardigan, terracotta baker's apron with subtle flour dusting, calm wise smile." },
    { id: "nene-front", title: "Nene · önden yakın", role: "identity", prompt: "Same elderly grandmother facing forward, soft amber firelight on the left side of her face and silver bun, warm catchlight in brown eyes, gentle smile lines." },
    { id: "ali-side", title: "Ali · üç çeyrek", role: "identity", prompt: "Young boy wearing a tilted brown wool flat cap, tousled dark hair, dusty blue collared shirt under a knitted navy vest, wide expressive dark eyes reflecting warm orange firelight." },
    { id: "key", title: "Eski demir anahtar", role: "prop", prompt: "Ornate hand-forged antique iron key with round bow, collar ring, long worn shaft and notched double teeth catching warm amber firelight." },
    { id: "bakery", title: "Taş fırın mutfak (boş dekor)", role: "setting", prompt: "Cozy rustic European stone bakery interior with arched brick wood-fired oven on the left, wooden peels, oak counter with scored loaf, woven basket and linen flour jar, shelf of jars, and heavy paneled oak door on the far right." }
  ],
  dialogue: AUDIO_DIALOGUE.map(d => ({ speaker: d.speaker, text: d.text, start: d.start, end: d.end })),
  soundCues: [
    { cue: "Sıcak taş fırın çıtırtısı (tüm film)", start: 0, end: TOTAL },
    { cue: "Anahtarın demir tınısı (hafif)", start: 185, end: 215 }
  ],
  "continuityLedger": [{"id": "anahtar", "unit": "referans", "reference": "Demir anahtarın özgün uzunluğu", "byShot": [{"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}]}],
  shots: [
    {
      id: "P01", start: 0, hero: 32, end: 60,
      title: "Fırın Başında",
      intent: "Sıcak mekânı, ocağı, nineyi ve çocuğu tek bakışta kur.",
      camera: { lensMm: 28, scale: "genel", angle: "Göz hizası, hafif sola kaydırılmış geniş mutfak", move: "Yavaş yaklaşma", focus: "Fırın, Ali ve Nene aynı netlikte" },
      lighting: { key: "Amber wood-oven fire screen left low (2200K)", fill: "Warm plaster wall bounce", rim: "Soft golden edge on hair & apron", shadowDir: "Long soft shadows toward screen right", colorTemp: "2400K warm fire vs 4800K door shadow" },
      light: "Fırın ateşi sol altta; sıcak ışık tezgâh üzerinden Nene ve Ali’ye yayılıyor.",
      image: "Wide establishing shot of rustic stone bakery kitchen. Blazing brick wood-fired oven on left, wooden counter with loaf, basket and flour jar centered, boy in flat cap facing right toward kind grandmother in terracotta apron, heavy oak door at far right.",
      motion: "Slow gentle push-in toward Nene and Ali as oven flames dance and flour motes drift through the warm light. Nene looks warmly at Ali.",
      continuity: "Fırın sol, Ali sol-orta, Nene sağ-orta, kapı en sağ.",
      refs: ["bakery", "nene-side", "ali-side", "key"]
    },
    {
      id: "P02", start: 60, hero: 112, end: 168,
      title: "Nene Konuşur",
      intent: "Sözün ağırlığını ve Nene’nin şefkatini yüzünden oku.",
      camera: { lensMm: 50, scale: "orta yakın", angle: "Ali’nin omuz çizgisi hizasından Nene’ye", move: "Çok hafif yaklaşma", focus: "Nene’nin gözleri ve ağzı net, raf yumuşak" },
      lighting: { key: "Warm firelight from screen left (2200K)", fill: "Soft neutral plaster bounce", rim: "Amber rim on silver bun & cheek", shadowDir: "Right side of face falls gently into warm umber shadow", colorTemp: "2400K warm intimate" },
      light: "Sol taraftan gelen sıcak ocak ışığı Nene’nin yanaklarını ve gümüş topuzunu aydınlatıyor.",
      image: "Medium close-up of elderly grandmother in terracotta apron speaking gently toward screen left, soft out-of-focus bakery shelves and warm amber fire glow behind.",
      motion: "Nene speaks warmly with natural lip movement, gentle blinking, soft eyebrow lift and subtle head nod toward Ali.",
      continuity: "Nene sağda sola bakıyor, anahtar el hizasında.",
      refs: ["nene-front", "nene-side", "bakery"]
    },
    {
      id: "P03", start: 168, hero: 198, end: 228,
      title: "Anahtarın Devri",
      intent: "Eşyanın tarihini ve iki el arasındaki sessiz bağı vurgula.",
      camera: { lensMm: 85, scale: "çok yakın (makro)", angle: "El hizası, yan açı", move: "Sabit, hafif nefes kayması", focus: "Anahtar ve parmaklar keskin, ocak tamamen bokeh" },
      lighting: { key: "Warm backlight from wood-fired oven", fill: "Soft warm palm bounce", rim: "Crisp gold highlight on forged iron teeth", shadowDir: "Soft contact shadow between fingers and iron ring", colorTemp: "2300K golden macro" },
      light: "Ateşin ters ışığı demir anahtarın kenarlarında ince altın bir parıltı bırakıyor.",
      image: "Macro close-up of an antique forged iron key held between an elderly weathered hand on the right and a child's small hand reaching from the left, glowing amber oven fire bokeh behind.",
      motion: "The key gently swings slightly and passes into the boy's palm as a subtle golden glint travels along the iron bow; dust motes drift slowly.",
      continuity: "Nene’nin eli sağdan, Ali’nin eli soldan geliyor.",
      refs: ["key", "nene-side", "ali-side"]
    },
    {
      id: "P04", start: 228, hero: 274, end: 330,
      title: "Ali’nin Sorusu",
      intent: "Çocuğun merakını ve ateş ışığındaki saf bakışını göster.",
      camera: { lensMm: 65, scale: "yakın", angle: "Nene’nin bakış hizasından aşağı doğru hafif açı", move: "Hafif yaklaşma", focus: "Ali’nin gözleri keskin, fırın yumuşak" },
      lighting: { key: "Oven fire warm glow from left-rear", fill: "Soft warm bounce off counter", rim: "Golden rim along wool cap edge", shadowDir: "Soft shadow across right jaw", colorTemp: "2400K glowing amber" },
      light: "Fırının sıcak turuncu yansıması Ali’nin iri gözlerinde küçük kıvılcımlar oluşturuyor.",
      image: "Close-up of young boy in tilted brown flat cap and navy vest looking up right with wide curious eyes, speaking softly, glowing brick oven blurred in background.",
      motion: "Ali tilts his chin slightly upward and asks his question with clear lip-sync, natural blinking and subtle brow curiosity.",
      continuity: "Ali solda sağa-yukarı bakıyor; aynı kasket ve mavi gömlek.",
      refs: ["ali-side", "bakery"]
    },
    {
      id: "P05", start: 330, hero: 378, end: 432,
      title: "Sır",
      intent: "Cevabın sıcaklığını sessiz bir gülümsemeyle taşı.",
      camera: { lensMm: 75, scale: "yakın", angle: "Göz hizası, hafif üç çeyrek", move: "Çok yavaş nefes yaklaşması", focus: "Nene’nin gözleri net, kavanozlar yumuşak" },
      lighting: { key: "Warm flickering firelight (2200K)", fill: "Gentle cream plaster wrap", rim: "Bright silver highlight on bun", shadowDir: "Soft wrap shadow on far cheek", colorTemp: "2500K serene warm" },
      light: "Ateş titredikçe Nene’nin yüzündeki sıcak ışık usulca nefes alıyor.",
      image: "Intimate close-up of elderly grandmother smiling warmly while speaking, soft out-of-focus flour jars and glowing bakery wall behind her.",
      motion: "Nene delivers the final line slowly with heartfelt lip-sync, softens into a serene smile, gentle nod at the end.",
      continuity: "P02 ile aynı taraf ve ışık yönü.",
      refs: ["nene-front", "bakery"]
    },
    {
      id: "P06", start: 432, hero: 472, end: 492,
      title: "Işığın Eşiği",
      intent: "Kapının ardındaki sırrı sözsüz bir ışık vaadiyle kapat.",
      camera: { lensMm: 32, scale: "genel", angle: "Göz hizası, kapıya doğru hafif sağ kayma", move: "Yavaş geri açılma ve duruş", focus: "Mutfak ve kapı deliği net" },
      lighting: { key: "Dual warm sources: oven left + blooming golden light from door keyhole right", fill: "Warm timber bounce", rim: "Soft gold edge on door panel", shadowDir: "Gentle opposing rim around Ali", colorTemp: "2200K golden promise" },
      light: "Soldaki ocak ışığına, sağdaki kapının anahtar deliğinden sızan ince altın bir ışık eşlik eder.",
      image: "Wide view of the cozy bakery kitchen; boy holding the iron key and grandmother look quietly toward the heavy wooden door at screen right as golden light blooms through the brass keyhole and door seam.",
      motion: "Both hold still in quiet wonder as the golden glow from the keyhole gently brightens; soft dust floats across the room. Hold final frame.",
      continuity: "P01 ile birebir aynı mekân geometrisi, finalde yeni ışık yalnızca kapıdan doğar.",
      refs: ["bakery", "nene-side", "ali-side", "key"]
    }
  ]
};
window.PREVIZ = PREVIZ;

// Reference renderer (neutral clean background, isolated subjects!)
function drawRef(id){
  const rc = document.createElement('canvas'); rc.width = 960; rc.height = 720;
  const rx = rc.getContext('2d');
  rx.fillStyle = '#ece6da'; rx.fillRect(0, 0, 960, 720);
  if(id === 'nene-side'){
    drawNene(rx, 480, 320, 1.05, { facing:-1, view:'side', talk:0, smile:0.6, reachKey:0.5 });
  } else if(id === 'nene-front'){
    drawNene(rx, 480, 560, 2.55, { facing:-1, view:'front', talk:0, smile:0.65, headOnly:true });
  } else if(id === 'ali-side'){
    drawAli(rx, 460, 390, 1.25, { talk:0, smile:0.55, tilt:-0.05 });
  } else if(id === 'key'){
    drawKey(rx, 470, 230, 3.0, 0.2, 0.4);
  } else if(id === 'bakery'){
    rx.drawImage(bgCache, 0, 0, 960, 480);
    rx.save(); rx.scale(960/W, 480/H); drawOvenFire(rx, 1.2); rx.restore();
    rx.fillStyle='#5c4a38'; rx.font='16px Georgia,serif'; rx.fillText('Boş dekor — fırın sol, tezgâh orta, ağır kapı sağ', 24, 520);
  }
  return rc.toDataURL('image/png');
}
window.__ref = drawRef;

function drawShot(ctx, f){
  const t = f / FPS;
  const fl = 1 + 0.08*Math.sin(t*8.6) + 0.05*Math.sin(t*21.1);
  const neneTalk = ENV.nene[f] || 0;
  const aliTalk = ENV.ali[f] || 0;
  const blinkN = ((t+0.4)%3.9 < 0.14) ? Math.sin((((t+0.4)%3.9)/0.14)*PI) : 0;
  const blinkA = ((t+1.7)%3.5 < 0.14) ? Math.sin((((t+1.7)%3.5)/0.14)*PI) : 0;

  ctx.save();
  ctx.fillStyle = '#120b07'; ctx.fillRect(0, 0, W, H);

  if(f < 60){
    // P01: Wide establishing kitchen (28mm)
    const u = ease(f / 59);
    const sc = lerp(1.0, 1.07, u), tx = lerp(0, -18, u), ty = lerp(0, -10, u);
    ctx.translate(W/2 + tx, H/2 + ty); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(bgCache, 0, 0);
    drawOvenFire(ctx, t);
    drawAli(ctx, 455, 345, 0.9, { talk: aliTalk, smile: 0.45, blink: blinkA, tilt: -0.06, t });
    drawNene(ctx, 845, 250, 0.94, { facing:-1, view:'side', talk: neneTalk, smile: 0.6, blink: blinkN, tilt: 0.03, reachKey: 0.65, t });
    drawKey(ctx, 738, 340, 0.72, 0.14 + Math.sin(t*2)*0.06, 0.2);
  } else if(f < 168){
    // P02: Medium close-up Nene speaking (50mm)
    const u = ease((f - 60) / 107);
    const sc = lerp(1.78, 1.92, u);
    ctx.save();
    ctx.filter = 'blur(3.5px)';
    ctx.translate(W/2, H/2); ctx.scale(sc, sc); ctx.translate(-790, -240);
    ctx.drawImage(bgCache, 0, 0); drawOvenFire(ctx, t);
    ctx.restore();
    ctx.filter = 'none';
    drawNene(ctx, 725, 430, 2.35 * (1 + u*0.04), { facing:-1, view:'front', talk: neneTalk, smile: 0.45, blink: blinkN, tilt: -0.02 + Math.sin(t*1.6)*0.025, t, headOnly:false });
    // Soft out-of-focus foreground silhouette hint of Ali's cap on bottom-left
    ctx.save(); ctx.filter='blur(6px)'; ctx.globalAlpha=0.72;
    drawAli(ctx, 180, 620, 2.1, { headOnly:true, t });
    ctx.restore();
  } else if(f < 228){
    // P03: Macro close-up forged iron key handoff (85mm)
    const u = ease((f - 168) / 59);
    ctx.save(); ctx.filter = 'blur(14px)';
    ctx.translate(W/2, H/2); ctx.scale(1.9, 1.9); ctx.translate(-220, -300);
    ctx.drawImage(bgCache, 0, 0); drawOvenFire(ctx, t);
    ctx.restore();
    ctx.fillStyle='rgba(36,18,8,0.32)'; ctx.fillRect(0,0,W,H);
    const sway = Math.sin(t*2.4)*0.06;
    const glint = Math.max(0, 1 - Math.abs(u - 0.55)*4.2);
    // Nene's weathered hand entering from right
    ctx.save(); ctx.translate(lerp(960, 880, u), 290);
    ctx.beginPath(); ctx.moveTo(400,-36); ctx.quadraticCurveTo(90,-28,-220,-18); ctx.lineTo(-220,38); ctx.quadraticCurveTo(90,46,400,56); ctx.closePath();
    fillInk(ctx,'#61402d',4);
    ctx.beginPath(); ctx.roundRect(-305,-28,110,74,30); fillInk(ctx,'#ecc29d',3.5);
    ctx.restore();
    // Hanging iron key
    drawKey(ctx, 640, 265, 2.65, 0.08 + sway, glint);
    // Ali's smaller hand entering from left
    ctx.save(); ctx.translate(lerp(240, 390, u), 360);
    ctx.beginPath(); ctx.moveTo(-360,-20); ctx.quadraticCurveTo(-80,-16,170,-12); ctx.lineTo(170,28); ctx.quadraticCurveTo(-80,32,-360,36); ctx.closePath();
    fillInk(ctx,'#5880b8',4);
    ctx.beginPath(); ctx.roundRect(140,-20,90,56,24); fillInk(ctx,'#f2caa5',3.5);
    ctx.restore();
  } else if(f < 330){
    // P04: Reverse close-up Ali speaking (65mm)
    const u = ease((f - 228) / 101);
    ctx.save(); ctx.filter = 'blur(5px)';
    ctx.translate(W/2, H/2); ctx.scale(1.82 + u*0.08, 1.82 + u*0.08); ctx.translate(-350, -320);
    ctx.drawImage(bgCache, 0, 0); drawOvenFire(ctx, t);
    ctx.restore();
    drawAli(ctx, 560, 495, 2.75 * (1 + u*0.04), { talk: aliTalk, smile: 0.25, blink: blinkA, tilt: -0.09 + Math.sin(t*1.5)*0.02, lookY: -0.35, t });
  } else if(f < 432){
    // P05: Intimate close-up Nene speaking the secret (75mm)
    const u = ease((f - 330) / 101);
    ctx.save(); ctx.filter = 'blur(6px)';
    ctx.translate(W/2, H/2); ctx.scale(1.98 + u*0.08, 1.98 + u*0.08); ctx.translate(-680, -230);
    ctx.drawImage(bgCache, 0, 0);
    ctx.restore();
    drawNene(ctx, 640, 495, 2.95 * (1 + u*0.05), { facing:-1, view:'front', talk: neneTalk, smile: 0.72, blink: blinkN, tilt: 0.02 + Math.sin(t*1.3)*0.015, t });
  } else {
    // P06: Wide payoff — golden light blooms through the wooden door keyhole (32mm)
    const u = ease((f - 432) / 59);
    const sc = lerp(1.06, 1.0, u), tx = lerp(-18, 0, u);
    ctx.translate(W/2 + tx, H/2); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(bgCache, 0, 0);
    drawOvenFire(ctx, t);
    drawAli(ctx, 460, 345, 0.9, { talk: 0, smile: 0.5, blink: blinkA, tilt: -0.02, t });
    drawKey(ctx, 550, 365, 0.65, 0.05, u*0.6);
    drawNene(ctx, 845, 250, 0.94, { facing:-1, view:'side', talk: 0, smile: 0.72, blink: blinkN, tilt: 0.02, reachKey: 0, t });
    drawKeyholeGlow(ctx, ease((f - 438) / 48));
  }

  ctx.restore();
  drawAtmosphere(ctx, t, fl, f);

  // Subtle fade in / out
  const fade = f < 14 ? 1 - f/14 : (f > TOTAL - 20 ? (f - (TOTAL - 20))/20 : 0);
  if(fade > 0){ ctx.fillStyle = `rgba(12,6,3,${clamp(fade)})`; ctx.fillRect(0, 0, W, H); }

  // Subtle cinematic subtitle strip ONLY when dialogue plays (no clutter!)
  const active = AUDIO_DIALOGUE.find(d => f >= d.start && f < d.end);
  if(active){
    const a = clamp(Math.min((f - active.start)/6, (active.end - f)/8));
    ctx.save();
    ctx.fillStyle = `rgba(14,8,4,${0.56*a})`;
    ctx.beginPath(); ctx.roundRect(W/2 - 430, H - 68, 860, 44, 10); ctx.fill();
    ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(249,238,216,${a})`;
    ctx.fillText(`${active.speaker}: “${active.text}”`, W/2, H - 46);
    ctx.restore();
  }
}

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
window.__fps = FPS;
window.__NDRAW = TOTAL;
window.__drawFrame = i => { drawShot(ctx, Math.max(0, Math.min(TOTAL-1, i|0))); };
window.__drawFrame(0);
window.__ready = true;

// Interactive browser preview controls (disabled on ?still)
if(!location.search.includes('still')){
  let frame = 0, playing = true, last = performance.now();
  const go = document.getElementById('go'), re = document.getElementById('re'), rngEl = document.getElementById('time'), ctr = document.getElementById('counter');
  const fmt = s => `0:${String(Math.floor(s)).padStart(2,'0')}`;
  const upd = () => { window.__drawFrame(frame); rngEl.value = frame; ctr.textContent = `${fmt(frame/FPS)} / ${fmt(TOTAL/FPS)}`; };
  const tick = now => {
    if(playing){ const dt = (now - last)/1000; if(dt >= 1/FPS){ frame = (frame + Math.floor(dt*FPS)) % TOTAL; last = now; upd(); } }
    requestAnimationFrame(tick);
  };
  go.onclick = () => { playing = !playing; go.textContent = playing ? '❚❚' : '▶'; last = performance.now(); };
  re.onclick = () => { frame = 0; last = performance.now(); upd(); };
  rngEl.oninput = () => { frame = +rngEl.value; upd(); };
  upd(); requestAnimationFrame(tick);
}
})();
</script>
</body>
</html>
"""

html = (HTML_TEMPLATE
    .replace("__MIT_LIC__", mit_lic)
    .replace("__CORE_JS__", core_js)
    .replace("__STUDIO_JS__", studio_js)
    .replace("__CELS_JS__", cels_js)
    .replace("__DIALOGUE_JSON__", dialogue_json)
    .replace("__ENV_JSON__", env_json)
)

out_html = os.path.join(BUILD, "film.html")
with open(out_html, "w", encoding="utf-8") as f:
    f.write(html)
print(f"BUILT: {out_html} ({len(html)} bytes)")
