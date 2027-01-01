import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { setTimeout as delay } from 'node:timers/promises'
import { outputs, uid, probe } from './system.mjs'
import { validate, registry, adapters, protocols } from './catalog.mjs'

const db = new DatabaseSync(path.join(outputs, 'media.db'))
db.exec(`PRAGMA busy_timeout=8000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS jobs(
 id TEXT PRIMARY KEY,title TEXT,created TEXT,status TEXT,key TEXT UNIQUE,plan TEXT,
 cursor INTEGER DEFAULT 0,error TEXT,lease INTEGER,owner TEXT,cancel INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS assets(
 id TEXT PRIMARY KEY,job TEXT,step TEXT,name TEXT,mime TEXT,size INTEGER,metadata TEXT);
CREATE INDEX IF NOT EXISTS by_job ON assets(job);
CREATE INDEX IF NOT EXISTS by_status ON jobs(status);`)
const sql = (s) => db.prepare(s)
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mov: 'video/quicktime',
  flac: 'audio/flac',
  json: 'application/json',
  srt: 'application/x-subrip',
}
const mime = (name) => types[path.extname(name).slice(1).toLowerCase()]
const asAsset = (a) => ({
  ...a,
  metadata: JSON.parse(a.metadata),
  url: '/api/assets/' + a.id,
})
export function asset(id) {
  const a = sql('SELECT * FROM assets WHERE id=?').get(id)
  if (!a) throw Error('Varlık bulunamadı')
  return asAsset(a)
}
export const location = (a) =>
  path.join(outputs, 'files', a.id + path.extname(a.name))
function persist(job, step, name, type, metadata, file) {
  const id = uid(),
    dest = location({ id, name })
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(file, dest, fs.constants.COPYFILE_EXCL)
  return {
    id,
    job,
    step,
    name,
    mime: type,
    size: fs.statSync(dest).size,
    metadata: JSON.stringify(metadata),
  }
}
function insert(a) {
  sql('INSERT INTO assets VALUES(?,?,?,?,?,?,?)').run(
    a.id,
    a.job,
    a.step,
    a.name,
    a.mime,
    a.size,
    a.metadata,
  )
}
export async function upload(name, bytes) {
  if (
    !name ||
    name.length > 180 ||
    /[\\/:\x00-\x1f]/.test(name) ||
    !mime(name) ||
    /^(application)/.test(mime(name))
  )
    throw Error('Görsel, video veya ses dosyası seçin')
  if (!bytes.length || bytes.length > 256 * 1024 * 1024)
    throw Error('Boyut sınırı 256 MiB')
  const file = path.join(outputs, uid() + path.extname(name))
  fs.writeFileSync(file, bytes)
  try {
    const meta = await measure(file, mime(name), {
      signal: AbortSignal.timeout(30000),
    })
    const type =
      meta.audioOnly && name.endsWith('.webm') ? 'audio/webm' : mime(name)
    const a = persist(null, null, name, type, meta, file)
    insert(a)
    return asAsset(a)
  } finally {
    fs.rmSync(file, { force: true })
  }
}
async function measure(file, type, c) {
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
  const meta = { sha256: hash.digest('hex') }
  if (type.startsWith('image/')) {
    const image = sharp(file, { limitInputPixels: 64000000 })
    const { width, height, format, hasAlpha } = await image.metadata()
    if ('image/' + format !== type) throw Error('Görsel biçimi uyuşmuyor')
    await image.resize(1, 1).toBuffer()
    Object.assign(meta, { width, height, hasAlpha, frames: 1 })
  } else if (/^(audio|video)/.test(type)) {
    const info = await probe(file, c, !!c.cwd)
    const v = info.streams.find(
      (s) => s.codec_type === 'video' && !s.disposition?.attached_pic,
    )
    const audio = info.streams.some((s) => s.codec_type === 'audio')
    if (
      type.startsWith('audio')
        ? !audio
        : !v && !(audio && type === 'video/webm')
    )
      throw Error('Beklenen medya akışı yok')
    Object.assign(meta, {
      duration: Number(info.format.duration) || null,
      audio,
      audioOnly: !v,
      frames: Number(v?.nb_read_frames) || undefined,
      width: v?.width,
      height: v?.height,
    })
  }
  return meta
}
const columns = 'id,title,created,status,cursor,error,cancel'
function details(j) {
  if (!j) throw Error('İş bulunamadı')
  return {
    ...j,
    assets: sql('SELECT * FROM assets WHERE job=? ORDER BY rowid')
      .all(j.id)
      .map(asAsset),
  }
}
export const job = (id) =>
  details(sql('SELECT ' + columns + ' FROM jobs WHERE id=?').get(id))
