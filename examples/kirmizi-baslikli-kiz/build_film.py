import os, json

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
ASSETS = os.path.join(REPO, "engines", "canvas2d")
BUILD = os.path.join(HERE, "build")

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
<title>Kırmızı Başlıklı Kız · Sesli Sinematik 2D Animatik</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#080c0a;display:grid;place-items:center;height:100dvh;overflow:hidden;font-family:system-ui,sans-serif}
  main{position:relative;width:min(100vw,200dvh)}
  #c{width:100%!important;height:auto!important;display:block;background:#101b14}
  #controls{position:absolute;inset:auto 0 0;display:flex;align-items:center;gap:10px;padding:5% 3% 2.2%;background:linear-gradient(transparent,#050806dd);opacity:0;transition:opacity .28s;color:#f8edd6;font:12px system-ui;font-variant-numeric:tabular-nums;pointer-events:none}
  #controls.on,#controls:focus-within,#controls:hover,main:hover #controls{opacity:1;pointer-events:auto}
  button{color:inherit;border:none;background:none;cursor:pointer;font-size:18px;padding:4px;min-width:28px}
  #time{flex:1;min-width:60px;height:3px;accent-color:#e85d4a;cursor:pointer}
  #counter{white-space:nowrap}
</style>
</head>
<body>
<main>
  <canvas id="c" width="1280" height="640" aria-label="Kırmızı Başlıklı Kız — Sesli Sinematik 2D Animatik"></canvas>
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
const INK = '#241712';
const PI = Math.PI;
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = x => { x = clamp(x); return x < 0.5 ? 4*x*x*x : 1 - Math.pow(-2*x+2, 3)/2; };
function rng(seed){ let a = seed|0; return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }

// Deterministic painterly paper grain
const grainC = document.createElement('canvas'); grainC.width = grainC.height = 256;
{
  const gx = grainC.getContext('2d'), im = gx.createImageData(256, 256), gr = rng(4091);
  for(let i=0;i<im.data.length;i+=4){
    const v = 105 + gr()*145;
    im.data[i]=v; im.data[i+1]=v-3; im.data[i+2]=v-8; im.data[i+3]=255;
  }
  gx.putImageData(im, 0, 0);
}

function inkStroke(ctx, lw=2.5, col=INK){
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineJoin='round'; ctx.lineCap='round'; ctx.stroke();
}
function fillInk(ctx, fill, lw=2.3, col=INK){
  ctx.fillStyle = fill; ctx.fill(); if(lw>0) inkStroke(ctx, lw, col);
}
function lg(ctx, x0, y0, x1, y1, stops){
  const g = ctx.createLinearGradient(x0,y0,x1,y1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}
function rg(ctx, x, y, r0, r1, stops){
  const g = ctx.createRadialGradient(x,y,r0,x,y,r1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}

// ---------- 4-viseme talking mouth driven by real 24fps RMS ----------
function drawTalkingMouth(ctx, x, y, w, open, smile=0.45, color='#6c2620', lipColor='#a4443b', lw=2.0){
  ctx.save(); ctx.translate(x, y);
  if(open < 0.08){
    ctx.beginPath();
    ctx.moveTo(-w*0.52, -smile*3.2);
    ctx.quadraticCurveTo(0, smile*8.5, w*0.52, -smile*3.2);
    inkStroke(ctx, lw, lipColor);
  } else {
    const isO = open > 0.62;
    const mw = isO ? w*0.64 : w*(0.84 + open*0.14);
    const mh = w*(0.20 + open*0.52);
    const mp = () => {
      ctx.beginPath();
      ctx.moveTo(-mw*0.54, -mh*0.1);
      ctx.quadraticCurveTo(0, -mh*0.55 - smile*1.2, mw*0.54, -mh*0.1);
      ctx.quadraticCurveTo(0, mh*0.92, -mw*0.54, -mh*0.1);
      ctx.closePath();
    };
    mp(); ctx.fillStyle = color; ctx.fill();
    ctx.save(); mp(); ctx.clip();
    ctx.fillStyle = '#f8f0e4';
    ctx.fillRect(-mw*0.44, -mh*0.55, mw*0.88, mh*0.30);
    ctx.fillStyle = '#cc665b';
    ctx.beginPath(); ctx.ellipse(0, mh*0.62, mw*0.35, mh*0.30, 0, 0, PI*2); ctx.fill();
    ctx.restore();
    mp(); inkStroke(ctx, lw*0.9, '#3e1814');
  }
  ctx.restore();
}

// ---------- Painterly pine tree helper ----------
function drawPine(ctx, x, y, h, colDark, colLight, trunkCol){
  ctx.save(); ctx.translate(x, y);
  const w = h * 0.42;
  ctx.fillStyle = trunkCol;
  ctx.beginPath();
  ctx.moveTo(-w*0.11, 0); ctx.lineTo(-w*0.07, -h*0.38);
  ctx.lineTo(w*0.07, -h*0.38); ctx.lineTo(w*0.11, 0); ctx.closePath(); ctx.fill();
  for(let tier=0; tier<4; tier++){
    const ty = -h*(0.22 + tier*0.19);
    const tw = w*(1.0 - tier*0.21);
    const th = h*(0.30 - tier*0.02);
    ctx.beginPath();
    ctx.moveTo(0, ty - th);
    ctx.quadraticCurveTo(tw*0.48, ty - th*0.32, tw, ty);
    ctx.quadraticCurveTo(0, ty + th*0.14, -tw, ty);
    ctx.quadraticCurveTo(-tw*0.48, ty - th*0.32, 0, ty - th);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, -tw, ty-th, tw, ty, [[0, colLight],[0.55, colDark],[1, colDark]]);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Cached Painterly Forest Background (Golden Morning) ----------
const forestBg = document.createElement('canvas'); forestBg.width = W; forestBg.height = H;
function buildForestBg(){
  const ctx = forestBg.getContext('2d'), R = rng(1337);
  // Warm sunlit sky gradient
  ctx.fillStyle = lg(ctx, 0, 0, 0, H*0.72, [[0,'#8fb7a8'],[0.42,'#d5dec0'],[0.78,'#f7dfad'],[1,'#e7bd7e']]);
  ctx.fillRect(0, 0, W, H);
  // Soft sun glow upper-left
  ctx.fillStyle = rg(ctx, 270, 110, 10, 390, [[0,'rgba(255,249,220,0.92)'],[0.4,'rgba(255,233,174,0.45)'],[1,'rgba(255,220,150,0)']]);
  ctx.fillRect(0, 0, W, H);
  // Watercolor mist clouds
  for(let i=0;i<26;i++){
    ctx.fillStyle = `rgba(255,245,216,${0.06+R()*0.09})`;
    ctx.beginPath(); ctx.ellipse(R()*W, 60+R()*260, 70+R()*160, 22+R()*44, 0, 0, PI*2); ctx.fill();
  }
  // Distant hills
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 390);
  ctx.quadraticCurveTo(280, 310, 620, 365); ctx.quadraticCurveTo(960, 415, W, 330); ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = '#6c8d77'; ctx.fill();
  // Far misty pines
  for(let i=0;i<22;i++) drawPine(ctx, i*64 + R()*24, 418 + R()*24, 145+R()*75, '#4b6c5a', '#648973', '#3b352e');
  // Midground emerald hill
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 435);
  ctx.quadraticCurveTo(360, 385, 760, 425); ctx.quadraticCurveTo(1060, 455, W, 405); ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, 390, 0, H, [[0,'#4f764c'],[0.5,'#3c5e3c'],[1,'#263d28']]); ctx.fill();
  // Midground tall storybook trees
  const midTrees = [80,190,340,510,720,890,1040,1190];
  for(const tx of midTrees) drawPine(ctx, tx, 470 + R()*26, 250+R()*90, '#2a4a36', '#466f4d', '#3e2c21');
  // Winding warm ochre forest path
  ctx.beginPath();
  ctx.moveTo(-40, 640);
  ctx.bezierCurveTo(260, 560, 460, 510, 740, 495);
  ctx.bezierCurveTo(940, 485, 1110, 455, 1320, 465);
  ctx.lineTo(1320, 560);
  ctx.bezierCurveTo(1080, 550, 880, 575, 650, 640);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, 465, 0, 640, [[0,'#d7b887'],[0.5,'#c79e69'],[1,'#997248']]);
  ctx.fill();
  // Pebbles & path texture
  for(let i=0;i<60;i++){
    const px = R()*W, py = 490 + R()*145;
    ctx.fillStyle = i%2 ? 'rgba(92,62,36,0.22)' : 'rgba(255,235,194,0.25)';
    ctx.beginPath(); ctx.ellipse(px, py, 3+R()*8, 2+R()*3, R()*PI, 0, PI*2); ctx.fill();
  }
  // Wildflowers along the verge (red poppies, golden buttercups, white daisies)
  const flowerCols = ['#e65344','#f4c856','#f8f3e4','#d782b8'];
  for(let i=0;i<58;i++){
    const fx = 30 + R()*(W-60), fy = 455 + R()*170;
    if(fy > 505 && fy < 585 && fx > 220 && fx < 950) continue;
    ctx.strokeStyle = '#2d4d2c'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(fx, fy+12); ctx.quadraticCurveTo(fx-2, fy+5, fx, fy); ctx.stroke();
    ctx.fillStyle = flowerCols[i % flowerCols.length];
    ctx.beginPath(); ctx.arc(fx, fy, 3.2 + R()*2.4, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath(); ctx.arc(fx, fy, 1.4, 0, PI*2); ctx.fill();
  }
  // Framing gnarled foreground tree trunks on left and right edges
  ctx.fillStyle = lg(ctx, 0, 0, 90, 0, [[0,'#271913'],[0.6,'#4b3123'],[1,'#6d4c36']]);
  ctx.beginPath(); ctx.moveTo(-10,0); ctx.lineTo(75,0); ctx.quadraticCurveTo(58,280,96,640); ctx.lineTo(-10,640); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lg(ctx, W-110, 0, W, 0, [[0,'#5d402c'],[0.4,'#3c271c'],[1,'#1c110d']]);
  ctx.beginPath(); ctx.moveTo(W+10,0); ctx.lineTo(W-85,0); ctx.quadraticCurveTo(W-65,300,W-118,640); ctx.lineTo(W+10,640); ctx.closePath(); ctx.fill();
}
buildForestBg();

