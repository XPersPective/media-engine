#!/usr/bin/env node
// Quality gate for rendered story animatics.
// Usage: node scripts/quality-gate.mjs <filmDirOrFilmHtml> [--json] [--frames N] [--min-score N]
// Node stdlib + ffmpeg/ffprobe only. No network, no new dependencies.
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// --- thresholds (calibrated against outputs/exp/** known-bad films) ---------
export const THRESHOLDS = {
  // calibrated at the default analysis size (320px long edge):
  // flat clipart / blank = 0, painterly v1 canvas2d = 35.7, 3d films = 38..50
  textureScore: 46, // edge energy + 100*(ink density + stroke ridge density)
  cameraMotion: 2.0, // mean abs blurred-luma delta between samples inside a shot
  subjectShare: 0.76, // share of frames holding a large connected region
  subjectHeight: 0.14, // region height as a share of frame height
  blankStd: 6.0, // luma stddev under this = blank / near-uniform frame
  paletteDistance: 50, // max adjacent hero-frame RGB distance (0..441)
  // Clipart detector: outlines inflate brush_texture, but interiors stay flat.
  // v10 cartoon fills sit well above these floors; painterly form must clear them.
  flatFillShare: 0.32, // max share of interior pixels with near-zero local luma std
  interiorVariation: 5.8, // min mean local luma std of non-edge interior pixels
}

// static dimensions weigh 1, pixel dimensions weigh 2
const WEIGHTS = {
  ground_contact: 1,
  rig_usage: 1,
  lip_sync: 1,
  brush_texture: 2,
  tonal_form: 2,
  camera_motion: 2,
  subject_presence: 2,
  light_continuity: 2,
}
const ORDER = [
  'ground_contact',
  'rig_usage',
  'brush_texture',
  'tonal_form',
  'camera_motion',
  'subject_presence',
  'light_continuity',
  'lip_sync',
]

// --- small process helpers --------------------------------------------------
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true })
    const out = []
    const err = []
    p.stdout.on('data', (d) => out.push(d))
    p.stderr.on('data', (d) => err.push(d))
    p.on('error', reject)
    p.on('close', (code) => {
      const stdout = Buffer.concat(out)
      const stderr = Buffer.concat(err).toString('utf8')
      if (code !== 0) reject(new Error(cmd + ' exit ' + code + ': ' + stderr.slice(0, 300)))
      else resolve({ stdout, stderr })
    })
    p.stdin.end()
  })
}

// --- tolerant JS literal parser (for window.PREVIZ plans) -------------------
function createLiteralParser(text) {
  let i = 0
  const scope = new Map()
  const cache = new Map()

  function skipWs() {
    while (i < text.length) {
      const c = text[i]
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++
      else if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i++
      } else if (c === '/' && text[i + 1] === '*') {
        const e = text.indexOf('*/', i + 2)
        i = e < 0 ? text.length : e + 2
      } else break
    }
  }

  function skipString(pos) {
    const q = text[pos]
    let j = pos + 1
    while (j < text.length) {
      if (text[j] === '\\') j += 2
      else if (text[j] === q) return j + 1
      else if (q === '`' && text[j] === '$' && text[j + 1] === '{') {
        let depth = 1
        j += 2
        while (j < text.length && depth > 0) {
          if (text[j] === '{') depth++
          else if (text[j] === '}') depth--
          j++
        }
      } else j++
    }
    return j
  }

  function parseString() {
    const q = text[i]
    let j = i + 1
    let out = ''
    while (j < text.length) {
      const c = text[j]
      if (c === '\\') {
        const n = text[j + 1]
        out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n
        j += 2
        continue
      }
      if (c === q) {
        i = j + 1
        return out
      }
      out += c
      j++
    }
    i = j
    return out
  }

  function parseNumber() {
    const m = /^-?(?:0x[\da-f]+|\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+)/i.exec(text.slice(i))
    if (!m) {
      i++
      return 0
    }
    i += m[0].length
    const v = Number(m[0])
    return Number.isFinite(v) ? v : 0
  }

  function resolveIdent(name) {
    if (cache.has(name)) return cache.get(name)
    if (!scope.has(name)) return undefined
    const saved = i
    i = scope.get(name)
    cache.set(name, undefined) // recursion guard
    const v = parseValue()
    cache.set(name, v)
    i = saved
    return v
  }

  function skipChain() {
    // swallow `.member(...)` / `(...)` tails so `LINES.map(...)` still parses
    for (;;) {
      const save = i
      skipWs()
      if (text[i] === '.') {
        i++
        const m = /^[A-Za-z_$][\w$]*/.exec(text.slice(i))
        if (m) i += m[0].length
        skipWs()
        if (text[i] === '(') i = skipBalanced('(', ')')
        continue
      }
      if (text[i] === '(') {
        i = skipBalanced('(', ')')
        continue
      }
      i = save
      return
    }
  }

  function skipBalanced(open, close) {
    let depth = 0
    while (i < text.length) {
      const c = text[i]
      if (c === '"' || c === "'" || c === '`') {
        i = skipString(i)
        continue
      }
      if (c === open) depth++
      else if (c === close) {
        depth--
        i++
        if (depth === 0) return i
        continue
      }
      i++
    }
    return i
  }

  function parseObject() {
    const obj = {}
    i++ // {
    for (;;) {
      skipWs()
      if (text[i] === '}') {
        i++
        return obj
      }
      if (i >= text.length) return obj
      if (text[i] === ',') {
        i++
        continue
      }
      let key
      if (text[i] === '"' || text[i] === "'" || text[i] === '`') key = parseString()
      else {
        const m = /^[A-Za-z_$][\w$]*/.exec(text.slice(i))
        if (!m) {
          i++
          continue
        }
        key = m[0]
        i += key.length
      }
      skipWs()
      if (text[i] === ':') {
        i++
        obj[key] = parseValue()
      } else {
        obj[key] = true
        continue
      }
      skipWs()
      if (text[i] === ',') i++
    }
  }

  function parseArray() {
    const arr = []
    i++ // [
    for (;;) {
      skipWs()
      if (text[i] === ']') {
        i++
        return arr
      }
      if (i >= text.length) return arr
      if (text[i] === ',') {
        i++
        continue
      }
      arr.push(parseValue())
      skipWs()
      if (text[i] === ',') i++
    }
  }

  function parseValue() {
    skipWs()
    const c = text[i]
    if (c === '{') return parseObject()
    if (c === '[') return parseArray()
    if (c === '"' || c === "'" || c === '`') return parseString()
    if (c === '-' || c === '+' || (c >= '0' && c <= '9')) return parseNumber()
    if (text.startsWith('true', i)) {
      i += 4
      return true
    }
    if (text.startsWith('false', i)) {
      i += 5
      return false
    }
    if (text.startsWith('null', i)) {
      i += 4
      return null
    }
    const m = /^[A-Za-z_$][\w$]*/.exec(text.slice(i))
    if (!m) {
      i++
      return undefined
    }
    i += m[0].length
    const v = resolveIdent(m[0])
    skipChain()
    return v
  }

  // collect `const|let|var NAME = expr` declarations for identifier resolution
  const declRe = /(?:const|let|var)\s+([^;]+);/g
  let dm
  while ((dm = declRe.exec(text))) {
    const body = dm[1]
    const base = dm.index + dm[0].indexOf(body)
    const parts = body.split(',')
    let off = base
    for (const part of parts) {
      const pm = /^\s*([A-Za-z_$][\w$]*)\s*=\s*/.exec(part)
      if (pm) {
        scope.set(pm[1], off + pm[0].length)
      }
      off += part.length + 1
    }
  }

  return {
    parseAt(pos) {
      i = pos
      return parseValue()
    },
    findAssign(marker) {
      const m = marker.exec(text)
      return m ? m.index + m[0].length : -1
    },
    text,
  }
}

