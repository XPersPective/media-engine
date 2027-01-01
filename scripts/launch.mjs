import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = path.resolve(import.meta.dirname, '..')
const stateDir = path.join(os.homedir(), '.media-engine-studio')
const isWindows = process.platform === 'win32'

const args = process.argv.slice(2)
const mode = args.find((a) => !a.startsWith('-')) || 'studio'
const noOpen = args.includes('--no-open')
const stopOnly = args.includes('--stop')

const configs = {
  studio: {
    name: 'Medya Stüdyosu',
    port: Number(process.env.STUDIO_PORT || 4184),
    pidFile: path.join(stateDir, 'studio.pid'),
    launcherFile: path.join(stateDir, 'open.html'),
  },
  console: {
    name: 'Media Engine Panel',
    port: Number(process.env.PORT || 4183),
    pidFile: path.join(stateDir, 'console.pid'),
  },
}

const cfg = configs[mode]
if (!cfg) {
  console.error('Kullanım: node scripts/launch.mjs [studio|console] [--no-open] [--stop]')
  process.exit(2)
}

fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 })

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function findPortOwner(port) {
  if (!isWindows) return null
  const ps =
    `$c = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction Ignore | Select-Object -First 1;` +
    `if ($c) { $p = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $c.OwningProcess) -ErrorAction Ignore;` +
    `if ($p -and $p.Name -match '^node(\\.exe)?$' -and $p.CommandLine -match 'media-engine|launch\\.mjs|server\\.mjs|cli\\.mjs') { $c.OwningProcess } }`
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', ps],
    { encoding: 'utf8', windowsHide: true },
  )
  const pid = Number((r.stdout || '').trim())
  return Number.isInteger(pid) && pid > 0 && pid !== process.pid ? pid : null
}

function readPidFile(file) {
  try {
    const pid = Number(fs.readFileSync(file, 'utf8').trim())
    return isAlive(pid) ? pid : null
  } catch {
    return null
  }
}

function killTree(pid) {
  if (!pid || pid === process.pid) return false
  if (isWindows) {
    const r = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    })
    return r.status === 0
  }
  try {
    process.kill(pid, 'SIGTERM')
    return true
  } catch {
    return false
  }
}

function removePidFile(file) {
  try {
    if (Number(fs.readFileSync(file, 'utf8').trim()) === process.pid) {
      fs.rmSync(file, { force: true })
    }
  } catch {}
}

function openInBrowser(target) {
  if (noOpen) return
  if (isWindows) {
    const child = spawn('cmd.exe', ['/c', 'start', '', target], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    child.unref()
  } else if (process.platform === 'darwin') {
    const child = spawn('open', [target], { detached: true, stdio: 'ignore' })
    child.unref()
  } else {
    const child = spawn('xdg-open', [target], { detached: true, stdio: 'ignore' })
    child.unref()
  }
}

// Toggle check: if already running, stop it and exit cleanly.
const existingPid = readPidFile(cfg.pidFile) || findPortOwner(cfg.port)
if (existingPid) {
  killTree(existingPid)
  fs.rmSync(cfg.pidFile, { force: true })
  console.log(`■ ${cfg.name} kapatıldı (PID ${existingPid}).`)
  if (!stopOnly && !noOpen) await delay(1200)
  process.exit(0)
}

if (stopOnly) {
  console.log(`ℹ ${cfg.name} zaten kapalı.`)
  process.exit(0)
}

fs.writeFileSync(cfg.pidFile, String(process.pid), { mode: 0o600 })
process.on('exit', () => removePidFile(cfg.pidFile))

if (process.stdout.isTTY) {
  process.stdout.write(`\x1b]0;${cfg.name} (Port ${cfg.port})\x07`)
}

let closeServer = async () => {}
let openTarget = ''

try {
  if (mode === 'studio') {
    const { startStudio } = await import(
      pathToFileURL(path.join(root, 'studio', 'server.mjs')).href
    )
    const app = await startStudio({
      port: cfg.port,
      onShutdown: () => {
        removePidFile(cfg.pidFile)
        process.exit(0)
      },
    })
    closeServer = () => app.close()
    const url = app.base + '/#token=' + app.token
    fs.writeFileSync(
      cfg.launcherFile,
      '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Media Studio</title><meta http-equiv="refresh" content="0;url=' +
        url +
        '"><a href="' +
        url +
        '">Kişisel stüdyoyu aç</a></html>',
      { mode: 0o600 },
    )
    openTarget = pathToFileURL(cfg.launcherFile).href
    console.log(`\n✓ ${cfg.name} çalışıyor → ${app.base}`)
    console.log(`  Özel giriş bağlantısı: ${openTarget}`)
  } else {
    const { serve } = await import(
      pathToFileURL(path.join(root, 'core', 'http.mjs')).href
    )
    const server = serve(cfg.port, {
      onShutdown: () => {
        removePidFile(cfg.pidFile)
        process.exit(0)
      },
    })
    await once(server, 'listening')
    closeServer = () => new Promise((resolve) => server.close(resolve))
    openTarget = 'http://127.0.0.1:' + server.address().port
    console.log(`\n✓ ${cfg.name} çalışıyor → ${openTarget}`)
  }
} catch (error) {
  removePidFile(cfg.pidFile)
  console.error(`✖ ${cfg.name} başlatılamadı:`, error.message)
  if (!noOpen) await delay(2500)
  process.exit(1)
}

console.log('\nKapatmak için:')
console.log('  • Bu pencereyi kapatın (X)')
console.log('  • Ctrl+C veya Q tuşuna basın')
console.log('  • Masaüstü kısayoluna tekrar tıklayın\n')

openInBrowser(openTarget)

let shuttingDown = false
async function shutdown(reason) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`\n■ ${cfg.name} kapatılıyor (${reason})...`)
  try {
    await Promise.race([closeServer(), delay(3000)])
  } catch {}
  removePidFile(cfg.pidFile)
  process.exit(0)
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(sig, () => {
    void shutdown(sig)
  })
}

if (process.stdin.isTTY) {
  try {
    process.stdin.setRawMode(true)
    process.stdin.resume()
    process.stdin.on('data', (chunk) => {
      const key = chunk.toString('utf8')
      if (key === '\u0003' || key.toLowerCase() === 'q') {
        void shutdown('kullanıcı')
      }
    })
  } catch {}
}
