import { run, bins } from '../../core/system.mjs'
import { speech, finish } from '../../core/speech.mjs'
export const needs = ['ffmpeg', 'ffprobe', 'piper', 'voice']
export const operations = { tts: speech }
export async function execute(op, p, c) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(c, 'audio-piper', op, p)
  await run('piper', ['--model', bins.voice, '--output_file', 'voice.wav'], {
    ...c,
    input: p.text + '\n',
  })
  await finish(c, p, 'voice.wav')
}
