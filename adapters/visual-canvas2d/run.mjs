import { z } from 'zod'
import puppeteer from 'puppeteer-core'
import { bins, root, ff } from '../../core/system.mjs'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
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
  })
  .strict()
const drawing = z
  .object({
    view: z.string().regex(/^[a-z0-9_-]{1,40}$/),
    paths: z.array(layer).max(256).default([]),
    strokes: z.array(stroke).max(100).default([]),
    frames: z.number().int().positive().max(3600).default(1),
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
export const needs = ['chrome', 'ffmpeg', 'ffprobe']
export const operations = {
  draw: scene.extend({ format: z.enum(['jpg', 'png', 'webp']).default('png') }),
  animate: scene.extend({ fps: z.number().int().min(1).max(60).default(24) }),
}
export async function execute(op, p, c) {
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
    for (const name of ['core', 'studio', 'cels'])
      await page.addScriptTag({
        path: path.join(root, 'engines/canvas2d', name + '.js'),
      })
    await page.evaluate(
      ({ width, height, background, material }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        window.paint = (d) => {
          ctx.clearRect(0, 0, width, height)
          if (background) {
            ctx.fillStyle = background
            ctx.fillRect(0, 0, width, height)
          }
          for (const layer of d.paths) {
            const shape = new Path2D(layer.d)
            if (layer.fill) {
              ctx.fillStyle = layer.fill
              ctx.fill(shape)
            }
            if (layer.stroke) {
              ctx.lineWidth = layer.width
              ctx.strokeStyle = layer.stroke
              ctx.stroke(shape)
            }
          }
          if (d.strokes.length) drawCel(ctx, compileCel(d), { material })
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
      const data = Buffer.from(
        await page.evaluate((d) => window.paint(d), d),
        'base64',
      )
      const name =
        String(index + 1).padStart(4, '0') +
        '-' +
        d.view +
        '.' +
        (p.format || 'png')
      if (!video) {
        await sharp(data).toFormat(p.format).toFile(c.file(name))
        await c.save(name, { view: d.view, origin: 'generated' })
      } else {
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