export function plan(id) {
  const row = sql('SELECT plan FROM jobs WHERE id=?').get(id)
  if (!row) throw Error('İş bulunamadı')
  const result = JSON.parse(row.plan)
  for (const step of result.steps) delete step.version
  return result
}
export function state() {
  return {
    jobs: sql('SELECT ' + columns + ' FROM jobs ORDER BY rowid DESC LIMIT 25')
      .all()
      .map(details),
    inputs: sql(
      'SELECT * FROM assets WHERE job IS NULL ORDER BY rowid DESC LIMIT 100',
    )
      .all()
      .map(asAsset),
    adapters,
    protocols,
  }
}
export function submit(data) {
  const p = validate(data),
    id = uid(),
    json = JSON.stringify(p)
  const result = sql(
    "INSERT INTO jobs(id,title,created,status,key,plan) VALUES(?,?,?,'queued',?,?) ON CONFLICT(key) DO NOTHING",
  ).run(id, p.title, new Date().toISOString(), p.key ?? null, json)
  if (result.changes) return job(id)
  const old = sql('SELECT id,plan FROM jobs WHERE key=?').get(p.key)
  if (old.plan !== json)
    throw Error('İş anahtarı farklı parametrelerle kullanılmış')
  return job(old.id)
}
export function change(id, action) {
  const query = {
    cancel:
      "UPDATE jobs SET cancel=1,status=CASE status WHEN 'queued' THEN 'cancelled' ELSE status END WHERE id=? AND status IN ('queued','running')",
    retry:
      "UPDATE jobs SET cancel=0,error=NULL,status='queued' WHERE id=? AND status IN ('failed','cancelled')",
  }
  if (!Object.hasOwn(query, action) || !sql(query[action]).run(id).changes)
    throw Error('Geçersiz durum geçişi')
  return job(id)
}
function resolveInput(ref, jobId) {
  const m = /^@([a-z][\w-]*)\/(\d+)$/.exec(ref)
  const id = m
    ? sql(
        'SELECT id FROM assets WHERE job=? AND step=? ORDER BY rowid LIMIT 1 OFFSET ?',
      ).get(jobId, m[1], Number(m[2]))?.id
    : ref
  if (!id) throw Error('Adım çıktısı yok: ' + ref)
  return location(asset(id))
}
export async function tick() {
  const owner = uid(),
    now = Date.now()
  // Lost leases are never auto-replayed: a remote step may already have run.
  sql(
    "UPDATE jobs SET status='failed',error='İşlem kesildi. Yeniden deneyin.' WHERE status='running' AND lease<?",
  ).run(now)
  const row =
    sql(`UPDATE jobs SET owner=?,status='running',lease=? WHERE rowid=(
 SELECT rowid FROM jobs WHERE status='queued' AND NOT EXISTS(SELECT 1 FROM jobs WHERE status='running') ORDER BY rowid LIMIT 1) RETURNING *`).get(
      owner,
      now + 90000,
    )
  if (!row) return false
  const { id } = row,
    controller = new AbortController(),
    signal = controller.signal
  const guard = () => {
    if (
      !sql(
        "UPDATE jobs SET lease=? WHERE id=? AND owner=? AND status='running' AND cancel=0",
      ).run(Date.now() + 90000, id, owner).changes
    )
      controller.abort()
  }
  const timer = setInterval(guard, 1000)
  try {
    const steps = JSON.parse(row.plan).steps
    for (let i = row.cursor; i < steps.length; i++) {
      guard()
      signal.throwIfAborted()
      const step = steps[i],
        a = registry.get(step.adapter)
      if (!a?.available || a.version !== step.version)
        throw Error('Adaptör veya sürüm kullanılamıyor')
      const cwd = fs.mkdtempSync(path.join(outputs, 'work-')),
        pending = []
      const file = (name) => {
        if (!/^[\w.-]+$/.test(name) || name.startsWith('.'))
          throw Error('Geçersiz dosya adı')
        return path.join(cwd, name)
      }
      const ctx = {
        cwd,
        file,
        signal: AbortSignal.any([signal, AbortSignal.timeout(1800000)]),
        resolve: (ref) => resolveInput(ref, id),
        async save(name, attrs = {}) {
          ctx.signal.throwIfAborted()
          const type = mime(name)
          if (
            !type ||
            pending.some((f) => f.name === name) ||
            !fs.statSync(file(name)).size
          )
            throw Error('Geçersiz çıktı')
          const meta = await measure(file(name), type, ctx)
          if (
            (attrs.width && attrs.width !== meta.width) ||
            (attrs.height && attrs.height !== meta.height)
          )
            throw Error('Çözünürlük uyuşmuyor')
          if (
            (attrs.frames && attrs.frames !== meta.frames) ||
            (attrs.audio && !meta.audio)
          )
            throw Error('Medya doğrulama hatası')
          pending.push(
            persist(
              id,
              step.id,
              name,
              type,
              { adapter: step.adapter, version: a.version, ...attrs, ...meta },
              file(name),
            ),
          )
        },
      }
      try {
        await a.mod.execute(step.operation, step.params, ctx)
        ctx.signal.throwIfAborted()
        if (!pending.length) throw Error('Çıktı yok')
        db.exec('BEGIN IMMEDIATE')
        try {
          const last = i === steps.length - 1
          if (
            !sql(
              "UPDATE jobs SET cursor=?,status=? WHERE id=? AND owner=? AND status='running' AND cancel=0",
            ).run(i + 1, last ? 'done' : 'running', id, owner).changes
          )
            throw Error('İş durduruldu')
          for (const f of pending) insert(f)
          db.exec('COMMIT')
        } catch (e) {
          db.exec('ROLLBACK')
          throw e
        }
      } catch (e) {
        for (const f of pending) fs.rmSync(location(f), { force: true })
        throw e
      } finally {
        fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 })
      }
    }
  } catch (e) {
    const reason = String(e.message)
      .replaceAll(outputs, '[iş]')
      .replace(/(?:[A-Za-z]:[\\/]|\/home\/)[^\r\n]+/g, '[dosya]')
      .slice(-700)
    sql(
      "UPDATE jobs SET status=CASE cancel WHEN 1 THEN 'cancelled' ELSE 'failed' END,error=CASE cancel WHEN 1 THEN NULL ELSE ? END WHERE id=? AND owner=? AND status='running'",
    ).run(reason, id, owner)
  } finally {
    clearInterval(timer)
  }
  return true
}
export function worker() {
  let busy = false
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      await tick()
    } catch (e) {
      console.error(e.message)
    } finally {
      busy = false
    }
  }, 350)
  return () => clearInterval(timer)
}
export async function wait(id) {
  while (['queued', 'running'].includes(job(id).status)) {
    if (!(await tick())) await delay(250)
  }
  return job(id)
}

