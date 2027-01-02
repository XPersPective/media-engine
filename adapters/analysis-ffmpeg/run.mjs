import { z } from 'zod'
import sharp from 'sharp'
import { probe, ff, inputArgs } from '../../core/system.mjs'
import fs from 'node:fs'
const ref = z
  .string()
  .min(1)
  .describe('asset UUID or @step/0 (zero-based file index)')
const image = z.enum(['png', 'jpg', 'webp'])
export const needs = ['ffmpeg', 'ffprobe']
export const operations = {
  probe: z.object({ source: ref }),
  frames: z.object({
    source: ref,
    times: z.array(z.number().min(0)).min(1).max(1000),
    format: image.default('png'),
  }),
  crop: z.object({
    source: ref,
    regions: z
      .array(
        z
          .object({
            left: z.number().int().nonnegative(),
            top: z.number().int().nonnegative(),
            width: z.number().int().positive(),
            height: z.number().int().positive(),
            subject: z.string().optional(),
            view: z.string().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(1000),
    format: image.default('png'),
  }),
  mux: z.object({
    video: ref,
    audio: ref,
    offset: z.number().min(0).max(3600).default(0),
    mix: z.boolean().default(false),
  }),
  audio: z.object({ source: ref, normalize: z.boolean().default(false) }),
  slideshow: z.object({
    sources: z.array(ref).min(1).max(1000),
    fps: z.number().int().min(1).max(60).default(24),
    secondsPerImage: z.number().min(0.1).max(60).default(1),
  }),
}
export async function execute(op, p, c) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(c, 'analysis-ffmpeg', op, p)
  const { resolve, save } = c
  if (op === 'probe') {
    fs.writeFileSync(
      c.file('info.json'),
      JSON.stringify(await probe(resolve(p.source), c), null, 2),
    )
    await save('info.json')
    return
  }
  if (op === 'crop' || op === 'frames') {
    let i = 0
    for (const item of p.times || p.regions) {
      const name = 'asset-' + String(++i).padStart(4, '0') + '.' + p.format
      if (op === 'crop') {
        const { subject, view, ...rect } = item
        await sharp(resolve(p.source))
          .extract(rect)
          .toFormat(p.format)
          .toFile(c.file(name))
        await save(name, { subject, view, rect, origin: 'extracted' })
      } else {
        await ff(
          [
            '-ss',
            String(item),
            ...inputArgs(resolve(p.source)),
            '-frames:v',
            '1',
            name,
          ],
          c,
        )
        await save(name, { time: item, origin: 'extracted' })
      }
    }
    return
  }
  if (op === 'audio') {
    await ff(
      [
        ...inputArgs(resolve(p.source)),
        '-vn',
        ...(p.normalize ? ['-af', 'loudnorm=I=-14:TP=-1.5:LRA=11'] : []),
        '-ar',
        '48000',
        'audio.wav',
      ],
      c,
    )
    return save('audio.wav')
  }
  if (op === 'slideshow') {
    const frames = Math.round(p.fps * p.secondsPerImage * p.sources.length)
    if (frames < 1 || frames > 36000) throw Error('Kare sınırı 1–36000')
    for (const [i, id] of p.sources.entries()) {
      c.signal.throwIfAborted()
      await sharp(resolve(id))
        .resize(1280, 720, { fit: 'contain' })
        .flatten()
        .png()
        .toFile(c.file('slide' + i + '.png'))
    }
    await ff(
      [
        '-framerate',
        String(1 / p.secondsPerImage),
        '-i',
        'slide%d.png',
        '-vf',
        'fps=' + p.fps,
        '-frames:v',
        String(frames),
        '-pix_fmt',
        'yuv420p',
        '-c:v',
        'libx264',
        'slides.mp4',
      ],
      c,
    )
    return save('slides.mp4', { frames })
  }
  const v = resolve(p.video),
    a = resolve(p.audio)
  const info = await probe(v, c),
    duration = Number(info.format.duration)
  if (
    !duration ||
    !(await probe(a, c)).streams.some((s) => s.codec_type === 'audio')
  )
    throw Error('Video veya ses geçersiz')
  if (Number((await probe(a, c)).format.duration) + p.offset > duration + 0.02)
    throw Error('Ses videodan uzun')
  const delay = '[1:a]adelay=' + Math.round(1000 * p.offset) + ':all=1,apad'
  const mix = p.mix ? '[dub];[0:a][dub]amix=inputs=2:duration=longest' : ''
  await ff(
    [
      ...inputArgs(v),
      ...inputArgs(a),
      '-filter_complex',
      delay + mix + '[a]',
      '-map',
      '0:v:0',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-t',
      String(duration),
      'dub.mp4',
    ],
    c,
  )
  await save('dub.mp4', { audio: true })
}
