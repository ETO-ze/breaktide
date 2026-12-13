import assert from 'node:assert/strict'
import { blocked, distance, eye, front, port, support, visible } from '../src/game/harbor'
import { bodyRadius, planVault, traverseVault } from '../src/game/mobility'
import { fresh } from '../src/game/profile'
import { Raid, idle, type Input } from '../src/game/simulation'
import { playerCamera, ringStrike } from '../src/render/player-camera'

function practice(arena = false) {
  const p = fresh()
  if (arena) p.scenario = 'conquest'
  const r = new Raid(p, 77)
  r.drones.length = 0
  r.bots.length = 0
  return r
}
function tick(r: Raid, frames: number, input: Partial<Input> = {}) {
  const controls = { ...idle(), ...input }
  for (let i = 0; i < frames; i++) r.step(1 / 60, controls)
}
let count = 0
function check(label: string, work: () => void) {
  work()
  console.log('OK', ++count, label)
}
check('held crouch temporarily lowers the eyes and respects a latched crouch', () => {
  const r = practice()
  tick(r, 20, { holdCrouch: true })
  const low = r.eyes
  assert(r.crouched && low < 1)
  tick(r, 20)
  assert(!r.crouched && r.eyes === eye)
  r.crouch()
  tick(r, 20, { holdCrouch: true })
  tick(r, 20)
  assert(r.crouched && r.eyes === low)
  r.prone()
  tick(r, 30)
  assert(r.eyes < low && r.proneActive)
  r.crouch()
  tick(r, 24)
  assert(!r.proneActive && r.eyes === low)
  r.crouch()
  tick(r, 20)
  assert(!r.crouched && r.eyes === eye)
})
check('quiet steps mute footfalls, prone crawls, sprint can override quiet', () => {
  const travel = (input: Partial<Input>, prone = false) => {
    const r = practice()
    if (prone) r.prone()
    tick(r, 24)
    const origin = { ...r.player }
    tick(r, 60, { forward: 1, ...input })
    return { metres: distance(origin, r.player), walked: r.events.some((e) => e.sound === 'walk') }
  }
  const walk = travel({}),
    run = travel({ sprint: true, quiet: true }),
    slow = travel({ quiet: true }),
    crawl = travel({}, true)
  assert(run.metres > walk.metres && walk.metres > slow.metres && slow.metres > crawl.metres)
  assert(run.walked && walk.walked && !slow.walked && !crawl.walked)
})
check('lean moves the camera and pulse origin without moving the body', () => {
  const r = practice()
  const center = { ...r.player }
  tick(r, 12, { lean: -1 })
  assert.equal(r.lean, -1)
  assert.equal(r.viewpoint.x, center.x - 0.5)
  r.pulse()
  const impact = r.events.find((e) => e.impact)?.impact
  assert.equal(impact?.x, r.viewpoint.x)
  tick(r, 24, { lean: 1 })
  assert.equal(r.viewpoint.x, center.x + 0.5)
  r.look(Math.PI / 2, 0)
  assert.equal(r.viewpoint.z, center.z + 0.5)
  assert.deepEqual(r.player, center)
  tick(r, 12)
  assert.equal(r.viewpoint, r.player)
})
check('lean is clipped by the margin of walls, boxes and world boundaries during rotation', () => {
  const r = practice()
  Object.assign(r.player, { x: 6.6, z: 26 })
  for (let i = 0; i < 96; i++) {
    r.look(Math.PI / 48, 0)
    tick(r, 1, { lean: 1 })
    assert(r.viewpoint.x <= 6.816)
    assert(visible(r.player, r.viewpoint, r.eyes, r.eyes, r.layout))
  }
  Object.assign(r.player, { x: 33.6, z: 28 })
  tick(r, 12, { lean: 1 })
  assert(r.viewpoint.x < 33.82)
  Object.assign(r.player, { x: -0.4, z: 30.6 })
  r.prone()
  tick(r, 28, { lean: -1 })
  assert(r.viewpoint.x > -0.57)
})
check('focused sprint holds the view steady for a limited time and recovers on release', () => {
  const r = practice()
  const held = { focus: true, sprint: true }
  tick(r, 32, held)
  assert(r.steady && !r.sprinting && r.breath < 1 && r.steadiness > 0.96)
  tick(r, 284, held)
  assert(!r.steady && r.breath < 0.2)
  tick(r, 360)
  assert.equal(r.breath, 1)
  tick(r, 30, held)
  assert(r.steady)
})
check('forward jump vaults the barricade, neutral jump and high containers do not auto-vault', () => {
  const r = practice(true)
  Object.assign(r.player, { x: -3.45, z: 6.1 })
  r.jump()
  tick(r, 1, { forward: 1 })
  assert(r.vaulting)
  for (let i = 0; i < 54; i++) {
    tick(r, 1)
    assert(!blocked(r.player.x, r.player.z, bodyRadius, r.layout, r.elevation))
  }
  assert(!r.vaulting && r.player.z < 4.1 && r.elevation === 0)
  Object.assign(r.player, { x: -7, z: 46.2 })
  r.jump()
  tick(r, 48, { forward: 1 })
  assert(!r.vaulting && r.player.z > 45.7)
})
check('a diagonal vault always clears the full footprint and rejects a blocked landing', () => {
  const boxes = practice().boxes
  let swept = 0
  for (const layout of [front, port]) {
    const cases = layout.id === 'port' ? boxes : []
    for (const o of layout.obstacles.filter((o) => o.h < 1.5))
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const from = { x: o.x + Math.sin(a) * (o.w / 2 + 0.89), z: o.z + Math.cos(a) * (o.d / 2 + 0.89) }
        if (support(from, bodyRadius, layout, cases) > 0) continue
        const plan = planVault(from, -a, layout, cases)
        if (!plan) continue
        swept++
        const point = { ...from }
        while (plan.elapsed < plan.duration) {
          const step = traverseVault(plan, point, 1 / 120)
          assert(support(point, bodyRadius, layout, cases) <= step.elevation)
        }
        assert.equal(support(point, bodyRadius, layout, cases), 0)
      }
  }
  assert(swept >= 30)
  const layout = {
    ...front,
    obstacles: [
      { kind: 'block' as const, x: 0, z: 5, w: 4, d: 1, h: 1.1 },
      { kind: 'shed' as const, x: 0, z: 2.5, w: 5, d: 2, h: 6 },
    ],
  }
  assert(!planVault({ x: 0, z: 6.1 }, 0, layout, []))
})
check('a dive needs a forward sprint and ends prone without moving through a wall', () => {
  const r = practice()
  r.dive()
  tick(r, 1)
  assert(!r.diving && !r.proneActive)
  r.dive()
  tick(r, 1, { forward: 1, sprint: true })
  assert(r.diving)
  tick(r, 36)
  assert(r.proneActive && r.eyes < 0.5 && r.player.z < 32.5)
  const wall = practice(true)
  Object.assign(wall.player, { x: -7, z: 46.2 })
  wall.dive()
  tick(wall, 42, { forward: 1, sprint: true })
  assert(wall.proneActive && wall.player.z > 45.7)
})
check('zoom affects only focused views and the induction ring has a bounded reach cycle', () => {
  const r = practice()
  const wide = playerCamera(r, 16 / 9).fov
  r.field.zoom = 2
  assert.equal(playerCamera(r, 16 / 9).fov, wide)
  tick(r, 60, { focus: true })
  const narrow = playerCamera(r, 16 / 9).fov
  r.field.zoom = 1
  const normal = playerCamera(r, 16 / 9).fov
  assert(Math.abs(Math.tan((normal * Math.PI) / 360) / Math.tan((narrow * Math.PI) / 360) - 2) < 0.0001)
  r.field.select(2)
  tick(r, 24, { focus: true })
  assert(r.field.melee && r.aim < 0.01)
  r.field.swingTool()
  assert(ringStrike(r) < 0.001)
  tick(r, 9)
  assert(ringStrike(r) > 0.9)
  tick(r, 15)
  assert(ringStrike(r) < 0.001)
})
console.log(count + ' movement checks passed')
