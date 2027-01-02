import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { root, read, bins } from './system.mjs'
import { agreement, documents } from './skills.mjs'
export const adapters = [],
  protocols = [],
  registry = new Map()
for (const id of fs.readdirSync(path.join(root, 'adapters'))) {
  if (!/^[a-z0-9-]+$/.test(id)) continue
  const dir = path.join(root, 'adapters', id)
  try {
    const manifest = read(path.join(dir, 'adapter.json'))
    if (manifest.id !== id || !manifest.version)
      throw Error('Manifest kimliği/sürümü geçersiz')
    const entry = path.join(dir, 'run.mjs')
    if (!fs.existsSync(entry) || manifest.status === 'slot')
      throw Error('Çalıştırıcı henüz yok')
    const mod = await import(pathToFileURL(entry))
    for (const operation of Object.keys(mod.operations))
      documents({ steps: [{ adapter: id, operation }] })
    const missing = mod.needs.filter((key) => !bins[key])
    if (process.env.MEDIA_OFFLINE === '1' && manifest.cost !== 'free-local')
      missing.push('ağ kapalı')
    const reason = missing.length ? 'Eksik: ' + missing.join(', ') : ''
    const item = {
      id,
      version: manifest.version,
      cost: manifest.cost,
      kind: manifest.kind,
      skill: 'adapters/' + id + '/SKILL.md',
      available: !reason,
      reason,
      operations: Object.keys(mod.operations),
    }
    adapters.push(item)
    registry.set(id, { ...item, mod })
  } catch (e) {
    adapters.push({ id, available: false, reason: e.message, operations: [] })
  }
}
for (const id of fs.readdirSync(path.join(root, 'protocols'))) {
  if (!/^[a-z0-9-]+$/.test(id)) continue
  const dir = path.join(root, 'protocols', id)
  if (fs.existsSync(path.join(dir, 'SKILL.md')))
    protocols.push({
      id,
      files: fs
        .readdirSync(dir, { recursive: true })
        .map((x) => x.replaceAll('\\', '/'))
        .filter((x) => /\.(md|json)$/.test(x)),
    })
}
export function protocol(id, file = 'SKILL.md') {
  if (!protocols.find((x) => x.id === id)?.files.includes(file))
    throw Error('Protokol bulunamadı')
  return {
    id,
    file,
    text: fs.readFileSync(path.join(root, 'protocols', id, file), 'utf8'),
  }
}
export function describe(id) {
  const adapter = registry.get(id)
  if (!adapter) throw Error('Adaptör yok')
  return Object.fromEntries(
    Object.entries(adapter.mod.operations).map(([op, s]) => [
      op,
      zodToJsonSchema(s.strict(), { $refStrategy: 'none' }),
    ]),
  )
}
export const jobSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    key: z
      .string()
      .regex(/^[\w-]{1,80}$/)
      .optional(),
    protocol: z.string().optional(),
    skills: agreement.describe(
      'Read media_skills first. Accept the current documents with their receipts and a job-specific check plan.',
    ),
    steps: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/),
            adapter: z.string(),
            operation: z.string(),
            params: z.record(z.unknown()),
          })
          .strict(),
      )
      .min(1)
      .max(1000),
  })
  .strict()
export function validate(data) {
  if (Buffer.byteLength(JSON.stringify(data)) > 8 * 1024 * 1024)
    throw Error('İş 8 MiB sınırını aşıyor')
  const job = jobSchema.parse(data),
    seen = new Set()
  if (job.protocol) protocol(job.protocol)
  for (const step of job.steps) {
    const a = registry.get(step.adapter)
    if (!a?.available)
      throw Error(step.adapter + ' kullanılamıyor ' + (a?.reason || ''))
    if (!Object.hasOwn(a.mod.operations, step.operation))
      throw Error('İşlem desteklenmiyor')
    if (seen.has(step.id)) throw Error('Yinelenen adım')
    step.params = a.mod.operations[step.operation].strict().parse(step.params)
    step.version = a.version
    seen.add(step.id)
  }
  return job
}
