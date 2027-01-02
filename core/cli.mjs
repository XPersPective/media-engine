import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import {
  skills,
  submit,
  wait,
  state,
  job,
  change,
  upload,
  location,
  asset,
  plan,
} from './engine.mjs'
import { describe, protocol } from './catalog.mjs'
import { read } from './system.mjs'
import { serve, zip } from './http.mjs'
const [cmd, a, b] = process.argv.slice(2)
const show = (v) => console.log(JSON.stringify(v, null, 2))
try {
  switch (cmd) {
    case 'serve': {
      const s = serve(Number(a || process.env.PORT || 4183), {
        onShutdown: () => process.exit(0),
      })
      s.on('listening', () =>
        console.log('http://127.0.0.1:' + s.address().port),
      )
      break
    }
    case 'state':
      show(state())
      break
    case 'describe':
      show(describe(a))
      break
    case 'skills':
      show(skills(read(a)))
      break
    case 'protocol':
      show(protocol(a, b))
      break
    case 'upload':
      show(await upload(path.basename(a), fs.readFileSync(a)))
      break
    case 'status':
      show(job(a))
      break
    case 'plan':
      show(plan(a))
      break
    case 'cancel':
      show(change(a, 'cancel'))
      break
    case 'run':
    case 'retry': {
      const id =
        cmd === 'run'
          ? submit(b ? { ...read(a), skills: read(b) } : read(a)).id
          : change(a, 'retry').id
      console.error(id)
      const result = await wait(id)
      show(result)
      process.exit(result.status === 'done' ? 0 : 1)
    }
    case 'get':
      fs.copyFileSync(location(asset(a)), b, fs.constants.COPYFILE_EXCL)
      break
    case 'zip':
      await pipeline(zip(a), fs.createWriteStream(b, { flags: 'wx' }))
      break
    default:
      console.log(
        'media: serve [port] | state | describe adapter | protocol id [file] | upload path | skills job.json | run job.json [approval.json] | status/plan/retry/cancel id | get assetId output | zip jobId output.zip',
      )
      if (cmd) process.exitCode = 2
  }
} catch (e) {
  console.error(JSON.stringify({ error: e.message }))
  process.exitCode = 1
}
