import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'

if (
  process.platform !== 'win32' ||
  process.env.CI === '1' ||
  process.env.MEDIA_NO_SHORTCUT === '1'
) {
  process.exit(0)
}

const root = path.resolve(import.meta.dirname, '..')
const iconPath = path.join(root, 'scripts', 'media-engine.ico')
const launchScript = path.join(root, 'scripts', 'launch.mjs')

async function ensureIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <rect x="12" y="12" width="232" height="232" rx="52" fill="#101414" stroke="#465552" stroke-width="10"/>
    <path d="M36 128h32l28-64 40 128 32-96 24 32h28" fill="none" stroke="#99e8c7" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
  const png = await sharp(Buffer.from(svg)).resize(64, 64).png().toBuffer()
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)

  const entry = Buffer.alloc(16)
  entry.writeUInt8(64, 0)
  entry.writeUInt8(64, 1)
  entry.writeUInt8(0, 2)
  entry.writeUInt8(0, 3)
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(png.length, 8)
  entry.writeUInt32LE(22, 12)

  fs.writeFileSync(iconPath, Buffer.concat([header, entry, png]))
}

function escapePs(str) {
  return str.replaceAll("'", "''")
}

function createShortcuts() {
  const wscriptExe = path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'wscript.exe',
  )
  const hiddenVbs = path.join(root, 'scripts', 'launch-hidden.vbs')
  const shortcuts = [
    {
      name: 'Medya Stüdyosu.lnk',
      args: `"${hiddenVbs}" studio`,
      desc: 'Medya Stüdyosu — Arka planda sessiz açar; içeriden Kapat veya kısayola tekrar tıkla',
    },
    {
      name: 'Media Engine Panel.lnk',
      args: `"${hiddenVbs}" console`,
      desc: 'Media Engine Yönetim Paneli — Arka planda sessiz açar; içeriden Kapat veya kısayola tekrar tıkla',
    },
  ]

  const lines = [
    "$desktop = [Environment]::GetFolderPath('Desktop')",
    "if (-not $desktop -or -not (Test-Path $desktop)) { exit 0 }",
    "$shell = New-Object -ComObject WScript.Shell",
  ]
  for (const s of shortcuts) {
    lines.push(
      `$lnk = $shell.CreateShortcut((Join-Path $desktop '${escapePs(s.name)}'))`,
      `$lnk.TargetPath = '${escapePs(wscriptExe)}'`,
      `$lnk.Arguments = '${escapePs(s.args)}'`,
      `$lnk.WorkingDirectory = '${escapePs(root)}'`,
      `$lnk.IconLocation = '${escapePs(iconPath)},0'`,
      `$lnk.Description = '${escapePs(s.desc)}'`,
      `$lnk.Save()`,
      `Write-Output ("SHORTCUT: " + (Join-Path $desktop '${escapePs(s.name)}'))`,
    )
  }

  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', lines.join('\n')],
    { encoding: 'utf8', windowsHide: true },
  )
  if (r.status !== 0) {
    console.warn('Masaüstü kısayolu oluşturulamadı:', (r.stderr || '').trim())
    return
  }
  if (r.stdout.trim()) console.log(r.stdout.trim())
}

try {
  await ensureIcon()
  createShortcuts()
} catch (error) {
  console.warn('Masaüstü kısayol kurulumu atlandı:', error.message)
}
