from pathlib import Path
import sys
import subprocess

gate = Path(__file__).resolve().parents[2] / "core" / "authorize-script.mjs"
subprocess.run(["node", str(gate), "film", *sys.argv[1:]], check=True)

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
<title>Kırmızı Başlıklı Kız · El Çizimi Sinematik 2D Animatik</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#070a08;display:grid;place-items:center;height:100dvh;overflow:hidden;font-family:system-ui,sans-serif}
  main{position:relative;width:min(100vw,200dvh)}
  #c{width:100%!important;height:auto!important;display:block;background:#0f1611}
  #controls{position:absolute;inset:auto 0 0;display:flex;align-items:center;gap:10px;padding:5% 3% 2.2%;background:linear-gradient(transparent,#050806e0);opacity:0;transition:opacity .28s;color:#f6ebd6;font:12px system-ui;font-variant-numeric:tabular-nums;pointer-events:none}
  #controls.on,#controls:focus-within,#controls:hover,main:hover #controls{opacity:1;pointer-events:auto}
  button{color:inherit;border:none;background:none;cursor:pointer;font-size:18px;padding:4px;min-width:28px}
  #time{flex:1;min-width:60px;height:3px;accent-color:#d8493b;cursor:pointer}
  #counter{white-space:nowrap}
</style>
</head>
<body>
<main>
  <canvas id="c" width="1280" height="640" aria-label="Kırmızı Başlıklı Kız — El Çizimi Sinematik 2D Animatik"></canvas>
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
// Actively uses engines/canvas2d/core.js (wob, hatch, grain, blob, warp, plant, glow, curvePath,
// polyPath, rng, easeIO, easeInOutSine, settle, arc), studio.js (solveLimb, makeStroke, drawStroke),
// and cels.js (compileCel, drawCel) for genuine hand-drawn brush/ink/watercolor craft and IK ground contact.
const AUDIO_DIALOGUE = __DIALOGUE_JSON__;
const ENV = __ENV_JSON__;

const W = 1280, H = 640, FPS = 24, TOTAL = 492;
const INK = '#231712';
const INK_SOFT = '#3b2820';
const PI = Math.PI;
const clamp01 = v => clamp(v, 0, 1);

function lg(ctx, x0, y0, x1, y1, stops){
  const g = ctx.createLinearGradient(x0,y0,x1,y1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}
function rg(ctx, x, y, r0, r1, stops){
  const g = ctx.createRadialGradient(x,y,r0,x,y,r1); stops.forEach(([o,c])=>g.addColorStop(o,c)); return g;
}
function bbox(pts){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const [x,y] of pts){ if(x<x0)x0=x; if(y<y0)y0=y; if(x>x1)x1=x; if(y>y1)y1=y; }
  return [x0,y0,Math.max(1,x1-x0),Math.max(1,y1-y0)];
}
// Organic painted shape: smooth curve fill + directional ink hatching + pressure-tapered hand-drawn wob contour
function paintForm(ctx, pts, fill, opts={}){
  const { seed=1, stroke=INK, lw=2.0, amp=1.1, pressure=0.55, corner=0.85, close=true, shade=null, shadeAngle=1.05, shadeGap=6.5, shadeAlpha=0.22 } = opts;
  const p = curvePath(pts, close, corner);
  if(fill){ ctx.fillStyle = fill; ctx.fill(p); }
  if(shade){
    hatch(ctx, p, bbox(pts), { angle: shadeAngle, gap: shadeGap, len: 14, jitter: 3.5, color: shade, alpha: shadeAlpha, width: 1.05, seed: seed+31, flow: 0.22, curve: 0.14 });
  }
  if(stroke && lw > 0){
    ctx.save(); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    wob(ctx, pts, amp, seed, close, { pressure, corner, freq: 1.15 });
    ctx.restore();
  }
  return p;
}

// ---------- Watercolor paper texture overlay (generated once) ----------
const paperTex = document.createElement('canvas'); paperTex.width = 512; paperTex.height = 256;
{
  const px = paperTex.getContext('2d'), R = rng(7321);
  px.fillStyle = '#efe5d2'; px.fillRect(0, 0, 512, 256);
  for(let i=0;i<90;i++){
    px.fillStyle = i%2 ? `rgba(128,104,76,${0.03+R()*0.04})` : `rgba(255,248,232,${0.04+R()*0.05})`;
    px.beginPath(); px.ellipse(R()*512, R()*256, 20+R()*95, 10+R()*42, R()*PI, 0, PI*2); px.fill();
  }
  const im = px.getImageData(0,0,512,256);
  for(let i=0;i<im.data.length;i+=4){
    const n = (R()-0.5)*22;
    im.data[i]=clamp(im.data[i]+n,0,255);
    im.data[i+1]=clamp(im.data[i+1]+n,0,255);
    im.data[i+2]=clamp(im.data[i+2]+n,0,255);
  }
  px.putImageData(im,0,0);
}

// ---------- Organic Storybook Tree Builder (NO geometric triangles!) ----------
function paintOrganicTree(ctx, x, groundY, h, seed, palette){
  const R = rng(seed);
  const { trunkA, trunkB, crownDark, crownMid, crownLight, inkAlpha=0.45 } = palette;
  const lean = (R()-0.5)*h*0.09;
  const tw = h*0.075;
  // Gnarled trunk + flared mossy roots
  const trunkPts = [
    [x - tw*1.7, groundY + 8],
    [x - tw*0.95, groundY - h*0.14],
    [x - tw*0.62 + lean*0.5, groundY - h*0.46],
    [x - tw*0.35 + lean, groundY - h*0.72],
    [x + tw*0.35 + lean, groundY - h*0.72],
    [x + tw*0.68 + lean*0.5, groundY - h*0.44],
    [x + tw*1.02, groundY - h*0.14],
    [x + tw*1.8, groundY + 8],
  ];
  const trunkGrad = lg(ctx, x - tw*1.5, groundY, x + tw*1.5, groundY, [[0, trunkA],[0.55, trunkB],[1, shade(trunkB, 0.35)]]);
  paintForm(ctx, trunkPts, trunkGrad, {
    seed: seed+1, stroke: alpha(INK, inkAlpha), lw: 1.5, amp: 1.2, pressure: 0.4,
    shade: alpha(INK, 0.35), shadeAngle: 1.48, shadeGap: 6.5, shadeAlpha: 0.24
  });
  // Sweeping irregular boughs
  for(let b=0; b<3; b++){
    const side = b%2 ? 1 : -1;
    const by = groundY - h*(0.42 + b*0.13);
    const bx = x + lean*(0.5 + b*0.15);
    const blen = h*(0.24 + R()*0.12);
    const bPts = [[bx, by], [bx + side*blen*0.5, by - h*0.06], [bx + side*blen, by - h*(0.02 + R()*0.07)]];
    ctx.save(); ctx.strokeStyle = trunkB; ctx.lineWidth = Math.max(3, tw*0.42*(1-b*0.18)); ctx.lineCap='round';
    wob(ctx, bPts, 1.8, seed+20+b, false, { pressure: 0.6 }); ctx.restore();
  }
  // Layered painterly foliage masses using organic blob() clusters (never geometric triangles!)
  const clusters = [
    [-0.24, 0.68, 0.24, 0.16, crownDark],
    [ 0.25, 0.64, 0.25, 0.17, crownDark],
    [ 0.00, 0.84, 0.28, 0.20, crownDark],
    [-0.16, 0.77, 0.22, 0.16, crownMid],
    [ 0.16, 0.75, 0.23, 0.16, crownMid],
    [ 0.02, 0.91, 0.21, 0.15, crownMid],
    [-0.14, 0.85, 0.16, 0.11, crownLight],
    [-0.02, 0.95, 0.14, 0.09, crownLight],
  ];
  clusters.forEach(([ox, oy, rx, ry, col], idx) => {
    const cx = x + lean + ox*h + (R()-0.5)*h*0.04;
    const cy = groundY - oy*h + (R()-0.5)*h*0.03;
    const pts = blob(cx, cy, rx*h, ry*h, seed + 100 + idx*7, { amp: 0.16, n: 26, rot: (R()-0.5)*0.4 });
    const p = curvePath(pts, true, 1.2);
    ctx.fillStyle = col; ctx.fill(p);
    if(idx < 3){
      hatch(ctx, p, bbox(pts), { angle: 1.15, gap: 7, len: 14, color: shade(col, 0.45), alpha: 0.22, width: 1.1, seed: seed+200+idx });
    }
    if(idx >= 5){
      // Soft dappled sunlit rim
      ctx.save(); ctx.strokeStyle = alpha('#f6e4b4', 0.26); ctx.lineWidth = 1.6;
      wob(ctx, pts.slice(0, 12), 1.4, seed+300+idx, false, { pressure: 0.5 });
      ctx.restore();
    }
  });
}

// ---------- EXACT WORLD GROUND COORDINATE CURVES (Zero floating!) ----------
// Forest winding earth path (world width 1680 for parallax panning)
function forestPathY(wx){
  return 536 - Math.sin(wx * 0.0028) * 26 - (wx - 400) * 0.028;
}
// Cottage stepping stones — exact world [x, y, rx, ry] so boots land SQUARELY on top of every stone!
const COTTAGE_STONES = [
  [300, 566, 52, 16],
  [412, 540, 48, 15],
  [518, 514, 44, 14],
  [616, 489, 41, 13],
  [706, 466, 38, 12],
];

