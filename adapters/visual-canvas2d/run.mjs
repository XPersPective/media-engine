import { z } from 'zod'
import puppeteer from 'puppeteer-core'
import { outputs, bins, root, ff } from '../../core/system.mjs'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { spawnSync } from 'node:child_process'
const color = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/)
const width = z.number().positive().max(200).default(2)
const stroke = z
  .object({
    id: z.string().min(1),
    points: z
      .array(
        z.tuple([
          z.number().min(-4096).max(4096),
          z.number().min(-4096).max(4096),
        ]),
      )
      .min(2)
      .max(200),
    close: z.boolean().optional(),
    width,
    color: color.optional(),
  })
  .strict()
const layer = z
  .object({
    d: z.string().min(1).max(10000).describe('SVG path data in canvas pixels'),
    fill: color.optional(),
    stroke: color.optional(),
    width,
    opacity: z.number().min(0).max(1).optional(),
  })
  .strict()
const camera = z
  .object({
    startZoom: z.number().min(0.5).max(4).default(1),
    endZoom: z.number().min(0.5).max(4).default(1),
    startX: z.number().min(-2048).max(2048).default(0),
    endX: z.number().min(-2048).max(2048).default(0),
    startY: z.number().min(-2048).max(2048).default(0),
    endY: z.number().min(-2048).max(2048).default(0),
  })
  .strict()
const drawing = z
  .object({
    view: z.string().regex(/^[a-z0-9_-]{1,40}$/),
    paths: z.array(layer).max(256).default([]),
    strokes: z.array(stroke).max(100).default([]),
    frames: z.number().int().positive().max(3600).default(1),
    camera: camera.optional(),
  })
  .strict()
const side = z.number().int().min(16).max(4096).multipleOf(2).default(768)
const scene = z.object({
  width: side,
  height: side,
  background: color.optional(),
  material: z.enum(['ink', 'pencil']).default('ink'),
  drawings: z.array(drawing).min(1).max(1000),
})
// The story-animatic path: author a self-contained film.html that embeds the
// engine stack, then render it with export.cjs (which runs the quality gate).
const film = z.object({
  html: z.string().min(500).describe('Self-contained film.html source (embeds engines/canvas2d/core.js, studio.js, cels.js, cinema.js)'),
  audio: z.string().optional().describe('Audio mix file path for --audio='),
  video: z.boolean().default(true),
})
export const needs = ['chrome', 'ffmpeg', 'ffprobe']
export const operations = {
  draw: scene.extend({ format: z.enum(['jpg', 'png', 'webp']).default('png') }),
  animate: scene.extend({ fps: z.number().int().min(1).max(60).default(24) }),
  film,
}
async function renderFilm(p, c) {
  c.signal.throwIfAborted()
  const dir = path.join(c.cwd, 'film-out')
  const filmPath = path.join(c.cwd, 'film.html')
  // Point engine script srcs at the real engine files: export.cjs inlines
  // them into the delivered film, so the artifact survives being copied.
  const html = p.html.replace(
    /src=["']([^"']*?engines[\\/]canvas2d[\\/]([\w.-]+\.js))["']/g,
    (_m, _src, file) =>
      'src="' + path.join(root, 'engines', 'canvas2d', file).split(path.sep).join('/') + '"',
  )
  fs.writeFileSync(filmPath, html, 'utf8')
  const args = [
    path.join(root, 'adapters', 'visual-canvas2d', 'export.cjs'),
    filmPath,
    dir,
    '--skills=-',
  ]
  if (p.video !== false) args.push('--video')
  if (p.audio) args.push('--audio=' + c.resolve(p.audio))
  const r = spawnSync(process.execPath, args, {
    cwd: c.cwd,
    input: JSON.stringify(c.exportGrant),
    env: {...process.env, MEDIA_HOME: outputs},
    encoding: 'utf8',
    windowsHide: true,
  })
  if (r.status !== 0)
    throw new Error(
      'Film render başarısız: ' +
        String((r.stdout || '') + (r.stderr || '')).slice(0, 900),
    )
  const produced = path.join(dir, 'film.mp4')
  if (!fs.existsSync(produced)) throw new Error('Film üretilmedi')
  fs.copyFileSync(produced, c.file('film.mp4'))
  await c.save('film.mp4', { origin: 'generated' })
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue
    const poster = path.join(dir, e.name, 'hero.png')
    if (!fs.existsSync(poster)) continue
    fs.copyFileSync(poster, c.file('poster.png'))
    await c.save('poster.png', { origin: 'generated' })
    break
  }
  for (const report of ['manifest.json', 'motion-review.json']) {
    fs.copyFileSync(path.join(dir, report), c.file(report))
    await c.save(report)
  }
}

