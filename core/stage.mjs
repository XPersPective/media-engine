import fs from 'node:fs/promises'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { z } from 'zod'
import { bins, ff, root } from './system.mjs'

const maxDuration = 60
const maxFrames = 720
const dimension = z.number().int().min(16).max(1920)
const fps = z.number().int().min(1).max(60)
const duration = z
  .number()
  .finite()
  .min(1 / 60)
  .max(maxDuration)
const time = z.number().finite().min(0).max(maxDuration)
const coordinate = z.number().finite().min(-10000).max(10000)
const positive = coordinate.positive()
const vector = z.tuple([coordinate, coordinate, coordinate])
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const label = z.string().min(1).max(500)
const script = z
  .array(
    z
      .string()
      .min(1)
      .max(1000)
      .regex(/^[^\r\n]+$/),
  )
  .min(1)
  .max(120)
  .superRefine((lines, ctx) => {
    const films = lines.filter((line) => /^\s*film\b/.test(line))
    const match = films[0]?.match(
      /^\s*film\s+"(?:[^"\\]|\\.)*"\s+(\d+(?:\.\d+)?)\s*s?\s*$/,
    )
    if (
      films.length !== 1 ||
      !match ||
      Number(match[1]) <= 0 ||
      Number(match[1]) > maxDuration
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Provide one film header with an explicit duration of up to 60 seconds',
      })
    }
  })
const shot = z
  .object({
    name: label.optional(),
    t0: time,
    t1: time,
    camFrom: vector,
    camTo: vector,
    lookFrom: vector,
    lookTo: vector,
    lens: positive.optional(),
    fstop: positive.optional(),
  })
  .strict()
  .refine((value) => value.t1 > value.t0, 'Shot end must follow start')
const caption = z
  .object({ t0: time, t1: time, text: label })
  .strict()
  .refine((value) => value.t1 > value.t0, 'Caption end must follow start')
const scene = z
  .object({
    title: label,
    credit: label,
    width: dimension,
    height: dimension,
    fps,
    duration,
    mood: z
      .object({
        preset: label,
        skyTop: color,
        skyHorizon: color,
        fogColor: color,
        fogDensity: z.number().finite().min(0).max(1),
        lampColor: color,
        lampPosition: vector,
        lampHeight: positive,
        rainCount: z.number().int().min(1).max(10000),
        lightningAt: time,
        letterbox: z.number().finite().min(0).max(5),
        warmKey: z.number().finite().min(0).max(10),
      })
      .partial()
      .strict(),
    actors: z
      .object({
        stage: z
          .object({
            width: dimension,
            height: dimension,
            zoom: positive,
            at: coordinate,
            ground: positive,
          })
          .partial()
          .strict(),
        script,
        planeWidth: positive,
        planeHeight: positive,
        planeZ: coordinate,
      })
      .partial()
      .strict(),
    shots: z.array(shot).min(1).max(60),
    captions: z.array(caption).max(120),
  })
  .partial()
  .strict()

export const renderSchema = z.object({
  example: z.literal('yagmurun-altinda').optional(),
  scene: scene.optional(),
  format: z.enum(['png', 'mp4']).default('png'),
  width: dimension.optional(),
  height: dimension.optional(),
  fps: fps.optional(),
  duration: duration.optional(),
  time: time.optional(),
  frames: z.number().int().min(1).max(maxFrames).optional(),
})

const stageDir = path.join(root, 'adapters', 'visual-threejs')
const actorDir = path.join(root, 'adapters', 'visual-charai')
const origin = 'http://media-stage.invalid'
const routes = new Map([
  ['/three_stage.html', [path.join(stageDir, 'three_stage.html'), 'text/html']],
  [
    '/vendor/three.module.js',
    [path.join(stageDir, 'vendor', 'three.module.js'), 'text/javascript'],
  ],
  [
    '/vendor/three.core.js',
    [path.join(stageDir, 'vendor', 'three.core.js'), 'text/javascript'],
  ],
  ['/assets/char.js', [path.join(actorDir, 'char.js'), 'text/javascript']],
  [
    '/assets/char-painted.js',
    [path.join(actorDir, 'char-painted.js'), 'text/javascript'],
  ],
])

export async function renderSettings(params) {
  const base = JSON.parse(
    await fs.readFile(
      path.join(root, 'examples', 'yagmurun-altinda', 'scene.json'),
      'utf8',
    ),
  )
  const custom = params.scene ?? {}
  const cfg = {
    ...base,
    ...custom,
    duration: params.duration ?? custom.duration ?? base.duration,
    fps: params.fps ?? custom.fps ?? base.fps,
    mood: { ...base.mood, ...custom.mood },
    actors: {
      ...base.actors,
      ...custom.actors,
      stage: { ...base.actors.stage, ...custom.actors?.stage },
    },
  }
  const width = params.width ?? cfg.width
  const height = params.height ?? cfg.height
  const format = params.format ?? 'png'
  const totalFrames = Math.max(1, Math.round(cfg.duration * cfg.fps))
  const frames = format === 'png' ? 1 : (params.frames ?? totalFrames)
  const at = params.time ?? Math.min(1.5, cfg.duration / 2)
  if (
    cfg.shots.some(
      (shot, index) => index > 0 && shot.t0 < cfg.shots[index - 1].t1,
    )
  ) {
    throw new Error('Shots must be ordered and may not overlap')
  }
  if (format === 'mp4' && (width % 2 || height % 2))
    throw new Error('MP4 dimensions must be even')
  if (format === 'mp4' && params.time !== undefined)
    throw new Error('Time is available for PNG renders')
  if (format === 'png' && params.frames > 1)
    throw new Error('PNG renders produce one frame')
  if (at >= cfg.duration)
    throw new Error('Time must be earlier than the scene duration')
  if (frames > totalFrames || frames > maxFrames) {
    throw new Error(
      'Frame count exceeds the scene duration or the 720-frame render limit',
    )
  }
  return { cfg, width, height, format, frames, at }
}