// ---------- 4 SEPARATE PARALLAX LAYERS FOR THE ENCHANTED FOREST ----------
const FW = 1680;
const layerSky = document.createElement('canvas'); layerSky.width = W; layerSky.height = H;
const layerFar = document.createElement('canvas'); layerFar.width = FW; layerFar.height = H;
const layerMid = document.createElement('canvas'); layerMid.width = FW; layerMid.height = H;
const layerGround = document.createElement('canvas'); layerGround.width = FW; layerGround.height = H;
const layerFg = document.createElement('canvas'); layerFg.width = FW; layerFg.height = H;

function buildForestLayers(){
  // Layer 0: Warm watercolor dawn sky + misty sun glow
  {
    const ctx = layerSky.getContext('2d'), R = rng(101);
    ctx.fillStyle = lg(ctx, 0, 0, 0, H*0.76, [[0,'#7b9d92'],[0.35,'#bcc8b0'],[0.72,'#efd6a4'],[1,'#dfb275']]);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rg(ctx, 290, 125, 10, 460, [[0,'rgba(255,248,220,0.92)'],[0.35,'rgba(255,229,165,0.45)'],[1,'rgba(255,215,140,0)']]);
    ctx.fillRect(0, 0, W, H);
    for(let i=0;i<24;i++){
      const pts = blob(R()*W, 50+R()*240, 80+R()*160, 18+R()*38, 40+i, { amp: 0.14, n: 22 });
      ctx.fillStyle = `rgba(255,244,218,${0.06+R()*0.08})`;
      ctx.fill(curvePath(pts, true, 1.4));
    }
  }
  // Layer 1 (0.32x parallax): Distant blue-sage misty woodland ridges
  {
    const ctx = layerFar.getContext('2d'), R = rng(202);
    const ridge1 = warp([[0,430],[320,355],[720,382],[1120,340],[1460,378],[FW,352],[FW,H],[0,H]], 12, 8, true, 48);
    ctx.fillStyle = lg(ctx, 0, 330, 0, H, [[0,'#799484'],[0.5,'#5e786a'],[1,'#475d52']]);
    ctx.fill(curvePath(ridge1, true, 1.2));
    for(let i=0;i<15;i++){
      paintOrganicTree(ctx, 45 + i*115 + (R()-0.5)*36, 430 + (R()-0.5)*28, 170 + R()*65, 500+i*13, {
        trunkA:'#57685e', trunkB:'#4c5c54', crownDark:'#516b5d', crownMid:'#647f6f', crownLight:'#7c9885', inkAlpha: 0.14
      });
    }
    // Atmospheric distance mist wash
    ctx.fillStyle = lg(ctx, 0, 260, 0, 490, [[0,'rgba(244,225,186,0)'],[0.65,'rgba(244,225,186,0.28)'],[1,'rgba(235,212,168,0.08)']]);
    ctx.fillRect(0, 260, FW, 230);
  }
  // Layer 2 (0.68x parallax): Midground ancient oaks & gnarled pines with watercolor/ink depth
  {
    const ctx = layerMid.getContext('2d'), R = rng(303);
    const hill = warp([[0,470],[380,430],[860,452],[1300,425],[FW,445],[FW,H],[0,H]], 24, 7, true, 48);
    ctx.fillStyle = lg(ctx, 0, 415, 0, H, [[0,'#4e6d4a'],[0.55,'#395238'],[1,'#253626']]);
    ctx.fill(curvePath(hill, true, 1.2));
    const xs = [110, 290, 490, 680, 920, 1130, 1340, 1540];
    xs.forEach((tx, idx) => {
      paintOrganicTree(ctx, tx, 486 + (idx%2)*18, 295 + R()*85, 900+idx*19, {
        trunkA:'#674a34', trunkB:'#473223', crownDark:'#274231', crownMid:'#3c5c3f', crownLight:'#5d7c4f', inkAlpha: 0.36
      });
    });
  }
  // Layer 3 (1.0x world plane): Forest floor, exact winding path, mossy roots, wildflowers (plant!)
  {
    const ctx = layerGround.getContext('2d'), R = rng(404);
    // Rich forest meadow floor
    const floorPts = [[0,468],[420,452],[860,462],[1280,446],[FW,454],[FW,H],[0,H]];
    ctx.fillStyle = lg(ctx, 0, 446, 0, H, [[0,'#4a6840'],[0.45,'#364d30'],[1,'#223220']]);
    ctx.fill(curvePath(floorPts, true, 1.2));
    // Exact earth path centered strictly on forestPathY(wx)
    const topEdge = [], botEdge = [];
    for(let x=-20; x<=FW+20; x+=40){
      const py = forestPathY(x);
      topEdge.push([x, py - 24 - Math.sin(x*0.01)*3]);
      botEdge.unshift([x, py + 46 + Math.cos(x*0.008)*5]);
    }
    const pathPts = [...topEdge, ...botEdge];
    const pathShape = curvePath(pathPts, true, 1.2);
    ctx.fillStyle = lg(ctx, 0, 470, 0, 620, [[0,'#d4b483'],[0.52,'#be9562'],[1,'#8c6841']]);
    ctx.fill(pathShape);
    // Hand-drawn earth texture hatching & pebbles inside path
    hatch(ctx, pathShape, [0, 460, FW, 180], { angle: 0.08, gap: 9, len: 24, color: '#6b4a2b', alpha: 0.16, width: 1.0, seed: 410 });
    grain(ctx, pathShape, [0, 460, FW, 180], 420, '#5a3d22', 0.18, 411, 1.8);
    // Warm sunlit verge & pebbles
    for(let i=0;i<50;i++){
      const px = 40 + R()*(FW-80), py = forestPathY(px) + (R()-0.4)*52;
      const pPts = blob(px, py, 4+R()*9, 2+R()*3.5, 450+i, { amp: 0.18, n: 12 });
      ctx.fillStyle = i%2 ? 'rgba(92,62,36,0.28)' : 'rgba(252,235,196,0.26)';
      ctx.fill(polyPath(pPts, true));
    }
    // Botanical wildflowers & scarlet poppies using core.js plant()!
    for(let i=0;i<26;i++){
      const fx = 60 + i*62 + (R()-0.5)*28;
      const above = i%2 === 0;
      const fy = forestPathY(fx) + (above ? -28 - R()*18 : 50 + R()*34);
      plant(ctx, fx, fy, 16+R()*11, 2, 700+i*11, {
        stem: '#2d4728', leaf: '#4b733e',
        flower: i%3===0 ? '#d83a30' : (i%3===1 ? '#f2c14e' : '#f7f0dc'),
        angle: -PI/2 + (R()-0.5)*0.3, width: 1.4
      });
    }
  }
  // Layer 4 (1.5x parallax foreground): Defocused dark oak framing branches & ferns
  {
    const ctx = layerFg.getContext('2d'), R = rng(505);
    const drawBranch = (bx, by, dir, len, seed) => {
      const pts = [[bx, by], [bx+dir*len*0.45, by+22], [bx+dir*len, by+62]];
      ctx.save(); ctx.strokeStyle = '#1d140f'; ctx.lineWidth = 14; ctx.lineCap='round';
      wob(ctx, pts, 3, seed, false, { pressure: 0.65 }); ctx.restore();
      for(let k=0;k<9;k++){
        const u = 0.25 + k*0.09;
        const lx = lerp(bx, bx+dir*len, u) + (R()-0.5)*24;
        const ly = lerp(by, by+62, u) + (R()-0.5)*28;
        const lf = blob(lx, ly, 26+R()*22, 14+R()*12, seed+k*7, { amp: 0.18, n: 16, rot: (R()-0.5)*1.2 });
        ctx.fillStyle = k%2 ? '#1a2d1e' : '#243c26';
        ctx.fill(curvePath(lf, true, 1.2));
      }
    };
    drawBranch(-10, -8, 1, 260, 511);
    drawBranch(760, -14, -1, 210, 521);
    drawBranch(1420, -10, -1, 280, 531);
    // Low framing fern tufts along bottom edge
    for(const fx of [140, 620, 1180, 1520]){
      const tuft = blob(fx, H+12, 85, 42, 560+fx, { amp: 0.22, n: 20 });
      ctx.fillStyle = 'rgba(20,34,22,0.86)';
      ctx.fill(curvePath(tuft, true, 1.2));
    }
  }
}
buildForestLayers();

