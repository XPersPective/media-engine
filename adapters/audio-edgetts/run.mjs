import { z } from 'zod'
import { run } from '../../core/system.mjs'
import { speech, finish } from '../../core/speech.mjs'
export const needs = ['ffmpeg', 'ffprobe', 'edge']
export const operations = {
  tts: speech.extend({
    voice: z
      .string()
      .regex(/^[\w-]+$/)
      .default('tr-TR-EmelNeural'),
    rate: z.number().int().min(-50).max(100).default(0),
    allowNetwork: z
      .literal(true)
      .describe('Explicit consent to send speech text to Edge TTS'),
  }),
}
export async function execute(op, p, c) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(c, 'audio-edgetts', op, p)
  if (process.env.MEDIA_OFFLINE === '1') throw Error('Çevrimdışı mod')
  await run(
    'edge',
    [
      '--voice',
      p.voice,
      '--rate=' + (p.rate >= 0 ? '+' : '') + p.rate + '%',
      '--text=' + p.text,
      '--write-media',
      'voice.mp3',
    ],
    c,
  )
  await finish(c, p, 'voice.mp3')
}
