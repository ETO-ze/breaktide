import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Raid, idle } from '../src/game/simulation'
import { roles, loot, valueOf, type Strength, type Difficulty } from '../src/game/catalog'
import { bearing, blocked, clamp, distance, wrap } from '../src/game/harbor'
import { decodeTransfer, encodeTransfer } from '../src/game/transfer'
import { fresh, settle } from '../src/game/profile'

type Route = 'wait' | 'first' | 'contract'
const repeats = Math.max(1, Math.min(100, Math.floor(Number(process.argv[3]) || 5)))
function run(seed: number, mode: Difficulty, strength: Strength, route: Route) {
  const p = fresh()
  p.escort = true
  p.role = roles[seed % roles.length]
  p.strength = strength
  p.mode = mode
  const r = new Raid(p, seed)
  const input = idle()
  let checks = 0,
    clipped = 0,
    maxStreak = 0,
    stalls = 0,
    packChecks = 0,
    following = 0,
    allySamples = 0
  // All three routes play the actual simulation. The first holds position.
  // The other two know the walkable map but never teleport, set hp, remove
  // rivals, grant goods or call finish().
  r.escortTo('search')
  const desired = route === 'first' ? 1 : 3
  for (let i = 0; i < 18120 && !r.result; i++) {
    if (i % 8 === 0 && i > 70 && !r.dead && route !== 'wait') {
      if (r.hp < 54 && r.meds) r.heal()
      if (!r.rescue.local && r.rescue.nearby) r.pick()
      if (!r.rescue.local) {
        const c = r.nearby
        if (c && r.cargo.length < desired && r.free >= loot[c.item].size) r.pick()
      }
      const toExit = r.cargo.length >= desired || (r.cargo.length > 0 && (r.free < 2 || r.time > 55))
      const command = toExit ? 'exit' : 'search'
      if (r.escortOrder !== command) r.escortTo(command)
      let box = r.nearest.box
      if (!toExit && box && loot[box.item].size > r.free) {
        box = r.boxes
          .filter((b) => !b.opened && loot[b.item].size <= r.free)
          .sort((a, b) => distance(a, r.player) - distance(b, r.player))[0]
      }
      const target = toExit || !box ? r.evacuation : box
      const next = r.director.grid.next(r.player, target)
      const road = bearing(r.player, next)
      r.look(clamp(wrap(road - r.yaw), -0.29, 0.29), 0)
      const wait = !!r.rescue.local || (toExit && r.inside)
      input.forward = wait ? 0 : Math.cos(road - r.yaw)
      input.right = wait ? 0 : Math.sin(road - r.yaw)
      input.sprint = true
      input.fire = !wait && !!r.focusTarget
      if (i % 80 === 0 && r.cooldown <= 0) r.skill()
    }
    r.step(1 / 60, input)
    r.events.length = 0
    if (i % 15 !== 0) continue
    packChecks++
    const origins = [
      ...r.origins,
      ...r.bots.flatMap((b) => b.carried),
      ...r.packs.flatMap((pack) => pack.origins),
    ]
    assert.equal(origins.length, new Set(origins).size)
    assert.equal(origins.length, r.boxes.filter((b) => b.opened).length)
    assert.equal(r.origins.length, r.cargo.length)
    if (r.dead) assert.equal(r.hold, 0)
    for (const member of r.crew) {
      assert.equal(member.carried.length, 0)
      assert.equal(member.escaped, false)
      if (member.target >= 0) assert.notEqual(r.bots[member.target].team, r.team)
      assert.notEqual(member.target, -1)
      if (member.hp <= 0) continue
      checks++
      if (
        !Number.isFinite(member.x + member.z) ||
        blocked(member.x, member.z, r.director.grid.radius, r.layout)
      )
        clipped++
      if (member.stuck > 4) stalls++
      maxStreak = Math.max(maxStreak, member.stuck)
      if (!r.dead && i > 120) {
        allySamples++
        if (distance(member, r.player) <= 12) following++
      }
    }
  }
  assert(r.result)
  assert(r.result.duration <= (mode === 'normal' ? 300 : 180))
  assert.equal(clipped, 0)
  assert(r.result.squad)
  assert(r.result.squad.rescues <= 3)
  const row = settle(p, r.result)
  assert.equal(settle(p, r.result), row)
  assert.equal(p.sorties, 1)
  assert.equal(p.warehouse.length, row.outcome === 'extracted' ? r.cargo.length : 0)
  assert.equal(valueOf(p.warehouse), row.value)
  const imported = decodeTransfer(encodeTransfer(p))
  assert(imported?.escort)
  assert.deepEqual(imported.history[0].squad, r.result.squad)
  assert.equal(imported.history[0].count, p.warehouse.length)
  return {
    seed,
    mode,
    strength,
    role: p.role,
    route,
    outcome: row.outcome,
    seconds: row.duration,
    goods: row.count,
    value: row.value,
    bonus: row.bonus,
    standing: row.squad!.standing,
    rescues: row.squad!.rescues,
    checks,
    clipped,
    packChecks,
    maxStreak,
    stalls,
    allySamples,
    following,
  }
}
const rows: ReturnType<typeof run>[] = []
for (const route of ['wait', 'first', 'contract'] as const)
  for (const mode of ['normal', 'surge'] as const)
    for (const strength of ['rookie', 'regular', 'expert'] as const)
      for (let i = 0; i < repeats; i++) rows.push(run(763 + i * 71, mode, strength, route))
const groups = []
for (const route of ['wait', 'first', 'contract'] as const)
  for (const mode of ['normal', 'surge'] as const) {
    const matches = rows.filter((x) => x.route === route && x.mode === mode)
    const avg = (field: 'standing' | 'seconds') =>
      Number((matches.reduce((n, r) => n + r[field], 0) / matches.length).toFixed(2))
    groups.push({
      route,
      mode,
      count: matches.length,
      extracted: matches.filter((r) => r.outcome === 'extracted').length,
      three: matches.filter((r) => r.goods >= 3).length,
      avgStanding: avg('standing'),
      avgSeconds: avg('seconds'),
      rescues: matches.reduce((n, r) => n + r.rescues, 0),
    })
  }
const sum = (key: 'checks' | 'clipped' | 'packChecks' | 'following' | 'rescues' | 'allySamples' | 'stalls') =>
  rows.reduce((n, r) => n + r[key], 0)
const total = {
  matches: rows.length,
  checks: sum('checks'),
  clips: sum('clipped'),
  rescues: sum('rescues'),
  packChecks: sum('packChecks'),
  stalls: sum('stalls'),
  maxStreak: Math.max(...rows.map((r) => r.maxStreak)),
  within12m: sum('following'),
  allySamples: sum('allySamples'),
}
mkdirSync('output', { recursive: true })
writeFileSync('output/crew.json', JSON.stringify({ repeats, groups, total, results: rows }, null, 2))
console.table(groups)
console.log(total)
