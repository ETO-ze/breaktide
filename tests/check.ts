import assert from 'node:assert/strict'
import { Raid, idle, reach } from '../src/game/simulation'
import {
  blocked,
  caches,
  distance,
  exit,
  halfWidth,
  halfDepth,
  spawn,
  patrols,
  visible,
} from '../src/game/harbor'
import { equip, fresh, parseProfile, sell, settle } from '../src/game/profile'
import { modes, timer, usedSlots, valueOf } from '../src/game/catalog'
const step = (raid: Raid, t: number, keys = {}) => {
  for (let i = 0; i < Math.round(t * 60); i++) raid.step(1 / 60, { ...idle(), ...keys })
}
let count = 0
function check(label: string, test: () => void) {
  test()
  console.log('OK', ++count, label)
}
check('all spawns, obstacles and cases, continuous walking routes on 0.5m grid', () => {
  const boxes = caches()
  for (const d of patrols) assert(!blocked(d.x, d.z, 0.67), JSON.stringify(d))
  for (const c of boxes) assert(!blocked(c.x, c.z, 0.56), JSON.stringify(c))
  const stack = [spawn],
    seen = new Set<string>(),
    found = new Set<number>()
  let canExit = false
  while (stack.length) {
    const p = stack.pop()!,
      id = p.x + '_' + p.z
    if (seen.has(id)) continue
    seen.add(id)
    if (blocked(p.x, p.z, 0.4) || boxes.some((b) => Math.abs(p.x - b.x) < 0.95 && Math.abs(p.z - b.z) < 0.8))
      continue
    for (const [idx, b] of boxes.entries())
      if (distance(p, b) < reach && visible(p, b, 1.65, 0.8)) found.add(idx)
    if (distance(p, exit) < exit.radius) canExit = true
    for (const dir of [-0.5, 0.5]) stack.push({ x: p.x + dir, z: p.z }, { x: p.x, z: p.z + dir })
  }
  assert.equal(found.size, boxes.length)
  assert(canExit)
  assert(blocked(halfWidth, 0) && blocked(0, halfDepth))
  assert(!visible({ x: -4, z: 27 }, { x: -11, z: 27 }))
})
check('walking from the south quay, pickup, reach north, hold, success, settle once', () => {
  const p = fresh(),
    raid = new Raid(p, 42)
  raid.pick()
  assert.equal(raid.cargo.length, 0)
  step(raid, 0.55, { forward: 1 })
  raid.pick()
  assert.equal(raid.cargo.length, 1)
  step(raid, 9, { forward: 1, sprint: true })
  assert(raid.inside)
  step(raid, 5)
  assert.equal(raid.result?.outcome, 'extracted')
  const a = settle(p, raid.result!)
  settle(p, raid.result!)
  assert.equal(p.warehouse.length, 1)
  assert.equal(p.successes, 1)
  assert.equal(a.value, 650)
  assert.equal(sell(p, 9), 0)
  assert.equal(sell(p, 0), 650)
  assert.equal(p.credits, 6650)
  assert.equal(sell(p, 'all'), 0)
  step(raid, 60)
  raid.pick()
  raid.drop(0)
  assert.equal(raid.cargo.length, 1)
})
check('empty exit blocked, hold resets on leaving, re-entry works', () => {
  const raid = new Raid(fresh(), 42)
  raid.drones.length = 0
  Object.assign(raid.player, exit)
  step(raid, 6)
  assert.equal(raid.hold, 0)
  raid.cargo.push({ item: 'disk', value: 650 })
  step(raid, 2)
  assert(raid.hold > 1.9)
  raid.player.z += 6
  step(raid, 0.1)
  assert.equal(raid.hold, 0)
  raid.player.z -= 6
  step(raid, 4.1)
  assert.equal(raid.result?.outcome, 'extracted')
})
check('drop restores the right case and never duplicates an item', () => {
  const r = new Raid(fresh(), 42)
  for (const c of r.boxes) {
    Object.assign(r.player, c)
    r.pick()
  }
  assert.equal(usedSlots(r.cargo), 6)
  const n = r.cargo.length
  assert.equal(r.boxes.filter((b) => b.opened).length, n)
  r.drop(-1)
  r.drop(n)
  r.drop(1)
  assert(!r.boxes[1].opened && r.boxes[0].opened)
  Object.assign(r.player, r.boxes[1])
  r.pick()
  r.pick()
  assert.equal(r.cargo.length, n)
})
check('surge value, both contracts, income and bulk sale', () => {
  const p = fresh()
  p.mode = 'surge'
  const r = new Raid(p, 42)
  r.drones.length = 0
  for (const c of r.boxes.slice(0, 3)) {
    Object.assign(r.player, c)
    r.pick()
  }
  assert.equal(valueOf(r.cargo), 4575)
  r.kills = 2
  Object.assign(r.player, r.evacuation)
  step(r, 4.1)
  assert.equal(settle(p, r.result!).bonus, 1800)
  assert.equal(p.credits, 7800)
  assert.equal(sell(p, 'all'), 4575)
  assert.equal(p.credits, 12375)
  assert.equal(p.earned, 6375)
})
check('loss, time limit, abandon, owned equipment and previous warehouse intact', () => {
  const p = fresh()
  equip(p, 'shell')
  p.warehouse.push({ item: 'core', value: 1750 })
  for (const mode of ['lost', 'timeout', 'abandoned']) {
    const r = new Raid(p, 42)
    r.cargo.push({ item: 'archive', value: 3200 })
    if (mode === 'lost') {
      r.hp = 1
      r.shield = 0
      r.player.z = 17
      step(r, 10)
    }
    if (mode === 'timeout') {
      r.time = modes.normal.time - 0.05
      step(r, 0.1)
    }
    if (mode === 'abandoned') r.finish('abandoned')
    assert.equal(r.result?.outcome, mode)
    settle(p, r.result!)
    assert.equal(p.warehouse.length, 1)
    assert.equal(p.loadout.suit, 'shell')
  }
  assert.equal(p.successes, 0)
  assert.equal(p.sorties, 3)
})
check('equipment is permanent and checks credit before charging', () => {
  const p = fresh()
  assert(equip(p, 'cargo'))
  assert.equal(p.credits, 2200)
  assert(equip(p, 'scout'))
  assert(equip(p, 'cargo'))
  assert(!equip(p, 'flux'))
  assert.equal(p.credits, 2200)
  assert.equal(p.loadout.device, 'echo')
  const r = new Raid(p, 42)
  assert.equal(r.free, 10)
  assert.equal(r.stats.speed, 0.94)
})
check('invalid save, non-numeric preference, wrong slot, normal save roundtrip', () => {
  assert.deepEqual(parseProfile('?!'), fresh())
  assert.deepEqual(parseProfile(null), fresh())
  const p = fresh()
  equip(p, 'flux')
  assert.deepEqual(parseProfile(JSON.stringify(p)), p)
  const corrupt = parseProfile(
    JSON.stringify({
      ...p,
      role: 'x',
      mode: 'n',
      credits: -7,
      loadout: { suit: 'echo' },
      prefs: { sensitivity: '99' },
      warehouse: [{ item: 'oops' }],
    })
  )
  assert.equal(corrupt.role, 'vanguard')
  assert.equal(corrupt.credits, 6000)
  assert.equal(corrupt.loadout.suit, 'weave')
  assert.equal(corrupt.prefs.sensitivity, 1)
  assert(!corrupt.warehouse.length)
  assert.equal(timer(60.2), '01:01')
})
check('operator abilities and cooldowns', () => {
  const p = fresh(),
    r = new Raid(p, 42)
  r.skill()
  step(r, 8.2)
  r.skill()
  assert(!r.scan)
  step(r, 14)
  r.skill()
  assert(r.scan)
  p.role = 'pilot'
  const m = new Raid(p, 42)
  m.skill()
  assert.equal(m.cooldown, 0)
  m.hp = 33
  m.skill()
  assert.equal(m.hp, 88)
  m.heal()
  assert.equal(m.hp, 100)
  assert.equal(m.meds, 2)
  p.role = 'warden'
  const w = new Raid(p, 42)
  w.player.z = 18
  w.skill()
  step(w, 5.9)
  assert.equal(w.shield, 47)
  assert(w.guarded)
})
check('3D aiming, pulsing, depletion and recharging', () => {
  const r = new Raid(fresh(), 42)
  r.drones.splice(1)
  r.player.z = 21
  r.pitch = 0.06
  step(r, 0.75, { fire: true })
  assert.equal(r.kills, 1)
  assert(r.energy < r.stats.energy)
  r.charge()
  step(r, 1.8)
  assert.equal(r.energy, r.stats.energy)
  step(r, 4, { fire: true })
  assert(r.reload > 0)
  step(r, 2)
  assert.equal(r.energy, r.stats.energy)
})
console.log(count, 'checks passed')