// ---------- Cached Painterly Grandma's Cottage Background (Golden Twilight) ----------
const cottageBg = document.createElement('canvas'); cottageBg.width = W; cottageBg.height = H;
function buildCottageBg(){
  const ctx = cottageBg.getContext('2d'), R = rng(9912);
  // Warm apricot-to-indigo dusk sky
  ctx.fillStyle = lg(ctx, 0, 0, 0, H*0.7, [[0,'#2a3c4e'],[0.38,'#6c6c70'],[0.72,'#df9b68'],[1,'#f8d38d']]);
  ctx.fillRect(0, 0, W, H);
  // Distant twilight pines
  for(let i=0;i<24;i++) drawPine(ctx, i*58+R()*20, 430+R()*22, 160+R()*80, '#223532', '#355046', '#1e1918');
  // Meadow foreground
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 420);
  ctx.quadraticCurveTo(420, 390, 860, 425); ctx.quadraticCurveTo(1080, 442, W, 410); ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, 400, 0, H, [[0,'#3b5438'],[0.55,'#2a3d29'],[1,'#19251a']]); ctx.fill();
  // Stone cottage on the right-center
  const cx = 770, cy = 448;
  // Soft warm ambient glow around cottage
  ctx.fillStyle = rg(ctx, cx+85, cy-90, 20, 340, [[0,'rgba(255,198,108,0.42)'],[0.55,'rgba(255,160,72,0.14)'],[1,'rgba(255,140,60,0)']]);
  ctx.fillRect(0, 0, W, H);
  // Chimney
  ctx.beginPath(); ctx.roundRect(cx+165, cy-285, 44, 105, 4);
  fillInk(ctx, '#6e5244', 2.4);
  // Cottage stone walls
  ctx.beginPath(); ctx.roundRect(cx-120, cy-175, 340, 180, 6);
  fillInk(ctx, lg(ctx, cx-120, cy-175, cx+220, cy, [[0,'#d7c09c'],[0.6,'#bd9e79'],[1,'#8c6f52']]), 3);
  // Timber beams on cottage
  ctx.fillStyle = '#4c3222';
  ctx.fillRect(cx-120, cy-175, 340, 14);
  ctx.fillRect(cx-120, cy-90, 340, 10);
  ctx.fillRect(cx-120, cy-175, 14, 180);
  ctx.fillRect(cx+206, cy-175, 14, 180);
  // Steep cozy thatched/shingle roof
  ctx.beginPath();
  ctx.moveTo(cx-155, cy-162);
  ctx.lineTo(cx+50, cy-305);
  ctx.lineTo(cx+255, cy-162);
  ctx.quadraticCurveTo(cx+50, cy-148, cx-155, cy-162);
  ctx.closePath();
  fillInk(ctx, lg(ctx, cx, cy-305, cx, cy-155, [[0,'#633428'],[0.55,'#4a251d'],[1,'#311812']]), 3.2);
  // Glowing wooden door frame (left side of cottage)
  ctx.beginPath(); ctx.roundRect(cx-70, cy-118, 72, 122, [34,34,2,2]);
  fillInk(ctx, '#f8c96b', 3);
  // Open door swung inward
  ctx.beginPath(); ctx.moveTo(cx-70, cy-110); ctx.lineTo(cx-34, cy-102); ctx.lineTo(cx-34, cy+4); ctx.lineTo(cx-70, cy+4); ctx.closePath();
  fillInk(ctx, '#6b3e26', 2.4);
  // Glowing mullioned window (right side)
  ctx.beginPath(); ctx.roundRect(cx+62, cy-128, 96, 74, 8);
  fillInk(ctx, rg(ctx, cx+110, cy-91, 6, 60, [[0,'#fff7d0'],[0.6,'#f6b858'],[1,'#d47f30']]), 2.8);
  ctx.strokeStyle = '#4c3222'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx+110, cy-128); ctx.lineTo(cx+110, cy-54); ctx.moveTo(cx+62, cy-91); ctx.lineTo(cx+158, cy-91); ctx.stroke();
  // Warm stepping stone path leading up to the door
  const stones = [[160,605,58,18],[275,582,54,16],[385,556,50,15],[488,530,46,14],[580,504,42,13],[662,478,40,12]];
  for(const [sx,sy,sw,sh] of stones){
    ctx.beginPath(); ctx.ellipse(sx, sy, sw, sh, -0.08, 0, PI*2);
    fillInk(ctx, '#c7ae87', 1.8, '#4e3c2c');
  }
}
buildCottageBg();

