// Sinema Hattı — Tek komutlu çift motorlu (Three.js hızlı + Blender 5.3 EEVEE final) üretim hattı
// Kullanım:
//   node pipeline.mjs stills   → 5 test karesi (gözle QA kontrolü)
//   node pipeline.mjs fast     → Three.js + CharPainted MP4 (~15-30 sn, sıfır ara dosya!)
//   node pipeline.mjs final    → Şeffaf PNG ihracı + Blender 5.3.1 EEVEE MP4 + sinema bant/altyazı
//   node pipeline.mjs both     → Hem fast hem final
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('C:/Users/rubicon/.gemini/antigravity/scratch/sinematik-motor/node_modules/puppeteer-core');

const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'scene.json'), 'utf8'));
const outDir = path.join(here, 'out');
const stillsDir = path.join(here, 'stills');
const charDir = path.join(here, 'frames_char');
const blFramesDir = path.join(here, 'blender_frames');
[outDir, stillsDir, charDir, blFramesDir].forEach(d => fs.mkdirSync(d, { recursive: true }));

const cmd = process.argv[2] || 'fast';
const playerDir = 'C:/Users/rubicon/.gemini/antigravity/brain/4a33f036-ab1e-433f-ab53-4822aef137a5/scratch/player';
const blenderExe = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';

const mime = { '.html': 'text/html;charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const up = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
  const fp = path.resolve(here, up || 'three_stage.html');
  if (!fp.startsWith(here) || !fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(4181, '127.0.0.1', r));

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'] });

async function openStage(mode) {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error(`[${mode}] ERR:`, e.message));
  await page.setViewport({ width: cfg.width, height: cfg.height, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:4181/three_stage.html?mode=${mode}`);
  await page.waitForFunction('window.PIPELINE_READY === true', { timeout: 30000 });
  const probs = await page.evaluate(() => window.CHAR_PROBLEMS || []);
  if (probs.length) console.log(`[CharPainted diagnostics]:`, JSON.stringify(probs));
  return page;
}

if (cmd === 'stills' || cmd === 'both') {
  const page = await openStage('three');
  for (const s of [1.6, 3.6, 5.6, 7.6, 10.2]) {
    await page.evaluate(t => window.PIPELINE.renderAt(t), s);
    await page.screenshot({ path: path.join(stillsDir, `kare_${String(s).replace('.', '_')}s.jpg`), type: 'jpeg', quality: 92 });
  }
  await page.close();
  console.log('Test kareleri hazır:', stillsDir);
}

const metrics = {};

if (cmd === 'fast' || cmd === 'both') {
  const t0 = Date.now();
  const page = await openStage('three');
  const frames = Math.round(cfg.duration * cfg.fps);
  const outMp4 = path.join(outDir, 'fast_threejs.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(cfg.fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', outMp4], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.PIPELINE.renderAt(t), i / cfg.fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 48 === 0) process.stdout.write(`\r[FAST Three.js] ${i}/${frames}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await page.close();
  const sec = +((Date.now() - t0) / 1000).toFixed(1);
  const mb = +(fs.statSync(outMp4).size / 1048576).toFixed(2);
  metrics.fast = { sec, mb, fps: +(frames / sec).toFixed(1) };
  if (fs.existsSync(playerDir)) fs.copyFileSync(outMp4, path.join(playerDir, 'hat_fast_threejs.mp4'));
  console.log(`\r[FAST Three.js] DONE in ${sec}s | ${mb} MB | ${metrics.fast.fps} fps → ${outMp4}`);
}

if (cmd === 'final' || cmd === 'both') {
  // Step 1: export transparent CharPainted PNGs directly from canvas (FAST — no DOM screenshot overhead!)
  const t0 = Date.now();
  const page = await openStage('export_char');
  const frames = Math.round(cfg.duration * cfg.fps);
  for (let i = 0; i < frames; i++) {
    const b64 = await page.evaluate(t => { window.PIPELINE.renderAt(t); return window.PIPELINE.framePNG(); }, i / cfg.fps);
    fs.writeFileSync(path.join(charDir, `f_${String(i).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
    if (i % 48 === 0) process.stdout.write(`\r[CharPainted PNG] ${i}/${frames}`);
  }
  await page.close();
  const exportSec = +((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\r[CharPainted PNG] ${frames} PNGs exported in ${exportSec}s`);

  // Step 2: Run Blender 5.3.1 EEVEE using exact same scene.json!
  const b0 = Date.now();
  const bl = spawnSync(blenderExe, ['--background', '--python', path.join(here, 'blender_render.py'), '--', path.join(here, 'scene.json'), charDir, blFramesDir], { encoding: 'utf8' });
  if (bl.status !== 0) { console.error('Blender error:', bl.stderr); }
  const outMp4 = path.join(outDir, 'final_blender_eevee.mp4');

  // Step 3: Encode + add matching cinema letterbox bars & subtle vignette via FFmpeg
  const bar = cfg.mood.letterbox ? Math.round((cfg.height - cfg.width / cfg.mood.letterbox) / 2) : 0;
  const vf = bar > 0 ? `drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill,drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill,fade=t=in:st=0:d=0.7,fade=t=out:st=${cfg.duration - 0.9}:d=0.9` : `fade=t=in:st=0:d=0.7,fade=t=out:st=${cfg.duration - 0.9}:d=0.9`;
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(cfg.fps), '-i', path.join(blFramesDir, 'b_%04d.jpg'), '-vf', vf, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', outMp4], { stdio: 'inherit' });
  const blSec = +((Date.now() - b0) / 1000).toFixed(1);
  const mb = +(fs.statSync(outMp4).size / 1048576).toFixed(2);
  metrics.final = { exportSec, blSec, totalSec: +(exportSec + blSec).toFixed(1), mb, fps: +(frames / blSec).toFixed(1) };
  if (fs.existsSync(playerDir)) fs.copyFileSync(outMp4, path.join(playerDir, 'hat_final_blender.mp4'));
  console.log(`[FINAL Blender EEVEE] PNG=${exportSec}s + Blender/FFmpeg=${blSec}s (total ${metrics.final.totalSec}s) | ${mb} MB → ${outMp4}`);
}

await browser.close();
server.close();
fs.writeFileSync(path.join(here, 'metrics.json'), JSON.stringify(metrics, null, 2));
