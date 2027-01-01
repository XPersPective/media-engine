import { z } from 'zod'
import { ff } from './system.mjs'
import fs from 'node:fs'
export const speech = z.object({
  text: z.string().trim().min(1).max(5000),
  fps: z.number().int().min(1).max(60).default(24),
})
export async function finish(c, p, source) {
  await ff(
    [
      '-i',
      source,
      '-af',
      'loudnorm=I=-14:TP=-1.5:LRA=11',
      '-ar',
      '48000',
      '-ac',
      '1',
      'speech.wav',
    ],
    c,
  )
  const raw = await ff(['-i', 'speech.wav', '-f', 's16le', 'pipe:1'], c)
  const samples = raw.length / 2,
    values = []
  for (let i = 0; i < samples; i += 48000 / p.fps) {
    const start = Math.round(i),
      end = Math.min(samples, Math.round(i + 48000 / p.fps))
    if (start >= end) break
    let sum = 0
    for (let j = start; j < end; j++)
      sum += (raw.readInt16LE(j * 2) / 32768) ** 2
    values.push(Math.sqrt(sum / (end - start)))
  }
  fs.writeFileSync(c.file('rms.json'), JSON.stringify({ fps: p.fps, values }))
  const end = new Date(samples / 48)
    .toISOString()
    .slice(11, 23)
    .replace('.', ',')
  fs.writeFileSync(
    c.file('speech.srt'),
    '1\n00:00:00,000 --> ' + end + '\n' + p.text + '\n',
  )
  for (const file of ['speech.wav', 'speech.srt', 'rms.json'])
    await c.save(file)
}