// ---------- Character 1: Kırmızı Başlıklı Kız (Locked Identity) ----------
function drawRedRidingHood(ctx, x, y, sc, opts={}){
  const { facing=1, walk=0, talk=0, smile=0.5, blink=0, tilt=0, lookX=0.25, lookY=0, wave=0, t=0 } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * facing, sc);
  ctx.rotate(tilt);

  const bob = Math.abs(Math.sin(walk)) * -7;
  const stride = Math.sin(walk);
  const breath = Math.sin(t * 2.4) * 1.4;
  ctx.translate(0, bob);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(20,28,18,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 128 - bob, 42, 11, 0, 0, PI*2); ctx.fill();

  // Legs & laced leather boots
  const drawLeg = (hipX, angle, col) => {
    ctx.save(); ctx.translate(hipX, 62); ctx.rotate(angle);
    ctx.beginPath(); ctx.roundRect(-8, 0, 16, 46, 6);
    fillInk(ctx, '#f2e8d8', 2.2);
    ctx.beginPath(); ctx.roundRect(-10, 42, 26, 18, [4,9,5,4]);
    fillInk(ctx, col, 2.3);
    ctx.restore();
  };
  drawLeg(-10, -stride*0.34, '#4a2b1d');
  drawLeg(10, stride*0.34, '#5a3524');

  // Back of crimson cloak (billowing softly)
  const billow = Math.sin(t*3.2 + walk)*6;
  ctx.beginPath();
  ctx.moveTo(-18, -32);
  ctx.bezierCurveTo(-56 - billow, 8, -64 - billow, 62, -52 - billow*0.6, 86);
  ctx.quadraticCurveTo(0, 96, 46, 84);
  ctx.bezierCurveTo(42, 34, 34, -8, 16, -32);
  ctx.closePath();
  fillInk(ctx, lg(ctx, -56, -30, 44, 88, [[0,'#8d1d1c'],[0.45,'#c82c27'],[1,'#a3201e']]), 2.6);

  // Cream peasant dress & embroidered apron visible in front
  ctx.beginPath();
  ctx.moveTo(-16, -12); ctx.lineTo(18, -12); ctx.lineTo(30, 78); ctx.quadraticCurveTo(2, 86, -24, 78); ctx.closePath();
  fillInk(ctx, '#efe5d0', 2.2);
  ctx.beginPath();
  ctx.moveTo(-14, 18); ctx.lineTo(18, 18); ctx.lineTo(24, 74); ctx.quadraticCurveTo(2, 80, -18, 74); ctx.closePath();
  fillInk(ctx, '#3b5240', 2.0);
  // Crisp white apron
  ctx.beginPath();
  ctx.moveTo(-8, 22); ctx.lineTo(14, 22); ctx.lineTo(17, 68); ctx.quadraticCurveTo(3, 73, -11, 68); ctx.closePath();
  fillInk(ctx, '#f9f4e8', 1.8);

  // Front cloak shoulder drape + gold clasp
  ctx.beginPath();
  ctx.moveTo(-24, -26);
  ctx.bezierCurveTo(-40, 2, -44, 34, -36, 54);
  ctx.quadraticCurveTo(-8, 42, 6, -6);
  ctx.quadraticCurveTo(22, 38, 36, 48);
  ctx.bezierCurveTo(38, 16, 30, -14, 20, -26);
  ctx.closePath();
  fillInk(ctx, lg(ctx, -38, -26, 36, 50, [[0,'#df3c32'],[0.5,'#c92924'],[1,'#8c1a19']]), 2.5);
  // Golden ribbon bow clasp
  ctx.fillStyle = '#efc05a';
  ctx.beginPath(); ctx.arc(4, -20, 5.5, 0, PI*2); fillInk(ctx, '#efc05a', 1.8);

  // Woven wicker basket held on right arm (with checkered cloth + warm bread + poppies)
  ctx.save();
  ctx.translate(28, 22 + breath*0.5);
  ctx.rotate(Math.sin(walk)*0.12 - wave*0.18);
  // Arm holding basket
  ctx.beginPath(); ctx.moveTo(-14, -26); ctx.quadraticCurveTo(4, -10, 6, 4);
  inkStroke(ctx, 10, '#f3c6a0'); inkStroke(ctx, 2.2, INK);
  // Basket handle
  ctx.beginPath(); ctx.arc(10, 12, 16, PI, 0);
  inkStroke(ctx, 3.6, '#7b4d27');
  // Warm golden loaf peeking out
  ctx.beginPath(); ctx.ellipse(6, 12, 13, 8, -0.15, 0, PI*2);
  fillInk(ctx, '#d99a4b', 1.8);
  // Red checkered napkin edge
  ctx.beginPath(); ctx.moveTo(-8, 13); ctx.lineTo(28, 13); ctx.lineTo(24, 24); ctx.lineTo(14, 19); ctx.lineTo(4, 24); ctx.lineTo(-5, 19); ctx.closePath();
  fillInk(ctx, '#f7f1e3', 1.5);
  // Basket body
  ctx.beginPath(); ctx.moveTo(-10, 14); ctx.lineTo(30, 14); ctx.lineTo(24, 38); ctx.quadraticCurveTo(10, 42, -4, 38); ctx.closePath();
  fillInk(ctx, lg(ctx, -10, 14, 30, 40, [[0,'#c88b4b'],[0.5,'#aa6d34'],[1,'#7d4c22']]), 2.2);
  // Wicker weave lines
  ctx.strokeStyle = 'rgba(65,36,16,0.45)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-7,22); ctx.lineTo(27,22); ctx.moveTo(-5,30); ctx.lineTo(25,30); ctx.stroke();
  ctx.restore();

  // Optional waving left hand (P06 finale)
  if(wave > 0.05){
    ctx.save();
    ctx.translate(-22, -6);
    ctx.rotate(-0.9 - Math.sin(t*7)*0.25*wave);
    ctx.beginPath(); ctx.roundRect(-6, -34, 12, 34, 6); fillInk(ctx, '#c92924', 2.2);
    ctx.beginPath(); ctx.arc(0, -38, 7.5, 0, PI*2); fillInk(ctx, '#f6caa6', 2.0);
    ctx.restore();
  }

  // Head + Crimson Hood
  ctx.save();
  ctx.translate(0, -54 + breath*0.6);
  // Outer crimson hood silhouette
  ctx.beginPath();
  ctx.moveTo(-34, 18);
  ctx.bezierCurveTo(-44, -18, -32, -52, 4, -52);
  ctx.bezierCurveTo(34, -52, 44, -22, 34, 18);
  ctx.quadraticCurveTo(2, 26, -34, 18);
  ctx.closePath();
  fillInk(ctx, lg(ctx, -38, -50, 38, 22, [[0,'#e03e33'],[0.55,'#c22521'],[1,'#831717']]), 2.7);
  // Dark cozy inner hood shadow
  ctx.beginPath();
  ctx.ellipse(3, -10, 27, 30, 0.05, 0, PI*2);
  ctx.fillStyle = '#5a1314'; ctx.fill();
  // Chestnut hair braids framing face
  ctx.beginPath();
  ctx.ellipse(-18, 10, 7, 15, 0.25, 0, PI*2);
  ctx.ellipse(22, 10, 6.5, 14, -0.2, 0, PI*2);
  fillInk(ctx, '#5c331e', 2.0);
  // Face oval (warm storybook skin gradient)
  ctx.beginPath();
  ctx.ellipse(4, -7, 22, 24, 0, 0, PI*2);
  fillInk(ctx, rg(ctx, 10, -14, 4, 28, [[0,'#fde1c4'],[0.7,'#f3c39d'],[1,'#dca17b']]), 2.2);
  // Chestnut fringe bangs
  ctx.beginPath();
  ctx.moveTo(-17, -14);
  ctx.quadraticCurveTo(-4, -32, 16, -28);
  ctx.quadraticCurveTo(24, -22, 24, -10);
  ctx.quadraticCurveTo(10, -21, -2, -16);
  ctx.quadraticCurveTo(-10, -21, -17, -14);
  ctx.closePath();
  fillInk(ctx, '#653820', 2.0);
  // Rosy cheeks
  ctx.fillStyle = 'rgba(232,110,96,0.34)';
  ctx.beginPath(); ctx.ellipse(-7, 2, 5.5, 3.2, 0, 0, PI*2); ctx.ellipse(17, 2, 5.5, 3.2, 0, 0, PI*2); ctx.fill();
  // Expressive eyes (with blink & catchlight)
  const drawEye = (ex, ey) => {
    if(blink > 0.55){
      ctx.beginPath(); ctx.moveTo(ex-5, ey); ctx.quadraticCurveTo(ex, ey+3.5, ex+5, ey);
      inkStroke(ctx, 2.2, INK);
      return;
    }
    ctx.beginPath(); ctx.ellipse(ex, ey, 5.4, 6.2, 0, 0, PI*2);
    fillInk(ctx, '#fffcf6', 1.6);
    ctx.fillStyle = '#5c3921';
    ctx.beginPath(); ctx.arc(ex + lookX*2.2, ey + lookY*1.6, 3.3, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#1b110d';
    ctx.beginPath(); ctx.arc(ex + lookX*2.4, ey + lookY*1.6, 1.8, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex + lookX*1.6 - 1.2, ey - 1.8, 1.4, 0, PI*2); ctx.fill();
    // Subtle eyebrow
    ctx.beginPath(); ctx.moveTo(ex-5.5, ey-9); ctx.quadraticCurveTo(ex, ey-11.5, ex+5.5, ey-9);
    inkStroke(ctx, 1.8, '#4e2b19');
  };
  drawEye(-4, -7);
  drawEye(13, -7);
  // Small cute nose
  ctx.beginPath(); ctx.moveTo(5, -3); ctx.quadraticCurveTo(8, 0, 5, 2);
  inkStroke(ctx, 1.6, '#b77b59');
  // RMS lip-sync talking mouth
  drawTalkingMouth(ctx, 5, 9.5, 13, talk, smile, '#6c2620', '#9f4038', 2.0);
  // Crisp sunlit rim highlight on hood crown
  ctx.beginPath();
  ctx.moveTo(-26, -30); ctx.quadraticCurveTo(-4, -52, 24, -40);
  ctx.strokeStyle = 'rgba(255,214,160,0.62)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ---------- Character 2: Orman Kurdu (Locked Identity) ----------
function drawWolf(ctx, x, y, sc, opts={}){
  const { facing=-1, talk=0, blink=0, tilt=0, lurk=0, t=0 } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * facing, sc);
  ctx.rotate(tilt);

  const breath = Math.sin(t * 2.1) * 2.2;
  const earTwitch = Math.sin(t * 5.2) > 0.92 ? 0.14 : 0;

  // Ground shadow
  ctx.fillStyle = 'rgba(10,16,12,0.42)';
  ctx.beginPath(); ctx.ellipse(0, 128, 62, 14, 0, 0, PI*2); ctx.fill();

  // Bushy tail behind
  ctx.save(); ctx.translate(-52, 54); ctx.rotate(Math.sin(t*2.5)*0.12);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.bezierCurveTo(-45, -10, -76, 18, -64, 48);
  ctx.bezierCurveTo(-36, 42, -16, 28, 6, 14); ctx.closePath();
  fillInk(ctx, lg(ctx, -68, 0, 4, 44, [[0,'#2b3438'],[0.6,'#47545a'],[1,'#67757a']]), 2.5);
  ctx.restore();

  // Lean hunched body & shoulders
  ctx.beginPath();
  ctx.moveTo(-48, 124);
  ctx.lineTo(-42, 46);
  ctx.bezierCurveTo(-36, -12, -14, -42, 22, -32 + breath);
  ctx.bezierCurveTo(44, -22, 50, 26, 42, 124);
  ctx.lineTo(20, 124); ctx.lineTo(18, 52); ctx.lineTo(-16, 52); ctx.lineTo(-22, 124);
  ctx.closePath();
  fillInk(ctx, lg(ctx, -44, -36, 48, 120, [[0,'#3b464b'],[0.5,'#2c353a'],[1,'#1e2528']]), 2.8);
  // Silver chest fur ruff
  ctx.beginPath();
  ctx.moveTo(14, -20 + breath);
  ctx.lineTo(36, 4); ctx.lineTo(24, 14); ctx.lineTo(36, 30);
  ctx.lineTo(16, 44); ctx.lineTo(4, 24); ctx.closePath();
  fillInk(ctx, '#8b979c', 2.0);

  // Wolf Head (expressive snout, glowing amber eyes, RMS-driven jaw)
  ctx.save();
  ctx.translate(32 + lurk*10, -44 + breath);
  // Back ear
  ctx.save(); ctx.translate(-12, -30); ctx.rotate(-0.22 + earTwitch);
  ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(-2, -34); ctx.lineTo(14, 4); ctx.closePath();
  fillInk(ctx, '#2b3438', 2.4);
  ctx.restore();
  // Main skull & cheek ruff
  ctx.beginPath();
  ctx.moveTo(-30, -8);
  ctx.bezierCurveTo(-28, -36, 4, -42, 26, -24);
  ctx.lineTo(68, -10);
  ctx.quadraticCurveTo(72, 2, 56, 6);
  ctx.lineTo(18, 12);
  ctx.lineTo(2, 28); ctx.lineTo(-14, 18); ctx.lineTo(-32, 20); ctx.lineTo(-22, 4);
  ctx.closePath();
  fillInk(ctx, lg(ctx, -30, -38, 68, 20, [[0,'#4f5d63'],[0.6,'#374247'],[1,'#242c30']]), 2.6);
  // Front ear
  ctx.save(); ctx.translate(-22, -26); ctx.rotate(-0.42 - earTwitch);
  ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(-6, -34); ctx.lineTo(14, 4); ctx.closePath();
  fillInk(ctx, '#3a464c', 2.4);
  ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3, -20); ctx.lineTo(7, 2); ctx.closePath();
  ctx.fillStyle = '#7b6360'; ctx.fill();
  ctx.restore();

  // Animated lower jaw (opens on talk RMS!)
  const jawAngle = talk * 0.34;
  ctx.save(); ctx.translate(18, 6); ctx.rotate(jawAngle);
  if(talk > 0.08){
    ctx.fillStyle = '#5a1e20';
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(42, -2); ctx.lineTo(36, 12); ctx.lineTo(4, 12); ctx.closePath(); ctx.fill();
    // Sharp little ivory fangs
    ctx.fillStyle = '#f5eedf';
    ctx.beginPath(); ctx.moveTo(28,-2); ctx.lineTo(31,7); ctx.lineTo(35,-2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(14,-2); ctx.lineTo(17,5); ctx.lineTo(20,-2); ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(-2, 4); ctx.lineTo(44, 2); ctx.quadraticCurveTo(42, 14, 28, 15); ctx.lineTo(-4, 14); ctx.closePath();
  fillInk(ctx, '#7e8b90', 2.2);
  ctx.restore();

  // Black nose tip
  ctx.beginPath(); ctx.ellipse(66, -7, 7, 5.5, -0.1, 0, PI*2);
  fillInk(ctx, '#171a1c', 1.8);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(64, -9, 2, 0, PI*2); ctx.fill();

  // Glowing amber eye + heavy sly brow
  if(blink > 0.6){
    ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(24, -12); inkStroke(ctx, 2.4, '#141718');
  } else {
    ctx.fillStyle = rg(ctx, 17, -14, 2, 14, [[0,'rgba(255,212,84,0.6)'],[1,'rgba(255,180,40,0)']]);
    ctx.beginPath(); ctx.arc(17, -14, 14, 0, PI*2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(7, -15); ctx.quadraticCurveTo(17, -23, 27, -13); ctx.quadraticCurveTo(17, -7, 7, -15); ctx.closePath();
    fillInk(ctx, '#f7ba3c', 1.8);
    ctx.fillStyle = '#18110b'; ctx.beginPath(); ctx.ellipse(19, -14, 2.3, 4.4, 0, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#fff9df'; ctx.beginPath(); ctx.arc(16.5, -16, 1.4, 0, PI*2); ctx.fill();
    // Sly angled brow
    ctx.beginPath(); ctx.moveTo(4, -22); ctx.lineTo(29, -16); inkStroke(ctx, 3.0, '#1d2428');
  }
  ctx.restore();
  ctx.restore();
}

// ---------- Atmospheric volumetric sunbeams, floating forest motes & film grain ----------
const motes = (() => {
  const R = rng(8821);
  return Array.from({length: 42}, () => ({ x: R()*W, y: R()*H, r: 1.4+R()*2.6, s: 10+R()*22, p: R()*TAU }));
})();

function drawForestAtmosphere(ctx, t, mode='morning'){
  ctx.save();
  if(mode === 'morning'){
    // Diagonal golden sunbeams filtering through pines
    ctx.globalCompositeOperation = 'screen';
    for(let i=0;i<4;i++){
      const bx = 180 + i*240 + Math.sin(t*0.6 + i)*18;
      const g = ctx.createLinearGradient(bx, 0, bx+160, H);
      g.addColorStop(0, 'rgba(255,236,178,0.19)');
      g.addColorStop(0.65, 'rgba(255,222,148,0.07)');
      g.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx-35, 0); ctx.lineTo(bx+55, 0);
      ctx.lineTo(bx+260, H); ctx.lineTo(bx+110, H); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if(mode === 'shadow'){
    // Moody cool vignette for wolf encounter
    ctx.fillStyle = rg(ctx, W*0.5, H*0.48, 180, 740, [[0,'rgba(0,0,0,0)'],[1,'rgba(10,20,18,0.46)']]);
    ctx.fillRect(0, 0, W, H);
  } else if(mode === 'twilight'){
    // Warm cottage lantern bloom
    ctx.fillStyle = rg(ctx, 770, 390, 20, 480, [[0,'rgba(255,218,136,0.28)'],[0.5,'rgba(255,172,78,0.10)'],[1,'rgba(18,22,28,0.34)']]);
    ctx.fillRect(0, 0, W, H);
  }
  // Floating sunlit pollen / firefly motes
  for(const m of motes){
    const mx = (m.x + t*m.s) % (W+40) - 20;
    const my = m.y + Math.sin(t*1.4 + m.p)*16;
    const a = (mode === 'twilight' ? 0.55 : 0.35) * (0.5 + 0.5*Math.sin(t*2.6 + m.p));
    ctx.fillStyle = mode === 'twilight' ? `rgba(255,232,140,${a})` : `rgba(255,248,210,${a})`;
    ctx.beginPath(); ctx.arc(mx, my, m.r, 0, PI*2); ctx.fill();
  }
  // Painterly subtle film grain & edge vignette
  ctx.globalAlpha = 0.045;
  ctx.drawImage(grainC, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.fillStyle = rg(ctx, W/2, H/2, H*0.42, W*0.66, [[0,'rgba(0,0,0,0)'],[1,'rgba(10,14,11,0.34)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ---------- Chimney smoke for P06 ----------
function drawChimneySmoke(ctx, t){
  ctx.save();
  for(let i=0;i<7;i++){
    const age = (t*0.55 + i/7) % 1;
    const sx = 955 + Math.sin(age*5 + i)*14 + age*42;
    const sy = 160 - age*145;
    const r = 10 + age*26;
    ctx.fillStyle = `rgba(242,236,228,${(1-age)*0.34})`;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, PI*2); ctx.fill();
  }
  ctx.restore();
}

// ---------- Shot Director (6 Cinematic Shots = 492 frames = 20.5s @ 24fps) ----------
function drawShot(ctx, f){
  const t = f / FPS;
  const kizTalk = ENV.kiz[f] || 0;
  const kurtTalk = ENV.kurt[f] || 0;
  const blinkK = (((f + 27) % 97) > 92) ? 1 : 0;
  const blinkW = (((f + 41) % 119) > 114) ? 1 : 0;

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  let atmo = 'morning';

  if(f < 120){
    // P01 (0-119, 5.0s): Wide sunlit forest path — Kız walks cheerfully right (L1)
    const u = ease(f / 119);
    const sc = lerp(1.02, 1.12, u);
    const panX = lerp(24, -44, u);
    ctx.translate(W/2 + panX, H/2); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(forestBg, 0, 0);
    const kx = lerp(220, 620, u);
    const ky = lerp(495, 468, u);
    drawRedRidingHood(ctx, kx, ky, 0.96, { facing:1, walk: t*7.5, talk:0, smile:0.65, blink:blinkK, t });
  } else if(f < 180){
    // P02 (120-179, 2.5s): Silent beat — Medium two-shot, Wolf leans out from mossy pine shadow
    atmo = 'shadow';
    const u = ease((f - 120) / 59);
    const sc = lerp(1.22, 1.30, u);
    ctx.translate(W/2, H/2); ctx.scale(sc, sc); ctx.translate(-680, -350);
    ctx.drawImage(forestBg, 0, 0);
    drawRedRidingHood(ctx, 495, 455, 1.08, { facing:1, walk:0, talk:0, smile:0.15, blink:blinkK, tilt:-0.03, lookX:0.6, t });
    drawWolf(ctx, lerp(920, 825, u), 440, 1.14, { facing:-1, talk:0, blink:blinkW, lurk:u, t });
    ctx.fillStyle = lg(ctx, 885, 0, 995, 0, [[0,'#462e20'],[0.5,'#2b1b13'],[1,'#180f0b']]);
    ctx.fillRect(890, 0, 115, H);
  } else if(f < 276){
    // P03 (180-275, 4.0s): 75mm Close-Up — Wolf speaking L2 with RMS jaw animation
    atmo = 'shadow';
    const u = ease((f - 180) / 95);
    ctx.save(); ctx.filter = 'blur(5px)';
    ctx.translate(W/2, H/2); ctx.scale(1.85 + u*0.08, 1.85 + u*0.08); ctx.translate(-860, -290);
    ctx.drawImage(forestBg, 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(12,22,18,0.28)'; ctx.fillRect(0, 0, W, H);
    drawWolf(ctx, 735, 515, 2.38 * (1 + u*0.04), { facing:-1, talk:kurtTalk, blink:blinkW, tilt: 0.03 + Math.sin(t*1.8)*0.02, lurk:0.8, t });
    ctx.save(); ctx.filter = 'blur(5px)'; ctx.fillStyle = 'rgba(20,38,24,0.75)';
    ctx.beginPath(); ctx.ellipse(150, 620, 190, 75, -0.25, 0, PI*2); ctx.fill();
    ctx.restore();
  } else if(f < 366){
    // P04 (276-365, 3.75s): 65mm Reverse Close-Up — Kız replies firmly (L3) with RMS lip-sync
    const u = ease((f - 276) / 89);
    ctx.save(); ctx.filter = 'blur(5.5px)';
    ctx.translate(W/2, H/2); ctx.scale(1.82 + u*0.07, 1.82 + u*0.07); ctx.translate(-390, -290);
    ctx.drawImage(forestBg, 0, 0);
    ctx.restore();
    drawRedRidingHood(ctx, 560, 488, 2.52 * (1 + u*0.04), { facing:1, walk:0, talk:kizTalk, smile:0.32, blink:blinkK, tilt: -0.02 + Math.sin(t*2.1)*0.018, lookX:0.45, lookY:-0.08, t });
  } else if(f < 426){
    // P05 (366-425, 2.5s): Action shot — Kız walks briskly onward; Wolf retreats into shadow (L4 starts)
    const u = ease((f - 366) / 59);
    const sc = lerp(1.06, 1.15, u);
    ctx.translate(W/2 + lerp(16, -24, u), H/2); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(forestBg, 0, 0);
    ctx.save(); ctx.globalAlpha = lerp(0.95, 0.42, u);
    drawWolf(ctx, lerp(360, 250, u), 442, 0.72, { facing:1, talk:0, blink:blinkW, t });
    ctx.restore();
    drawRedRidingHood(ctx, lerp(540, 1020, u), lerp(475, 458, u), 0.98, { facing:1, walk: t*9.2, talk:0, smile:0.55, blink:blinkK, t });
  } else {
    // P06 (426-491, 2.75s): Warm twilight payoff — Grandma's glowing cottage & welcoming silhouette
    atmo = 'twilight';
    const u = ease((f - 426) / 65);
    const sc = lerp(1.08, 1.0, u);
    ctx.translate(W/2, H/2); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(cottageBg, 0, 0);
    drawChimneySmoke(ctx, t);
    // Warm Grandma silhouette waving inside the glowing doorway
    ctx.save();
    ctx.fillStyle = 'rgba(72,40,22,0.72)';
    ctx.beginPath(); ctx.arc(746, 372, 13, 0, PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(757, 366, 6, 0, PI*2); ctx.fill(); // bun
    ctx.beginPath(); ctx.moveTo(731, 450); ctx.quadraticCurveTo(734, 386, 746, 386); ctx.quadraticCurveTo(760, 386, 764, 450); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Golden light beam spilling from open cottage door
    ctx.fillStyle = lg(ctx, 735, 390, 520, 535, [[0,'rgba(255,222,135,0.48)'],[1,'rgba(255,195,95,0)']]);
    ctx.beginPath(); ctx.moveTo(700, 340); ctx.lineTo(772, 340); ctx.lineTo(660, 560); ctx.lineTo(440, 515); ctx.closePath(); ctx.fill();
    // Kız stepping up to the warm glowing doorstep and waving
    drawRedRidingHood(ctx, lerp(505, 625, u), lerp(475, 442, u), lerp(0.92, 0.84, u), { facing:1, walk: u < 0.72 ? t*6.8 : 0, talk:0, smile:0.85, blink:blinkK, wave: clamp((u-0.5)*2.4), t });
  }

  ctx.restore();
  drawForestAtmosphere(ctx, t, atmo);

  // Smooth fade in & fade out
  const fade = f < 8 ? 1 - f/8 : (f > TOTAL - 16 ? (f - (TOTAL - 16))/16 : 0);
  if(fade > 0){ ctx.fillStyle = `rgba(8,12,10,${clamp(fade)})`; ctx.fillRect(0, 0, W, H); }

  // Clean cinematic serif subtitles during spoken dialogue
  const active = AUDIO_DIALOGUE.find(d => f >= d.start && f < d.end);
  if(active){
    const a = clamp(Math.min((f - active.start)/6, (active.end - f)/8));
    ctx.save();
    ctx.fillStyle = `rgba(10,16,13,${0.62*a})`;
    ctx.beginPath(); ctx.roundRect(W/2 - 460, H - 68, 920, 44, 10); ctx.fill();
    ctx.font = 'italic 21px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(250,240,218,${a})`;
    ctx.fillText(`${active.speaker}: “${active.text}”`, W/2, H - 46);
    ctx.restore();
  }
}

// ---------- Reference Sheets for export.cjs ----------
window.__ref = id => {
  const rc = document.createElement('canvas'); rc.width = 768; rc.height = 512;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#f3e7cf'; rctx.fillRect(0, 0, 768, 512);
  if(id === 'kirmizi-kiz'){
    drawRedRidingHood(rctx, 250, 295, 1.35, { facing:1, smile:0.6, t:0 });
    drawRedRidingHood(rctx, 535, 295, 1.35, { facing:-1, talk:0.55, smile:0.4, t:1 });
  } else if(id === 'kurt'){
    drawWolf(rctx, 260, 295, 1.25, { facing:1, talk:0, t:0 });
    drawWolf(rctx, 530, 295, 1.25, { facing:-1, talk:0.75, t:1 });
  } else {
    rctx.drawImage(id === 'kulube' ? cottageBg : forestBg, 0, 0, 768, 512);
  }
  return rc.toDataURL('image/png');
};

window.PREVIZ = {
  version: 2.1,
  title: 'Kırmızı Başlıklı Kız · Orman Yolu',
  source: 'Geleneksel masaldan 20 saniyelik Türkçe sinematik 2B uyarlama',
  intent: 'Başta orman yolunu güneşli bir gezinti sanan Kırmızı Başlıklı Kız, gölgedeki kurtla karşılaşınca kararlı biçimde yolundan sapmaz ve sıcak şafak/alacakaranlık ışığında anneannesinin kulübesine güvenle ulaşır.',
  axis: 'Kız soldan sağa doğru ilerler; kurt sağdaki gölgeden çıkıp sola bakar.',
  style: 'Hand-drawn European storybook watercolor and ink 2D animation, warm volumetric sunbeams, subtle paper grain, expressive inked silhouettes.',
  avoid: 'No 3D CGI plastic sheen, no text clutter, no anatomical distortion.',
  width: W, height: H, fps: FPS, frames: TOTAL,
  dialogue: AUDIO_DIALOGUE,
  refs: [
    { id: 'kirmizi-kiz', title: 'Kırmızı Başlıklı Kız', role: 'identity', prompt: 'Young girl in crimson hooded cape with gold clasp, chestnut braids, hazel eyes, wicker basket with bread and checkered cloth.' },
    { id: 'kurt', title: 'Orman Kurdu', role: 'identity', prompt: 'Lean charcoal timber wolf with silver chest ruff, pointed ears, glowing amber eyes.' },
    { id: 'orman', title: 'Güneşli Orman Yolu', role: 'setting', prompt: 'Sun-dappled pine forest path with wildflowers, volumetric sunbeams, layered emerald hills.' },
    { id: 'kulube', title: 'Anneannenin Kulübesi', role: 'setting', prompt: 'Cozy stone cottage at twilight with glowing mullioned windows, open lantern-lit door, curling chimney smoke.' }
  ],
  shots: [
    {
      id: 'P01', start: 0, hero: 60, end: 120,
      title: 'Güneşli Orman Yolu',
      intent: 'Neşeli yolculuk ve mekan kurulumu.',
      light: 'Sol üstten sıcak sabah güneş hüzmeleri ve altın kenar ışığı.',
      lighting: { key: 'Warm morning sun upper-left', fill: 'Soft emerald forest bounce', rim: 'Golden crown rim on hood', shadowDir: 'Down-right', colorTemp: '4800K warm' },
      camera: { scale: 'Wide', angle: 'Eye-level', move: 'Slow push-in and pan right', focus: 'Kırmızı Başlıklı Kız', lensMm: 32 },
      image: 'Red Riding Hood walking right along a sunlit forest trail with wicker basket and wildflowers.',
      motion: 'Gentle walking cycle, swaying crimson cloak, floating golden pollen motes, slow camera tracking right.',
      continuity: 'Kız soldan sağa yürür, sepet sağ kolunda.',
      refs: ['kirmizi-kiz', 'orman']
    },
    {
      id: 'P02', start: 120, hero: 156, end: 180,
      title: 'Gölgedeki Karşılaşma',
      intent: 'Kurdu orman gölgesinden ortaya çıkarmak.',
      light: 'Solda sıcak gün ışığı, sağda serin çam gölgesi kontrastı.',
      lighting: { key: 'Filtered dappled light on girl', fill: 'Cool forest shadow on wolf', rim: 'Subtle amber eye glow', shadowDir: 'Left-to-right', colorTemp: '5200K mixed' },
      camera: { scale: 'Medium Two-Shot', angle: 'Eye-level', move: 'Slow push-in', focus: 'Kız ve kurt', lensMm: 50 },
      image: 'Red Riding Hood pauses on left as the timber wolf leans out from behind a pine trunk on right.',
      motion: 'Wolf leans subtly forward from tree shadow, ears twitching; girl freezes and watches attentively.',
      continuity: '180 derece ekseni korunur: kız solda sağa, kurt sağda sola bakar.',
      refs: ['kirmizi-kiz', 'kurt', 'orman']
    },
    {
      id: 'P03', start: 180, hero: 228, end: 276,
      title: 'Kurdun Sorusu',
      intent: 'Kurdun kurnaz teklifini yakın planda hissettirmek.',
      light: 'Serin orman gölgesinde parlayan kehribar gözler.',
      lighting: { key: 'Soft cool canopy fill', fill: 'Deep pine shadow', rim: 'Faint pale rim along snout', shadowDir: 'Back-right', colorTemp: '6200K cool' },
      camera: { scale: 'Close-Up', angle: 'Slightly low', move: 'Slow creep-in', focus: 'Kurdun yüzü ve çenesi', lensMm: 75 },
      image: 'Close-up of the sly timber wolf leaning forward through blurred foreground ferns.',
      motion: 'Wolf jaw animates with RMS lip-sync as he speaks; subtle breathing and sly ear angle.',
      continuity: 'Kurt sola, kıza doğru konuşur.',
      refs: ['kurt', 'orman']
    },
    {
      id: 'P04', start: 276, hero: 320, end: 366,
      title: 'Kararlı Yanıt',
      intent: 'Kızın uyanıklığını ve kararlılığını göstermek.',
      light: 'Sıcak arka ışıkla kırmızı pelerin kenarında altın hale.',
      lighting: { key: 'Warm front-left sun', fill: 'Soft green bounce', rim: 'Bright golden hood rim', shadowDir: 'Soft right', colorTemp: '4600K warm' },
      camera: { scale: 'Reverse Close-Up', angle: 'Eye-level', move: 'Gentle push-in', focus: 'Kızın yüzü', lensMm: 65 },
      image: 'Close-up of Red Riding Hood answering firmly in warm sunlit forest bokeh.',
      motion: 'Natural blinking, confident slight head tilt, 4-viseme RMS lip-sync dialogue.',
      continuity: 'Kız sağa, kurda doğru bakar.',
      refs: ['kirmizi-kiz', 'orman']
    },
    {
      id: 'P05', start: 366, hero: 396, end: 426,
      title: 'Yoldan Sapmadan',
      intent: 'Kızın kurdu geride bırakıp kararlılıkla ilerlemesi.',
      light: 'Ön planda parlak patika, arka planda koyulaşan çam gölgesi.',
      lighting: { key: 'Bright afternoon sun ahead', fill: 'Deep shadow behind wolf', rim: 'Warm cloak edge', shadowDir: 'Left-rear', colorTemp: '4400K golden' },
      camera: { scale: 'Medium-Wide', angle: 'Eye-level', move: 'Tracking right', focus: 'İlerleyen kız', lensMm: 40 },
      image: 'Red Riding Hood walks briskly rightward along the sunlit path while the wolf fades into dark pines behind.',
      motion: 'Brisk confident stride right; wolf shrinks and retreats into forest gloom.',
      continuity: 'Soldan sağa akış sürer.',
      refs: ['kirmizi-kiz', 'kurt', 'orman']
    },
    {
      id: 'P06', start: 426, hero: 462, end: 492,
      title: 'Sıcak Kulübeye Kavuşma',
      intent: 'Güvenli ve sıcak final duygusunu vermek.',
      light: 'Alacakaranlık gökyüzüne karşı açık kapı ve pencerelerden taşan altın fener ışığı.',
      lighting: { key: 'Golden cottage doorway spill', fill: 'Indigo twilight sky', rim: 'Warm lantern glow on girl', shadowDir: 'Away from door', colorTemp: '3400K lantern' },
      camera: { scale: 'Wide Payoff', angle: 'Eye-level', move: 'Gentle pull-back settle', focus: 'Kulübe kapısı ve kız', lensMm: 35 },
      image: 'Red Riding Hood arrives at Grandma stone cottage at twilight with glowing windows and curling chimney smoke.',
      motion: 'Curling chimney smoke, glowing fireflies, girl reaches doorstep and waves warmly before soft fade out.',
      continuity: 'Kız sağdaki aydınlık kapıya ulaşır.',
      refs: ['kirmizi-kiz', 'kulube']
    }
  ]
};

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
window.__fps = FPS;
window.__NDRAW = TOTAL;
window.__drawFrame = i => { drawShot(ctx, Math.max(0, Math.min(TOTAL - 1, i | 0))); };
window.__drawFrame(0);
window.__ready = true;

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

html = (
    HTML_TEMPLATE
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
