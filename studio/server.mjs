import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import { connect, promptFor, answer } from './media.mjs'
import { request, options, callProvider } from './providers.mjs'

const home = path.join(os.homedir(), '.media-engine-studio')
const staticFiles = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
}
const uuid = z.string().uuid()
const maxFile = 5 * 1024 * 1024
async function body(req, max = 256000) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) throw Error('Dosya veya istek çok büyük.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
async function jsonBody(req, schema) {
  if (!req.headers['content-type']?.startsWith('application/json'))
    throw Error('JSON gerekli.')
  return schema.parse(JSON.parse((await body(req)).toString()))
}
export async function startStudio({
  port = 4184,
  directory = home,
  provider = callProvider,
  discover = options,
  onShutdown,
} = {}) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const token = randomBytes(32).toString('hex')
  const db = new DatabaseSync(path.join(directory, 'projects.sqlite'))
  db.exec(`PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,project TEXT NOT NULL,data TEXT NOT NULL,jobId TEXT);
 CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY,project TEXT NOT NULL,data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS by_project ON messages(project);`)
  const sql = (q) => db.prepare(q)
  const projectList = () =>
    sql('SELECT id,name FROM projects ORDER BY rowid DESC').all()
  const messages = (id) =>
    sql('SELECT id,data,jobId FROM messages WHERE project=? ORDER BY rowid')
      .all(id)
      .map((m) => ({ id: m.id, ...JSON.parse(m.data), jobId: m.jobId }))
  const uploads = (id) =>
    sql('SELECT data FROM uploads WHERE project=? ORDER BY rowid')
      .all(id)
      .map((m) => JSON.parse(m.data))
  const sessions = new Map(),
    locks = new Set(),
    doneJobs = new Map()
  const projectDir = (id) => path.join(directory, 'projects', uuid.parse(id))
  const workspace = path.join(directory, 'cli')
  fs.mkdirSync(workspace, { recursive: true, mode: 0o700 })
  async function client(id) {
    const cached = sessions.get(id)
    if (cached && !(await cached).closed) return cached
    const next = connect(projectDir(id))
    sessions.set(id, next)
    try {
      return await next
    } catch (e) {
      sessions.delete(id)
      throw e
    }
  }
  async function jobs(media, history, projectId) {
    const output = []
    for (const { jobId } of history.filter((m) => m.jobId).reverse()) {
      const cacheKey = projectId + '/' + jobId
      if (doneJobs.has(cacheKey)) {
        output.push(doneJobs.get(cacheKey))
        continue
      }
      const j = await media.tool('media_status', { id: jobId })
      while (j.assets.length < j.total) {
        const more = await media.tool('media_status', {
          id: jobId,
          offset: j.assets.length,
        })
        if (!more.assets.length) break
        j.assets.push(...more.assets)
      }
      if (['done', 'failed', 'cancelled'].includes(j.status))
        doneJobs.set(cacheKey, j)
      output.push(j)
    }
    return output
  }
  async function* fileStream(media, id, size) {
    let offset = 0
    while (offset < size) {
      const part = await media.tool('media_read', { id, offset, limit: 524288 })
      if (part.next <= offset) throw Error('Dosya okunamadı.')
      offset = part.next
      yield Buffer.from(part.base64, 'base64')
    }
  }
  let cachedOptions
  const server = createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
      })
      res.end(JSON.stringify(data))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=()')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    try {
      const host = '127.0.0.1:' + server.address().port
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        return json({ error: 'Yerel erişim gerekli.' }, 403)
      const url = new URL(req.url, 'http://' + host),
        route = url.pathname
      if (req.method === 'GET' && Object.hasOwn(staticFiles, route)) {
        const [file, type] = staticFiles[route]
        res.setHeader('Content-Type', type + '; charset=utf-8')
        return res.end(
          fs.readFileSync(path.join(import.meta.dirname, 'public', file)),
        )
      }
      const auth = Buffer.from(req.headers.authorization || ''),
        required = Buffer.from('Bearer ' + token)
      if (auth.length !== required.length || !timingSafeEqual(auth, required))
        return json({ error: 'Kişisel stüdyo bağlantısını yeniden aç.' }, 401)
      if (
        req.headers['sec-fetch-site'] &&
        req.headers['sec-fetch-site'] !== 'same-origin'
      )
        return json({ error: 'Erişim reddedildi.' }, 403)
      if (req.method === 'GET' && route === '/api/state') {
        if (!cachedOptions || Date.now() > cachedOptions.until)
          cachedOptions = {
            until: Date.now() + 30000,
            value: discover(workspace),
          }
        return json({ ...(await cachedOptions.value), projects: projectList() })
      }
      if (req.method === 'POST' && route === '/api/shutdown') {
        json({ ok: true })
        setTimeout(async () => {
          await close()
          if (onShutdown) onShutdown()
        }, 80)
        return
      }
      if (req.method === 'POST' && route === '/api/projects') {
        const { name } = await jsonBody(
          req,
          z.object({ name: z.string().trim().min(1).max(100) }).strict(),
        )
        const id = randomUUID()
        sql('INSERT INTO projects VALUES(?,?)').run(id, name)
        return json({ name, id }, 201)
      }
      const m = route.match(
        /^\/api\/projects\/([0-9a-f-]+)(?:\/(upload|chat|approve|assets)(?:\/([0-9a-f-]+))?)?$/,
      )
      const project = m && sql('SELECT * FROM projects WHERE id=?').get(m[1])
      if (!project) return json({ error: 'Proje bulunamadı.' }, 404)
      const { id } = project,
        action = m[2],
        history = messages(id)
      const media = await client(id)
      if (req.method === 'GET' && !action)
        return json({
          ...project,
          messages: history,
          jobs: await jobs(media, history, id),
          inputs: uploads(id),
        })
      if (req.method === 'GET' && action === 'assets') {
        if (!m[3]) return json({ error: 'İşlem yok.' }, 404)
        const fileId = uuid.parse(m[3])
        const { asset } = await media.tool('media_read', {
          id: fileId,
          limit: 0,
        })
        res.setHeader('Content-Type', asset.mime)
        res.setHeader('Content-Length', asset.size)
        return await pipeline(
          Readable.from(fileStream(media, fileId, asset.size)),
          res,
        )
      }
      if (req.method !== 'POST' || m[3])
        return json({ error: 'İşlem yok.' }, 404)
      if (action === 'upload') {
        const name = z
          .string()
          .min(1)
          .max(180)
          .parse(url.searchParams.get('name'))
        const bytes = await body(req, maxFile)
        const asset = await media.tool('media_import', {
          name,
          base64: bytes.toString('base64'),
        })
        sql('INSERT INTO uploads VALUES(?,?,?)').run(
          asset.id,
          id,
          JSON.stringify(asset),
        )
        return json(asset, 201)
      }
      if (locks.has(id))
        return json({ error: 'Bu projede işlem devam ediyor.' }, 409)
      locks.add(id)
      try {
        if (action === 'chat') {
          const p = await jsonBody(req, request)
          const files = uploads(id)
          const attachments = p.attachments.map((ref) => {
            const asset = files.find((a) => a.id === ref)
            if (!asset) throw Error('Bu dosya projede yok.')
            return asset
          })
          const current = {
            role: 'user',
            text: p.text,
            attachments: attachments.map(({ id, name, mime }) => ({
              id,
              name,
              mime,
            })),
          }
          const images = []
          if (!['pool', 'opencode'].includes(p.provider)) {
            for (const a of attachments.filter((a) =>
              a.mime.startsWith('image/'),
            ))
              images.push(await media.tool('media_preview', { id: a.id }))
          }
          const results = await jobs(media, history, id)
          const bundle = await media.readSkills()
          const prompt = promptFor(media, history, current, [
            ...files,
            ...results.flatMap((j) => j.assets),
          ], bundle)
          const projectWorkspace = path.join(projectDir(id), 'cli')
          fs.mkdirSync(projectWorkspace, { recursive: true, mode: 0o700 })
          const raw = await provider(p, prompt, images, projectWorkspace)
          const response = {
            role: 'assistant',
            provider: p.provider,
            ...answer(raw, media, bundle),
          }
          const insert = sql(
            'INSERT INTO messages(id,project,data) VALUES(?,?,?)',
          )
          const reply = randomUUID()
          db.exec('BEGIN IMMEDIATE')
          try {
            insert.run(
              randomUUID(),
              id,
              JSON.stringify({ ...current, attachments }),
            )
            insert.run(reply, id, JSON.stringify(response))
            db.exec('COMMIT')
          } catch (e) {
            db.exec('ROLLBACK')
            throw e
          }
          return json({ id: reply })
        }
        if (action === 'approve') {
          const { messageId } = await jsonBody(
            req,
            z.object({ messageId: uuid }).strict(),
          )
          const msg = history.find(
            (x) => x.id === messageId && x.role === 'assistant' && x.plan,
          )
          if (!msg) throw Error('Onaylanabilir bir plan bulunamadı.')
          if (msg.jobId) return json({ id: msg.jobId })
          const result = await media.tool('media_submit', {
            ...msg.plan,
            key: messageId,
          })
          sql('UPDATE messages SET jobId=? WHERE id=? AND project=?').run(
            result.id,
            messageId,
            id,
          )
          return json({ id: result.id })
        }
        return json({ error: 'İşlem yok.' }, 404)
      } finally {
        locks.delete(id)
      }
    } catch (e) {
      if (res.headersSent) return res.destroy()
      const error =
        e instanceof z.ZodError || e instanceof SyntaxError
          ? 'İstek biçimi geçersiz.'
          : e.code
            ? 'Yerel işlem tamamlanamadı.'
            : e.name === 'TimeoutError'
              ? 'İşlem süresi doldu.'
              : e.message.slice(0, 500)
      return json({ error }, 400)
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  let stopping = false
  async function close() {
    if (stopping) return
    stopping = true
    await new Promise((resolve) => server.close(resolve))
    await Promise.allSettled(
      [...sessions.values()].map(async (s) => (await s).close()),
    )
    db.close()
  }
  return { base, token, close }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const app = await startStudio({
    port: Number(process.env.STUDIO_PORT || 4184),
    onShutdown: () => process.exit(0),
  })
  const launcher = path.join(home, 'open.html')
  const url = app.base + '/#token=' + app.token
  fs.writeFileSync(
    launcher,
    '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Media Studio</title><meta http-equiv="refresh" content="0;url=' +
      url +
      '"><a href="' +
      url +
      '">Kişisel stüdyoyu aç</a></html>',
    { mode: 0o600 },
  )
  console.log(
    'Media Studio · ' +
      app.base +
      '\nÖzel giriş bağlantın: ' +
      pathToFileURL(launcher).href,
  )
  const shutdown = async () => {
    await app.close()
    process.exit(0)
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

