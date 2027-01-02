// Use the same validated jobs as MCP and Studio, including for local previews.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { skills, submit, wait, location } from '../../core/engine.mjs'
import { read } from '../../core/system.mjs'

const args = process.argv.slice(2)
const mode = args.find((a) => !a.startsWith('--')) ?? 'fast'
if (!['fast', 'stills', 'final', 'both'].includes(mode))
  throw Error('Geçersiz mod')
const steps = []
const names = new Map()
function render(id, adapter, params, name) {
  steps.push({
    id,
    adapter,
    operation: 'render',
    params: { example: 'yagmurun-altinda', allowNetwork: false, ...params },
  })
  names.set(id, name)
}
if (mode === 'stills' || mode === 'both') {
  for (const time of [1.6, 3.6, 5.6, 7.6, 10.2]) {
    const id = 'kare_' + String(time).replace('.', '_') + 's'
    render(
      id,
      'visual-threejs',
      { time, format: 'png' },
      'stills/' + id + '.jpg',
    )
  }
}
if (mode === 'fast' || mode === 'both')
  render('fast', 'visual-threejs', { format: 'mp4' }, 'out/fast_threejs.mp4')
if (mode === 'final' || mode === 'both')
  render(
    'final',
    'visual-blender',
    { format: 'mp4' },
    'out/final_blender_eevee.mp4',
  )

if (args.includes('--read-skills')) {
  console.log(JSON.stringify(skills({ steps }), null, 2))
} else {
  const file = args.find((a) => a.startsWith('--skills='))?.slice(9)
  if (!file)
    throw Error('Önce --read-skills ile okuyun. --skills=onay.json gerekli.')
  const start = Date.now()
  const task = submit({
    title: 'Yağmurun Altında · ' + mode,
    steps,
    skills: read(file),
  })
  const result = await wait(task.id)
  if (result.status !== 'done') throw Error(result.error || result.status)
  const metrics = { jobId: task.id, seconds: (Date.now() - start) / 1000 }
  for (const asset of result.assets) {
    if (!/^(image|video)\//.test(asset.mime)) continue
    const file = path.join(import.meta.dirname, names.get(asset.step))
    fs.mkdirSync(path.dirname(file), { recursive: true })
    if (file.endsWith('.jpg'))
      await sharp(location(asset)).jpeg({ quality: 92 }).toFile(file)
    else fs.copyFileSync(location(asset), file)
    metrics[asset.step] = {
      bytes: fs.statSync(file).size,
      frames: asset.metadata.frames,
    }
  }
  fs.writeFileSync(
    path.join(import.meta.dirname, 'metrics.json'),
    JSON.stringify(metrics, null, 2),
  )
  console.log(metrics)
}