export async function execute(op, p, c) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(c, 'visual-canvas2d', op, p)
  if (op === 'film') return renderFilm(p, c)
  const video = op === 'animate',
    frames = p.drawings.reduce((n, d) => n + d.frames, 0)
  if (
    (video && frames > 3600) ||
    p.drawings.some((d) => !d.paths.length && !d.strokes.length)
  )
    throw Error('Boş çizim veya 3600 kare sınırı')
  if (
    (video || p.format === 'jpg') &&
    (!p.background || p.background.length !== 7)
  )
    throw Error('JPEG ve MP4 için opak arka plan gerekli')
  const browser = await puppeteer.launch({
    executablePath: bins.chrome,
    headless: true,
    signal: c.signal,
  })
  try {
    const page = await browser.newPage()
    for (const name of ['core', 'studio', 'cels', 'cinema'])
      await page.addScriptTag({
        path: path.join(root, 'engines/canvas2d', name + '.js'),
      })
    await page.evaluate(
      ({ width, height, background, material }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        window.paint = (d, progress = 0) => {
          ctx.clearRect(0, 0, width, height)
          if (background) {
            ctx.fillStyle = background
            ctx.fillRect(0, 0, width, height)
          }
          ctx.save()
          if (d.camera) {
            const cam = d.camera
            const u =
              progress < 0.5
                ? 4 * progress * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 3) / 2
            const zoom = cam.startZoom + (cam.endZoom - cam.startZoom) * u
            const tx = cam.startX + (cam.endX - cam.startX) * u
            const ty = cam.startY + (cam.endY - cam.startY) * u
            ctx.translate(width / 2 + tx, height / 2 + ty)
            ctx.scale(zoom, zoom)
            ctx.translate(-width / 2, -height / 2)
          }
          for (const layer of d.paths) {
            ctx.save()
            if (layer.opacity !== undefined) ctx.globalAlpha = layer.opacity
            const shape = new Path2D(layer.d)
            if (layer.fill) {
              ctx.fillStyle = layer.fill
              ctx.fill(shape)
            }
            if (layer.stroke) {
              ctx.lineCap = 'round'
              ctx.lineJoin = 'round'
              ctx.lineWidth = layer.width
              ctx.strokeStyle = layer.stroke
              ctx.stroke(shape)
            }
            ctx.restore()
          }
          if (d.strokes.length) drawCel(ctx, compileCel(d), { material })
          ctx.restore()
          return canvas.toDataURL().split(',')[1]
        }
      },
      {
        width: p.width,
        height: p.height,
        background: p.background,
        material: p.material,
      },
    )
    let frame = 0
    for (const [index, d] of p.drawings.entries()) {
      c.signal.throwIfAborted()
      const name =
        String(index + 1).padStart(4, '0') +
        '-' +
        d.view +
        '.' +
        (p.format || 'png')
      if (!video) {
        const data = Buffer.from(
          await page.evaluate((d) => window.paint(d, 0), d),
          'base64',
        )
        await sharp(data).toFormat(p.format).toFile(c.file(name))
        await c.save(name, { view: d.view, origin: 'generated' })
      } else if (d.camera && d.frames > 1) {
        for (let i = 0; i < d.frames; i++) {
          c.signal.throwIfAborted()
          const progress = i / (d.frames - 1)
          const data = Buffer.from(
            await page.evaluate(([d, progress]) => window.paint(d, progress), [
              d,
              progress,
            ]),
            'base64',
          )
          fs.writeFileSync(c.file('f' + frame++ + '.png'), data)
        }
      } else {
        const data = Buffer.from(
          await page.evaluate((d) => window.paint(d, 0), d),
          'base64',
        )
        const first = 'f' + frame + '.png'
        fs.writeFileSync(c.file(first), data)
        frame++
        for (let i = 1; i < d.frames; i++)
          fs.linkSync(c.file(first), c.file('f' + frame++ + '.png'))
      }
    }
  } finally {
    await browser.close()
  }
  if (video) {
    await ff(
      [
        '-framerate',
        String(p.fps),
        '-i',
        'f%d.png',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        'film.mp4',
      ],
      c,
    )
    await c.save('film.mp4', { frames })
  }
}
