import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { spawnSync } from 'node:child_process'

const home = (process.env.MEDIA_HOME = fs.mkdtempSync(
  path.join(os.tmpdir(), 'skill-test-'),
))
const { skills, submit, change, job, tick } = await import('../core/engine.mjs')
const { registry, adapters } = await import('../core/catalog.mjs')
const { requiredFiles, documents } = await import('../core/skills.mjs')
const { answer } = await import('../studio/media.mjs')
assert.equal((await import('../core/system.mjs')).outputs, home)
const db = new DatabaseSync(path.join(home, 'media.db'))
after(() => db.close())
const sound = {
  id: 'a',
  adapter: 'audio-foley',
  operation: 'ambience',
  params: { seconds: 0.2 },
}
const scope = { title: 'Test', steps: [sound] }
const accept = (bundle) => ({
  accepted: true,
  checks: 'Verify decoded WAV duration against 0.2 s.',
  receipts: bundle.documents.map((d) => d.receipt),
})
const ready = () => ({ ...scope, skills: accept(skills(scope)) })

test('every adapter has local instructions, new adapters default to all modules, missing files fail closed', async () => {
  for (const { id } of adapters) {
    const steps = [{ adapter: id, operation: 'future' }]
    assert.equal(documents({ steps }).length, 5)
    const mod = registry.get(id)?.mod
    if (mod) await assert.rejects(mod.execute('fake', {}, {}), /media_skills/)
  }
  const future = { steps: [{ adapter: 'future', operation: 'new' }] }
  assert.equal(requiredFiles(future).length, 5)
  assert.throws(() => documents(future), /bulunamadı/)
  assert.throws(() =>
    skills({ steps: [{ adapter: '../foo', operation: 'x' }] }),
  )
  assert.throws(() => skills({ ...scope, protocol: '../foo' }))
  const film = {
    steps: [sound, { adapter: 'visual-canvas2d', operation: 'film' }, sound],
  }
  const files = skills(film).documents.map((d) => d.file)
  assert.equal(files.length, 9)
  assert.ok(files.includes('protocols/story-animatic/references/acceptance.md'))
  assert.ok(files.includes('protocols/story-animatic/references/direction.md'))
  assert.ok(files.includes('protocols/media-video/SKILL.md'))
  assert.ok(files.includes('protocols/media-audio/SKILL.md'))
  assert.equal(new Set(files).size, files.length)
})
test('receipt scope, expiry, explicit consent, mixed jobs, one-use and atomic rollback', () => {
  const req = ready()
  const { receipts } = req.skills
  const bad = (overrides) =>
    submit({ ...req, skills: { ...req.skills, ...overrides } })
  assert.throws(() => submit(scope), /media_skills/)
  assert.throws(() => bad({ accepted: false }))
  assert.throws(() => bad({ checks: ' ' }))
  assert.throws(() => bad({ receipts: receipts.slice(1) }), /media-common/)
  assert.throws(
    () => bad({ receipts: [receipts[0], receipts[1], receipts[1]] }),
    /audio-foley/,
  )
  assert.throws(
    () => bad({ receipts: [...receipts, '0'.repeat(32)] }),
    /kapsam/,
  )
  assert.throws(
    () => submit({ ...req, protocol: 'four-view-turnaround' }),
    /four-view/,
  )
  assert.throws(
    () =>
      submit({
        ...req,
        steps: [
          sound,
          {
            id: 'b',
            adapter: 'analysis-ffmpeg',
            operation: 'probe',
            params: { source: '@a/0' },
          },
        ],
      }),
    /media-image/,
  )
  const saved = submit(req)
  assert.throws(() => submit({ ...req, title: 'Replay' }), /media-common/)
  change(saved.id, 'cancel')
  const expired = ready()
  db.prepare('UPDATE skill_reads SET issued=0 WHERE code=?').run(
    expired.skills.receipts[0],
  )
  assert.throws(() => submit(expired), /media-common/)
})
test('stale or legacy work cannot start or retry, cancellation and plan remain intact', async () => {
  for (const stale of [true, false]) {
    const { id } = submit(ready())
    const saved = JSON.parse(
      db.prepare('SELECT plan FROM jobs WHERE id=?').get(id).plan,
    )
    if (stale)
      saved.skills.versions['protocols/media-audio/SKILL.md'] = 'obsolete'
    else delete saved.skills
    db.prepare('UPDATE jobs SET plan=? WHERE id=?').run(
      JSON.stringify(saved),
      id,
    )
    await tick()
    assert.equal(job(id).status, 'failed')
    assert.equal(job(id).cursor, 0)
    assert.equal(job(id).assets.length, 0)
    assert.throws(() => change(id, 'retry'), /media_skills/)
    assert.equal(job(id).status, 'failed')
  }
})
test('Studio refuses missing or unrelated acknowledgements and accepts the selected subset', () => {
  const media = { active: adapters }
  const bundle = skills(scope)
  const reply = (plan) => answer(JSON.stringify({ plan }), media, bundle)
  assert.equal(reply(scope).plan, undefined)
  assert.equal(reply(ready()).plan, undefined)
  assert.ok(reply({ ...scope, skills: accept(bundle) }).plan)
})
test('CLI and standalone exporters require skills, real local WAV survives cross-process handoff', () => {
  const run = (...args) =>
    spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true })
  const file = path.join(home, 'job.json'),
    proof = path.join(home, 'approval.json')
  fs.writeFileSync(file, JSON.stringify(scope))
  assert.match(run('core/cli.mjs', 'run', file).stderr, /media_skills/)
  for (const script of [
    'adapters/visual-canvas2d/export.cjs',
    'examples/yagmurun-altinda/pipeline.mjs',
  ])
    assert.match(run(script).stderr, /--skills=/)
  const bundle = JSON.parse(run('core/cli.mjs', 'skills', file).stdout)
  fs.writeFileSync(proof, JSON.stringify(accept(bundle)))
  const result = run('core/cli.mjs', 'run', file, proof)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).assets[0].metadata.duration, 0.2)
})

