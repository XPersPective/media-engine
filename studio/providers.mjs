import { spawn } from 'node:child_process'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'

const npm = path.join(process.env.APPDATA || '', 'npm', 'node_modules')
const poolEntry =
  process.env.STUDIO_POOL_JS || path.join(npm, 'cli-agent-pool/bin/pool.js')
const openCode =
  process.env.STUDIO_OPENCODE || path.join(npm, 'opencode-ai/bin/opencode.exe')
const isWindows = process.platform === 'win32'
const hosted = {
  openai: {
    label: 'OpenAI',
    url: 'https://api.openai.com/v1/chat/completions',
    models: ['gpt-4.1-mini', 'gpt-4.1'],
  },
  claude: {
    label: 'Claude',
    url: 'https://api.anthropic.com/v1/messages',
    models: ['claude-sonnet-4-6', 'claude-haiku-4-5'],
  },
  openrouter: {
    label: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    models: ['openai/gpt-4.1-mini', 'anthropic/claude-sonnet-4.6'],
  },
}
export const request = z
  .object({
    text: z.string().trim().max(16000).default(''),
    attachments: z.array(z.string().uuid()).max(8).default([]),
    provider: z.enum(['pool', 'opencode', 'openai', 'openrouter', 'claude']),
    group: z.string().max(100).optional(),
    model: z.string().trim().max(180).default(''),
    apiKey: z.string().trim().max(1000).default(''),
    freeOnly: z.boolean().default(true),
  })
  .strict()
  .refine((p) => !!p.text || p.attachments.length > 0, 'Metin veya dosya ekle')
function command(exe, args, input, cwd, signal, extra = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(exe, args, {
      windowsHide: true,
      cwd,
      signal,
      env: { ...process.env, ...extra },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    let output = ''
    proc.on('error', () =>
      reject(Error('Yerel sağlayıcı başlatılamadı veya süre doldu.')),
    )
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', (chunk) => {
      output += chunk
      if (output.length > 4000000) proc.kill()
    })
    proc.on('close', (code) =>
      code === 0
        ? resolve(output)
        : reject(
            Error(
              'Yerel çağrı başarısız. Model ve oturum ayarlarını kontrol et.',
            ),
          ),
    )
    proc.stdin.on('error', () => {})
    proc.stdin.end(input)
  })
}
async function rpc(tool, args, cwd, signal) {
  const [exe, ...flags] = existsSync(poolEntry)
    ? [process.execPath, poolEntry]
    : ['cli-agent-pool']
  const raw = await command(
    exe,
    [...flags, 'rpc'],
    JSON.stringify({ tool, arguments: args }),
    cwd,
    signal,
  )
  const response = JSON.parse(raw)
  if (!response.id && response.error)
    throw Error(
      'CLI Agent Pool: ' + String(response.error.code || 'hata').slice(0, 60),
    )
  return response
}
export async function options(cwd) {
  let groups = []
  try {
    const response = await rpc(
      'pool_list_pools',
      {},
      cwd,
      AbortSignal.timeout(12000),
    )
    groups = response.categories.map(({ id, name, count }) => ({
      id,
      name,
      count,
    }))
  } catch {}
  const available = !isWindows || existsSync(openCode)
  return {
    groups,
    providers: [
      {
        id: 'pool',
        label: 'CLI Agent Pool',
        available: !!groups.length,
        reason: groups.length ? '' : 'Havuz bağlantısı yok',
        models: [],
      },
      ...Object.entries(hosted).map(([id, { label, models }]) => ({
        id,
        label,
        models,
        available: true,
        reason: '',
      })),
      {
        id: 'opencode',
        label: 'OpenCode',
        available,
        reason: available ? '' : 'OpenCode bulunamadı',
        models: [],
      },
    ],
  }
}
async function pool(p, prompt, cwd, signal) {
  if (!p.group) throw Error('Bir havuz seç.')
  const data = await rpc(
    'pool_submit',
    {
      kind: 'text',
      mode: 'response',
      group: p.group,
      freeOnly: p.freeOnly,
      workspace: cwd,
      prompt,
      clientLabel: 'Media Studio',
      submitterDescription: 'Kişisel proje için medya planı',
      timeoutSeconds: 180,
      idempotencyKey: randomUUID(),
    },
    cwd,
    signal,
  )
  let task = data
  if (!task.id) throw Error('Havuz görevi başlatılamadı.')
  while (
    ['queued', 'running', 'starting', 'pending', 'waiting'].includes(task.state)
  ) {
    await sleep(1500, undefined, { signal })
    task = await rpc(
      'pool_get_task',
      { taskId: data.id, compact: false },
      cwd,
      signal,
    )
  }
  if (task.state !== 'succeeded' || typeof task.result !== 'string')
    throw Error(
      'Havuz görevi tamamlanamadı. Havuz ve kota durumunu kontrol et.',
    )
  return task.result
}
export async function callProvider(p, prompt, images, cwd, send = fetch) {
  const signal = AbortSignal.timeout(210000)
  if (p.provider === 'pool') return pool(p, prompt, cwd, signal)
  if (!/^[\w][\w./:@-]{0,179}$/.test(p.model))
    throw Error('Geçerli bir model seç.')
  if (p.provider === 'opencode') {
    const raw = await command(
      isWindows ? openCode : process.env.STUDIO_OPENCODE || 'opencode',
      ['run', '--pure', '--format', 'json', '--model', p.model],
      prompt,
      cwd,
      signal,
      {
        OPENCODE_CONFIG_CONTENT: JSON.stringify({
          permission: { '*': 'deny' },
        }),
      },
    )
    const reply = raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line)
        } catch {
          return null
        }
      })
      .filter((x) => x && x.type === 'text' && typeof x.part?.text === 'string')
      .map((x) => x.part.text)
      .join('\n')
    if (!reply)
      throw Error('OpenCode yanıt vermedi. Sağlayıcı/model adını kontrol et.')
    return reply
  }
  if (!p.apiKey || /[\r\n]/.test(p.apiKey)) throw Error('API anahtarı gerekli.')
  const claude = p.provider === 'claude'
  const content = [
    { type: 'text', text: prompt },
    ...images.map((data) =>
      claude
        ? {
            type: 'image',
            source: { type: 'base64', media_type: 'image/png', data },
          }
        : {
            type: 'image_url',
            image_url: { url: 'data:image/png;base64,' + data },
          },
    ),
  ]
  const headers = {
    'content-type': 'application/json',
    ...(claude
      ? { 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01' }
      : { authorization: 'Bearer ' + p.apiKey }),
  }
  const res = await send(hosted[p.provider].url, {
    method: 'POST',
    signal,
    redirect: 'error',
    headers,
    body: JSON.stringify({
      model: p.model,
      messages: [{ role: 'user', content }],
      ...(claude ? { max_tokens: 8192 } : {}),
    }),
  })
  if (!res.ok)
    throw Error(
      'Sağlayıcı isteği reddetti (HTTP ' +
        res.status +
        '). Model, anahtar ve kota ayarlarını kontrol et.',
    )
  const body = await res.json()
  const result = claude
    ? body.content
        ?.filter((x) => x.type === 'text')
        .map((x) => x.text)
        .join('\n')
    : body.choices?.[0]?.message?.content
  if (typeof result !== 'string' || !result.trim())
    throw Error('Sağlayıcıdan metin alınamadı.')
  return result
}