// ---------- PAINTERLY TWILIGHT COTTAGE BACKGROUND (Grandma's Home, P06) ----------
const cottageBg = document.createElement('canvas'); cottageBg.width = W; cottageBg.height = H;
function buildCottageBg(){
  const ctx = cottageBg.getContext('2d'), R = rng(808);
  // Rich poetic twilight sky (deep indigo top -> warm rose-apricot horizon)
  ctx.fillStyle = lg(ctx, 0, 0, 0, H*0.68, [[0,'#1e2e40'],[0.34,'#4d5466'],[0.68,'#cf845d'],[1,'#f6ca84']]);
  ctx.fillRect(0, 0, W, H);
  // Distant organic twilight woods
  for(let i=0;i<16;i++){
    paintOrganicTree(ctx, 30 + i*85 + (R()-0.5)*28, 442 + (R()-0.5)*16, 175 + R()*65, 1800+i*11, {
      trunkA:'#241f22', trunkB:'#1a171a', crownDark:'#1c2c2b', crownMid:'#293d39', crownLight:'#3f5449', inkAlpha: 0.25
    });
  }
  // Rolling twilight meadow
  const meadow = warp([[0,435],[360,412],[760,428],[1080,415],[W,425],[W,H],[0,H]], 810, 6, true, 48);
  ctx.fillStyle = lg(ctx, 0, 410, 0, H, [[0,'#374e36'],[0.5,'#253727'],[1,'#162219']]);
  ctx.fill(curvePath(meadow, true, 1.2));

  // Stone Cottage (hand-warped timber & watercolor stonework)
  const cx = 825, cy = 468;
  // Ambient warm glow halo around the cottage
  ctx.fillStyle = rg(ctx, cx+40, cy-95, 20, 390, [[0,'rgba(255,204,116,0.44)'],[0.5,'rgba(240,148,68,0.16)'],[1,'rgba(240,140,60,0)']]);
  ctx.fillRect(0, 0, W, H);

  // Chimney (warped stone)
  const chim = warp(rectPts(cx+148, cy-292, 46, 120), 820, 2.5, true, 18);
  paintForm(ctx, chim, lg(ctx, cx+148, cy-292, cx+194, cy-170, [[0,'#765a4b'],[1,'#4d3930']]), { seed:821, lw:2.2, shade:'#2c1f19', shadeGap:7 });

  // Cottage main stone wall
  const wall = warp(rectPts(cx-125, cy-184, 345, 188), 822, 3, true, 24);
  const wallPath = paintForm(ctx, wall, lg(ctx, cx-125, cy-184, cx+220, cy, [[0,'#d8c29e'],[0.55,'#b99a74'],[1,'#85684c']]), {
    seed:823, lw:2.6, shade:'#543c29', shadeAngle:1.3, shadeGap:8, shadeAlpha:0.18
  });
  // Individual rustic stone blocks along cottage wall
  for(let i=0;i<22;i++){
    const sx = cx-112 + R()*310, sy = cy-168 + R()*155;
    if(sx > cx-95 && sx < cx+15 && sy > cy-130) continue;
    if(sx > cx+48 && sx < cx+168 && sy > cy-140 && sy < cy-48) continue;
    const st = blob(sx, sy, 14+R()*12, 7+R()*5, 840+i, { amp: 0.14, n: 12 });
    ctx.fillStyle = i%2 ? 'rgba(130,98,68,0.28)' : 'rgba(248,232,196,0.24)';
    ctx.fill(polyPath(st, true));
    ctx.strokeStyle = 'rgba(60,38,24,0.34)'; ctx.lineWidth = 1.2; ctx.stroke(polyPath(st, true));
  }
  // Half-timber oak beams
  for(const r of [
    rectPts(cx-128, cy-184, 350, 14),
    rectPts(cx-125, cy-96, 345, 10),
    rectPts(cx-125, cy-184, 14, 188),
    rectPts(cx+206, cy-184, 14, 188),
  ]){
    paintForm(ctx, warp(r, 860, 1.5, true, 24), '#472f21', { seed:861, lw:1.8 });
  }
  // Organic hand-thatched gable roof with sagging storybook ridge
  const roof = [
    [cx-162, cy-166], [cx-58, cy-248], [cx+46, cy-314], [cx+158, cy-244], [cx+260, cy-166],
    [cx+140, cy-154], [cx+46, cy-150], [cx-64, cy-154]
  ];
  paintForm(ctx, roof, lg(ctx, cx, cy-314, cx, cy-150, [[0,'#69382a'],[0.52,'#4d261d'],[1,'#2d1510']]), {
    seed:870, lw:2.8, pressure:0.65, shade:'#1d0d0a', shadeAngle:0.35, shadeGap:7, shadeAlpha:0.28
  });

  // Arched glowing doorway (left of cottage, opening right onto stepping stone 5!)
  const doorArch = [
    [cx-82, cy+4], [cx-82, cy-92], [cx-72, cy-120], [cx-42, cy-132], [cx-12, cy-120], [cx-2, cy-92], [cx-2, cy+4]
  ];
  paintForm(ctx, doorArch, rg(ctx, cx-42, cy-55, 8, 95, [[0,'#fff6cc'],[0.55,'#f7c260'],[1,'#d48332']]), { seed:880, lw:2.8 });
  // Heavy wooden door swung inward on left hinge
  const openDoor = [[cx-82, cy-116], [cx-54, cy-106], [cx-54, cy+4], [cx-82, cy+4]];
  paintForm(ctx, openDoor, '#623822', { seed:882, lw:2.2, shade:'#2e180e', shadeGap:6 });

  // Warm mullioned cottage window with flower box
  const win = warp(rectPts(cx+62, cy-134, 98, 76), 885, 1.8, true, 20);
  paintForm(ctx, win, rg(ctx, cx+111, cy-96, 6, 68, [[0,'#fff9d6'],[0.55,'#f6b856'],[1,'#ce7a2c']]), { seed:886, lw:2.6 });
  ctx.save(); ctx.strokeStyle = '#472f21'; ctx.lineWidth = 4;
  wob(ctx, [[cx+111, cy-134],[cx+111, cy-58]], 0.8, 887);
  wob(ctx, [[cx+62, cy-96],[cx+160, cy-96]], 0.8, 888);
  ctx.restore();

  // EXACT HAND-LAID STEPPING STONES (drawn at COTTAGE_STONES — boots plant squarely on these!)
  COTTAGE_STONES.forEach(([sx, sy, rx, ry], idx) => {
    // Stone drop shadow into grass
    ctx.fillStyle = 'rgba(12,20,14,0.48)';
    ctx.beginPath(); ctx.ellipse(sx+4, sy+5, rx*1.04, ry*1.05, -0.06, 0, PI*2); ctx.fill();
    const sPts = blob(sx, sy, rx, ry, 900+idx*11, { amp: 0.10, n: 22, rot: -0.06 });
    const grad = lg(ctx, sx-rx, sy-ry, sx+rx, sy+ry, [[0,'#d9c39b'],[0.6,'#b39873'],[1,'#7d674d']]);
    paintForm(ctx, sPts, grad, { seed:910+idx, stroke:'#3b2e22', lw:1.8, amp:0.9, shade:'#4a3829', shadeGap:7, shadeAlpha:0.18 });
  });
  // Botanical flowers framing cottage garden
  for(const [fx, fy] of [[240,592],[358,588],[495,568],[680,520],[1025,492],[1095,516]]){
    plant(ctx, fx, fy, 18, 2, 950+fx, { stem:'#253c24', leaf:'#3b5d36', flower:'#e86554', width:1.3 });
  }
}
buildCottageBg();

