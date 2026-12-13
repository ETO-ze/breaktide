import assert from 'node:assert/strict'
import { defaults, loadLayout, saveLayout, normalize, boxOf, padIds, touchKey } from '../src/ui/touch-layout'
let count = 0
function test(name: string, fn: () => void) {
  fn()
  console.log('OK', ++count, name)
}
test('independent defaults and finite configuration', () => {
  const a = defaults(),
    b = defaults()
  assert.equal(padIds.length, 29)
  a.fire.x = 41
  assert.notEqual(a.fire.x, b.fire.x)
  assert.deepEqual(normalize(null), b)
  assert.deepEqual(normalize({ fire: { x: 1, y: Infinity, size: 100, opacity: 80 } }), b)
  assert.deepEqual(normalize({ fire: { x: 145, y: -5, size: 800, opacity: 4 } }).fire, {
    x: 100,
    y: 0,
    size: 160,
    opacity: 15,
  })
})
test('edge clamping at both slider limits across 6 safe areas', () => {
  for (const [w, h] of [
    [560, 300],
    [632, 313],
    [772, 353],
    [907, 405],
    [1016, 761],
    [2080, 941],
  ]) {
    for (const id of padIds) {
      for (const size of [60, 160])
        for (const x of [0, 100]) {
          const box = boxOf(id, { x, y: x, size, opacity: 15 }, w, h)
          assert(
            box.x >= box.width / 2 &&
              box.y >= box.height / 2 &&
              box.x + box.width / 2 <= w + 0.01 &&
              box.y + box.height / 2 <= h + 0.01
          )
        }
    }
  }
})
test('default hit boxes keep the centre clear and each pad reachable', () => {
  for (const [w, h] of [
    [560, 300],
    [632, 313],
    [772, 353],
    [907, 405],
    [1016, 761],
    [2080, 941],
  ]) {
    const layout = defaults()
    for (const a of padIds) {
      const r = boxOf(a, layout[a], w, h)
      assert(Math.abs(r.x - w / 2) > w * 0.14 || Math.abs(r.y - h / 2) > h * 0.22)
      for (const b of padIds) {
        if (a === b) continue
        const q = boxOf(b, layout[b], w, h)
        assert(
          Math.abs(q.x - r.x) > q.width * 0.5 || Math.abs(q.y - r.y) > q.height * 0.5,
          a + ' blocked by ' + b
        )
      }
    }
  }
})
test('malformed storage, save, cancelled draft and defaults', () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const memory = new Map([[touchKey, 'INVALID']])
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k: string) => memory.get(k), setItem: (k: string, v: string) => memory.set(k, v) },
    })
    assert.deepEqual(loadLayout(), defaults())
    const draft = loadLayout()
    draft.stick.x = 23
    assert(saveLayout(draft))
    draft.stick.x = 91
    assert.equal(loadLayout().stick.x, 23)
    assert.equal(JSON.parse(memory.get(touchKey)!).stick.x, 23)
    assert(saveLayout(defaults()))
    assert.deepEqual(loadLayout(), defaults())
  } finally {
    if (desc) Object.defineProperty(globalThis, 'localStorage', desc)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
console.log(count + ' touch layout checks passed')
