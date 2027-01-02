import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import { startStudio } from '../studio/server.mjs'
import { mediaEnv, answer } from '../studio/media.mjs'
import { callProvider } from '../studio/providers.mjs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const makeDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'personal-studio-'))
const steps = [
  {
    id: 'fx',
    adapter: 'audio-foley',
    operation: 'ambience',
    params: { seconds: 0.3 },
  },
]
const proposal = JSON.stringify({
  text: 'Kısa bir ses öneriyorum.',
  plan: { title: 'Deneme', steps },
})
function acceptedProposal(prompt) {
  const docs = [
    ...prompt.matchAll(
      /^Receipt ((?:protocols\/media-(?:common|audio)|adapters\/audio-foley)\/SKILL\.md) ([a-f0-9]{32})$/gm,
    ),
  ]
  assert.equal(docs.length, 3)
  assert.ok(
    prompt.includes(
      fs
        .readFileSync('protocols/story-animatic/SKILL.md', 'utf8')
        .replaceAll('\r\n', '\n'),
    ),
  )
  const response = JSON.parse(proposal)
  response.plan.skills = {
    accepted: true,
    checks: 'Verify the decoded 0.3s WAV and peak.',
    receipts: docs.map((m) => m[2]),
  }
  return JSON.stringify(response)
}
const discover = async () => ({ providers: [], groups: [] })
const secret = 'test-only-not-a-real-key'
test('private web client requires bearer and same origin, separates projects, replay is safe and public MCP cannot spend', async (t) => {
  const directory = makeDir()
  let calls = 0
  const studio = await startStudio({
    port: 0,
    directory,
    discover,
    provider: async (p, prompt) => {
      calls++
      assert.equal(p.apiKey, secret)
      assert(!prompt.includes(secret))
      return acceptedProposal(prompt)
    },
  })
  t.after(async () => {
    await studio.close()
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const auth = { authorization: 'Bearer ' + studio.token }
  async function api(route, data, expected = 200) {
    const r = await fetch(studio.base + '/api/' + route, {
      method: data ? 'POST' : 'GET',
      headers: { ...auth, 'content-type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
    })
    const j = await r.json()
    assert.equal(r.status, expected, JSON.stringify(j).slice(0, 250))
    return j
  }
  assert.equal((await fetch(studio.base + '/api/state')).status, 401)
  assert.equal(
    (
      await fetch(studio.base + '/api/projects', {
        method: 'POST',
        headers: { ...auth, origin: 'http://127.0.0.1:4183' },
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await fetch(studio.base + '/api/state', {
        headers: { ...auth, 'sec-fetch-site': 'cross-site' },
      })
    ).status,
    403,
  )
  const a = 'projects/' + (await api('projects', { name: 'Bir' }, 201)).id
  const b = 'projects/' + (await api('projects', { name: 'İki' }, 201)).id
  const payload = {
    text: 'deneme',
    provider: 'openai',
    model: 'x',
    apiKey: secret,
  }
  assert.equal(
    (
      await fetch(studio.base + '/api/' + a + '/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    ).status,
    401,
  )
  await api(a + '/chat', { ...payload, provider: 'unknown' }, 400)
  assert.equal(calls, 0)
  const message = await api(a + '/chat', payload)
  assert.equal(calls, 1)
  assert.equal((await api(a)).jobs.length, 0)
  const other = await api(b)
  assert.equal(other.messages.length, 0)
  await api(b + '/approve', { messageId: message.id }, 400)
  const approved = await api(a + '/approve', { messageId: message.id })
  assert.equal(
    (await api(a + '/approve', { messageId: message.id })).id,
    approved.id,
  )
  let project = await api(a)
  for (
    let n = 0;
    n < 60 && ['queued', 'running'].includes(project.jobs[0]?.status);
    n++
  ) {
    await sleep(250)
    project = await api(a)
  }
  assert.equal(project.jobs[0].status, 'done', project.jobs[0].error)
  const asset = project.jobs[0].assets[0]
  const audio = await fetch(studio.base + '/api/' + a + '/assets/' + asset.id, {
    headers: auth,
  })
  const bytes = Buffer.from(await audio.arrayBuffer())
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF')
  await api(b + '/assets/' + asset.id, null, 400)
  await api(a + '/assets', null, 404)
  const newFile = await fetch(
    studio.base + '/api/' + a + '/upload?name=take.wav',
    { method: 'POST', headers: auth, body: bytes },
  )
  assert.equal(newFile.status, 201)
  const file = await newFile.json()
  await api(b + '/chat', { ...payload, attachments: [file.id] }, 400)
  assert.equal(calls, 1)
  const externalDir = makeDir()
  const external = new Client({ name: 'other', version: '1' })
  await external.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [path.resolve('core/mcp.mjs')],
      env: { MEDIA_HOME: externalDir },
    }),
  )
  try {
    const tools = (await external.listTools()).tools.map((x) => x.name)
    assert(!tools.some((n) => /studio|provider|chat|pool|agent/.test(n)))
    assert(
      (
        await external.callTool({
          name: 'media_read',
          arguments: { id: file.id },
        })
      ).isError,
    )
    assert(
      (
        await external.callTool({
          name: 'media_submit',
          arguments: {
            title: 'blocked',
            steps: [{ ...steps[0], adapter: 'openai' }],
          },
        })
      ).isError,
    )
    const bundle = await external.callTool({
      name: 'media_skills',
      arguments: { steps },
    })
    const skills = {
      accepted: true,
      checks: 'Check WAV duration and audible cuts.',
      receipts: JSON.parse(bundle.content[0].text).documents.map(
        (d) => d.receipt,
      ),
    }
    const own = await external.callTool({
      name: 'media_submit',
      arguments: { title: 'other job', steps, skills },
    })
    assert(!own.isError)
    assert.equal(calls, 1)
    assert.equal((await api(a)).jobs.length, 1)
  } finally {
    await external.close()
    fs.rmSync(externalDir, { recursive: true, force: true })
  }
  assert(!JSON.stringify(await api(a)).includes(secret))
  for (const name of fs
    .readdirSync(directory)
    .filter((f) => f.startsWith('projects.sqlite')))
    assert(!fs.readFileSync(path.join(directory, name)).includes(secret))
  assert(
    !Object.keys(mediaEnv(directory)).some((k) =>
      /API_KEY|TOKEN|STUDIO|PROVIDER/.test(k),
    ),
  )
  await studio.close()
  const restarted = await startStudio({ port: 0, directory, discover })
  try {
    assert.equal(
      (await fetch(restarted.base + '/api/state', { headers: auth })).status,
      401,
    )
    const r = await fetch(restarted.base + '/api/' + a, {
      headers: { authorization: 'Bearer ' + restarted.token },
    })
    assert.equal((await r.json()).messages.length, 2)
  } finally {
    await restarted.close()
  }
})
test('hosted providers use fixed endpoints, correct image format, no redirects or credential echo', async () => {
  for (const provider of ['openai', 'openrouter', 'claude']) {
    const config = { provider, model: 'example/model', apiKey: secret }
    const send = async (url, init) => {
      const target = new URL(url)
      assert.equal(
        target.hostname,
        {
          openai: 'api.openai.com',
          openrouter: 'openrouter.ai',
          claude: 'api.anthropic.com',
        }[provider],
      )
      assert.equal(init.redirect, 'error')
      const parts = JSON.parse(init.body).messages[0].content
      assert.equal(parts[1].type, provider === 'claude' ? 'image' : 'image_url')
      assert(!init.body.includes(secret))
      assert.equal(
        provider === 'claude'
          ? init.headers['x-api-key']
          : init.headers.authorization,
        provider === 'claude' ? secret : 'Bearer ' + secret,
      )
      return Response.json(
        provider === 'claude'
          ? { content: [{ type: 'text', text: proposal }] }
          : { choices: [{ message: { content: proposal } }] },
      )
    }
    assert.equal(
      await callProvider(config, 'hi', ['AA=='], '.', send),
      proposal,
    )
    await assert.rejects(
      callProvider(
        config,
        'hi',
        [],
        '.',
        async () => new Response(secret, { status: 403 }),
      ),
      (e) => !e.message.includes(secret) && e.message.includes('403'),
    )
  }
})
test('long UTF-8 prompts and >25 jobs in a project are preserved without truncation', async (t) => {
  const directory = makeDir()
  const studio = await startStudio({
    port: 0,
    directory,
    discover,
    provider: async (_, prompt) => acceptedProposal(prompt),
  })
  t.after(async () => {
    await studio.close()
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const auth = {
    authorization: 'Bearer ' + studio.token,
    'content-type': 'application/json',
  }
  const api = async (route, data) => {
    const r = await fetch(studio.base + '/api/' + route, {
      method: data ? 'POST' : 'GET',
      headers: auth,
      body: data ? JSON.stringify(data) : undefined,
    })
    const j = await r.json()
    assert.ok(r.ok, JSON.stringify(j))
    return j
  }
  const project = 'projects/' + (await api('projects', { name: 'Çoklu' })).id
  const longMsg = await api(project + '/chat', {
    text: 'ğ'.repeat(16000),
    provider: 'openai',
    model: 'x',
    apiKey: secret,
  })
  await api(project + '/approve', { messageId: longMsg.id })
  for (let i = 0; i < 25; i++) {
    const m = await api(project + '/chat', {
      text: 'İş ' + i,
      provider: 'openai',
      model: 'x',
      apiKey: secret,
    })
    await api(project + '/approve', { messageId: m.id })
  }
  const details = await api(project)
  assert.equal(details.jobs.length, 26)
  assert.equal(details.messages[0].text.length, 16000)
  assert.equal(details.messages[0].text, 'ğ'.repeat(16000))
  assert.equal(answer('x'.repeat(20000), { active: [] }).text.length, 16000)
})
