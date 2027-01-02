// Inspect an exported Canvas film. A color difference can also reflect a new
// composition. Keep this diagnostic separate from the artistic acceptance gate.
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const width = 96, height = 48
const frameBytes = width * height * 3

export function compareCuts({ shots, frames }, means) {
  if (!Array.isArray(shots) || !shots.length || means.length !== frames)
    throw Error('Missing shots or decoded frame count mismatch')
  const delta = (a, b) =>
    +Math.hypot(...means[a].map((v, i) => v - means[b][i])).toFixed(3)
  const cuts = []
  let next = 0
  for (const [i, { start, end, id, hero }] of shots.entries()) {
    if (![start, end, hero].every(Number.isSafeInteger) ||
        start !== next || hero < start || hero >= end || end > frames)
      throw Error('Invalid shot or hero frame: ' + id)
    if (i) cuts.push({
      from: shots[i - 1].id, to: id, frames: [start - 1, start],
      cutRGB: delta(start - 1, start), heroRGB: delta(shots[i - 1].hero, hero),
    })
    next = end
  }
  if (next !== frames) throw Error('Incomplete shot coverage')
  return cuts
}

export async function reviewCuts(dir) {
  const plan = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  const file = join(dir, 'film.mp4')
  const child = spawn('ffmpeg', [
    '-nostdin', '-v', 'error', '-i', file, '-map', '0:v:0',
    '-vf', 'scale=' + width + ':' + height + ':flags=area',
    '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1',
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
  const done = new Promise(resolve => {
    child.once('error', () => resolve(-1))
    child.once('close', resolve)
  })
  const means = []
  let pending = Buffer.alloc(0)
  for await (const chunk of child.stdout) {
    pending = Buffer.concat([pending, chunk])
    while (pending.length >= frameBytes) {
      const sum = [0, 0, 0]
      for (let i = 0; i < frameBytes; i++) sum[i % 3] += pending[i]
      means.push(sum.map(value => value / (width * height)))
      pending = pending.subarray(frameBytes)
    }
  }
  if (await done !== 0 || pending.length) throw Error('Video decode failed')
  const cuts = compareCuts(plan, means)
  const run = (tool, args) =>
    execFileSync(tool, args, { windowsHide: true, encoding: 'utf8' }).trim()
  const metadata = run('ffprobe', ['-v', 'error', '-select_streams', 'a:0',
    '-show_entries', 'stream=channels,sample_rate', '-of', 'json', file])
  const [audio] = JSON.parse(metadata).streams
  if (audio) audio.pcm16 = run('ffmpeg', ['-nostdin', '-v', 'error', '-i', file,
    '-map', '0:a:0', '-c:a', 'pcm_s16le', '-f', 'hash', 'pipe:1'])
  return { width, height, frames: means.length, audio: audio ?? null, cuts }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (!process.argv[2]) throw Error('Usage: node scripts/review-cuts.mjs <film directory>')
  console.log(JSON.stringify(await reviewCuts(process.argv[2]), null, 2))
}
