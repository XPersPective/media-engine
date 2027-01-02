import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
const root = path.resolve(import.meta.dirname, '..')

// Narrow only known operations. New adapters and new operations inherit all modules.
const scopes = new Map([
  ['visual-canvas2d/draw', ['image']],
  ['visual-canvas2d/animate', ['image', 'video']],
  ['analysis-ffmpeg/crop', ['image']],
  ['analysis-ffmpeg/frames', ['image', 'video']],
  ['analysis-ffmpeg/slideshow', ['image', 'video']],
  ['analysis-ffmpeg/audio', ['audio']],
  ['audio-foley/ambience', ['audio']],
  ['audio-piper/tts', ['audio']],
  ['audio-edgetts/tts', ['audio']],
])
const all = ['image', 'video', 'audio']
const name = z.string().regex(/^[a-z0-9-]+$/)
export const selection = z.object({
  steps: z
    .array(z.object({ adapter: name, operation: z.string().min(1) }))
    .min(1)
    .max(1000),
  protocol: name.optional(),
})
export const agreement = z
  .object({
    accepted: z.literal(true),
    checks: z.string().trim().min(16).max(2000),
    receipts: z
      .array(z.string().regex(/^[a-f0-9]{32}$/))
      .min(1)
      .max(2048),
  })
  .strict()

export function requiredFiles(request) {
  const { steps, protocol } = selection.parse(request)
  const files = new Set(['protocols/media-common/SKILL.md'])
  const adapters = new Set()
  let story = protocol === 'story-animatic'
  for (const { adapter, operation } of steps) {
    const key = adapter + '/' + operation
    for (const kind of scopes.get(key) ?? all)
      files.add('protocols/media-' + kind + '/SKILL.md')
    adapters.add('adapters/' + adapter + '/SKILL.md')
    if (key === 'visual-canvas2d/film') story = true
  }
  if (protocol) files.add('protocols/' + protocol + '/SKILL.md')
  if (story) {
    files.add('protocols/story-animatic/SKILL.md')
    for (const ref of ['direction', 'acceptance'])
      files.add('protocols/story-animatic/references/' + ref + '.md')
  }
  return [...files, ...adapters]
}

export function documents(request) {
  return requiredFiles(request).map((file) => {
    let text
    try {
      text = fs
        .readFileSync(path.join(root, file), 'utf8')
        .replaceAll('\r\n', '\n')
    } catch {
      throw Error('Zorunlu beceri bulunamadı: ' + file)
    }
    if (
      !text.trim() ||
      (file.endsWith('SKILL.md') &&
        !/^---\nname: .+\ndescription: .+\n[\s\S]*?---\n\s*\S/.test(text))
    )
      throw Error('Zorunlu beceri eksik: ' + file)
    const digest = createHash('sha256')
      .update(file + '\0' + text)
      .digest('hex')
    return { file, text, digest }
  })
}

export function assertCurrent(plan) {
  if (!plan.skills?.accepted || !plan.skills.checks || !plan.skills.versions)
    throw Error(
      'Eski plan. media_skills ile güncel becerileri okuyup yeni iş gönderin.',
    )
  for (const doc of documents(plan))
    if (plan.skills.versions[doc.file] !== doc.digest)
      throw Error(
        'Beceri değişti: ' +
          doc.file +
          '. media_skills ile yeniden okuyup yeni iş gönderin.',
      )
}

// Receipts are issued only with the complete texts. Claim them in the same
// transaction as the job. Only content versions and checks survive in its plan.
export function skillStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS skill_reads(code TEXT PRIMARY KEY, digest TEXT NOT NULL, issued INTEGER NOT NULL)',
  )
  const put = db.prepare('INSERT INTO skill_reads VALUES(?,?,?)')
  const get = db.prepare('SELECT digest FROM skill_reads WHERE code=?')
  const drop = db.prepare('DELETE FROM skill_reads WHERE code=?')
  const clean = db.prepare('DELETE FROM skill_reads WHERE issued < ?')
  const lifetime = 24 * 60 * 60 * 1000
  return {
    issue(request) {
      const docs = documents(request)
      const now = Date.now()
      clean.run(now - lifetime)
      return {
        instructions:
          'Read every applicable text and comply. Return skills with accepted:true, concrete checks and receipts for exactly the required files. Single use within 24 hours.',
        documents: docs.map(({ file, text, digest }) => {
          const receipt = randomBytes(16).toString('hex')
          put.run(receipt, digest, now)
          return { file, text, receipt }
        }),
      }
    },
    claim(request, proof) {
      const { checks, receipts } = agreement.parse(proof)
      const docs = documents(request)
      clean.run(Date.now() - lifetime)
      const supplied = new Set(receipts.map((code) => get.get(code)?.digest))
      const missing = docs.find((d) => !supplied.has(d.digest))
      if (missing || receipts.length !== docs.length)
        throw Error(
          'Eksik, kullanılmış veya eski beceri onayı: ' +
            (missing?.file ?? 'kapsam') +
            '. media_skills ile yeniden okuyun.',
        )
      for (const code of receipts) drop.run(code)
      return {
        accepted: true,
        checks,
        versions: Object.fromEntries(docs.map((d) => [d.file, d.digest])),
      }
    },
  }
}
