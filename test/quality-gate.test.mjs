import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const gate = path.join(root, 'scripts', 'quality-gate.mjs')
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'quality-gate-'))

function runGate(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [gate, ...args], { cwd: root, windowsHide: true })
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => resolve({ code, out, err }))
  })
}

function encodeMp4(file, width, height, fps, raw) {
  return new Promise((resolve, reject) => {
    const p = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        '-s',
        width + 'x' + height,
        '-r',
        String(fps),
        '-i',
        '-',
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        file,
      ],
      { windowsHide: true },
    )
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg: ' + err))))
    p.stdin.end(raw)
  })
}

// deterministic value noise so the fixture is reproducible
function noise(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0
  h = (h ^ (h >>> 13)) >>> 0
  h = Math.imul(h, 1274126177) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const GOOD_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>good fixture</title></head>
<body><canvas id="c" width="640" height="360"></canvas>
<script>
const groundAt = (wx) => 300 + Math.sin(wx * 0.01) * 6;
function drawFrame(f) {
  const ctx = document.getElementById('c').getContext('2d');
  const worldX = 40 + f * 4;
  const gait = Cinema.gaitBiped({
    worldX: worldX,
    originX: 40,
    groundY: (wx) => groundAt(wx),
    facing: 1,
    scale: 1,
    legLen: 60,
    moving: 1,
  });
  Cinema.paint.mass(ctx, [[0, 0], [120, 0], [120, 30], [0, 30]], '#6b4a2f', { seed: 11 });
  Cinema.drawHuman(ctx, gait, { t: f, smile: 0.2 });
  const viseme = Cinema.visemeAt([{ t: 0, v: 'mbp' }], f);
  Cinema.paint.grade(ctx, 640, 360, { paperAlpha: 0.12, vignette: 0.3 });
  return viseme;
}
window.PREVIZ = {
  version: 2.1,
  title: 'Good fixture',
  source: 'test',
  intent: 'ground locked painterly walk',
  axis: 'left to right',
  style: 'hand painted brush and ink',
  avoid: 'sliding feet',
  fps: 12,
  frames: 18,
  width: 64,
  height: 36,
  refs: [],
  shots: [
    { id: 'P01', start: 0, hero: 3, end: 6, title: 'a', intent: 'i', light: 'l', image: 'im', motion: 'm', continuity: 'c', camera: { scale: 'Wide', angle: 'Eye level', move: 'Track right', focus: 'Girl', lensMm: 35 }, refs: [] },
    { id: 'P02', start: 6, hero: 9, end: 12, title: 'b', intent: 'i', light: 'l', image: 'im', motion: 'm', continuity: 'c', camera: { scale: 'Medium', angle: 'Eye level', move: 'Push-in', focus: 'Wolf', lensMm: 40 }, refs: [] },
    { id: 'P03', start: 12, hero: 15, end: 18, title: 'c', intent: 'i', light: 'l', image: 'im', motion: 'm', continuity: 'c', camera: { scale: 'Wide', angle: 'Low', move: 'Crane up', focus: 'Cottage', lensMm: 50 }, refs: [] },
  ],
  dialogue: [{ speaker: 'Girl', text: 'hello', start: 0, end: 12 }],
};
</script></body></html>
`

const BAD_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>bad fixture</title></head>
<body><canvas id="c" width="640" height="360"></canvas>
<script>
function drawFrame(f) {
  const ctx = document.getElementById('c').getContext('2d');
  ctx.fillStyle = '#4a90d9';
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = '#d94a4a';
  ctx.fillRect(300, 250, 40, 60);
  const gait = Cinema.gaitBiped({
    worldX: 120 + f,
    originX: 120,
    groundY: 610,
    facing: 1,
    scale: 1,
    legLen: 60,
    moving: 1,
  });
  ctx.beginPath();
  ctx.moveTo(300, 250);
  ctx.lineTo(340, 250);
  ctx.lineTo(320, 310);
  ctx.fill();
  return gait;
}
</script></body></html>
`

const BAD_PLAN = {
  version: 2.1,
  title: 'Bad fixture',
  source: 'test',
  intent: 'flat clipart',
  axis: 'none',
  style: 'flat vector',
  avoid: '',
  fps: 12,
  frames: 12,
  width: 64,
  height: 36,
  refs: [],
  shots: [
    {
      id: 'B01',
      start: 0,
      hero: 3,
      end: 6,
      title: 'a',
      intent: 'i',
      light: 'l',
      image: 'im',
      motion: 'm',
      continuity: 'c',
      camera: { scale: 'Wide', angle: 'Eye level', move: 'sabit', focus: 'girl', lensMm: 35 },
      refs: [],
    },
    {
      id: 'B02',
      start: 6,
      hero: 9,
      end: 12,
      title: 'b',
      intent: 'i',
      light: 'l',
      image: 'im',
      motion: 'm',
      continuity: 'c',
      camera: { scale: 'Wide', angle: 'Eye level', move: 'sabit', focus: 'girl', lensMm: 35 },
      refs: [],
    },
  ],
  dialogue: [{ speaker: 'Girl', text: 'hello', start: 0, end: 12 }],
}

async function makeGoodFixture() {
  const dir = path.join(work, 'good')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'film.html'), GOOD_HTML)
  const w = 64
  const h = 36
  const fps = 12
  const frames = 18
  const raw = Buffer.alloc(w * h * 3 * frames)
  for (let f = 0; f < frames; f++) {
    const bandX = ((f * 7) % w) - 4
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const base = 40 + noise(x, y, 7) * 120
        const band = Math.abs(x - bandX) < 4 ? 90 : 0
        const v = Math.max(0, Math.min(255, base + band))
        const p = (f * w * h + y * w + x) * 3
        raw[p] = v
        raw[p + 1] = Math.max(0, Math.min(255, v * 0.92))
        raw[p + 2] = Math.max(0, Math.min(255, v * 0.85))
      }
    }
  }
  await encodeMp4(path.join(dir, 'film.mp4'), w, h, fps, raw)
  return dir
}

