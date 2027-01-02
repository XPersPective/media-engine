import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareCuts } from '../scripts/review-cuts.mjs'

const plan = { frames: 6, shots: [
  { id: 'a', start: 0, hero: 1, end: 3 },
  { id: 'b', start: 3, hero: 4, end: 6 },
] }
const means = [[1, 1, 1], [8, 8, 8], [5, 5, 5], [5, 8, 9], [8, 8, 8], [2, 1, 1]]

test('exact cut difference survives identical hero colors', () => {
  assert.deepEqual(compareCuts(plan, means), [
    { from: 'a', to: 'b', frames: [2, 3], cutRGB: 5, heroRGB: 0 },
  ])
})

test('cut inspection rejects gaps, invalid heroes, partial shots and missing frames', () => {
  assert.throws(() => compareCuts(plan, means.slice(1)), /count/)
  for (const patch of [{ start: 4 }, { hero: 6 }, { end: 5 }]) {
    const copy = structuredClone(plan)
    Object.assign(copy.shots[1], patch)
    assert.throws(() => compareCuts(copy, means), /shot/)
  }
})