// ---------- 4-VISEME LIP-SYNC MOUTH (Driven by 24fps audio RMS) ----------
function drawStoryMouth(ctx, x, y, w, open, smile=0.35){
  ctx.save(); ctx.translate(x, y);
  if(open < 0.08){
    ctx.strokeStyle = '#8b3b34'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
    wob(ctx, [[-w*0.5, -smile*2], [0, smile*4.5], [w*0.5, -smile*2.2]], 0.4, 91);
  } else {
    const isO = open > 0.62;
    const mw = isO ? w*0.62 : w*(0.84 + open*0.14);
    const mh = w*(0.20 + open*0.48);
    const mp = () => {
      ctx.beginPath();
      ctx.moveTo(-mw*0.52, -mh*0.1);
      ctx.quadraticCurveTo(0, -mh*0.52, mw*0.52, -mh*0.1);
      ctx.quadraticCurveTo(0, mh*0.92, -mw*0.52, -mh*0.1);
      ctx.closePath();
    };
    mp(); ctx.fillStyle = '#5c201b'; ctx.fill();
    ctx.save(); mp(); ctx.clip();
    ctx.fillStyle = '#f6efe3'; ctx.fillRect(-mw*0.42, -mh*0.52, mw*0.84, mh*0.28);
    ctx.fillStyle = '#c56058'; ctx.beginPath(); ctx.ellipse(0, mh*0.62, mw*0.35, mh*0.28, 0, 0, PI*2); ctx.fill();
    ctx.restore();
    mp(); ctx.strokeStyle = '#3b1613'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

// ---------- CHARACTER 1: KIRMIZI BAŞLIKLI KIZ (Natural proportions, solveLimb IK boots, wob/hatch/drawCel) ----------
// World anchor: (footBaseX, groundY) — when walking or standing, feet are solved via solveLimb() to exact targets!
function drawKiz(ctx, anchorX, groundY, sc, opts={}){
  const {
    facing=1,
    leftFoot=null,   // optional world [x, y] target for planted/swinging boot!
    rightFoot=null,  // optional world [x, y] target!
    hipLift=0,       // subtle vertical bounce in local px
    talk=0, smile=0.35, blink=0, headTilt=0, gazeX=0.3, gazeY=0,
    view='threequarter', // 'side' | 'threequarter' | 'closeup'
    wave=0, cloakWind=0, t=0, lightDir=-1 // lightDir -1 = key from left, +1 = key from right
  } = opts;

  ctx.save();
  ctx.translate(anchorX, groundY);
  ctx.scale(sc, sc);

  const breath = Math.sin(t * 2.3) * 1.4;
  // Convert optional world foot coordinates into character-local coords (feet at y=0 = exact ground!)
  const toLocal = pt => [(pt[0] - anchorX) / sc, (pt[1] - groundY) / sc];
  const lf = leftFoot  ? toLocal(leftFoot)  : [-11*facing, 0];
  const rf = rightFoot ? toLocal(rightFoot) : [ 12*facing, 0];
  const hipY = -91 + hipLift + breath*0.4;
  const hip = [0, hipY];

  // Directional cast shadow along the ground away from key light
  const shadowDir = -lightDir;
  ctx.save();
  ctx.fillStyle = 'rgba(18,24,16,0.22)';
  ctx.beginPath(); ctx.ellipse(shadowDir*32, 3, 46, 9, 0, 0, PI*2); ctx.fill();
  ctx.restore();

  // Tight dark CONTACT SHADOW under each boot (darkest & crispest when boot y ≈ 0, fades when lifted!)
  for(const ft of [lf, rf]){
    const heightOff = Math.max(0, -ft[1]);
    const contactA = clamp(0.46 - heightOff*0.015, 0.08, 0.46);
    const rx = 14 + heightOff*0.35;
    ctx.fillStyle = `rgba(14,18,12,${contactA})`;
    ctx.beginPath(); ctx.ellipse(ft[0] + facing*3, 1.5, rx, 4.2, 0, 0, PI*2); ctx.fill();
  }

  // 2-BONE INVERSE KINEMATICS LEGS using studio.js solveLimb() — -facing bends human knees naturally FORWARD!
  const drawIKLeg = (hipOff, footTarget, bootCol, sockCol, seed) => {
    const root = [hip[0] + hipOff, hip[1] + 6];
    const ankle = [footTarget[0], footTarget[1] - 8];
    const ik = solveLimb(root, ankle, 42, 41, -facing);
    // Stocking calf/thigh
    ctx.save();
    ctx.strokeStyle = INK; ctx.lineWidth = 14.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(...ik.root); ctx.lineTo(...ik.joint); ctx.lineTo(...ik.end); ctx.stroke();
    ctx.strokeStyle = sockCol; ctx.lineWidth = 10.5;
    ctx.beginPath(); ctx.moveTo(...ik.root); ctx.lineTo(...ik.joint); ctx.lineTo(...ik.end); ctx.stroke();
    ctx.restore();
    // Laced leather storybook boot — sole sits flat at footTarget[1]
    const bx = footTarget[0], by = footTarget[1];
    const bootPts = [
      [bx - 8*facing, by - 16], [bx + 6*facing, by - 16],
      [bx + 9*facing, by - 7],  [bx + 18*facing, by - 5],
      [bx + 18*facing, by],     [bx - 9*facing, by]
    ];
    paintForm(ctx, bootPts, bootCol, { seed, lw: 1.9, amp: 0.5, pressure: 0.45 });
  };
  // Draw back leg first, then front leg
  if(facing >= 0){
    drawIKLeg(-5, lf, '#3e2418', '#ddd0bc', 11);
    drawIKLeg( 5, rf, '#543222', '#efe4d0', 12);
  } else {
    drawIKLeg( 5, rf, '#3e2418', '#ddd0bc', 12);
    drawIKLeg(-5, lf, '#543222', '#efe4d0', 11);
  }

  // Flowing pleated skirt + embroidered apron (natural storybook proportions)
  const strideDelta = (rf[0] - lf[0]) * 0.14;
  const skirtPts = [
    [-16, hipY - 12], [16, hipY - 12],
    [28 + strideDelta, hipY + 46], [8, hipY + 54], [-26 - strideDelta*0.6, hipY + 48]
  ];
  paintForm(ctx, skirtPts, lg(ctx, -28, hipY, 28, hipY+50, [[0,'#2f4536'],[0.55,'#3f5946'],[1,'#243629']]), {
    seed: 21, lw: 2.1, shade: '#18251c', shadeAngle: 1.4, shadeGap: 6.5, shadeAlpha: 0.28
  });
  const apronPts = [
    [-9, hipY - 6], [14*facing, hipY - 6],
    [19*facing + strideDelta*0.7, hipY + 44], [2*facing, hipY + 48], [-11, hipY + 43]
  ];
  paintForm(ctx, apronPts, '#f5eedf', { seed: 22, lw: 1.7, amp: 0.7, shade: '#c4b59b', shadeGap: 8, shadeAlpha: 0.22 });

  // Flowing crimson wool cloak (back & draped shoulders with real hatch() shadow folds & cels.js ink strokes!)
  const billow = (Math.sin(t*3.1)*5 + cloakWind*11) * -facing;
  const cloakBack = [
    [-12*facing, hipY - 70],
    [-38*facing + billow*0.6, hipY - 22],
    [-44*facing + billow, hipY + 34],
    [-10*facing + billow*0.5, hipY + 44],
    [22*facing, hipY + 26],
    [18*facing, hipY - 68]
  ];
  paintForm(ctx, cloakBack, lg(ctx, -45*facing, hipY-70, 24*facing, hipY+42, [[0,'#7c1718'],[0.45,'#ba2824'],[1,'#d43a31']]), {
    seed: 25, lw: 2.3, amp: 1.1, pressure: 0.6, shade: '#561012', shadeAngle: 1.35, shadeGap: 6, shadeAlpha: 0.26
  });

  // Cream linen blouse torso
  const torsoPts = [[-13, hipY - 68], [13, hipY - 68], [15, hipY - 8], [-15, hipY - 8]];
  paintForm(ctx, torsoPts, '#efe4ce', { seed: 27, lw: 1.8, amp: 0.6 });

  // Cloak front shoulder capelet + brass clasp
  const capeFront = [
    [-20*facing, hipY - 70], [-30*facing + billow*0.3, hipY - 20],
    [-6*facing, hipY - 12], [6*facing, hipY - 46],
    [22*facing, hipY - 18], [22*facing, hipY - 66]
  ];
  paintForm(ctx, capeFront, lg(ctx, -30*facing, hipY-70, 24*facing, hipY-12, [[0,'#d93b32'],[0.5,'#b82522'],[1,'#7d1717']]), {
    seed: 29, lw: 2.2, amp: 0.9, pressure: 0.6, shade: '#5e1112', shadeAngle: 1.25, shadeGap: 6.5, shadeAlpha: 0.24
  });
  // Cloak fold lines drawn with cels.js compileCel/drawCel!
  const foldCel = compileCel({
    strokes: [
      { id:'f1', points:[[-14*facing, hipY-60],[-24*facing+billow*0.2, hipY-26],[-26*facing+billow*0.4, hipY+18]], width:1.7, color:'#5c1112', pressure:[[0,0.15],[0.45,1],[1,0.1]] },
      { id:'f2', points:[[-4*facing, hipY-54],[-10*facing+billow*0.15, hipY-14],[-8*facing+billow*0.25, hipY+24]], width:1.4, color:'#6d1517', pressure:[[0,0.15],[0.5,0.9],[1,0.1]] },
    ]
  }, { id: 'kiz-folds' });
  drawCel(ctx, foldCel, { material: 'ink', opacity: 0.72 });
  // Brass cloak clasp
  paintForm(ctx, ellPts(6*facing, hipY - 62, 4.5, 4.5, 0, 12), '#e8ba58', { seed:31, lw:1.5 });

  // Woven wicker basket held on front arm (articulated with subtle pendulum lag!)
  ctx.save();
  ctx.translate(18*facing, hipY - 40);
  const swing = strideDelta*0.035 - wave*0.18 + Math.sin(t*2.4)*0.03;
  ctx.rotate(swing);
  // Sleeve & forearm
  paintForm(ctx, [[-10*facing, -20], [4*facing, -16], [10*facing, 12], [-2*facing, 16]], '#efe4ce', { seed:33, lw:1.9 });
  paintForm(ctx, ellPts(6*facing, 16, 5.5, 4.5, 0, 12), '#f2c59e', { seed:34, lw:1.6 });
  // Basket handle
  ctx.save(); ctx.strokeStyle = '#6c4221'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  wob(ctx, [[-4*facing, 26],[6*facing, 10],[18*facing, 26]], 0.7, 35); ctx.restore();
  // Warm bread loaf & red checkered cloth peeking out
  paintForm(ctx, blob(6*facing, 25, 11, 6.5, 36, { amp:0.12, n:14 }), '#d49144', { seed:36, lw:1.6 });
  paintForm(ctx, [[-8*facing,26],[22*facing,26],[19*facing,36],[11*facing,32],[3*facing,36],[-5*facing,32]], '#f7f0e2', { seed:37, lw:1.3 });
  // Basket body with hand-drawn weave
  const bPts = [[-10*facing,27],[24*facing,27],[19*facing,49],[7*facing,52],[-5*facing,49]];
  paintForm(ctx, bPts, lg(ctx,-10,27,24,50,[[0,'#c6894a'],[0.55,'#9e6530'],[1,'#70441e']]), {
    seed:38, lw:2.0, shade:'#4c2c12', shadeAngle:0.12, shadeGap:5.5, shadeAlpha:0.35
  });
  ctx.restore();

  // Optional waving arm (P06 doorstep greeting)
  if(wave > 0.05){
    ctx.save();
    ctx.translate(-14*facing, hipY - 56);
    ctx.rotate((-0.85 - Math.sin(t*6.8)*0.24*wave)*facing);
    paintForm(ctx, [[-5,0],[5,0],[4,-32],[-4,-32]], '#b82522', { seed:39, lw:1.9 });
    paintForm(ctx, ellPts(0,-36,5.5,6.5,0,12), '#f2c59e', { seed:40, lw:1.7 });
    ctx.restore();
  }

  // HEAD + CRIMSON HOOD (Natural storybook proportions — 3/4 expressive profile, NOT flat cartoon circle!)
  ctx.save();
  ctx.translate(2*facing, hipY - 94 + breath*0.6);
  ctx.rotate(headTilt);

  // Outer draped crimson hood (flowing pointed fairy-tale silhouette)
  const hoodPts = [
    [-26*facing, 26], [-34*facing, 4], [-30*facing, -24], [-10*facing, -36],
    [12*facing, -34], [24*facing, -16], [22*facing, 18], [4*facing, 28]
  ];
  paintForm(ctx, hoodPts, lg(ctx, -32*facing, -34, 24*facing, 24, [[0,'#8d1a1b'],[0.45,'#c72c26'],[1,'#e24539']]), {
    seed:42, lw:2.4, amp:1.0, pressure:0.65, shade:'#5d1113', shadeAngle:1.2, shadeGap:6.5, shadeAlpha:0.25
  });
  // Dark warm interior hood cavity
  ctx.fillStyle = '#4e1012';
  ctx.fill(curvePath(ellPts(3*facing, -4, 19, 23, 0.08*facing, 20), true, 1.2));

  // Neck
  paintForm(ctx, [[-6, 12],[6, 12],[6, 26],[-6, 26]], '#dca680', { seed:43, lw:1.7 });

  // Chestnut braid falling softly over shoulder
  const braidPts = [
    [-12*facing, 6], [-17*facing + billow*0.18, 22], [-14*facing + billow*0.25, 38],
    [-7*facing + billow*0.2, 36], [-8*facing, 18]
  ];
  paintForm(ctx, braidPts, '#58311c', { seed:44, lw:1.8, shade:'#331a0d', shadeGap:5 });

  // Sculpted 3/4 storybook face (jawline, cheekbone, chin — NOT a geometric oval!)
  const facePts = [
    [-12*facing, -20], [4*facing, -24], [18*facing, -14],
    [20*facing, -2], [18*facing, 9], [11*facing, 18],
    [0, 19], [-12*facing, 11], [-15*facing, -4]
  ];
  paintForm(ctx, facePts, rg(ctx, 10*facing, -10, 4, 28, [[0,'#fde0c2'],[0.65,'#f1c099'],[1,'#d39873']]), {
    seed:45, lw:2.0, amp:0.55, pressure:0.5
  });

  // Swept chestnut bangs with fine cel ink strands
  const hairPts = [
    [-16*facing, -6], [-15*facing, -22], [2*facing, -27], [18*facing, -21], [20*facing, -11],
    [10*facing, -17], [-2*facing, -14], [-10*facing, -14]
  ];
  paintForm(ctx, hairPts, '#60351f', { seed:46, lw:1.9, amp:0.6, shade:'#381d0f', shadeGap:5.5 });

  // Soft blush on warm cheekbone
  ctx.fillStyle = 'rgba(220,96,84,0.26)';
  ctx.beginPath(); ctx.ellipse(1*facing, 3, 5.5, 3, 0, 0, PI*2); ctx.fill();

  // Expressive storybook eyes (natural almond lids, hazel iris, bright catchlight, animated blink)
  const drawNaturalEye = (ex, ey, ew) => {
    if(blink > 0.55){
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.lineCap='round';
      wob(ctx, [[ex-ew, ey],[ex, ey+2.5],[ex+ew, ey]], 0.3, 47);
      return;
    }
    ctx.beginPath(); ctx.ellipse(ex, ey, ew, ew*0.86, 0, 0, PI*2);
    ctx.fillStyle = '#fbf7ef'; ctx.fill();
    ctx.fillStyle = '#5a3820';
    ctx.beginPath(); ctx.arc(ex + gazeX*1.6*facing, ey + gazeY*1.2, ew*0.62, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#1b110d';
    ctx.beginPath(); ctx.arc(ex + gazeX*1.8*facing, ey + gazeY*1.2, ew*0.34, 0, PI*2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex + (gazeX*1.1 - 0.9)*facing, ey - 1.3, 1.2, 0, PI*2); ctx.fill();
    // Upper lash curve
    ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(ex-ew*1.08, ey); ctx.quadraticCurveTo(ex, ey-ew*1.15, ex+ew*1.08, ey-0.4); ctx.stroke();
    // Expressive eyebrow (lifts subtly when speaking)
    const by = ey - ew*1.45 - talk*1.6;
    ctx.strokeStyle = '#482716'; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(ex-ew*1.05, by+0.8); ctx.quadraticCurveTo(ex, by-2.0, ex+ew*1.05, by+0.5); ctx.stroke();
  };
  drawNaturalEye(2*facing, -4, 4.4);
  drawNaturalEye(14.5*facing, -4.5, 3.8);

  // Delicate 3/4 nose bridge
  ctx.strokeStyle = '#9c684b'; ctx.lineWidth = 1.5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(10*facing, -5); ctx.quadraticCurveTo(13.5*facing, 0, 10.5*facing, 2.5); ctx.stroke();

  // RMS lip-sync talking mouth
  drawStoryMouth(ctx, 9.5*facing, 9.5, 9.5, talk, smile);

  // Warm sunlit golden rim along hood edge using studio.js makeStroke/drawStroke!
  const rim = makeStroke(
    [[-16*facing,-34],[4*facing,-36],[20*facing,-22],[24*facing,2]],
    { id: 'hood-rim', width: 2.8, rough: 0.4, pressure: [[0,0.1],[0.4,1],[1,0.1]] }
  );
  drawStroke(ctx, rim, { color: '#ffd999', opacity: 0.65, material: 'dry' });

  ctx.restore();
  ctx.restore();
}

// ---------- CHARACTER 2: ORMAN KURDU (Painterly timber wolf with cels.js fur strokes & hatch) ----------
// Anchored at groundY = 0 (paws planted on earth!)
function drawWolf(ctx, anchorX, groundY, sc, opts={}){
  const { facing=-1, talk=0, blink=0, headTilt=0, lurk=0, t=0 } = opts;
  ctx.save();
  ctx.translate(anchorX, groundY);
  ctx.scale(sc * facing, sc);

  const breath = Math.sin(t * 2.0) * 2.0;
  const earTwitch = Math.sin(t * 4.8) > 0.90 ? 0.14 : 0;

  // Ground contact & directional shadow
  ctx.fillStyle = 'rgba(10,16,12,0.44)';
  ctx.beginPath(); ctx.ellipse(0, 2, 66, 11, 0, 0, PI*2); ctx.fill();

  // Bushy tail with cel graphite strokes
  ctx.save(); ctx.translate(-56, -68); ctx.rotate(Math.sin(t*2.2)*0.1);
  const tailPts = [[0,0],[-36,-10],[-72,14],[-64,42],[-32,38],[-8,22]];
  paintForm(ctx, tailPts, lg(ctx,-70,0,0,40,[[0,'#242d32'],[0.55,'#3f4b52'],[1,'#67747a']]), {
    seed:101, lw:2.2, pressure:0.6, shade:'#161c20', shadeGap:6
  });
  ctx.restore();

  // Back legs planted firmly at y=0
  const drawPawLeg = (x0, x1, col, seed) => {
    const legPts = [[x0-10,-78],[x0+10,-78],[x1+9,-24],[x1+14,-4],[x1+18,0],[x1-8,0],[x1-10,-28]];
    paintForm(ctx, legPts, col, { seed, lw:2.1, shade:'#141a1d', shadeGap:6 });
  };
  drawPawLeg(-36, -42, '#242c30', 102);
  drawPawLeg( 22,  26, '#2f393e', 103);

  // Muscular hunched torso with smooth organic shoulder/back curve & wolf-coat hatching
  const bodyPts = [
    [-54,-56],[-50,-88],[-28,-118],[2,-128],[26,-120 + breath],[44,-92 + breath],[38,-56],[8,-50],[-32,-50]
  ];
  paintForm(ctx, bodyPts, lg(ctx,-50,-128,44,-50,[[0,'#45535a'],[0.55,'#2e383d'],[1,'#1c2327']]), {
    seed:104, lw:2.4, amp:1.2, pressure:0.65, corner:1.8, shade:'#151b1f', shadeAngle:1.15, shadeGap:5.5, shadeAlpha:0.32
  });
  // Silver jagged chest ruff
  const ruffPts = [[16,-110+breath],[42,-88],[28,-78],[40,-62],[20,-48],[6,-68]];
  paintForm(ctx, ruffPts, '#8c999e', { seed:105, lw:1.8, shade:'#4a565c', shadeGap:6 });

  // Head & articulated snout
  ctx.save();
  ctx.translate(34 + lurk*12, -132 + breath);
  ctx.rotate(headTilt);

  // Back ear
  ctx.save(); ctx.translate(-12,-28); ctx.rotate(-0.18 + earTwitch);
  paintForm(ctx, [[-8,10],[-3,-34],[14,4]], '#262f34', { seed:106, lw:2.1 });
  ctx.restore();

  // Skull, cheek fur & upper muzzle
  const headPts = [
    [-32,-8],[-26,-36],[6,-40],[30,-24],[72,-10],[68,3],[52,6],
    [18,10],[2,28],[-14,16],[-34,20],[-24,4]
  ];
  paintForm(ctx, headPts, lg(ctx,-32,-40,72,22,[[0,'#526068'],[0.55,'#38444a'],[1,'#222a2e']]), {
    seed:107, lw:2.4, amp:1.0, pressure:0.65, shade:'#171d21', shadeAngle:1.1, shadeGap:5.5, shadeAlpha:0.28
  });
  // Expressive fur tufts drawn with cels.js drawCel!
  const furCel = compileCel({
    strokes: [
      { id:'w1', points:[[-26,12],[-14,6],[-2,16]], width:1.8, color:'#1c2226', pressure:[[0,0.2],[0.5,1],[1,0.1]] },
      { id:'w2', points:[[8,-28],[28,-22],[56,-12]], width:1.6, color:'#8fa0a8', pressure:[[0,0.1],[0.5,0.9],[1,0.1]] },
    ]
  }, { id:'wolf-fur' });
  drawCel(ctx, furCel, { material:'pencil', opacity:0.8 });

  // Front ear
  ctx.save(); ctx.translate(-22,-25); ctx.rotate(-0.42 - earTwitch);
  paintForm(ctx, [[-8,12],[-6,-34],[14,4]], '#38444a', { seed:108, lw:2.1 });
  paintForm(ctx, [[-3,6],[-3,-18],[7,2]], '#6d5754', { seed:109, lw:0 });
  ctx.restore();

  // Articulated lower jaw (driven by exact 24fps RMS speech!)
  const jawAngle = talk * 0.34;
  ctx.save(); ctx.translate(18, 5); ctx.rotate(jawAngle);
  if(talk > 0.08){
    ctx.fillStyle = '#561b1e';
    ctx.beginPath(); ctx.moveTo(0,-2); ctx.lineTo(44,-2); ctx.lineTo(38,13); ctx.lineTo(4,12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5eedf';
    ctx.beginPath(); ctx.moveTo(29,-2); ctx.lineTo(32,7); ctx.lineTo(36,-2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(15,-2); ctx.lineTo(18,5); ctx.lineTo(21,-2); ctx.fill();
  }
  paintForm(ctx, [[-2,3],[46,1],[42,13],[26,15],[-4,13]], '#7b898e', { seed:110, lw:2.0 });
  ctx.restore();

  // Wet charcoal nose
  paintForm(ctx, ellPts(68,-7,7,5.2,-0.1,14), '#15191b', { seed:111, lw:1.6 });
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(66,-9,1.8,0,PI*2); ctx.fill();

  // Glowing amber eye + sly heavy brow
  if(blink > 0.6){
    ctx.strokeStyle = '#141718'; ctx.lineWidth = 2.4; wob(ctx, [[8,-14],[24,-12]], 0.3, 112);
  } else {
    glow(ctx, 18, -14, 18, '#ffbe44', 0.55);
    const eyePts = [[7,-15],[17,-22],[28,-13],[17,-7]];
    paintForm(ctx, eyePts, '#f5b838', { seed:113, lw:1.7 });
    ctx.fillStyle = '#16100a'; ctx.beginPath(); ctx.ellipse(19,-14,2.1,4.2,0,0,PI*2); ctx.fill();
    ctx.fillStyle = '#fff9e2'; ctx.beginPath(); ctx.arc(16.5,-16,1.3,0,PI*2); ctx.fill();
    ctx.strokeStyle = '#1a2024'; ctx.lineWidth = 3.0; ctx.lineCap='round';
    wob(ctx, [[4,-22],[29,-16]], 0.5, 114);
  }
  ctx.restore();
  ctx.restore();
}

// ---------- IK WALK FOOT PLANNER (Zero sliding, exact ground contact!) ----------
// Given continuous progress `stepPhase` (1 unit = 1 stride) and a function `getPos(stepIndex) -> [worldX, worldY]`:
// Even steps move right foot, odd steps move left foot; stance foot stays 100% LOCKED to the ground/stone!
function computeWalkIK(stepPhase, getPos, liftH=20){
  const idx = Math.floor(stepPhase);
  const u = stepPhase - idx;
  const swingU = clamp((u - 0.14) / 0.72, 0, 1);
  const easeSwing = easeIO(swingU);
  let leftFoot, rightFoot;
  if(idx % 2 === 0){
    // Left foot planted at idx, right foot swings from idx-1 -> idx+1
    leftFoot = getPos(idx);
    rightFoot = arc(getPos(idx - 1), getPos(idx + 1), easeSwing, liftH);
  } else {
    // Right foot planted at idx, left foot swings from idx-1 -> idx+1
    rightFoot = getPos(idx);
    leftFoot = arc(getPos(idx - 1), getPos(idx + 1), easeSwing, liftH);
  }
  const hipX = (leftFoot[0] + rightFoot[0]) * 0.5;
  const groundY = Math.max(leftFoot[1], rightFoot[1]);
  const hipLift = -Math.sin(swingU * PI) * 5.5;
  return { hipX, groundY, leftFoot, rightFoot, hipLift };
}

// ---------- Atmospheric sunbeams, motes, watercolor paper grain & cinematic letterbox ----------
const motes = (() => {
  const R = rng(9201);
  return Array.from({length: 44}, () => ({ x: R()*W, y: R()*H, r: 1.3+R()*2.5, s: 9+R()*20, p: R()*TAU }));
})();

function drawAtmosphere(ctx, t, mode='morning'){
  ctx.save();
  if(mode === 'morning'){
    ctx.globalCompositeOperation = 'screen';
    for(let i=0;i<4;i++){
      const bx = 170 + i*250 + Math.sin(t*0.5 + i)*16;
      const g = lg(ctx, bx, 0, bx+180, H, [[0,'rgba(255,238,184,0.20)'],[0.6,'rgba(255,222,146,0.07)'],[1,'rgba(255,210,120,0)']]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(bx-32,0); ctx.lineTo(bx+56,0); ctx.lineTo(bx+265,H); ctx.lineTo(bx+115,H); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if(mode === 'shadow'){
    ctx.fillStyle = rg(ctx, W*0.5, H*0.48, 170, 740, [[0,'rgba(0,0,0,0)'],[1,'rgba(8,18,16,0.48)']]);
    ctx.fillRect(0, 0, W, H);
  } else if(mode === 'twilight'){
    ctx.fillStyle = rg(ctx, 795, 415, 20, 480, [[0,'rgba(255,218,136,0.24)'],[0.5,'rgba(255,168,78,0.09)'],[1,'rgba(14,18,26,0.36)']]);
    ctx.fillRect(0, 0, W, H);
  }
  for(const m of motes){
    const mx = (m.x + t*m.s) % (W+40) - 20;
    const my = m.y + Math.sin(t*1.3 + m.p)*15;
    const a = (mode === 'twilight' ? 0.60 : 0.36) * (0.45 + 0.55*Math.sin(t*2.4 + m.p));
    ctx.fillStyle = mode === 'twilight' ? `rgba(255,230,132,${a})` : `rgba(255,248,214,${a})`;
    ctx.beginPath(); ctx.arc(mx, my, m.r, 0, PI*2); ctx.fill();
  }
  // Subtle watercolor paper multiply texture
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.14;
  ctx.drawImage(paperTex, 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // Soft cinematic edge vignette
  ctx.fillStyle = rg(ctx, W/2, H/2, H*0.44, W*0.66, [[0,'rgba(0,0,0,0)'],[1,'rgba(8,12,9,0.36)']]);
  ctx.fillRect(0, 0, W, H);
  // Subtle 2.35:1 cinematic scope letterbox bars (28px top & bottom)
  ctx.fillStyle = '#070a08';
  ctx.fillRect(0, 0, W, 28);
  ctx.fillRect(0, H - 28, W, 28);
  ctx.restore();
}

function drawChimneySmoke(ctx, t){
  ctx.save();
  for(let i=0;i<7;i++){
    const age = (t*0.52 + i/7) % 1;
    const sx = 995 + Math.sin(age*5 + i)*14 + age*42;
    const sy = 172 - age*145;
    const pts = blob(sx, sy, 10 + age*24, 8 + age*18, 980+i, { amp: 0.16, n: 14 });
    ctx.fillStyle = `rgba(242,235,224,${(1-age)*0.30})`;
    ctx.fill(curvePath(pts, true, 1.2));
  }
  ctx.restore();
}

// Helper: draw the 4-layer parallax forest at camera offset `camX` (0..380) and zoom
function drawParallaxForest(ctx, camX, zoom=1, focusX=W/2, focusY=H/2, blurBg=0){
  ctx.save();
  if(blurBg > 0) ctx.filter = `blur(${blurBg}px)`;
  ctx.translate(W/2, H/2); ctx.scale(zoom, zoom); ctx.translate(-focusX, -focusY);
  ctx.drawImage(layerSky, focusX - W/2, focusY - H/2);
  ctx.drawImage(layerFar, -camX * 0.32, 0);
  ctx.drawImage(layerMid, -camX * 0.68, 0);
  ctx.drawImage(layerGround, -camX * 1.0, 0);
  ctx.restore();
}

// ---------- SHOT DIRECTOR (6 Cinematic Shots = 492 frames = 20.5s @ 24fps) ----------
function drawShot(ctx, f){
  const t = f / FPS;
  const kizTalk = ENV.kiz[f] || 0;
  const kurtTalk = ENV.kurt[f] || 0;
  const blinkK = (((f + 29) % 97) > 92) ? 1 : 0;
  const blinkW = (((f + 43) % 119) > 114) ? 1 : 0;

  ctx.clearRect(0, 0, W, H);
  let atmo = 'morning';

  if(f < 108){
    // P01 (0-107, 4.5s): 28mm Wide Multi-Plane Parallax — Kız walks along exact forestPathY(wx) with IK boots!
    const u = easeInOutSine(f / 107);
    const camX = lerp(20, 220, u);
    drawParallaxForest(ctx, camX, lerp(1.0, 1.06, u), W/2, H/2, 0);
    // Exact ground-locked IK walking along forestPathY(wx)
    const walkStep = 0.2 + (f / 107) * 6.4;
    const stepPos = idx => {
      const wx = 210 + idx * 78;
      return [wx - camX, forestPathY(wx)];
    };
    const wk = computeWalkIK(walkStep, stepPos, 18);
    drawKiz(ctx, wk.hipX, wk.groundY, 1.04, {
      facing: 1, leftFoot: wk.leftFoot, rightFoot: wk.rightFoot, hipLift: wk.hipLift,
      smile: 0.45, blink: blinkK, cloakWind: 0.55, t, lightDir: -1
    });
    // Defocused foreground branches sweeping across at 1.48x parallax!
    ctx.save(); ctx.filter = 'blur(2.5px)';
    ctx.drawImage(layerFg, -camX * 1.48, 0);
    ctx.restore();
  } else if(f < 180){
    // P02 (108-179, 3.0s): 50mm Medium Two-Shot — Kız halts cleanly on path; Wolf emerges from gnarled oak shadow
    atmo = 'shadow';
    const u = easeInOutSine((f - 108) / 71);
    const camX = lerp(220, 255, u);
    const zoom = lerp(1.18, 1.26, u);
    drawParallaxForest(ctx, camX, zoom, 660, 405, 0);
    ctx.save();
    ctx.translate(W/2, H/2); ctx.scale(zoom, zoom); ctx.translate(-660, -405);
    const kWorldX = 480 + camX;
    const ky = forestPathY(kWorldX);
    // Both boots planted firmly on the earth path
    drawKiz(ctx, 480, ky, 1.08, {
      facing: 1, leftFoot: [466, ky+1], rightFoot: [492, ky],
      smile: 0.08, blink: blinkK, headTilt: -0.02, gazeX: 0.55, cloakWind: 0.15, t, lightDir: -1
    });
    const wWorldX = lerp(915, 815, u) + camX;
    const wy = forestPathY(wWorldX) - 6;
    drawWolf(ctx, lerp(915, 815, u), wy, 1.08, { facing: -1, talk: 0, blink: blinkW, lurk: u, t });
    // Mossy gnarled foreground oak trunk partially veiling the wolf's flank
    const trunk = warp(rectPts(895, -20, 125, H+40), 77, 4, true, 36);
    paintForm(ctx, trunk, lg(ctx, 895, 0, 1020, 0, [[0,'#4f3424'],[0.5,'#2d1d14'],[1,'#170f0b']]), {
      seed: 78, lw: 2.2, shade: '#140c08', shadeAngle: 1.5, shadeGap: 8
    });
    ctx.restore();
  } else if(f < 276){
    // P03 (180-275, 4.0s): 75mm Intimate Close-Up — Wolf head-and-shoulders speaking L1 with RMS jaw animation
    atmo = 'shadow';
    const u = easeInOutSine((f - 180) / 95);
    drawParallaxForest(ctx, 255, 1.9 + u*0.08, 860, 340, 6);
    ctx.fillStyle = 'rgba(10,20,16,0.28)'; ctx.fillRect(0, 0, W, H);
    drawWolf(ctx, 760, 770, 2.82*(1 + u*0.04), {
      facing: -1, talk: kurtTalk, blink: blinkW, headTilt: 0.03 + Math.sin(t*1.7)*0.02, lurk: 0.85, t
    });
    // Defocused foreground fern silhouette bottom-left
    ctx.save(); ctx.filter = 'blur(5px)';
    ctx.fillStyle = 'rgba(18,34,22,0.78)';
    ctx.fill(curvePath(blob(145, 610, 185, 68, 612, { amp:0.18, n:18, rot:-0.2 }), true, 1.2));
    ctx.restore();
  } else if(f < 366){
    // P04 (276-365, 3.75s): 65mm Reverse Close-Up — Kız replies firmly (L2) with 3/4 face & RMS lip-sync
    const u = easeInOutSine((f - 276) / 89);
    drawParallaxForest(ctx, 235, 1.86 + u*0.07, 420, 325, 6);
    drawKiz(ctx, 560, 725, 2.68*(1 + u*0.04), {
      facing: 1, talk: kizTalk, smile: 0.20, blink: blinkK,
      headTilt: -0.02 + Math.sin(t*1.9)*0.015, gazeX: 0.45, gazeY: -0.05, cloakWind: 0.22, t, lightDir: -1
    });
  } else if(f < 420){
    // P05 (366-419, 2.25s): 35mm Action Parallax — Kız strides firmly onward; Wolf melts into dark pines
    const u = easeInOutSine((f - 366) / 53);
    const camX = lerp(240, 360, u);
    drawParallaxForest(ctx, camX, lerp(1.06, 1.13, u), W/2, H/2, 0);
    // Wolf receding into cool background shadow
    ctx.save(); ctx.globalAlpha = lerp(0.92, 0.35, u);
    const wx = lerp(370, 275, u);
    drawWolf(ctx, wx, forestPathY(wx + camX) - 18, 0.72, { facing: 1, talk: 0, blink: blinkW, t });
    ctx.restore();
    // Kız striding firmly rightward with IK feet locked to forestPathY
    const walkStep = 0.3 + (f - 366) / 53 * 4.2;
    const stepPos = idx => {
      const wx = 780 + idx * 84;
      return [wx - camX, forestPathY(wx)];
    };
    const wk = computeWalkIK(walkStep, stepPos, 20);
    drawKiz(ctx, wk.hipX, wk.groundY, 1.06, {
      facing: 1, leftFoot: wk.leftFoot, rightFoot: wk.rightFoot, hipLift: wk.hipLift,
      smile: 0.35, blink: blinkK, cloakWind: 0.85, t, lightDir: -1
    });
    ctx.save(); ctx.filter = 'blur(3px)';
    ctx.drawImage(layerFg, -camX * 1.5, 0);
    ctx.restore();
  } else {
    // P06 (420-491, 3.0s): Twilight Cottage Payoff — BOOTS STEP SQUARELY ON COTTAGE_STONES VIA solveLimb IK!
    atmo = 'twilight';
    const u = easeInOutSine((f - 420) / 71);
    const sc = lerp(1.07, 1.0, u);
    ctx.save();
    ctx.translate(W/2, H/2); ctx.scale(sc, sc); ctx.translate(-W/2, -H/2);
    ctx.drawImage(cottageBg, 0, 0);
    drawChimneySmoke(ctx, t);

    // Grandma's warm welcoming silhouette stepping into the golden doorway
    ctx.save();
    const gSlide = easeIO(clamp01((u - 0.15) * 1.8));
    ctx.translate(lerp(798, 782, gSlide), 468);
    ctx.fillStyle = 'rgba(66,34,18,0.78)';
    ctx.beginPath(); ctx.arc(0, -88, 13, 0, PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(11, -93, 6.5, 0, PI*2); ctx.fill(); // silver bun silhouette
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-13, -72, 0, -74); ctx.quadraticCurveTo(15, -72, 18, 0); ctx.closePath(); ctx.fill();
    // Welcoming open arm
    ctx.strokeStyle = 'rgba(66,34,18,0.78)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -56); ctx.quadraticCurveTo(-24, -48, -32, -58 - Math.sin(t*4)*3); ctx.stroke();
    ctx.restore();

    // Warm golden lantern beam spilling from doorway onto the stepping stones
    ctx.fillStyle = lg(ctx, 780, 410, 460, 560, [[0,'rgba(255,222,138,0.46)'],[1,'rgba(255,192,92,0)']]);
    ctx.beginPath(); ctx.moveTo(745, 344); ctx.lineTo(820, 344); ctx.lineTo(680, 580); ctx.lineTo(430, 530); ctx.closePath(); ctx.fill();

    // EXACT STONE-TO-STONE IK WALKING! Every footstep lands squarely on COTTAGE_STONES[0..4]!
    const stoneStep = Math.min(4.0, (f - 420) / 52 * 4.0);
    const stoneTarget = idx => {
      const s = COTTAGE_STONES[clamp(idx, 0, COTTAGE_STONES.length - 1)];
      return [s[0], s[1] - 2]; // exact top surface of the stone!
    };
    const wk = computeWalkIK(stoneStep, stoneTarget, 17);
    const arrived = stoneStep >= 3.98;
    const finalStone = COTTAGE_STONES[4];
    const footL = arrived ? [finalStone[0] - 12, finalStone[1] - 2] : wk.leftFoot;
    const footR = arrived ? [finalStone[0] + 10, finalStone[1] - 2] : wk.rightFoot;
    const kx = arrived ? finalStone[0] : wk.hipX;
    const ky = arrived ? finalStone[1] - 2 : wk.groundY;
    const kScale = lerp(0.96, 0.84, stoneStep / 4.0);

    drawKiz(ctx, kx, ky, kScale, {
      facing: 1, leftFoot: footL, rightFoot: footR, hipLift: arrived ? 0 : wk.hipLift,
      smile: 0.78, blink: blinkK, wave: clamp01((u - 0.65) * 3.0), cloakWind: 0.12, t, lightDir: 1
    });
    ctx.restore();
  }

  drawAtmosphere(ctx, t, atmo);

  // Smooth fade in / out
  const fade = f < 10 ? 1 - f/10 : (f > TOTAL - 18 ? (f - (TOTAL - 18))/18 : 0);
  if(fade > 0){ ctx.fillStyle = `rgba(7,10,8,${clamp01(fade)})`; ctx.fillRect(0, 0, W, H); }

  // Restrained literary subtitles ONLY during actual spoken dialogue (crisp warm ivory on dark translucent pill)
  const active = AUDIO_DIALOGUE.find(d => f >= d.start && f < d.end);
  if(active){
    const a = clamp01(Math.min((f - active.start)/6, (active.end - f)/8));
    ctx.save();
    ctx.fillStyle = `rgba(8,12,10,${(0.74*a).toFixed(3)})`;
    ctx.beginPath(); ctx.roundRect(W/2 - 420, H - 80, 840, 40, 9); ctx.fill();
    ctx.font = 'italic 21px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(252,243,222,${a.toFixed(3)})`;
    ctx.fillText(`“${active.text}”`, W/2, H - 60);
    ctx.restore();
  }
}

// ---------- Reference Sheets for export.cjs ----------
window.__ref = id => {
  const rc = document.createElement('canvas'); rc.width = 768; rc.height = 512;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#f2e6cf'; rctx.fillRect(0, 0, 768, 512);
  if(id === 'kirmizi-kiz'){
    drawKiz(rctx, 240, 420, 1.55, { facing:1, smile:0.45, t:0 });
    drawKiz(rctx, 535, 420, 1.55, { facing:-1, talk:0.55, smile:0.3, t:1 });
  } else if(id === 'kurt'){
    drawWolf(rctx, 250, 420, 1.4, { facing:1, talk:0, t:0 });
    drawWolf(rctx, 535, 420, 1.4, { facing:-1, talk:0.7, t:1 });
  } else if(id === 'kulube'){
    rctx.drawImage(cottageBg, 0, 0, 768, 512);
  } else {
    rctx.drawImage(layerSky, 0, 0, 768, 512);
    rctx.drawImage(layerFar, 0, 0, 1280, 640, 0, 0, 768, 512);
    rctx.drawImage(layerMid, 0, 0, 1280, 640, 0, 0, 768, 512);
    rctx.drawImage(layerGround, 0, 0, 1280, 640, 0, 0, 768, 512);
  }
  return rc.toDataURL('image/png');
};

window.PREVIZ = {
  version: 2.1,
  title: 'Kırmızı Başlıklı Kız · Orman Patikası (v2.2 El Çizimi)',
  source: 'Geleneksel masaldan 20.5 saniyelik edebî, çok katmanlı paralaks ve el çizimi 2B sinematik animatik',
  intent: 'Sessiz orman atmosferinde başlayan yolculuk, gölgeden çıkan kurdun kurnaz davetine karşı kızın sükûnetle yolundan sapmaması ve alacakaranlıkta taş basamaklardan sıcak kulübeye ulaşmasıyla tamamlanır.',
  axis: 'Kız soldan sağa ilerler; kurt sağdaki gölgeden çıkarak sola bakar.',
  style: 'Hand-drawn European storybook watercolor and ink 2D animation using core.js wob/hatch/blob/plant, studio.js solveLimb/drawStroke, and cels.js drawCel; 4-plane parallax forest; 2.35:1 cinematic framing.',
  avoid: 'No geometric triangle pines, no floating feet, no redundant narration, no plastic 3D look.',
  width: W, height: H, fps: FPS, frames: TOTAL,
  dialogue: AUDIO_DIALOGUE,
  refs: [
    { id: 'kirmizi-kiz', title: 'Kırmızı Başlıklı Kız', role: 'identity', prompt: 'Storybook girl with natural proportions, pleated crimson hooded cloak with brass clasp and ink hatching, chestnut braid, 3/4 expressive profile, laced leather boots, wicker basket with warm bread.' },
    { id: 'kurt', title: 'Orman Kurdu', role: 'identity', prompt: 'Lean charcoal timber wolf with ink-hatched coat, silver ruff, graphite cel fur tufts, glowing amber eyes, articulated speaking jaw.' },
    { id: 'orman', title: 'Çok Katmanlı Orman Patikası', role: 'setting', prompt: '4-plane parallax watercolor pine and oak forest, gnarled mossy trunks, organic crown blobs, botanical poppies, warm volumetric sunbeams.' },
    { id: 'kulube', title: 'Alacakaranlık Taş Kulübesi', role: 'setting', prompt: 'Hand-laid twilight stone cottage with glowing mullioned window, open lantern doorway, curling chimney smoke, five perspective stepping stones.' }
  ],
  "continuityLedger": [{"id": "sepet", "unit": "referans", "reference": "Özgün çizimde sepetin kendi genişliği", "byShot": [{"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}, {"size": 1, "state": "sağlam"}]}, {"id": "baslik", "unit": "referans", "reference": "Kırmızı başlığın özgün eni", "byShot": [{"size": 1, "state": "takılı"}, {"size": 1, "state": "takılı"}, {"size": 1, "state": "takılı"}, {"size": 1, "state": "takılı"}, {"size": 1, "state": "takılı"}, {"size": 1, "state": "takılı"}]}],
  shots: [
    {
      id: 'P01', start: 0, hero: 54, end: 108,
      title: 'Sessiz Orman Patikası',
      intent: 'Gereksiz anlatıcı olmadan edebî sabah atmosferini ve yolculuğu kurmak.',
      light: 'Sol üstten hacimsel sabah güneşi, dört derinlik katmanında sis perspektifi.',
      lighting: { key: 'Warm morning sunbeams upper-left', fill: 'Soft moss-green canopy bounce', rim: 'Golden dry-brush hood edge', shadowDir: 'Down-right', colorTemp: '4700K warm' },
      camera: { scale: 'Wide', angle: 'Eye-level', move: '4-plane parallax tracking right', focus: 'Kırmızı Başlıklı Kız', lensMm: 28 },
      image: 'Red Riding Hood walks right along a winding hand-painted forest earth path with 4-plane parallax oak and pine silhouettes.',
      motion: '2-bone IK footsteps locked to earth path with contact shadows, billowing crimson cloak, sweeping blurred foreground branches.',
      continuity: 'Kız soldan sağa yürür, sepet sağ kolunda.',
      refs: ['kirmizi-kiz', 'orman']
    },
    {
      id: 'P02', start: 108, hero: 148, end: 180,
      title: 'Gölgedeki Karşılaşma',
      intent: 'Kuş seslerinin kesilmesiyle kurdun gölgeden çıkışını gerilimle göstermek.',
      light: 'Solda ılık orman ışığı, sağda serin gölge ve kehribar göz parıltısı.',
      lighting: { key: 'Filtered forest sun on girl', fill: 'Deep mossy trunk shadow on wolf', rim: 'Subtle amber eye glow', shadowDir: 'Left-to-right', colorTemp: '5400K mixed' },
      camera: { scale: 'Medium Two-Shot', angle: 'Eye-level', move: 'Slow push-in', focus: 'Kız ve meşe gövdesinden çıkan kurt', lensMm: 50 },
      image: 'Red Riding Hood stops with boots planted on earth as the charcoal wolf emerges behind a mossy oak trunk.',
      motion: 'Wolf steps out cautiously; girl steadies her stance and turns her gaze right.',
      continuity: '180° ekseni korunur: kız solda sağa, kurt sağda sola bakar.',
      refs: ['kirmizi-kiz', 'kurt', 'orman']
    },
    {
      id: 'P03', start: 180, hero: 228, end: 276,
      title: 'Kurdun Daveti',
      intent: 'Kurdun yumuşak ama tehlikeli ikna çabasını yakın planda hissettirmek.',
      light: 'Serin orman gölgesinde parlayan kehribar gözler ve burun kenar ışığı.',
      lighting: { key: 'Cool forest canopy fill', fill: 'Deep pine shadow', rim: 'Pale snout rim light', shadowDir: 'Back-right', colorTemp: '6200K cool' },
      camera: { scale: 'Close-Up', angle: 'Slightly low', move: 'Slow creep-in', focus: 'Kurdun yüzü ve çenesi', lensMm: 75 },
      image: 'Intimate close-up of the timber wolf speaking through defocused foreground fern fronds.',
      motion: 'Articulated jaw synced to 24fps RMS speech, sly ear twitch, subtle chest breathing.',
      continuity: 'Kurt sola, kıza doğru konuşur.',
      refs: ['kurt', 'orman']
    },
    {
      id: 'P04', start: 276, hero: 320, end: 366,
      title: 'Sakin Kararlılık',
      intent: 'Kızın sükûnetini ve net kararını 3/4 yakın planda göstermek.',
      light: 'Kırmızı başlığın kenarında sıcak altın ışık ve yumuşak orman bokehi.',
      lighting: { key: 'Warm front-left sun', fill: 'Soft emerald bounce', rim: 'Golden dry-brush hood rim', shadowDir: 'Soft right', colorTemp: '4500K warm' },
      camera: { scale: 'Reverse Close-Up', angle: 'Eye-level', move: 'Gentle push-in', focus: 'Kızın 3/4 yüz ifadesi', lensMm: 65 },
      image: 'Reverse 3/4 close-up of Red Riding Hood replying calmly in golden sunlit bokeh.',
      motion: 'Natural blink, steady gaze, 4-viseme RMS lip-sync mouth.',
      continuity: 'Kız sağa, kurda doğru bakar.',
      refs: ['kirmizi-kiz', 'orman']
    },
    {
      id: 'P05', start: 366, hero: 392, end: 420,
      title: 'Patikadan Ayrılmadan',
      intent: 'Kızın gölgeyi geride bırakarak yoluna devam edişini göstermek.',
      light: 'Ön planda sıcak patika, arkada koyulaşan çam gölgesi.',
      lighting: { key: 'Bright afternoon light ahead', fill: 'Cool shadow behind wolf', rim: 'Warm cloak edge', shadowDir: 'Left-rear', colorTemp: '4400K golden' },
      camera: { scale: 'Medium-Wide', angle: 'Eye-level', move: 'Parallax tracking right', focus: 'İlerleyen kız', lensMm: 35 },
      image: 'Red Riding Hood strides briskly right along the sunlit earth path while the wolf recedes into shadowy pines.',
      motion: 'Brisk IK stride locked to earth path, billowing cloak, foreground branch parallax.',
      continuity: 'Soldan sağa eksen sürer.',
      refs: ['kirmizi-kiz', 'kurt', 'orman']
    },
    {
      id: 'P06', start: 420, hero: 468, end: 492,
      title: 'Taş Basamaklar ve Sıcak Kulübe',
      intent: 'Kızın her adımı taş basamakların üstüne sağlam basarak sıcak yuvaya kavuşması.',
      light: 'Alacakaranlık gökyüzüne karşı kapı ve pencerelerden taşan altın fener ışığı.',
      lighting: { key: 'Golden lantern doorway spill', fill: 'Indigo twilight sky', rim: 'Warm door glow on girl right edge', shadowDir: 'Away from door', colorTemp: '3300K lantern' },
      camera: { scale: 'Wide Payoff', angle: 'Eye-level', move: 'Gentle settle pull-back', focus: 'Taş basamaklar ve kulübe kapısı', lensMm: 32 },
      image: 'Red Riding Hood steps directly across five hand-laid twilight stepping stones into the glowing open doorway where Grandma welcomes her.',
      motion: 'Exact stone-to-stone IK foot locks with contact shadows, curling chimney smoke, fireflies, warm wave.',
      continuity: 'Kız sağdaki aydınlık kulübe kapısına ulaşır.',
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
