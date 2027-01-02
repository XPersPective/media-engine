import { createServer } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import yazl from 'yazl'
import { root } from './system.mjs'
import {
  state,
  skills,
  submit,
  job,
  asset,
  location,
  change,
  upload,
  worker,
  plan,
} from './engine.mjs'
import { describe, protocol } from './catalog.mjs'
const staticFiles = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
}
async function body(req, max) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) throw Error('Dosya çok büyük')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
export function zip(id) {
  const j = job(id),
    z = new yazl.ZipFile()
  z.addBuffer(Buffer.from(JSON.stringify(j, null, 2)), 'manifest.json')
  for (const a of j.assets) z.addFile(location(a), a.step + '/' + a.name)
  z.on('error', (e) => z.outputStream.destroy(e))
  z.end()
  return z.outputStream
}
export function serve(port = 4183, { onShutdown } = {}) {
  const server = createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
      })
      res.end(JSON.stringify(data))
    }
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    )
    try {
      const host = req.headers.host
      if (
        !['127.0.0.1', 'localhost'].some(
          (h) => host === h + ':' + server.address().port,
        ) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host) ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return json({ error: 'Yalnız yerel erişim' }, 403)
      const url = new URL(req.url, 'http://' + host),
        p = url.pathname
      if (req.method === 'GET') {
        if (Object.hasOwn(staticFiles, p)) {
          const [file, type] = staticFiles[p]
          res.setHeader('Content-Type', type + '; charset=utf-8')
          return res.end(fs.readFileSync(path.join(root, 'ui', file)))
        }
        if (p === '/api/state') return json(state())
        let m
        if ((m = p.match(/^\/api\/adapters\/([\w-]+)$/)))
          return json(describe(m[1]))
        if ((m = p.match(/^\/api\/protocols\/([\w-]+)$/)))
          return json(protocol(m[1], url.searchParams.get('file') || undefined))
        if ((m = p.match(/^\/api\/jobs\/([\w-]+)(\/zip|\/plan)?$/))) {
          if (m[2] === '/zip') {
            const stream = zip(m[1])
            res.setHeader('Content-Type', 'application/zip')
            res.setHeader(
              'Content-Disposition',
              'attachment; filename="' + m[1] + '.zip"',
            )
            return await pipeline(stream, res)
          }
          return json(m[2] ? plan(m[1]) : job(m[1]))
        }
        if ((m = p.match(/^\/api\/assets\/([\w-]+)$/))) {
          const a = asset(m[1]),
            range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
          const start = range ? Number(range[1]) : 0,
            end = range?.[2]
              ? Math.min(a.size - 1, Number(range[2]))
              : a.size - 1
          if (start > end) {
            res.writeHead(416)
            return res.end()
          }
          res.setHeader('Content-Type', a.mime)
          res.setHeader('Accept-Ranges', 'bytes')
          res.setHeader('Content-Length', end - start + 1)
          res.setHeader(
            'Content-Disposition',
            (url.searchParams.has('download') ? 'attachment' : 'inline') +
              "; filename*=UTF-8''" +
              encodeURIComponent(a.name),
          )
          if (range) {
            res.statusCode = 206
            res.setHeader(
              'Content-Range',
              'bytes ' + start + '-' + end + '/' + a.size,
            )
          }
          return await pipeline(
            fs.createReadStream(location(a), { start, end }),
            res,
          )
        }
      }
      if (req.method === 'POST') {
        if (p === '/api/shutdown') {
          json({ ok: true })
          setTimeout(() => {
            server.close(() => {
              if (onShutdown) onShutdown()
            })
          }, 80)
          return
        }
        if (p === '/api/upload')
          return json(
            await upload(
              url.searchParams.get('name'),
              await body(req, 256 * 1024 * 1024),
            ),
            201,
          )
        if (p === '/api/skills')
          return json(
            skills(JSON.parse((await body(req, 8 * 1024 * 1024)).toString())),
          )
        if (p === '/api/jobs')
          return json(
            submit(JSON.parse((await body(req, 8 * 1024 * 1024)).toString())),
            202,
          )
        const m = p.match(/^\/api\/jobs\/([\w-]+)\/(cancel|retry)$/)
        if (m) return json(change(m[1], m[2]))
      }
      json({ error: 'Bulunamadı' }, 404)
    } catch (e) {
      if (res.headersSent) return res.destroy()
      json(
        {
          error: e.code
            ? 'Dosya veya işlem kullanılamıyor'
            : e.message.slice(0, 500),
        },
        400,
      )
    }
  })
  const stop = worker()
  server.on('close', stop)
  return server.listen(port, '127.0.0.1')
}