// --- source discovery -------------------------------------------------------
const SOURCE_EXT = new Set(['.html', '.htm', '.mjs', '.js', '.cjs'])
const SOURCE_NAME = /^(build|film|scene|render|previz)[^/]*\.(mjs|js|cjs|html|htm)$/i

function listFiles(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

function collectSources(dirs) {
  const seen = new Set()
  const files = []
  for (const { dir, strict } of dirs) {
    for (const entry of listFiles(dir)) {
      if (!entry.isFile()) continue
      const ext = path.extname(entry.name).toLowerCase()
      if (!SOURCE_EXT.has(ext)) continue
      if (/^index\.html?$/i.test(entry.name)) continue // contact sheet viewer, not film source
      if (strict && !SOURCE_NAME.test(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (seen.has(full)) continue
      seen.add(full)
      files.push(full)
    }
  }
  return files
}

function readSources(files) {
  let total = 0
  const chunks = []
  const seen = new Set()
  for (const f of files) {
    try {
      const stat = fs.statSync(f)
      if (stat.size > 4 * 1024 * 1024) continue
      const text = fs.readFileSync(f, 'utf8')
      const key = stat.size + ':' + text.length + ':' + text.slice(0, 4096)
      if (seen.has(key)) continue // same file copied into another folder
      seen.add(key)
      total += text.length
      if (total > 12 * 1024 * 1024) break
      chunks.push({ file: f, text })
    } catch {
      /* unreadable file is not fatal */
    }
  }
  return chunks
}

// --- static audit: ground contact ------------------------------------------
const GAIT_RE = /(?<![.\w$])(?:Cinema\s*\.\s*)?(gaitBiped|gaitStones|gaitQuadruped)\s*\(/g

function skipQuoted(text, pos) {
  const q = text[pos]
  let j = pos + 1
  while (j < text.length) {
    if (text[j] === '\\') j += 2
    else if (text[j] === q) return j + 1
    else j++
  }
  return j
}

function balanced(text, pos) {
  // pos points at '(' -> return index just after the matching ')'
  let depth = 0
  let i = pos
  while (i < text.length) {
    const c = text[i]
    if (c === '"' || c === "'" || c === '`') {
      i = skipQuoted(text, i)
      continue
    }
    if (c === '(') depth++
    else if (c === ')') {
      depth--
      i++
      if (depth === 0) return i
      continue
    }
    i++
  }
  return i
}

function getProp(objText, name) {
  const re = new RegExp('(?:^|[{,\\s])' + name + '\\s*:', 'g')
  const m = re.exec(objText)
  if (!m) return null
  const start = m.index + m[0].length
  let depth = 0
  let i = start
  while (i < objText.length) {
    const c = objText[i]
    if (c === '"' || c === "'" || c === '`') {
      i = skipQuoted(objText, i)
      continue
    }
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) break
      depth--
    } else if (c === ',' && depth === 0) break
    i++
  }
  return objText.slice(start, i).trim()
}

function isFunctionIdent(source, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const patterns = [
    new RegExp('(?:const|let|var)\\s+' + esc + '\\s*=\\s*(?:\\(|function|async)'),
    new RegExp('function\\s+' + esc + '\\s*\\('),
    new RegExp(esc + '\\s*=\\s*\\([^)]*\\)\\s*=>'),
    new RegExp(esc + '\\s*=\\s*function'),
    new RegExp(esc + '\\s*=\\s*\\w+\\s*=>'),
  ]
  return patterns.some((re) => re.test(source))
}

function auditGroundContact(sources) {
  if (!sources.length) {
    return {
      id: 'ground_contact',
      status: 'FAIL',
      value: 0,
      threshold: 1,
      reason: 'no film source to audit: ground-locked gait cannot be verified',
    }
  }
  const calls = []
  for (const { file, text } of sources) {
    GAIT_RE.lastIndex = 0
    let m
    while ((m = GAIT_RE.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 60), m.index)
      if (/function\s*$/.test(before) || /(?:const|let|var)\s+$/.test(before)) continue
      const open = text.indexOf('(', m.index)
      if (open < 0) continue
      const end = balanced(text, open)
      const opts = text.slice(open + 1, end - 1)
      calls.push({ file, fn: m[1], opts, index: m.index })
    }
  }
  const source = sources.map((s) => s.text).join('\n')
  let walking = 0
  let locked = 0
  const offenders = []
  for (const call of calls) {
    const opts = call.opts
    if (call.fn === 'gaitStones') {
      walking++
      locked++
      continue
    }
    const moving = getProp(opts, 'moving')
    const worldX = getProp(opts, 'worldX')
    const originX = getProp(opts, 'originX')
    let isWalking = false
    if (moving !== null) isWalking = !/^0(\.0+)?$/.test(moving.trim())
    else if (worldX !== null && originX !== null) isWalking = worldX.trim() !== originX.trim()
    else if (worldX !== null) isWalking = !/^-?\d+(\.\d+)?$/.test(worldX.trim())
    if (!isWalking) continue
    walking++
    const ground = getProp(opts, 'groundY')
    const groundFn =
      getProp(opts, 'groundFn') ?? getProp(opts, 'groundYFn') ?? getProp(opts, 'groundAt')
    let ok = false
    let how = ''
    if (groundFn !== null) {
      ok = true
      how = 'groundFn'
    } else if (ground !== null) {
      const g = ground.trim()
      if (/^[-+]?\d+(\.\d+)?$/.test(g)) {
        ok = false
        how = 'constant groundY ' + g
      } else if (/^\(/.test(g) || /^\w+\s*=>/.test(g)) {
        ok = true
        how = 'ground function'
      } else if (/^[A-Za-z_$][\w$]*$/.test(g) && isFunctionIdent(source, g)) {
        ok = true
        how = 'ground function ' + g
      } else {
        ok = false
        how = 'unresolved ground ' + g
      }
    } else {
      ok = false
      how = 'no ground function'
    }
    if (ok) locked++
    else offenders.push(call.fn + ' @ ' + path.basename(call.file) + ' (' + how + ')')
  }
  // stepping stones without a stone gait
  const stones =
    /(?:COTTAGE_STONES|TWILIGHT_STONES|steppingStones|stepping_stones|\bSTONES\b)/.test(source)
  const usesStones = calls.some((c) => c.fn === 'gaitStones')
  const stonesMissing = stones && !usesStones
  const failed = offenders.length > 0 || stonesMissing
  const detail = offenders.length
    ? offenders.slice(0, 3).join('; ')
    : stonesMissing
      ? 'stepping stones present but no gaitStones call'
      : walking === 0
        ? 'no walking actors in source'
        : walking + ' walking actor(s) use a ground function of world x'
  return {
    id: 'ground_contact',
    status: failed ? 'FAIL' : 'PASS',
    value: walking ? locked / walking : 1,
    threshold: 1,
    detail,
    reason:
      failed
        ? 'feet slide: ' + detail
        : walking === 0
          ? 'no walking actor to audit (ground lock vacuously satisfied)'
          : detail,
  }
}

// --- static audit: rig usage ------------------------------------------------
function auditRigUsage(sources) {
  if (!sources.length) {
    return {
      id: 'rig_usage',
      status: 'FAIL',
      value: 0,
      threshold: 1,
      reason: 'no film source found: painterly rig usage cannot be verified',
    }
  }
  const source = sources.map((s) => s.text).join('\n')
  const painterly =
    (source.match(/Cinema\s*\.\s*(?:drawHuman|drawWolf)\s*\(/g) || []).length +
    (source.match(/Cinema\s*\.\s*paint\s*\.\s*[A-Za-z_$][\w$]*\s*\(/g) || []).length +
    (source.match(/\bpaint\s*\.\s*(?:mass|dryBrush|canopy|grade|limb|face|boot|wash)\s*\(/g) || []).length
  const bare =
    (source.match(/\bfillRect\s*\(/g) || []).length +
    (source.match(/\bfillText\s*\(/g) || []).length +
    (source.match(/\bmoveTo\s*\([^)]*\)[\s\S]{0,80}?lineTo\s*\(/g) || []).length
  const ok = painterly > 0
  return {
    id: 'rig_usage',
    status: ok ? 'PASS' : 'FAIL',
    value: painterly,
    threshold: 1,
    reason: ok
      ? painterly + ' painterly rig calls (drawHuman/drawWolf/paint.*)'
      : 'no painterly rig calls; characters drawn with ' + bare + ' bare primitive calls',
  }
}

// --- static audit: lip sync -------------------------------------------------
function auditLipSync(sources, plan) {
  const dialogue = plan && Array.isArray(plan.dialogue) ? plan.dialogue.length : 0
  if (!dialogue) {
    return {
      id: 'lip_sync',
      status: 'PASS',
      value: 0,
      threshold: 0,
      reason: 'no dialogue in plan (lip-sync not applicable)',
    }
  }
  const source = sources.map((s) => s.text).join('\n')
  const uses =
    (source.match(/Cinema\s*\.\s*visemeAt\s*\(/g) || []).length +
    (source.match(/\bvisemeAt\s*\(/g) || []).length +
    (source.match(/\bviseme\b/gi) || []).length
  const ok = uses > 0
  return {
    id: 'lip_sync',
    status: ok ? 'PASS' : 'FAIL',
    value: uses,
    threshold: 1,
    reason: ok
      ? dialogue + ' dialogue cue(s) wired to viseme lookup'
      : dialogue + ' dialogue cue(s) but no Cinema.visemeAt/viseme wiring in source',
  }
}

// --- plan extraction --------------------------------------------------------
function extractPlan(dirs, sources) {
  for (const dir of dirs) {
    const m = path.join(dir, 'manifest.json')
    if (fs.existsSync(m)) {
      try {
        const j = JSON.parse(fs.readFileSync(m, 'utf8'))
        if (j && Array.isArray(j.shots)) return { plan: j, from: 'manifest.json' }
      } catch {
        /* fall through */
      }
    }
  }
  for (const { file, text } of sources) {
    const parser = createLiteralParser(text)
    const pos = parser.findAssign(/window\s*\.\s*PREVIZ\s*=/)
    if (pos < 0) continue
    try {
      const plan = parser.parseAt(pos)
      if (plan && Array.isArray(plan.shots) && plan.shots.length)
        return { plan, from: path.basename(file) + ' (window.PREVIZ)' }
    } catch {
      /* try the next source */
    }
  }
  for (const dir of dirs) {
    const j = path.join(dir, 'job.json')
    if (!fs.existsSync(j)) continue
    try {
      const job = JSON.parse(fs.readFileSync(j, 'utf8'))
      const scene = job?.steps?.[0]?.params?.scene
      if (scene && Array.isArray(scene.shots) && scene.shots.length)
        return { plan: { ...scene, shots: scene.shots }, from: 'job.json (scene.shots)' }
    } catch {
      /* fall through */
    }
  }
  return { plan: null, from: null }
}

function normalizeShots(plan, fps, duration) {
  const raw = plan?.shots || []
  const out = []
  for (const s of raw) {
    const camera = s.camera || {}
    if (Number.isFinite(s.t0) && Number.isFinite(s.t1)) {
      // 3d scene shot: the camera path itself is the plan
      const hasPath = Array.isArray(s.camFrom) && Array.isArray(s.camTo)
      const still =
        hasPath &&
        s.camFrom.length === s.camTo.length &&
        s.camFrom.every((v, i) => Math.abs(v - s.camTo[i]) < 1e-6)
      let move = ''
      if (hasPath && !still) {
        const d = s.camTo.map((v, i) => v - s.camFrom[i])
        move = 'camera move ' + d.map((v) => v.toFixed(2)).join('/')
      } else if (still) {
        move = 'static (camFrom==camTo)'
      }
      out.push({
        id: s.id || 'S' + (out.length + 1),
        t0: Math.max(0, s.t0),
        t1: Math.min(duration || s.t1, s.t1),
        heroT: (s.t0 + s.t1) / 2,
        move,
        focus: '',
        declared: false,
      })
    } else if (Number.isFinite(s.start) && Number.isFinite(s.end)) {
      const f = fps || 24
      out.push({
        id: s.id || 'S' + (out.length + 1),
        t0: Math.max(0, s.start / f),
        t1: Math.min(duration || s.end / f, s.end / f),
        heroT: (Number.isFinite(s.hero) ? s.hero : (s.start + s.end) / 2) / f,
        move: typeof camera.move === 'string' ? camera.move : '',
        focus: typeof camera.focus === 'string' ? camera.focus : '',
        declared: true,
      })
    }
  }
  return out
}

// --- video probing / sampling ----------------------------------------------
async function probeVideo(file) {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height,avg_frame_rate,r_frame_rate,nb_frames,duration',
    '-show_entries',
    'format=duration',
    '-of',
    'json',
    file,
  ])
  const info = JSON.parse(stdout.toString('utf8'))
  const stream = info.streams?.[0] || {}
  const duration = Number(stream.duration || info.format?.duration || 0)
  const [rn, rd] = String(stream.avg_frame_rate || '0/1').split('/').map(Number)
  const fps = rd ? rn / rd : 0
  return {
    width: Number(stream.width) || 0,
    height: Number(stream.height) || 0,
    fps: Number.isFinite(fps) && fps > 0 ? fps : 24,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
  }
}

async function sampleFrames(file, rate, aw, ah) {
  const { stdout } = await run('ffmpeg', [
    '-v',
    'error',
    '-i',
    file,
    '-an',
    '-sn',
    '-vf',
    'fps=' + rate.toFixed(4) + ',scale=' + aw + ':' + ah + ':flags=bilinear',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  ])
  const size = aw * ah * 3
  const count = Math.floor(stdout.length / size)
  const frames = []
  for (let i = 0; i < count; i++) frames.push(stdout.subarray(i * size, (i + 1) * size))
  return frames
}

// --- per frame metrics ------------------------------------------------------
function frameLuma(buf, w, h) {
  const out = new Float32Array(w * h)
  for (let i = 0, p = 0; i < w * h; i++, p += 3) {
    out[i] = 0.299 * buf[p] + 0.587 * buf[p + 1] + 0.114 * buf[p + 2]
  }
  return out
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const win = 2 * r + 1
  for (let y = 0; y < h; y++) {
    let sum = 0
    for (let x = -r; x <= r; x++) sum += src[y * w + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / win
      const outX = Math.min(w - 1, Math.max(0, x - r))
      const inX = Math.min(w - 1, Math.max(0, x + r + 1))
      sum += src[y * w + inX] - src[y * w + outX]
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win
      const outY = Math.min(h - 1, Math.max(0, y - r))
      const inY = Math.min(h - 1, Math.max(0, y + r + 1))
      sum += tmp[inY * w + x] - tmp[outY * w + x]
    }
  }
  return out
}

function blockVariance(luma, w, h, bs) {
  let sum = 0
  let n = 0
  for (let by = 0; by + bs <= h; by += bs) {
    for (let bx = 0; bx + bs <= w; bx += bs) {
      let s = 0
      let s2 = 0
      let c = 0
      for (let y = 0; y < bs; y++) {
        for (let x = 0; x < bs; x++) {
          const v = luma[(by + y) * w + bx + x]
          s += v
          s2 += v * v
          c++
        }
      }
      const mean = s / c
      sum += Math.sqrt(Math.max(0, s2 / c - mean * mean))
      n++
    }
  }
  return n ? sum / n : 0
}

function stdDev(values) {
  let s = 0
  for (const v of values) s += v
  const mean = s / values.length
  let s2 = 0
  for (const v of values) s2 += (v - mean) * (v - mean)
  return Math.sqrt(s2 / values.length)
}

function largestRegion(mask, w, h) {
  const seen = new Uint8Array(w * h)
  const stack = new Int32Array(w * h)
  let best = { h: 0, w: 0, count: 0 }
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue
    let sp = 0
    stack[sp++] = i
    seen[i] = 1
    let minX = w
    let maxX = -1
    let minY = h
    let maxY = -1
    let count = 0
    while (sp > 0) {
      const p = stack[--sp]
      const x = p % w
      const y = (p - x) / w
      count++
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      if (x > 0 && mask[p - 1] && !seen[p - 1]) {
        seen[p - 1] = 1
        stack[sp++] = p - 1
      }
      if (x < w - 1 && mask[p + 1] && !seen[p + 1]) {
        seen[p + 1] = 1
        stack[sp++] = p + 1
      }
      if (y > 0 && mask[p - w] && !seen[p - w]) {
        seen[p - w] = 1
        stack[sp++] = p - w
      }
      if (y < h - 1 && mask[p + w] && !seen[p + w]) {
        seen[p + w] = 1
        stack[sp++] = p + w
      }
    }
    const bh = maxY - minY + 1
    const bw = maxX - minX + 1
    if (bh * bw > best.h * best.w) best = { h: bh, w: bw, count }
  }
  return best
}

function sobelMask(luma, w, h, thr) {
  const mask = new Uint8Array(w * h)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const gx =
        -luma[i - w - 1] - 2 * luma[i - 1] - luma[i + w - 1] +
        luma[i - w + 1] + 2 * luma[i + 1] + luma[i + w + 1]
      const gy =
        -luma[i - w - 1] - 2 * luma[i - w] - luma[i - w + 1] +
        luma[i + w - 1] + 2 * luma[i + w] + luma[i + w + 1]
      if (Math.abs(gx) + Math.abs(gy) > thr) mask[i] = 1
    }
  }
  return mask
}

// texture diagnostics: how much ink-like high frequency structure a frame holds
function textureStats(luma, w, h) {
  let energy = 0
  let ink = 0
  let ridge = 0
  let n = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w]
      energy += Math.abs(lap) / 4
      const gx =
        -luma[i - w - 1] - 2 * luma[i - 1] - luma[i + w - 1] +
        luma[i - w + 1] + 2 * luma[i + 1] + luma[i + w + 1]
      const gy =
        -luma[i - w - 1] - 2 * luma[i - w] - luma[i - w + 1] +
        luma[i + w - 1] + 2 * luma[i + w] + luma[i + w + 1]
      const mag = Math.abs(gx) + Math.abs(gy)
      if (mag > 40) ink++
      // ridge: gradient magnitude higher than both neighbours -> stroke centre line
      const magU = Math.abs(
        -luma[i - 2 * w - 1] - 2 * luma[i - w - 1] - luma[i - 1] +
          luma[i - w + 1] + 2 * luma[i - w + 1] + luma[i + 1],
      ) + Math.abs(
        -luma[i - 3 * w - 1] - 2 * luma[i - 2 * w - 1] - luma[i - w - 1] +
          luma[i - 2 * w + 1] + 2 * luma[i - w + 1] + luma[i + 1],
      )
      if (mag > 25 && mag >= magU) ridge++
      n++
    }
  }
  return {
    energy: n ? energy / n : 0,
    ink: n ? ink / n : 0,
    ridge: n ? ridge / n : 0,
  }
}

// Interior tonal form: clipart keeps large uniform fills even when outlines
// raise the brush_texture score. Painterly frames keep local luma variation
// inside those fills (form shading, fur, foliage, dirt).
function tonalFormStats(luma, w, h) {
  const y0 = Math.max(2, Math.floor(h * 0.08))
  const y1 = Math.min(h - 2, Math.ceil(h * 0.92))
  const edge = sobelMask(luma, w, h, 36)
  let flat = 0
  let n = 0
  let interiorSum = 0
  let interiorN = 0
  for (let y = y0; y < y1; y++) {
    for (let x = 2; x < w - 2; x++) {
      let s = 0
      let s2 = 0
      let c = 0
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const v = luma[(y + dy) * w + (x + dx)]
          s += v
          s2 += v * v
          c++
        }
      }
      const mean = s / c
      const std = Math.sqrt(Math.max(0, s2 / c - mean * mean))
      n++
      if (std < 2.8) flat++
      if (!edge[y * w + x]) {
        interiorSum += std
        interiorN++
      }
    }
  }
  return {
    flatShare: n ? flat / n : 1,
    interiorVar: interiorN ? interiorSum / interiorN : 0,
  }
}

