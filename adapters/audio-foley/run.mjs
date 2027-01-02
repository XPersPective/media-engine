import { z } from 'zod'
import { ff } from '../../core/system.mjs'
export const needs = ['ffmpeg', 'ffprobe']
export const operations = {
  ambience: z.object({
    noise: z.enum(['pink', 'brown', 'white']).default('pink'),
    seconds: z.number().min(0.1).max(600),
    seed: z.number().int().min(1).max(100000).default(1),
    gain: z.number().min(0.001).max(1).default(0.15),
  }),
}
export async function execute(op, p, c) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(c, 'audio-foley', op, p)
  await ff(
    [
      '-f',
      'lavfi',
      '-i',
      'anoisesrc=color=' +
        p.noise +
        ':duration=' +
        p.seconds +
        ':amplitude=' +
        p.gain +
        ':seed=' +
        p.seed,
      'ambience.wav',
    ],
    c,
  )
  await c.save('ambience.wav')
}
