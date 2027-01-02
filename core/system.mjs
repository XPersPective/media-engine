import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
export const root = path.resolve(import.meta.dirname, '..')
export const outputs = path.resolve(
  process.env.MEDIA_HOME || path.join(root, 'outputs'),
)
fs.mkdirSync(outputs, { recursive: true })
export const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
export const uid = () => randomUUID()
export const windows = process.platform === 'win32'
function find(...names) {
  for (const name of names.filter(Boolean)) {
    if (path.isAbsolute(name)) {
      if (fs.statSync(name, { throwIfNoEntry: false })?.isFile()) return name
      continue
    }
    if (windows) {
      for (const dir of process.env.PATH.split(';')) {
        const candidate = path.join(dir, name + '.exe')
        if (path.isAbsolute(candidate) && fs.existsSync(candidate))
          return candidate
      }
      continue
    }
    const r = spawnSync('which', [name], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (!r.status && r.stdout) return r.stdout.trim().split(/\r?\n/)[0]
  }
}
const pf = process.env.ProgramFiles || 'C:/Program Files'
function blenderCandidates() {
  try {
    return fs
      .readdirSync(pf + '/Blender Foundation')
      .sort()
      .reverse()
      .map((x) => path.join(pf, 'Blender Foundation', x, 'blender.exe'))
  } catch {
    return []
  }
}
export const bins = {
  chrome: find(
    process.env.CHROME_PATH,
    pf + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'chromium',
    'google-chrome',
  ),
  blender: find(process.env.BLENDER_PATH, ...blenderCandidates(), 'blender'),
  ffmpeg: find('ffmpeg'),
  ffprobe: find('ffprobe'),
  edge: find('edge-tts'),
  piper: find('piper'),
  voice: find(process.env.PIPER_MODEL),
}
export function run(name, args, { cwd, signal, input } = {}) {
  return new Promise((ok, fail) => {
    if (!bins[name]) return fail(Error(name + ' bulunamadı'))
    let out = [],
      err = ''
    const p = spawn(bins[name], args, {
      cwd, signal, windowsHide: true,
      ...(name === 'blender' ? {env: {...process.env, MEDIA_HOME: outputs, MEDIA_NODE: process.execPath}} : {}),
    })
    p.stdin.on('error', () => {})
    p.stdin.end(input)
    p.stdout.on('data', (b) => {
      if (name !== 'blender') out.push(b)
    })
    p.stderr.on('data', (b) => (err = (err + b).slice(-2500)))
    p.on('error', fail)
    p.on('close', (code) =>
      code === 0
        ? ok(Buffer.concat(out))
        : fail(Error(name + ' ' + code + ' ' + err)),
    )
  })
}
export async function probe(file, ctx, count = false) {
  return JSON.parse(
    await run(
      'ffprobe',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file,pipe',
        '-format_whitelist',
        'mov,matroska,webm,wav,mp3,flac,ogg,aac,image2,png_pipe,jpeg_pipe,webp_pipe',
        ...(count ? ['-count_frames'] : []),
        '-show_streams',
        '-show_format',
        '-of',
        'json',
        file,
      ],
      ctx,
    ),
  )
}
export const inputArgs = (file) => [
  '-protocol_whitelist',
  'file,pipe',
  '-format_whitelist',
  'mov,matroska,webm,wav,mp3,flac,ogg,aac,image2,png_pipe,jpeg_pipe,webp_pipe',
  '-i',
  file,
]
export const ff = (args, ctx) =>
  run('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...args], ctx)
