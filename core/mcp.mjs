import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import fs from 'node:fs'
import sharp from 'sharp'
import {
  state,
  skills,
  submit,
  job,
  asset,
  location,
  change,
  worker,
  upload,
  plan,
} from './engine.mjs'
import {
  adapters,
  protocols,
  describe,
  jobSchema,
  protocol,
} from './catalog.mjs'
import { selection } from './skills.mjs'
const server = new McpServer(
  { name: 'media-engine', version: '0.2.0' },
  {
    instructions:
      'Before producing media call media_skills for every planned operation. Read and follow the complete common, media and adapter texts, including when delegating. Acknowledge only after reading.',
  },
)
const id = z.string().uuid(),
  text = (data) => ({ type: 'text', text: JSON.stringify(data) })
function tool(name, description, inputSchema, fn) {
  server.registerTool(name, { description, inputSchema }, async (params) => {
    try {
      const result = await fn(params)
      return { content: Array.isArray(result) ? result : [text(result)] }
    } catch (e) {
      return {
        isError: true,
        content: [text({ error: e.message.slice(0, 1500) })],
      }
    }
  })
}
tool(
  'media_catalog',
  'List operations. Always read media_skills before production.',
  {},
  () => ({ adapters, protocols }),
)
tool(
  'media_describe',
  'Get exact JSON schemas for adapter operations.',
  { adapter: z.string() },
  (p) => describe(p.adapter),
)
tool(
  'media_skills',
  'Mandatory before each new job. Pass steps (adapter, operation) and selected protocol. Read all texts. Return skills={accepted:true,checks:concrete quality plan,receipts:array of receipt strings} to media_submit.',
  selection.shape,
  skills,
)
tool(
  'media_protocol',
  'Read optional instructions or one of the catalog reference files.',
  { id: z.string(), file: z.string().optional() },
  (p) => protocol(p.id, p.file),
)
tool(
  'media_list',
  'Latest job summaries and uploaded files including microphone recordings.',
  {},
  () => {
    const { jobs, inputs } = state()
    return {
      jobs: jobs.map(({ assets, ...j }) => ({ ...j, count: assets.length })),
      inputs,
    }
  },
)
tool(
  'media_import',
  'Upload base64 media. Use local HTTP upload for large files.',
  { name: z.string(), base64: z.string().max(8000000) },
  (p) => upload(p.name, Buffer.from(p.base64, 'base64')),
)
tool(
  'media_submit',
  'Read media_skills first. Submit current receipts and checks. Queue ordered steps. Reference files by UUID or @step/0. No implicit generation or planner. Poll media_status.',
  jobSchema.shape,
  submit,
)
tool(
  'media_status',
  'Read job and a page of results.',
  { id, offset: z.number().int().nonnegative().default(0) },
  (p) => {
    const j = job(p.id)
    return {
      ...j,
      total: j.assets.length,
      assets: j.assets.slice(p.offset, p.offset + 30),
    }
  },
)
tool(
  'media_plan',
  'Read original parameters to revise or reuse a scene.',
  { id },
  (p) => plan(p.id),
)
tool(
  'media_control',
  'Cancel or resume from first unfinished step.',
  { id, action: z.enum(['cancel', 'retry']) },
  (p) => change(p.id, p.action),
)
tool(
  'media_preview',
  'Inspect an image directly. Use frames to sample video first.',
  { id },
  async (p) => {
    const a = asset(p.id)
    if (!a.mime.startsWith('image/')) throw Error('Görsel gerekli')
    return [
      {
        type: 'image',
        mimeType: 'image/png',
        data: (
          await sharp(location(a))
            .resize({
              width: 1024,
              height: 1024,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .png()
            .toBuffer()
        ).toString('base64'),
      },
    ]
  },
)
tool(
  'media_read',
  'Retrieve file bytes by offset, or use returned local path on this host.',
  {
    id,
    offset: z.number().int().nonnegative().default(0),
    limit: z.number().int().min(0).max(524288).default(0),
  },
  (p) => {
    const a = asset(p.id),
      file = location(a),
      buf = Buffer.alloc(p.limit)
    const fd = fs.openSync(file, 'r')
    try {
      const n = fs.readSync(fd, buf, 0, p.limit, p.offset)
      return {
        asset: a,
        path: file,
        base64: buf.subarray(0, n).toString('base64'),
        next: p.offset + n,
      }
    } finally {
      fs.closeSync(fd)
    }
  },
)
const stop = worker()
process.stdin.once('end', stop)
server.server.onclose = stop
await server.connect(new StdioServerTransport())