function meanRgb(buf) {
  let r = 0
  let g = 0
  let b = 0
  const n = buf.length / 3
  for (let i = 0, p = 0; i < n; i++, p += 3) {
    r += buf[p]
    g += buf[p + 1]
    b += buf[p + 2]
  }
  return [r / n, g / n, b / n]
}

// --- main analysis ----------------------------------------------------------
export async function analyse(target, options = {}) {
  const opts = {
    frames: options.frames ?? 24,
    minScore: options.minScore ?? 10,
    width: options.width ?? 320,
    thresholds: { ...THRESHOLDS, ...(options.thresholds || {}) },
  }
  const abs = path.resolve(target)
  if (!fs.existsSync(abs)) throw new Error('target not found: ' + abs)

  let video = null
  let baseDir = abs
  if (fs.statSync(abs).isFile()) {
    if (/\.(mp4|mov|m4v|webm)$/i.test(abs)) video = abs
    else baseDir = path.dirname(abs)
  }

  const dirs = []
  const push = (d) => {
    if (d && !dirs.includes(d)) dirs.push(d)
  }
  push(baseDir)
  push(path.join(baseDir, 'out'))
  push(path.dirname(baseDir))

  if (!video) {
    for (const d of dirs) {
      const direct = path.join(d, 'film.mp4')
      if (fs.existsSync(direct)) {
        video = direct
        break
      }
      const mp4 = listFiles(d)
        .filter((e) => e.isFile() && /\.mp4$/i.test(e.name))
        .map((e) => e.name)
      if (mp4.length) {
        video = path.join(d, mp4[0])
        break
      }
    }
  }

  const sources = readSources(
    collectSources([
      { dir: baseDir, strict: false },
      { dir: path.join(baseDir, 'out'), strict: false },
      { dir: path.dirname(baseDir), strict: true },
    ]),
  )
  const sourceText = sources.map((s) => s.text).join('\n')

  const { plan, from: planFrom } = extractPlan(dirs, sources)
  const shots = normalizeShots(plan, plan?.fps, 0)
  const dialogueCount = Array.isArray(plan?.dialogue) ? plan.dialogue.length : 0

  const dimensions = []
  const add = (d) => dimensions.push(d)

  // --- static dimensions
  add(auditGroundContact(sources))
  add(auditRigUsage(sources))
  add(auditLipSync(sources, plan))

  // --- pixel dimensions
  let probe = null
  let frames = []
  let aw = 160
  let ah = 90
  let rate = 1
  if (!video) {
    for (const id of ['brush_texture', 'tonal_form', 'camera_motion', 'subject_presence', 'light_continuity']) {
      add({
        id,
        status: 'FAIL',
        value: 0,
        threshold: 0,
        reason: 'no rendered film (film.mp4) found next to the source',
      })
    }
  } else {
    probe = await probeVideo(video)
    const w = probe.width || 1280
    const h = probe.height || 720
    const scale = opts.width / Math.max(w, h)
    aw = Math.max(16, Math.round((w * scale) / 2) * 2)
    ah = Math.max(16, Math.round((h * scale) / 2) * 2)
    const duration = probe.duration || 0
    const shotList = shots.length
      ? shots.map((s) => ({
          ...s,
          t0: Math.min(s.t0, duration || s.t0),
          t1: Math.min(s.t1, duration || s.t1),
        }))
      : [{ id: 'FILM', t0: 0, t1: duration, heroT: (duration || 0) / 2, move: '', focus: '' }]
    const perShot = shotList.length ? (3 * shotList.length) / Math.max(duration, 0.5) : 1
    rate = Math.max(opts.frames / Math.max(duration, 0.5), perShot)
    rate = Math.min(rate, Math.max(probe.fps || 12, 1), 12)
    rate = Math.max(rate, 0.5)
    frames = await sampleFrames(video, rate, aw, ah)

    const lumas = frames.map((f) => frameLuma(f, aw, ah))
    const blurs = lumas.map((l) => boxBlur(l, aw, ah, 1))

    // 3. brush / ink texture
    const stats = lumas.map((l) => textureStats(l, aw, ah))
    const energies = stats.map((s) => s.energy)
    const variances = lumas.map((l) => blockVariance(l, aw, ah, 8))
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
    const energy = avg(energies)
    const ink = avg(stats.map((s) => s.ink))
    const ridge = avg(stats.map((s) => s.ridge))
    const variance = avg(variances)
    const textureScore = energy + ink * 100 + ridge * 100
    add({
      id: 'brush_texture',
      status: textureScore >= opts.thresholds.textureScore ? 'PASS' : 'FAIL',
      value: round(textureScore),
      threshold: opts.thresholds.textureScore,
      reason:
        textureScore >= opts.thresholds.textureScore
          ? 'brush/ink texture present (score ' + round(textureScore) + ': edge energy ' + round(energy) +
            ', ink density ' + Math.round(ink * 100) + '%, stroke ridges ' + Math.round(ridge * 100) +
            '%, colour variance ' + round(variance) + ')'
          : 'flat vector surface: texture score ' + round(textureScore) + ' < ' + opts.thresholds.textureScore +
            ' (edge energy ' + round(energy) + ', ink density ' + Math.round(ink * 100) +
            '%, stroke ridges ' + Math.round(ridge * 100) + '%) - no brush/ink texture',
    })

    // 3b. interior tonal form (clipart fills / missing internal shading)
    const forms = lumas.map((l) => tonalFormStats(l, aw, ah))
    const flatShare = avg(forms.map((s) => s.flatShare))
    const interiorVar = avg(forms.map((s) => s.interiorVar))
    const formOk =
      flatShare <= opts.thresholds.flatFillShare &&
      interiorVar >= opts.thresholds.interiorVariation
    add({
      id: 'tonal_form',
      status: formOk ? 'PASS' : 'FAIL',
      value: round(interiorVar),
      threshold: opts.thresholds.interiorVariation,
      reason: formOk
        ? 'interior tonal form present (variation ' + round(interiorVar) +
          ', flat-fill share ' + Math.round(flatShare * 100) + '%)'
        : 'clipart silhouettes / missing internal shading: interior variation ' +
          round(interiorVar) + ' (need >= ' + opts.thresholds.interiorVariation +
          '), flat-fill share ' + Math.round(flatShare * 100) + '% (max ' +
          Math.round(opts.thresholds.flatFillShare * 100) + '%)',
    })

    // 4. camera motion
    const times = frames.map((_, i) => i / rate)
    const shotMotion = shotList.map((shot) => {
      let sum = 0
      let n = 0
      for (let i = 1; i < frames.length; i++) {
        const t = (times[i - 1] + times[i]) / 2
        if (t < shot.t0 || t >= shot.t1) continue
        const a = blurs[i - 1]
        const b = blurs[i]
        let d = 0
        for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k])
        sum += d / a.length
        n++
      }
      return { id: shot.id, motion: n ? sum / n : 0, samples: n }
    })
    const minMotion = shotMotion.length
      ? Math.min(...shotMotion.map((s) => s.motion))
      : 0
    const staticShots = shotMotion.filter((s) => s.motion < opts.thresholds.cameraMotion)
    const planIssues = []
    const seenMoves = new Map()
    for (const shot of shotList) {
      const move = (shot.move || '').trim()
      if (!move) planIssues.push(shot.id + ' has no camera.move')
      else if (/^(sabit|static|fixed|locked|still|none)\b/i.test(move))
        planIssues.push(shot.id + ' declares a static camera ("' + move + '")')
      if (!shot.declared) continue
      const key = move.toLowerCase() + '|' + (shot.focus || '').toLowerCase()
      if (seenMoves.has(key)) {
        planIssues.push(
          shot.id + ' repeats the move+focus of ' + seenMoves.get(key) + ' ("' + move + '")',
        )
      } else seenMoves.set(key, shot.id)
    }
    const cameraOk = staticShots.length === 0 && planIssues.length === 0
    add({
      id: 'camera_motion',
      status: cameraOk ? 'PASS' : 'FAIL',
      value: round(minMotion),
      threshold: opts.thresholds.cameraMotion,
      reason: cameraOk
        ? 'every shot moves (weakest shot motion ' + round(minMotion) + ' > ' + opts.thresholds.cameraMotion + ')'
        : (staticShots.length
            ? 'static shot(s): ' + staticShots.map((s) => s.id).join(', ') + ' (motion ' + round(staticShots[0].motion) + ' < ' + opts.thresholds.cameraMotion + ')'
            : 'plan camera issue: ' + planIssues.slice(0, 2).join('; ')),
    })

    // 5. subject presence
    let present = 0
    let blank = 0
    const heights = []
    for (const luma of lumas) {
      const sd = stdDev(luma)
      if (sd < opts.thresholds.blankStd) {
        blank++
        heights.push(0)
        continue
      }
      const mask = sobelMask(luma, aw, ah, 60)
      const region = largestRegion(mask, aw, ah)
      const frac = region.h / ah
      heights.push(frac)
      if (frac >= opts.thresholds.subjectHeight) present++
    }
    const share = frames.length ? present / frames.length : 0
    const medianHeight = heights.length ? heights.slice().sort((a, b) => a - b)[Math.floor(heights.length / 2)] : 0
    const subjectOk = share >= opts.thresholds.subjectShare && blank <= frames.length / 2
    add({
      id: 'subject_presence',
      status: subjectOk ? 'PASS' : 'FAIL',
      value: round(share),
      threshold: opts.thresholds.subjectShare,
      reason: subjectOk
        ? 'subject legible in ' + Math.round(share * 100) + '% of frames (median height ' + Math.round(medianHeight * 100) + '% of frame)'
        : blank > frames.length / 2
          ? 'blank / near-uniform frames (' + blank + '/' + frames.length + ')'
          : 'subject too small or missing: present in only ' + Math.round(share * 100) +
            '% of frames, median height ' + Math.round(medianHeight * 100) + '% of frame',
    })

    // 6. light / palette continuity
    const heroMeans = shotList.map((shot) => {
      let best = -1
      let bestD = Infinity
      for (let i = 0; i < times.length; i++) {
        const d = Math.abs(times[i] - shot.heroT)
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return best >= 0 ? meanRgb(frames[best]) : null
    })
    let maxDist = 0
    let worst = null
    for (let i = 1; i < heroMeans.length; i++) {
      if (!heroMeans[i] || !heroMeans[i - 1]) continue
      const a = heroMeans[i - 1]
      const b = heroMeans[i]
      const dist = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
      if (dist > maxDist) {
        maxDist = dist
        worst = shotList[i - 1].id + '->' + shotList[i].id
      }
    }
    const lightOk = maxDist <= opts.thresholds.paletteDistance
    add({
      id: 'light_continuity',
      status: lightOk ? 'PASS' : 'FAIL',
      value: round(maxDist),
      threshold: opts.thresholds.paletteDistance,
      reason: lightOk
        ? 'adjacent shot palettes stay within ' + round(maxDist) + ' RGB distance'
        : 'hard light jump ' + worst + ': ' + round(maxDist) + ' > ' + opts.thresholds.paletteDistance,
    })
  }

  // --- score / verdict
  const totalWeight = ORDER.reduce((a, id) => a + (WEIGHTS[id] || 1), 0)
  const passedWeight = ORDER.reduce(
    (a, id) => a + (dimensions.find((d) => d.id === id)?.status === 'PASS' ? WEIGHTS[id] : 0),
    0,
  )
  const score = Math.round((10 * passedWeight) / totalWeight)
  const verdict = score >= opts.minScore ? 'PASS' : 'FAIL'

  const report = {
    verdict,
    score,
    target: abs,
    film: video,
    plan: planFrom,
    shots: shots.length,
    dialogue: dialogueCount,
    frames: frames.length,
    sampleRate: round(rate),
    analysis: { width: aw, height: ah, duration: probe ? round(probe.duration) : 0 },
    sources: sources.map((s) => path.basename(s.file)),
    dimensions: ORDER.map((id) => {
      const d = dimensions.find((x) => x.id === id)
      return {
        id: d.id,
        status: d.status,
        value: d.value,
        threshold: d.threshold,
        reason: d.reason,
      }
    }),
  }
  return report
}