export async function renderStageFrames(settings, mode, ctx, destination) {
  const { cfg, format, frames, at } = settings
  const { signal } = ctx
  signal?.throwIfAborted()
  const responses = new Map(
    await Promise.all(
      [...routes].map(async ([url, [source, contentType]]) => [
        url,
        { status: 200, contentType, body: await fs.readFile(source) },
      ]),
    ),
  )
  responses.set('/scene.json', {
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(cfg),
  })

  const args = ['--enable-webgl', '--ignore-gpu-blocklist']
  if (process.platform === 'linux' && process.getuid?.() === 0)
    args.push('--no-sandbox')
  const browser = await puppeteer.launch({
    executablePath: bins.chrome,
    headless: true,
    timeout: 30000,
    protocolTimeout: 60000,
    args,
    signal,
  })
  const closeOnAbort = () => {
    void browser.close().catch(() => {})
  }
  signal?.addEventListener('abort', closeOnAbort, { once: true })
  try {
    signal?.throwIfAborted()
    const page = await browser.newPage()
    await page.setViewport({
      width: cfg.width,
      height: cfg.height,
      deviceScaleFactor: 1,
    })
    await page.setRequestInterception(true)
    page.on('request', (request) => {
      const url = new URL(request.url())
      const response = url.origin === origin && responses.get(url.pathname)
      void (response ? request.respond(response) : request.abort()).catch(
        () => {},
      )
    })
    let pageError
    page.on('pageerror', (error) => {
      pageError ??= error
    })
    try {
      await page.goto(origin + '/three_stage.html?mode=' + mode, {
        waitUntil: 'load',
        timeout: 30000,
      })
      await page.waitForFunction(() => window.PIPELINE_READY === true, {
        timeout: 30000,
      })
    } catch (error) {
      throw pageError ?? error
    }
    if (pageError) throw pageError
    if (mode === 'three') {
      await page.addStyleTag({
        content: '#gl, #ov { width: 100%; height: 100%; }',
      })
    }
    const diagnostics = await page.evaluate(() => window.CHAR_PROBLEMS)
    if (diagnostics.length)
      throw new Error('CharPainted script: ' + diagnostics.join('; '))

    for (let i = 0; i < frames; i++) {
      signal?.throwIfAborted()
      const seconds = format === 'png' ? at : i / cfg.fps
      if (mode === 'export_char') {
        const frame = await page.evaluate((t) => {
          window.PIPELINE.renderAt(t)
          return window.PIPELINE.framePNG()
        }, seconds)
        await fs.writeFile(destination(i), Buffer.from(frame, 'base64'))
      } else {
        await page.evaluate((t) => window.PIPELINE.renderAt(t), seconds)
        await page.screenshot({ path: destination(i), type: 'png' })
      }
      if (pageError) throw pageError
    }
  } finally {
    signal?.removeEventListener('abort', closeOnAbort)
    await browser.close()
  }
}

export function frameName(i) {
  return 'f_' + String(i).padStart(4, '0') + '.png'
}

export async function withFrameDirectory(ctx, callback) {
  const directory = await fs.mkdtemp(path.join(ctx.cwd, 'frames-'))
  try {
    return await callback(directory)
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
}

export async function saveRender(settings, source, ctx, start = 0) {
  const { cfg, width, height, frames, at, format } = settings
  const name = format === 'png' ? 'frame.png' : 'render.mp4'
  const destination = ctx.file(name)
  const scale = ['-vf', 'scale=' + width + ':' + height + ':flags=lanczos']
  if (format === 'png') {
    const first = source.replace('%04d', String(start).padStart(4, '0'))
    if (
      first.endsWith('.png') &&
      width === cfg.width &&
      height === cfg.height
    ) {
      await fs.copyFile(first, destination)
    } else {
      await ff(
        ['-i', first, ...scale, '-frames:v', '1', '-update', '1', destination],
        ctx,
      )
    }
  } else {
    await ff(
      [
        '-framerate',
        String(cfg.fps),
        '-start_number',
        String(start),
        '-i',
        source,
        '-frames:v',
        String(frames),
        ...scale,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-movflags',
        '+faststart',
        destination,
      ],
      ctx,
    )
  }
  return ctx.save(name, {
    width,
    height,
    frames,
    ...(format === 'png'
      ? { time: at }
      : { fps: cfg.fps, duration: frames / cfg.fps }),
  })
}

export async function browserRender(mode, params, ctx) {
  const settings = await renderSettings(params)
  return withFrameDirectory(ctx, async (directory) => {
    await renderStageFrames(settings, mode, ctx, (i) =>
      path.join(directory, frameName(i)),
    )
    return saveRender(settings, path.join(directory, 'f_%04d.png'), ctx)
  })
}
