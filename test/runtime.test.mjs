import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
process.env.MEDIA_HOME = fs.mkdtempSync(
  path.join(os.tmpdir(), 'media-engine-test-'),
)
const { skills, submit, change, wait, upload } =
  await import('../core/engine.mjs')
const { serve } = await import('../core/http.mjs')
const { describe, protocol } = await import('../core/catalog.mjs')
const { root } = await import('../core/system.mjs')
const accept = (bundle) => ({
  accepted: true,
  checks: 'Verify decoded duration, frame count and source alignment.',
  receipts: bundle.documents.map((d) => d.receipt),
})
const approve = (request) => ({ ...request, skills: accept(skills(request)) })
const noise = {
  title: 'test',
  key: 'once',
  steps: [
    {
      id: 'sound',
      adapter: 'audio-foley',
      operation: 'ambience',
      params: { seconds: 0.5 },
    },
  ],
}
test('catalog, strict schemas, protocol, guarded transitions and duplicate keys', async () => {
  assert.ok(describe('visual-threejs').render)
  assert.ok(protocol('four-view-turnaround').text)
  assert.throws(() => protocol('story-animatic', '../README.md'))
  assert.throws(() =>
    submit({
      ...approve(noise),
      steps: [{ ...noise.steps[0], params: { seconds: 800 } }],
    }),
  )
  assert.throws(() =>
    submit({
      ...approve(noise),
      steps: [{ ...noise.steps[0], operation: 'constructor' }],
    }),
  )
  assert.throws(() =>
    submit({
      ...approve(noise),
      steps: [
        {
          ...noise.steps[0],
          adapter: 'audio-edgetts',
          operation: 'tts',
          params: { text: 'X' },
        },
      ],
    }),
  )
  const approved = approve(noise)
  const a = submit(approved)
  assert.equal(submit(approved).id, a.id)
  assert.throws(() => submit({ ...approved, title: 'wrong' }))
  assert.equal(change(a.id, 'cancel').status, 'cancelled')
  assert.throws(() => change(a.id, 'cancel'))
  change(a.id, 'retry')
  const result = await wait(a.id)
  assert.equal(result.status, 'done', result.error)
  assert.equal(result.assets[0].metadata.duration, 0.5)
  assert.throws(() => change(a.id, 'retry'))
  await assert.rejects(upload('../test.jpg', Buffer.from('bad')))
  await assert.rejects(upload('bad.png', Buffer.from('bad')))
})
test('failure and retry keep completed output', async () => {
  const j = submit(
    approve({
      title: 'partial',
      steps: [
        ...noise.steps,
        {
          id: 'bad',
          adapter: 'analysis-ffmpeg',
          operation: 'probe',
          params: { source: '@sound/5' },
        },
      ],
    }),
  )
  const first = await wait(j.id)
  assert.equal(first.status, 'failed')
  assert.equal(first.cursor, 1)
  change(j.id, 'retry')
  assert.equal((await wait(j.id)).assets[0].id, first.assets[0].id)
})
test('external MCP, HTTP and CLI share durable jobs, downloads and input IDs', async (t) => {
  const server = serve(0)
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/'
  const client = new Client({ name: 'integration', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [path.join(root, 'core/mcp.mjs')],
      env: { ...process.env },
    }),
  )
  t.after(() => client.close())
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args })
    assert.ok(!r.isError, r.content[0].text)
    return JSON.parse(r.content[0].text)
  }
  assert.equal((await call('media_catalog')).adapters.length >= 9, true)
  assert.ok(
    (await client.callTool({ name: 'media_submit', arguments: noise })).isError,
  )
  assert.equal(
    (await fetch(url + 'jobs', { method: 'POST', body: JSON.stringify(noise) }))
      .status,
    400,
  )
  const scoped = await call('media_skills', { steps: noise.steps })
  assert.deepEqual(
    scoped.documents.map((d) => d.file),
    [
      'protocols/media-common/SKILL.md',
      'protocols/media-audio/SKILL.md',
      'adapters/audio-foley/SKILL.md',
    ],
  )
  const transfer = { ...noise, key: 'transport', skills: accept(scoped) }
  const j = await call('media_submit', transfer)
  const res = await fetch(url + 'jobs', {
    method: 'POST',
    body: JSON.stringify(transfer),
  })
  assert.equal((await res.json()).id, j.id)
  assert.equal(
    (await fetch(url + 'state', { headers: { origin: 'https://example.org' } }))
      .status,
    403,
  )
  const original = await call('media_plan', { id: j.id })
  assert.equal(original.skills, undefined)
  assert.throws(() => submit(original), /media_skills/)
  const fresh = await (
    await fetch(url + 'skills', {
      method: 'POST',
      body: JSON.stringify(original),
    })
  ).json()
  assert.equal(submit({ ...original, skills: accept(fresh) }).id, j.id)
  const done = await wait(j.id)
  assert.equal(done.status, 'done')
  assert.equal((await call('media_status', { id: j.id })).total, 1)
  const file = await call('media_read', { id: done.assets[0].id, limit: 4 })
  assert.equal(Buffer.from(file.base64, 'base64').toString(), 'RIFF')
  const downloaded = await fetch(url + 'assets/' + file.asset.id, {
    headers: { range: 'bytes=0-3' },
  })
  assert.equal(downloaded.status, 206)
  assert.equal(await downloaded.text(), 'RIFF')
  const uploaded = await fetch(url + 'upload?name=test.wav', {
    method: 'POST',
    body: fs.readFileSync(file.path),
  })
  assert.equal(uploaded.status, 201)
  assert.equal(
    (await call('media_list')).inputs[0].id,
    (await uploaded.json()).id,
  )
  assert.equal(
    Buffer.from(
      await (await fetch(url + 'jobs/' + j.id + '/zip')).arrayBuffer(),
    )
      .subarray(0, 2)
      .toString(),
    'PK',
  )
  const cli = await promisify(execFile)(
    process.execPath,
    ['core/cli.mjs', 'status', j.id],
    { cwd: root },
  )
  assert.equal(JSON.parse(cli.stdout).status, 'done')
})
test('Canvas cel, 300 numbered crops, sampled frames and mux', async () => {
  const demo = JSON.parse(
    fs.readFileSync(path.join(root, 'examples/jobs/turnaround.json')),
  )
  demo.steps.push(
    {
      id: 'sample',
      adapter: 'analysis-ffmpeg',
      operation: 'frames',
      params: { source: '@final/0', times: [0, 2, 4], format: 'jpg' },
    },
    {
      id: 'regions',
      adapter: 'analysis-ffmpeg',
      operation: 'crop',
      params: {
        source: '@views/0',
        regions: Array.from({ length: 300 }, (_, i) => ({
          left: i,
          top: 125,
          width: 20,
          height: 20,
        })),
      },
    },
  )
  const result = await wait(submit(approve(demo)).id)
  assert.equal(result.status, 'done', result.error)
  assert.equal(result.assets.length, 310)
  assert.equal(result.assets[0].metadata.hasAlpha, true)
  assert.equal(result.assets[6].metadata.frames, 144)
  assert.equal(result.assets[6].metadata.audio, true)
  assert.equal(result.assets.at(-1).name, 'asset-0300.png')
})
test('catalog starts without a Blender installation directory', async () => {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import {adapters} from './core/catalog.mjs';console.log(adapters.length)",
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        ProgramFiles: process.env.MEDIA_HOME,
        BLENDER_PATH: '',
      },
    },
  )
  assert.ok(Number(stdout) >= 9)
})
