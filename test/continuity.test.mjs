import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { checkContinuity } from '../core/continuity.mjs'
import { motionReview } from '../core/motion-review.mjs'
import { renderSettings } from '../core/stage.mjs'
import { validate } from '../adapters/visual-canvas2d/export.cjs'

const intact = { size: 40, state: 'intact' }
const broken = { ...intact, state: 'broken' }
const item = {
  id: 'panel',
  unit: 'cm',
  reference: 'source drawing: width',
  byShot: [intact, broken],
}
test('physical size, identity and state survive camera changes and occlusion', () => {
  assert.throws(() => checkContinuity(undefined, 2), /continuityLedger/)
  assert.throws(() => checkContinuity([item], 2), /panel/)
  const changed = {
    ...item,
    byShot: [intact, { ...broken, change: 'impact at frame 20' }],
  }
  checkContinuity([changed], 2)
  assert.throws(() => checkContinuity([changed, changed], 2), /Yinelenen/)
  assert.throws(() => checkContinuity([changed], 3), /her plan/)
  assert.throws(
    () =>
      checkContinuity([{ ...item, byShot: [...changed.byShot, intact] }], 3),
    /plan 3/,
  )
  assert.throws(
    () =>
      checkContinuity(
        [{ ...item, byShot: [intact, { ...intact, size: 41 }] }],
        2,
      ),
    /plan 2/,
  )
  assert.throws(() =>
    checkContinuity([{ ...item, byShot: [{ ...intact, size: 0 }] }], 1),
  )
})
test('stage and direct Canvas export enforce the ledger and do not reuse unrelated defaults', async () => {
  const { cfg } = await renderSettings({ format: 'mp4' })
  const scene = { shots: cfg.shots }
  await assert.rejects(
    renderSettings({ format: 'mp4', scene }),
    /continuityLedger/,
  )
  await renderSettings({ format: 'png', scene })
  await renderSettings({
    format: 'mp4',
    scene: { ...scene, continuityLedger: cfg.continuityLedger },
  })
  const plan = JSON.parse(
    fs.readFileSync('protocols/story-animatic/references/example-plan.json'),
  )
  const start = plan.frames
  plan.shots.push({
    ...plan.shots[0],
    id: 'second',
    start,
    hero: start + 1,
    end: start * 2,
  })
  plan.frames *= 2
  assert.throws(() => validate(plan), /continuityLedger/)
  plan.continuityLedger = [{ ...item, byShot: [intact, intact] }]
  validate(plan)
})
test('adjacent frame report excludes cuts and identifies holds and missing frames', () => {
  const report = motionReview(
    [
      { id: 'a', start: 0, end: 3 },
      { id: 'b', start: 3, end: 5 },
    ],
    2,
  )
  for (const x of [0, 0, 12, 255]) report.add(Buffer.from([x, x]))
  assert.throws(() => report.finish(), /kare/)
  report.add(Buffer.from([254, 254]))
  const [a, b] = report.finish()
  assert.deepEqual([a.at, a.largestChange, a.longestQuietFrames], [2, 12, 2])
  assert.equal(b.largestChange, 1)
  assert.equal(a.pairs + b.pairs, 3)
  assert.throws(() => report.add(Buffer.alloc(2)), /aralığı/)
})
