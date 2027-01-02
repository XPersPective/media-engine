// Fixed scopes for standalone legacy Python entrypoints. Never accept a
// caller-provided list of requirements or a boolean bypass.
import fs from 'node:fs'
import { authorizeExport } from './engine.mjs'

const scopes = new Map([
  ['speech', { adapter: 'audio-edgetts', operation: 'tts' }],
  ['film', { adapter: 'visual-canvas2d', operation: 'film' }],
  ['blender', { adapter: 'visual-blender', operation: 'render' }],
])
const [kind, ...args] = process.argv.slice(2)
if (!scopes.has(kind)) throw Error('Bilinmeyen betik')
if (
  kind === 'speech' &&
  (!args.includes('--allow-network') || process.env.MEDIA_OFFLINE === '1')
)
  throw Error(
    'Edge TTS için açık --allow-network izni gerekli. Çevrimdışı modda çalışmaz.',
  )
const file = args.find((s) => s.startsWith('--skills='))?.slice(9)
const proof =
  file && JSON.parse(fs.readFileSync(file === '-' ? 0 : file, 'utf8'))
authorizeExport([scopes.get(kind)], proof)