function round(v) {
  if (!Number.isFinite(v)) return 0
  return Math.round(v * 1000) / 1000
}

function printReport(report) {
  const lines = []
  lines.push('QUALITY GATE  ' + report.target)
  lines.push(
    '  film    : ' + (report.film ? path.basename(report.film) : 'NONE') +
      (report.analysis.duration ? ' (' + report.analysis.duration + 's)' : ''),
  )
  lines.push(
    '  plan    : ' + (report.plan || 'none') + ' (' + report.shots + ' shot(s), ' + report.dialogue + ' dialogue cue(s))',
  )
  lines.push('  sources : ' + (report.sources.length ? report.sources.join(', ') : 'none'))
  lines.push(
    '  frames  : ' + report.frames + ' sample(s) @ ' + report.sampleRate + ' fps, analysis ' +
      report.analysis.width + 'x' + report.analysis.height,
  )
  lines.push('')
  for (const d of report.dimensions) {
    lines.push(
      '  ' + d.status.padEnd(4) + ' ' + d.id.padEnd(17) +
        ' value=' + String(d.value).padEnd(8) + ' threshold=' + String(d.threshold).padEnd(8) +
        ' ' + d.reason,
    )
  }
  lines.push('')
  lines.push('VERDICT: ' + report.verdict)
  lines.push('SCORE: ' + report.score + '/10')
  process.stdout.write(lines.join('\n') + '\n')
}