test('no direct speech or raw stage generation, preview defaults to offline', async () => {
  const { buildDialogueAudio } = await import('../core/lipsync.mjs')
  await assert.rejects(
    buildDialogueAudio({ allowNetwork: true }),
    /media_skills/,
  )
  const { renderSettings, renderStageFrames } =
    await import('../core/stage.mjs')
  assert.equal((await renderSettings({})).allowNetwork, false)
  await assert.rejects(renderStageFrames({}, 'three', {}, null), /media_skills/)
  const cli = (...args) =>
    spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true })
  assert.match(
    cli('core/authorize-script.mjs', 'speech').stderr,
    /allow-network/,
  )
  assert.match(cli('core/authorize-script.mjs', 'blender').stderr, /--skills=/)
  const scope = JSON.parse(
    cli('examples/yagmurun-altinda/pipeline.mjs', '--read-skills').stdout,
  )
  assert.ok(
    scope.documents.some((d) => d.file === 'adapters/visual-threejs/SKILL.md'),
  )
  assert.ok(
    !scope.documents.some((d) => d.file === 'adapters/visual-blender/SKILL.md'),
  )
})

test('both legacy Python film builders require the film approval before loading assets', () => {
  for (const slug of ['eski-firinin-anahtari', 'kirmizi-baslikli-kiz']) {
    const script = 'examples/' + slug + '/build_film.py'
    const source = fs.readFileSync(script, 'utf8')
    assert.ok(
      source.indexOf('subprocess.run') >= 0 &&
        source.indexOf('subprocess.run') < source.indexOf('with open'),
    )
    const result = spawnSync('python', [script], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (result.error?.code === 'ENOENT') continue
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /--skills=/)
  }
})
