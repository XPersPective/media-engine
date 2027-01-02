import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const context = vm.createContext({
  URLSearchParams,
  location: { search: '' },
  document: { createElement: () => ({}) },
})
for (const script of ['core.js', 'cinema.js']) {
  const url = new URL('../engines/canvas2d/' + script, import.meta.url)
  vm.runInContext(readFileSync(url, 'utf8'), context, { filename: script })
}
const branches = context.Cinema.layout.coniferBranches

test('conifer shape depends on the asset seed, independent of render order', () => {
  const layout = (seed) => branches(400, 520, 340, 160, -4, seed)
  const original = layout(101)
  assert.notDeepEqual(original, layout(202))
  assert.deepEqual(original, layout(101))
  const shifted = branches(437, 521, 340, 160, -4, 101)
  for (const [i, b] of original.entries()) {
    const moved = shifted[i]
    assert.ok(Math.abs(moved.ax - b.ax - 37) < 1e-9)
    assert.ok(Math.abs(moved.ay - b.ay - 1) < 1e-9)
    assert.deepEqual({ ...moved, ax: b.ax, ay: b.ay }, { ...b })
  }
})

test('branches attach to the leaning trunk at staggered heights on both sides', () => {
  for (const h of [52, 78, 170, 440]) {
    for (let seed = 1; seed < 81; seed++) {
      const lean = (seed % 11) - 5
      const tree = branches(30, 500, h, h / 2, lean, seed)
      assert.equal(new Set(tree.map(b => b.key)).size, tree.length)
      for (const [i, b] of tree.entries()) {
        const t = (500 - b.ay) / h
        assert.ok(t > 0 && t < 1 && b.breadth > 0)
        assert.ok(Math.abs(b.ax - (30 + lean * t)) < 1e-9)
        assert.ok(Math.abs(b.dx) < 0.32 * h && Number.isFinite(b.dy))
        if (i) assert.ok(b.depth >= tree[i - 1].depth)
      }
      const heights = side => tree.filter(b => Math.sign(b.dx) === side)
        .map(b => b.ay).sort((x, y) => x - y)
      assert.ok(heights(-1).length && heights(1).length)
      assert.notDeepEqual(heights(-1), heights(1))
    }
  }
})