async function makeBadFixture() {
  const dir = path.join(work, 'bad')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'film.html'), BAD_HTML)
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(BAD_PLAN, null, 2))
  const w = 64
  const h = 36
  const fps = 12
  const frames = 12
  const raw = Buffer.alloc(w * h * 3 * frames)
  for (let f = 0; f < frames; f++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (f * w * h + y * w + x) * 3
        raw[p] = 74
        raw[p + 1] = 144
        raw[p + 2] = 217
      }
    }
  }
  await encodeMp4(path.join(dir, 'film.mp4'), w, h, fps, raw)
  return dir
}

async function makeClipartFixture() {
  // Outlined flat fills: brush_texture can be fooled by the black contours,
  // but interiors have no tonal form. The raised gate must reject this.
  const dir = path.join(work, 'clipart')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'film.html'), GOOD_HTML)
  const w = 64
  const h = 36
  const fps = 12
  const frames = 18
  const raw = Buffer.alloc(w * h * 3 * frames)
  for (let f = 0; f < frames; f++) {
    const shift = (f * 2) % 8
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (f * w * h + y * w + x) * 3
        const band = y < 12 ? [168, 196, 142] : y < 24 ? [62, 110, 58] : [186, 154, 104]
        const outline =
          y === 12 || y === 24 || x === 18 + shift || x === 42 + shift ||
          (x > 22 + shift && x < 30 + shift && y > 14 && y < 28 && (x === 22 + shift || x === 29 + shift || y === 15 || y === 27))
        raw[p] = outline ? 18 : band[0]
        raw[p + 1] = outline ? 16 : band[1]
        raw[p + 2] = outline ? 14 : band[2]
      }
    }
  }
  await encodeMp4(path.join(dir, 'film.mp4'), w, h, fps, raw)
  return dir
}

const goodDir = await makeGoodFixture()
const badDir = await makeBadFixture()
const clipartDir = await makeClipartFixture()

function byId(report) {
  return Object.fromEntries(report.dimensions.map((d) => [d.id, d]))
}

test('quality gate passes a ground-locked, painterly, moving-camera film', async () => {
  const res = await runGate([goodDir, '--json'])
  assert.equal(res.code, 0, res.out + res.err)
  const report = JSON.parse(res.out)
  assert.equal(report.verdict, 'PASS')
  assert.equal(report.score, 10)
  assert.equal(report.dimensions.length, 8)
  for (const d of report.dimensions) {
    assert.equal(d.status, 'PASS', d.id + ': ' + d.reason)
    assert.equal(typeof d.reason, 'string')
    assert.ok(d.reason.length > 0)
  }
  const dims = byId(report)
  assert.equal(dims.ground_contact.status, 'PASS')
  assert.equal(dims.rig_usage.value > 0, true)
  assert.equal(dims.brush_texture.value > 0, true)
  assert.equal(dims.camera_motion.value > 0, true)
  assert.equal(dims.subject_presence.value >= 0.76, true)
  assert.equal(dims.tonal_form.status, 'PASS')
  assert.equal(dims.lip_sync.status, 'PASS')
})

test('quality gate rejects outlined clipart with uniform fills', async () => {
  const res = await runGate([clipartDir, '--json'])
  assert.equal(res.code, 1, res.out + res.err)
  const report = JSON.parse(res.out)
  assert.equal(report.verdict, 'FAIL')
  const dims = byId(report)
  assert.equal(dims.tonal_form.status, 'FAIL', dims.tonal_form.reason)
  assert.match(dims.tonal_form.reason, /clipart|flat-fill|internal shading/i)
})

test('quality gate rejects a flat, sliding, static-camera film', async () => {
  const res = await runGate([badDir, '--json'])
  assert.equal(res.code, 1)
  const report = JSON.parse(res.out)
  assert.equal(report.verdict, 'FAIL')
  const failed = report.dimensions.filter((d) => d.status === 'FAIL').map((d) => d.id)
  for (const id of [
    'ground_contact',
    'rig_usage',
    'brush_texture',
    'camera_motion',
    'subject_presence',
    'lip_sync',
  ]) {
    assert.ok(failed.includes(id), id + ' should fail, got ' + JSON.stringify(failed))
  }
  const dims = byId(report)
  assert.match(dims.ground_contact.reason, /slide|ground/i)
  assert.match(dims.camera_motion.reason, /static/i)
  assert.match(dims.subject_presence.reason, /blank|small|missing/i)
})

test('human report prints one line per dimension and a verdict', async () => {
  const res = await runGate([goodDir])
  assert.equal(res.code, 0, res.out + res.err)
  for (const id of [
    'ground_contact',
    'rig_usage',
    'brush_texture',
    'tonal_form',
    'camera_motion',
    'subject_presence',
    'light_continuity',
    'lip_sync',
  ]) {
    assert.ok(res.out.includes(id), 'missing dimension line for ' + id)
  }
  assert.match(res.out, /VERDICT: PASS/)
  assert.match(res.out, /SCORE: 10\/10/)
})

test('--min-score relaxes the pass threshold', async () => {
  const res = await runGate([badDir, '--json', '--min-score', '2'])
  const report = JSON.parse(res.out)
  assert.equal(report.verdict, 'PASS')
  assert.equal(res.code, 0)
})