async function main() {
  const argv = process.argv.slice(2)
  let target = null
  let json = false
  let frames = 24
  let minScore = 10
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') json = true
    else if (a === '--frames') frames = Number(argv[++i])
    else if (a.startsWith('--frames=')) frames = Number(a.slice(9))
    else if (a === '--min-score') minScore = Number(argv[++i])
    else if (a.startsWith('--min-score=')) minScore = Number(a.slice(12))
    else if (a === '-h' || a === '--help') {
      process.stdout.write(
        'usage: node scripts/quality-gate.mjs <filmDirOrFilmHtml> [--json] [--frames N] [--min-score N]\n',
      )
      return 0
    } else if (!a.startsWith('-') && !target) target = a
    else {
      process.stderr.write('unknown argument: ' + a + '\n')
      return 2
    }
  }
  if (!target) {
    process.stderr.write('usage: node scripts/quality-gate.mjs <filmDirOrFilmHtml> [--json]\n')
    return 2
  }
  const report = await analyse(target, { frames, minScore })
  if (json) {
    process.stdout.write(
      JSON.stringify(
        {
          verdict: report.verdict,
          score: report.score,
          dimensions: report.dimensions,
        },
        null,
        2,
      ) + '\n',
    )
  } else {
    printReport(report)
  }
  return report.verdict === 'PASS' ? 0 : 1
}

const invoked = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href
if (invoked === import.meta.url) {
  main()
    .then((code) => {
      process.exitCode = code
    })
    .catch((err) => {
      process.stderr.write('quality-gate: ' + (err && err.message ? err.message : String(err)) + '\n')
      process.exitCode = 2
    })
}
