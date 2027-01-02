// Local control test: simulated microphone and model response, real project storage and MCP.
import { startStudio } from './server.mjs'
import puppeteer from 'puppeteer-core'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-ui-'))
const out = path.resolve(
  import.meta.dirname,
  '../outputs/exp/studio-verify',
)
fs.mkdirSync(out, { recursive: true })
let calls = 0
let studio
let browser
try {
  studio = await startStudio({
    port: 0,
    directory,
    provider: async (p, prompt) => {
      calls++
      assert.equal(p.provider, 'pool')
      assert.equal(p.freeOnly, true)
      assert.equal(p.attachments.length, 1)
      const codes = [...prompt.matchAll(/^Receipt (?:protocols\/media-(?:common|audio)|adapters\/audio-foley)\/SKILL\.md ([a-f0-9]{32})$/gm)]
      assert.equal(codes.length, 3)
      return JSON.stringify({
        text: 'Ses planı hazır.',
        plan: {
          title: 'Deneme',
          skills: {
            accepted: true,
            checks: 'Measure two seconds of decoded WAV and inspect the peaks.',
            receipts: codes.map(m => m[1]),
          },
          steps: [
            {
              id: 'audio',
              adapter: 'audio-foley',
              operation: 'ambience',
              params: { seconds: 2 },
            },
          ],
        },
      })
    },
  })
  browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error')
      console.error(m.text().split('#')[0].slice(0, 100))
  })
  await page.goto(studio.base + '/#token=' + studio.token)
  await page.waitForSelector('#first-project', { visible: true })
  assert(!page.url().includes(studio.token))
  await page.click('#first-project')
  await page.type('#project-name', 'Yağmurun Altında')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#intro', { visible: true })
  await page.waitForFunction(() => !document.getElementById('intro').hidden)
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 900 })
    await delay(300)
    await page.screenshot({ path: path.join(out, 'studio-' + width + '.png') })
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
  }
  await page.focus('#start-recording')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#stop-mic', { visible: true })
  await delay(1300)
  await page.click('#stop-mic')
  await page.waitForSelector('#attach-recording', { visible: true })
  // At the attachment limit, rejection must leave the voice preview usable.
  await page.evaluate(()=>{
    const input=document.querySelector('#file-input')
    const data=new DataTransfer()
    for(let i=0;i<8;i++)data.items.add(new File(['x'],i+'.wav',{type:'audio/wav'}))
    input.files=data.files
    input.dispatchEvent(new Event('change'))
  })
  await page.click('#attach-recording')
  assert(await page.$eval('#recording-preview',e=>!e.hidden&&!!e.src))
  for(let i=0;i<8;i++)await page.click('.remove-file')
  await page.click('#attach-recording')
  await page.type('#prompt', 'Ortam sesi üret.')
  assert.equal(calls, 0)
  await page.click('#send')
  await page.waitForSelector('.message.user', { visible: true })
  assert.equal(await page.$eval('#intro', (el) => el.hidden), true)
  assert.equal(await page.$eval('#prompt', (el) => el.value), '')
  await page.waitForSelector('.plan button', { visible: true })
  assert.equal(calls, 1)
  await page.click('.plan button')
  await page.waitForSelector('.job-status[data-status=done]', {
    timeout: 25000,
  })
  assert.equal(calls, 1)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: 1440 / 390, project, Enter, virtual microphone, draft, upload, proposal and approved MCP output',
  )
} finally {
  await browser?.close()
  await studio?.close()
  fs.rmSync(directory, { recursive: true, force: true })
}

