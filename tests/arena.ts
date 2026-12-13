import assert from 'node:assert/strict'
import { Resolution } from '../src/render/resolution'
import { travelBlocked } from '../src/game/bots'
import { Frontline, targetPoints } from '../src/game/frontline'
import { encodeTransfer, decodeTransfer } from '../src/game/transfer'
import { Coordination } from '../src/game/coordination'
import { navigation, Navigation } from '../src/game/navigation'
import { front, port, distance, visible, blocked, spawn, exit } from '../src/game/harbor'
import { gear, gearIds, operators, roles, starter, stats } from '../src/game/catalog'
import { Raid, idle } from '../src/game/simulation'
import { equip, fresh, parseProfile, settle } from '../src/game/profile'

const step = (raid: Raid, t: number, keys = {}) => {
  for (let i = 0; i < Math.round(t * 60); i++) raid.step(1 / 60, { ...idle(), ...keys })
}
let count = 0
function check(label: string, test: () => void) {
  test()
  console.log('OK', ++count, label)
}
function battle(
  scenario: 'conquest' | 'rush' = 'conquest',
  team: 0 | 1 = 0,
  scale: 8 | 16 | 32 = 8,
  seed = 42
) {
  const p = fresh()
  p.scenario = scenario
  p.team = team
  p.scale = scale
  return new Raid(p, seed)
}
check('legacy saves get free secondary, helmet and vest while keeping gear and storage', () => {
  const old = {
    version: 1,
    role: 'pilot',
    loadout: { device: 'flux', suit: 'weave', bag: 'cargo' },
    unlocked: ['echo', 'weave', 'scout', 'flux', 'cargo'],
    credits: 345,
    warehouse: [{ item: 'archive', value: 3200 }],
    history: [],
    sorties: 5,
    successes: 3,
    earned: 8900,
  }
  const p = parseProfile(JSON.stringify(old))
  assert.deepEqual(p.loadout, { ...starter, device: 'flux', bag: 'cargo' })
  assert.equal(p.warehouse[0].value, 3200)
  assert.equal(p.credits, 345)
  assert.equal(p.successes, 3)
  assert.equal(p.matches, 0)
  p.presets[0] = { ...p.loadout }
  p.presets[1] = { ...p.loadout, suit: 'shell' }
  const parsed = parseProfile(JSON.stringify(p))
  assert.deepEqual(parsed.presets[0], p.loadout)
  assert.equal(parsed.presets[1], null)
})
check('18 gear options, each changes match stats, plus credit and slot validation', () => {
  assert.equal(gearIds.length, 18)
  const p = fresh()
  p.credits = 100000
  for (const id of gearIds) {
    const slot = gear[id].slot,
      s = slot === 'secondary'
    assert(equip(p, id))
    assert.equal(p.loadout[slot], id)
    if (gear[id].price)
      assert.notDeepEqual(stats({ ...starter, [slot]: id }, p.role, s), stats(starter, p.role, s))
  }
  assert.equal(p.unlocked.length, 18)
  assert.equal(p.credits, 100000 - gearIds.reduce((a, x) => a + gear[x].price, 0))
  const r = new Raid(p, 321)
  assert.deepEqual(r.cells, [14, 12])
  assert.equal(r.stats.shield, 110)
  assert.equal(r.free, 10)
})
check('switching cancels charging without duplicating energy, both cells recharge', () => {
  const r = new Raid(fresh(), 123)
  r.pulse()
  r.charge()
  assert(r.reload)
  r.swap()
  assert.equal(r.reload, 0)
  assert.equal(r.device, 'spark')
  assert.equal(r.energy, 12)
  step(r, 0.33)
  r.pulse()
  assert.equal(r.energy, 11)
  r.swap(0)
  assert.equal(r.energy, 23)
  r.charge()
  step(r, 1.8)
  assert.equal(r.energy, 24)
  r.swap(1)
  assert.equal(r.energy, 11)
  r.charge()
  step(r, 1.1)
  assert.equal(r.energy, 12)
})
check('8 operators with distinct abilities, passives, durations and cooldowns', () => {
  assert.equal(roles.length, 8)
  for (const role of roles) {
    const p = fresh()
    p.role = role
    p.scenario = 'conquest'
    const r = new Raid(p, 100),
      friend = r.bots[0]
    friend.hp = 40
    friend.shield = 0
    r.hp = 33
    r.shield = 0
    r.energy = 1
    r.skill()
    assert.equal(r.cooldown, operators[role].cooldown)
    assert.equal(r.active, operators[role].duration)
    assert.notDeepEqual(stats(starter, role), stats(starter))
    if (role === 'mender') {
      assert.equal(friend.hp, 78)
      assert.equal(r.hp, 71)
      assert.equal(r.me.points, 20)
    }
    if (role === 'bolt') {
      assert.equal(friend.shield, 20)
      assert.equal(r.shield, 35)
      assert(r.stats.charge < 1.4)
    }
    if (role === 'ember') {
      assert.equal(r.energy, 24)
      step(r, 1, { fire: true })
      assert.equal(r.energy, 24)
    }
    if (role === 'vanguard') assert(r.scan)
    if (role === 'warden') assert(r.guarded)
    if (role === 'pilot') {
      assert.equal(r.hp, 88)
      assert.equal(r.meds, 3)
    }
    if (role === 'kite') {
      const foe = r.bots.find((b) => b.team === 1)!
      Object.assign(foe, r.player)
      step(r, 0.2)
      assert(foe.jam > 0)
    }
    if (role === 'drift') {
      step(r, 1, { forward: 1 })
      assert(distance(r.player, r.battle!.spawn(0, 0)) > 6.4)
    }
  }
})
check('32 spawn slots per side reach each active objective in every sector', () => {
  const g = navigation(front)
  for (const mode of ['conquest', 'rush'] as const) {
    const m = new Frontline(mode, 32, 'regular')
    for (const [stage, z] of m.zones.entries()) {
      assert(!blocked(z.x, z.z, 0.4, front))
      for (const team of [0, 1] as const) {
        const positions = Array.from({ length: 32 }, (_, slot) => m.spawn(team, slot, stage))
        assert.equal(new Set(positions.map((p) => p.x + '_' + p.z)).size, 32)
        for (let slot = 0; slot < 32; slot++) {
          const p = m.spawn(team, slot, stage)
          assert(!blocked(p.x, p.z, 0.39, front))
          assert(g.cost(p, z) < 128)
        }
      }
    }
  }
  const nav = navigation(port)
  assert(nav.cost(spawn, exit) < 100)
  assert(!nav.straight({ x: -5, z: 26 }, { x: -10, z: 26 }))
})
check('no friendly hits or targeting through walls, shield, elimination and redeploy', () => {
  const r = battle()
  const ally = r.bots.find((u) => u.team === 0)!,
    foe = r.bots.find((u) => u.team === 1)!
  Object.assign(r.player, { x: 0, z: 52 })
  Object.assign(ally, { x: 0, z: 48 })
  Object.assign(foe, { x: 0, z: 42 })
  r.pitch = -0.037
  assert.equal(r.focusTarget, foe)
  r.pulse()
  assert.equal(ally.hp, 100)
  assert.equal(ally.shield, 20)
  assert.equal(foe.hp, 96)
  assert.equal(foe.shield, 0)
  r.player.x = foe.x = -7.5
  foe.z = 38
  assert.equal(r.focusTarget, undefined)
  r.director.damage(foe, 140, null)
  assert.equal(r.kills, 1)
  assert.equal(foe.deaths, 1)
  // Keep this test about the automatic timer. A medic has a separate test.
  for (const b of r.bots) if (b.team === r.team) b.role = 'drift'
  r.injure(900, foe)
  assert(r.dead)
  assert.equal(r.me.deaths, 1)
  step(r, 3.9)
  assert(r.dead)
  step(r, 0.3)
  assert.equal(r.hp, 100)
  assert.equal(foe.hp, 100)
  r.injure(200, foe)
  assert.equal(r.hp, 100)
  r.pulse()
  assert.equal(r.protection, 0)
})
check('conquest is physical, contested progress freezes, ownership flips via neutral', () => {
  const r = battle(),
    m = r.battle!,
    z = m.zones[0],
    foe = r.bots.find((b) => b.team === 1)!
  Object.assign(r.player, { x: z.x, z: z.z })
  for (let i = 0; i < 3; i++) m.tick(r, 1)
  const captured = z.progress
  assert(captured > 0 && captured < 1)
  Object.assign(foe, r.player)
  m.tick(r, 1)
  assert(z.contested)
  assert.equal(captured, z.progress)
  foe.x = 0
  for (let i = 0; i < 5; i++) m.tick(r, 1)
  assert.equal(z.owner, 0)
  assert.equal(r.me.captures, 1)
  r.time = 1
  m.tick(r, 0.1)
  assert.equal(m.score[0], 1)
  Object.assign(foe, r.player)
  r.player.x = 0
  for (let i = 0; i < 8; i++) m.tick(r, 1)
  assert.equal(z.owner, null)
  for (let i = 0; i < 7; i++) m.tick(r, 1)
  assert.equal(z.owner, 1)
})
check('order changes squad route, expires and never commandeers the other side', () => {
  const r = battle()
  r.order(2)
  step(r, 0.5)
  for (const b of r.bots.filter((u) => u.team === r.team && u.slot < 4)) assert.equal(b.objective, 2)
  assert(new Set(r.bots.filter((u) => u.team !== r.team).map((u) => u.objective)).size === 3)
  step(r, 24)
  assert.equal(r.battle!.order, -1)
})
check('rush locks future sectors, moves spawn, awards reinforcements, and both teams can win', () => {
  const r = battle('rush'),
    m = r.battle!,
    p = m.spawn(0, 0)
  r.bots.length = 0
  m.tickets = 11
  Object.assign(r.player, { x: 0, z: 0 })
  step(r, 15)
  assert.equal(m.stage, 0)
  for (const z of m.zones) {
    Object.assign(r.player, { x: z.x, z: z.z })
    step(r, 13.1)
    assert.equal(z.owner, 0)
  }
  assert.equal(r.result!.outcome, 'victory')
  assert.equal(m.stage, 3)
  assert.equal(m.limit, 280)
  assert(m.tickets > 11)
  assert.notDeepEqual(p, m.spawn(0, 0))
  const defend = battle('rush', 1)
  defend.battle!.tickets = 1
  defend.battle!.onDefeat(0)
  step(defend, 0.03)
  assert.equal(defend.result?.outcome, 'victory')
  const timed = battle('rush')
  timed.time = 179.99
  step(timed, 0.05)
  assert.equal(timed.result?.outcome, 'defeat')
})
check('score limit, tie, separate settlement, no goods or duplicated match rewards', () => {
  const r = battle(),
    p = fresh()
  r.battle!.score[0] = targetPoints
  step(r, 0.05)
  assert.equal(r.result!.outcome, 'victory')
  const line = settle(p, r.result!)
  settle(p, r.result!)
  assert.equal(p.matches, 1)
  assert.equal(p.wins, 1)
  assert.equal(p.sorties, 0)
  assert.equal(p.credits, 6000 + line.bonus)
  assert.equal(p.warehouse.length, 0)
  const draw = battle()
  draw.time = 239.999
  step(draw, 0.05)
  assert.equal(draw.result!.outcome, 'draw')
  const quit = battle()
  quit.me.points = 2000
  quit.finish('abandoned')
  assert.equal(settle(p, quit.result!).bonus, 0)
  assert.equal(p.matches, 2)
  assert.deepEqual(parseProfile(JSON.stringify(p)), p)
})
check('AI collect, engage one another and extract, no sharing cargo or phantom bonus', () => {
  const r = new Raid(fresh(), 181)
  step(r, 100)
  assert(r.bots.some((b) => b.escaped))
  assert.equal(
    r.boxes.filter((c) => c.opened).length,
    r.bots.reduce((n, b) => n + b.carried.length, 0) + r.packs.reduce((n, p) => n + p.origins.length, 0)
  )
  assert.equal(r.cargo.length, 0)
  const p = fresh()
  const second = new Raid(p, 42)
  second.cargo.push({ item: 'chip', value: 1300 })
  second.kills = 2
  second.rivalKills = 2
  Object.assign(second.player, exit)
  second.hold = 4
  second.finish('extracted')
  assert.equal(settle(p, second.result!).bonus, 0)
})
check(
  'posture changes sight, one jump lands on barriers, stepping off obeys gravity, no tall-wall traversal',
  () => {
    const r = battle()
    r.bots.length = 0
    r.player.x = -3.45
    r.player.z = 7
    const target = { x: -3.45, z: 4 }
    const observer = { x: -3.45, z: 7 }
    assert(visible(observer, target, r.eyes, 1.25, front))
    r.crouch()
    step(r, 0.3)
    assert(r.eyes < 1)
    assert(!visible(observer, target, r.eyes, 0.87, front))
    step(r, 0.95, { forward: 1 })
    assert(r.player.z >= 5.89)
    r.jump()
    step(r, 0.29)
    const height = r.elevation
    r.jump()
    step(r, 0.19, { forward: 1 })
    assert(height > 1 && r.elevation < 1.5)
    step(r, 0.8)
    assert.equal(r.elevation, 1.05)
    step(r, 1.25, { forward: 1 })
    assert.equal(r.elevation, 0)
    r.player.x = -7
    r.player.z = 46.2
    r.jump()
    step(r, 0.8, { forward: 1 })
    assert(r.player.z > 45.7)
  }
)
check('rivals pause to search, can be tracked by patrols and return fire', () => {
  const r = new Raid(fresh(), 181)
  let tracked = false,
    attacked = false,
    searching = false
  const at = idle()
  for (let i = 0; i < 1800; i++) {
    r.step(1 / 60, at)
    if (r.drones.some((d) => d.target >= 0)) tracked = true
    if (r.bots.some((b) => b.searchTime > 0)) searching = true
    if (r.drones.some((d) => d.hp < 90)) attacked = true
  }
  assert(tracked && attacked && searching)
  assert.equal(r.kills, 0)
  assert(!r.boxes[0].opened)
})
check(
  'medic physically reaches a fallen player, 55 health, limited protection, no repeat until redeploy',
  () => {
    const r = battle()
    const support = r.bots.find((b) => b.role === 'pilot' && b.team === 0)!
    const foe = r.bots.find((b) => b.team === 1)!
    for (const b of r.bots)
      if (b !== support && b !== foe) {
        b.hp = 0
        b.respawn = 0
      }
    Object.assign(r.player, { x: 0, z: 5 })
    Object.assign(support, { x: 0, z: 10, meds: 0, cooldown: 10 })
    r.protection = 0
    r.injure(900, foe)
    assert.equal(r.dead, true)
    step(r, 0.29)
    assert.equal(r.rescue.incoming(-1)?.from, support.id)
    step(r, 2.45)
    assert.equal(r.hp, 55)
    assert.equal(r.shield, 0)
    assert.equal(r.player.z, 5)
    assert.equal(support.revives, 1)
    assert(r.protection > 0)
    r.pulse()
    r.injure(900, foe)
    assert(!r.rescue.available(-1))
    step(r, 3.95)
    assert(r.dead)
    step(r, 0.2)
    assert.equal(r.hp, 100)
    assert(r.protection > 0)
    r.pulse()
    r.injure(900, foe)
    assert(r.rescue.available(-1))
  }
)
check('rescue interaction respects distance, sight, disruption, and one helper per patient', () => {
  const r = battle(),
    ally = r.bots[0],
    foe = r.bots.find((u) => u.team === 1)!
  for (const b of r.bots)
    if (b !== ally && b !== foe) {
      b.hp = 0
      b.respawn = 0
    }
  Object.assign(r.player, { x: -3.45, z: 6.1 })
  Object.assign(ally, { x: -3.45, z: 4 })
  r.director.damage(ally, 180, foe)
  assert(r.rescue.available(ally.id))
  assert.equal(r.rescue.nearby, undefined)
  Object.assign(r.player, { z: 2.5 })
  assert.equal(r.rescue.nearby, ally)
  r.pick()
  step(r, 0.16)
  assert(r.rescue.local)
  r.protection = 0
  r.injure(8, foe)
  step(r, 0.28)
  assert(!r.rescue.local)
  r.pick()
  r.player.x = 0
  step(r, 0.04)
  assert(!r.rescue.local)
  r.player.x = -3.45
  r.pick()
  step(r, 1.31)
  assert.equal(ally.hp, 55)
  assert.equal(r.me.revives, 1)
  assert.equal(r.me.points, 100)
  r.pick()
  assert.equal(r.me.revives, 1)
  r.finish('abandoned')
  assert.equal(r.result?.battle?.revives, 1)
})
check('shelter candidates are walkable, nearby, and out of sight', () => {
  const r = battle()
  const b = r.bots[1],
    threat = { x: 0, z: 4 }
  Object.assign(b, { x: -1, z: 13 })
  const grid = r.director.grid
  const plan = new Coordination(r)
  const q = plan.shelter(b, threat)
  assert(q)
  assert(grid.straight(b, q))
  assert(!visible(q, threat, 1.4, 1.45, front))
  assert(distance(b, q) <= 8)
})
check('defeated rivals leave one recoverable pack, with no duplicated goods or credit', () => {
  const p = fresh(),
    r = new Raid(p, 531),
    rival = r.bots[0]
  const list = [0, 2]
  for (const id of list) r.boxes[id].opened = true
  rival.carried.push(...list)
  rival.x = 0
  rival.z = 29
  r.director.damage(rival, 200, null)
  assert.equal(r.packs.length, 1)
  assert.equal(r.packs[0].origins.length, 2)
  assert.equal(rival.carried.length, 0)
  assert.equal(r.boxes[2].opened, true)
  const before = r.nearby
  assert.equal(before, undefined)
  r.player.z = 30
  assert.equal(r.nearby?.item, 'core')
  r.pick()
  assert.equal(r.packs[0].origins.length, 1)
  r.pick()
  assert.equal(r.packs.length, 0)
  assert.equal(r.cargo.length, 2)
  assert.equal(r.origins[0], 2)
  r.drop(0)
  assert(!r.boxes[2].opened)
  assert.equal(r.cargo.length, 1)
  assert.equal(p.warehouse.length, 0)
  Object.assign(r.player, exit)
  r.hold = 4
  r.finish('extracted')
  const row = settle(p, r.result!)
  assert.equal(row.value, 650)
  assert.equal(row.bonus, 0)
  assert.equal(p.warehouse.length, 1)
})
check('loot rotation respects starter caches, repeatability, and the total cargo pool', () => {
  const roll = (seed: number) => new Raid(fresh(), seed).boxes.map((b) => b.item)
  const a = roll(100),
    b = roll(500)
  assert.deepEqual(a, roll(100))
  assert.notDeepEqual(a, b)
  assert.deepEqual(a.slice(0, 3), ['disk', 'disk', 'core'])
  assert.deepEqual(a.sort(), b.sort())
})
check('both surge exits require physical movement and a full hold, with no wall clipping', () => {
  const sites = new Set()
  for (const seed of [42, 43]) {
    const p = fresh()
    p.mode = 'surge'
    const r = new Raid(p, seed),
      at = r.evacuation
    sites.add(at.name)
    r.bots.length = 0
    r.drones.length = 0
    assert(!blocked(at.x, at.z, at.radius))
    step(r, 0.69, { forward: 1 })
    r.pick()
    assert.equal(r.cargo.length, 1)
    const nav = r.director.grid
    let moves = 0
    while (!r.inside && moves < 510) {
      const next = nav.next(r.player, at),
        d = distance(next, r.player) || 1
      const dir = { forward: (r.player.z - next.z) / d, right: (next.x - r.player.x) / d }
      step(r, 0.08, dir)
      moves++
      assert(!blocked(r.player.x, r.player.z, 0.389))
    }
    assert(r.inside, 'could not navigate to ' + at.name)
    step(r, 3.66)
    const beforeHold = r.result
    assert.equal(beforeHold, null)
    step(r, 0.49)
    assert.equal(r.result?.outcome, 'extracted')
  }
  assert.equal(sites.size, 2)
})
check(
  'offline transfers preserve purchases, loadouts, storage and recent battles, omitting device options',
  () => {
    const p = fresh()
    equip(p, 'tide')
    p.role = 'drift'
    p.prefs.quality = 'basic'
    p.prefs.metrics = true
    p.presets[0] = { ...p.loadout }
    const b = battle('rush')
    b.me.revives = 4
    b.finish('victory')
    settle(p, b.result!)
    const r = new Raid(fresh(), 79)
    Object.assign(r.player, exit)
    r.cargo.push({ item: 'radio', value: 3650 })
    r.hold = 4
    r.finish('extracted')
    settle(p, r.result!)
    const code = encodeTransfer(p),
      copy = decodeTransfer(code)
    assert(copy)
    assert.equal(copy.prefs.quality, 'auto')
    assert(!copy.prefs.metrics)
    assert.equal(copy.credits, p.credits)
    assert.equal(copy.history[1].battle?.revives, 4)
    assert.deepEqual(copy.presets, p.presets)
    assert.deepEqual(copy.warehouse, p.warehouse)
    assert.equal(encodeTransfer(copy), code)
    assert(decodeTransfer(code.slice(0, 64) + '\n' + code.slice(64)))
    assert.equal(decodeTransfer(code.slice(0, -1)), null)
    assert.equal(decodeTransfer(code.slice(0, 10) + '!' + code.slice(11)), null)
    assert.equal(decodeTransfer(encodeTransfer({ ...p, credits: -1 })), null)
    assert.equal(decodeTransfer(encodeTransfer({ ...p, loadout: { ...p.loadout, suit: 'cargo' } })), null)
  }
)
check('holding a rescue does not trigger an avoidance turn or inherit a stall', () => {
  const r = battle()
  const support = r.bots.find((b) => b.team === 0 && b.role === 'pilot')!
  const enemy = r.bots.find((b) => b.team === 1)!
  for (const b of r.bots)
    if (b !== support && b !== enemy) {
      b.hp = 0
      b.respawn = 0
    }
  Object.assign(r.player, { x: 0, z: 4 })
  Object.assign(support, { x: 0, z: 6, meds: 0, cooldown: 10, stuck: 2, lastMove: -3, displace: 0.2 })
  r.protection = 0
  r.injure(900, enemy)
  step(r, 0.45)
  assert(r.rescue.assisting(support.id))
  assert.equal(support.stuck, 0)
  assert.equal(support.displace, 0)
  assert(support.lastMove > r.time - 0.05)
  assert.equal(support.z, 6)
  step(r, 0.6)
  assert.equal(r.hp, 55)
  assert.equal(support.revives, 1)
  assert.equal(support.stuck, 0)
})
check('new deployment starts a new travel sample without triggering a false obstruction', () => {
  const r = battle()
  const u = r.bots[0]
  r.time = 44
  Object.assign(u, { hp: 0, respawn: 0.04, stuck: 4, lastMove: 17, displace: 0.3 })
  step(r, 0.12)
  assert.equal(u.hp, 100)
  assert.equal(u.stuck, 0)
  assert(u.lastMove >= 44)
  assert.equal(u.displace, 0)
  assert(!blocked(u.x, u.z, r.director.grid.radius, r.layout))
})
check('groups at the central barriers can separate and never start a route inside a wall', () => {
  const r = battle('conquest', 0, 32, 3477)
  let peak = 0
  for (let i = 0; i < 17 * 60; i++) {
    r.step(1 / 60, idle())
    if (i % 6 === 0)
      for (const b of r.bots) {
        if (b.hp <= 0) continue
        peak = Math.max(peak, b.stuck)
        assert(!blocked(b.x, b.z, r.director.grid.radius, r.layout))
      }
  }
  assert(peak < 5)
})
check(
  'a queued operator and unlocked kit apply only on full redeployment and remain local to the match',
  () => {
    const p = fresh()
    p.scenario = 'rush'
    p.unlocked.push('shell', 'tide', 'twin')
    const r = new Raid(p, 61)
    const foe = r.bots.find((b) => b.team !== r.team)!
    for (const b of r.bots) {
      b.hp = 0
      b.respawn = 0
    }
    const kit = { ...p.loadout, device: 'tide' as const, secondary: 'twin' as const, suit: 'shell' as const }
    assert(!r.schedule('bolt', { ...kit, bag: 'cargo' }))
    assert(!r.schedule('bolt', { ...kit, bag: 'tide' }))
    assert(!new Raid(fresh(), 25).schedule('bolt', starter))
    assert(r.schedule('warden', kit))
    const preview = r.queued!
    preview.kit.device = 'echo'
    assert.equal(r.queued!.kit.device, 'tide')
    assert.equal(r.role, p.role)
    r.cooldown = 18
    r.protection = 0
    r.swap(1)
    r.injure(900, foe)
    step(r, 3.91)
    assert(r.dead)
    assert.equal(r.role, p.role)
    assert.equal(r.loadout.device, 'echo')
    step(r, 0.18)
    assert.equal(r.role, 'warden')
    assert.equal(r.me.role, 'warden')
    assert.equal(r.queued, undefined)
    assert.equal(r.shield, 97)
    assert(r.cooldown > 13 && r.cooldown < 14)
    assert.equal(r.device, 'tide')
    assert.equal(r.energy, 36)
    assert.equal(r.secondary, false)
    r.swap(1)
    assert.equal(r.energy, 8)
    assert.equal(p.role, 'vanguard')
    assert.deepEqual(p.loadout, starter)
    assert.equal(p.credits, 6000)
    r.finish('abandoned')
    assert.equal(r.result!.role, 'warden')
    assert(!r.schedule('mender', starter))
  }
)
check('an AI rescue retains the current life and the pending plan, which can be replaced or canceled', () => {
  const r = battle(),
    medic = r.bots.find((b) => b.team === r.team && b.role === 'pilot')!,
    foe = r.bots.find((b) => b.team !== r.team)!
  for (const b of r.bots)
    if (b !== medic && b !== foe) {
      b.hp = 0
      b.respawn = 0
    }
  Object.assign(r.player, { x: 0, z: 4 })
  Object.assign(medic, { x: 0, z: 6, meds: 0, cooldown: 10 })
  r.protection = 0
  r.injure(900, foe)
  assert(r.schedule('ember', starter))
  step(r, 1.15)
  assert.equal(r.hp, 55)
  assert.equal(r.shield, 0)
  assert.equal(r.role, 'vanguard')
  assert.equal(r.queued!.role, 'ember')
  assert(r.schedule('drift', starter))
  assert.equal(r.queued!.role, 'drift')
  assert(r.schedule(r.role, r.loadout))
  assert.equal(r.queued, undefined)
})
function crewSession(seed = 37) {
  const p = fresh()
  p.escort = true
  const r = new Raid(p, seed)
  for (const x of r.drones) x.hp = 0
  for (const b of r.bots) if (b.team !== r.team) b.hp = 0
  return { p, r }
}
check('companions are opt-in, do not collect from the player, and do not target each other', () => {
  assert.equal(fresh().escort, false)
  assert.equal(parseProfile('{"version":1}').escort, false)
  assert.equal(new Raid(fresh(), 5).crew.length, 0)
  for (const role of roles) {
    const p = fresh()
    p.escort = true
    p.role = role
    const r = new Raid(p, 42)
    assert.equal(new Set([role, ...r.crew.map((x) => x.role)]).size, 3)
    assert.equal(r.crew.length, 2)
    assert.equal(r.bots.length, 5)
    assert.equal(r.lives, 3)
    p.scenario = 'conquest'
    assert.equal(new Raid(p, 11).crew.length, 0)
  }
  const { r } = crewSession()
  const [support, guide] = r.crew
  r.director.damage(guide, 500, support)
  r.director.damage(support, 500, null)
  assert.equal(support.hp, 100)
  assert.equal(guide.hp, 100)
  r.escortTo('exit')
  assert.equal(r.escortOrder, 'follow')
  r.escortTo('search')
  step(r, 4)
  assert(distance(guide, r.boxes[0]) < 2.4)
  assert(!r.boxes.some((b) => b.opened))
  assert.equal(guide.carried.length, 0)
  assert.equal(support.target, -2)
  assert.equal(guide.target, -2)
  step(r, 0.63, { forward: 1 })
  r.pick()
  assert.equal(r.cargo.length, 1)
  assert.equal(r.escortOrder, 'follow')
  r.escortTo('exit')
  assert.equal(r.escortOrder, 'exit')
  r.drop(0)
  assert.equal(r.escortOrder, 'follow')
  assert.equal(r.hold, 0)
})
check('evacuation halts on incapacitation, helpers restore one life, no repeated respawns', () => {
  const { r, p } = crewSession()
  const [support, guide] = r.crew
  step(r, 0.63, { forward: 1 })
  r.pick()
  Object.assign(r.player, r.evacuation)
  Object.assign(support, { x: 1, z: -34, cooldown: 50 })
  Object.assign(guide, { x: -1, z: -34, cooldown: 50 })
  step(r, 2.35)
  assert(r.hold > 2)
  r.injure(800, r.drones[0])
  assert(r.dead)
  assert.equal(r.hold, 0)
  assert(r.rescue.available(-1))
  step(r, 0.45)
  assert(r.rescue.incoming(-1)?.started)
  step(r, 1.1)
  assert.equal(r.hp, 55)
  assert.equal(r.shield, 0)
  assert(r.hold < 1)
  assert.equal(r.cargo.length, 1)
  step(r, 1.65)
  r.injure(800, r.drones[0])
  assert.equal(r.result?.outcome, 'lost')
  const row = settle(p, r.result!)
  assert.equal(row.squad?.rescues, 1)
  assert.equal(row.squad?.standing, 2)
  assert.equal(p.warehouse.length, 0)
  const restored = decodeTransfer(encodeTransfer(p))
  assert(restored?.escort)
  assert.deepEqual(restored.history[0].squad, row.squad)
  assert.equal(restored.history[0].count, 0)
})
check('a member can be rescued by the player, but has no infinite reserve or duplicate cargo', () => {
  const { r, p } = crewSession()
  const [a, b] = r.crew
  Object.assign(b, { x: 0.7, z: 34.6 })
  r.director.damage(b, 999, r.drones[0])
  assert(r.rescue.available(b.id))
  r.pick()
  assert.equal(r.rescue.local?.to, b.id)
  step(r, 1.35)
  assert.equal(r.me.revives, 1)
  assert(b.hp > 0)
  step(r, 1.6)
  r.director.damage(b, 999, r.drones[0])
  assert.equal(b.hp, 0)
  assert(!r.rescue.available(b.id))
  step(r, 13.5)
  assert(!b.hp)
  step(r, 0.63, { forward: 1 })
  r.pick()
  assert.equal(r.cargo.length, 1)
  r.escortTo('exit')
  step(r, 8.95, { forward: 1, sprint: true })
  assert(r.inside)
  step(r, 4.1)
  assert.equal(r.result?.outcome, 'extracted')
  assert(a.hp > 0)
  const line = settle(p, r.result!)
  assert.equal(line.squad?.standing, 2)
  assert.equal(line.squad?.rescues, 1)
  assert.equal(p.warehouse.length, 1)
  assert.equal(p.warehouse[0].value, 650)
  assert.equal(settle(p, r.result!), line)
  assert.equal(p.warehouse.length, 1)
})
check('squad cannot leave after all are down, miss the deadline, or wait longer than twelve seconds', () => {
  for (const fault of ['squad', 'clock', 'distance']) {
    const { r } = crewSession()
    for (const b of r.crew) Object.assign(b, { x: 0, z: -31 })
    if (fault === 'squad') for (const b of r.crew) r.director.damage(b, 1000, r.drones[0])
    r.injure(900, r.drones[0])
    if (fault === 'clock') r.time = 299.97
    if (fault === 'distance') for (const b of r.crew) b.jam = 50
    step(r, 12.2)
    assert.equal(r.result?.outcome, fault === 'clock' ? 'timeout' : 'lost')
  }
})
check('slow travel is distinct from a blocked path during a timed ability', () => {
  assert.equal(travelBlocked(0.4, 4, 0), true)
  assert.equal(travelBlocked(0.4, 4, 0.09), false)
  assert.equal(travelBlocked(0, 4, 0.09), true)
  assert.equal(travelBlocked(0, 0.45, 0.09), false)
  const p = fresh()
  p.role = 'kite'
  p.mode = 'surge'
  const r = new Raid(p, 801)
  const unit = r.bots[3],
    start = { x: unit.x, z: unit.z }
  r.skill()
  let max = 0
  for (let i = 0; i < 300; i++) {
    r.step(1 / 60, idle())
    max = Math.max(unit.stuck, max)
  }
  assert(distance(unit, start) > 2)
  assert(max < 4)
})
check('deadline rounding does not invent an extra second in the results', () => {
  for (const mode of ['normal', 'surge'] as const) {
    const p = fresh()
    p.mode = mode
    const r = new Raid(p, 17)
    const limit = mode === 'normal' ? 300 : 180
    r.time = limit - 1 / 60 - 1e-10
    step(r, 1 / 60)
    assert.equal(r.result?.outcome, 'timeout')
    assert.equal(r.result?.duration, limit)
    assert.equal(r.remain, 0)
  }
})
check('only elite surge publishes a cache ping and only on the first opening', () => {
  for (const mode of ['normal', 'surge'] as const)
    for (const strength of ['rookie', 'regular', 'expert'] as const) {
      const r = new Raid({ ...fresh(), mode, strength, escort: true }, 996)
      const box = r.boxes[0]
      Object.assign(r.player, { x: box.x, z: box.z + 1.8 })
      r.pick()
      assert.equal(r.cargo.length, 1)
      if (mode !== 'surge' || strength !== 'expert') {
        assert.equal(r.cacheSignals.size, 0)
        continue
      }
      assert.equal(r.cacheSignals.get(0), 8)
      const watchers = r.bots.filter((b) => b.objective === -3)
      assert(watchers.length >= 1 && watchers.length <= 2)
      assert(watchers.every((b) => b.team !== r.team && b.target === -2 && distance(b.dest, box) < 2))
      const snapshot = { ...watchers[0].dest }
      r.player.z += 9
      assert.deepEqual(watchers[0].dest, snapshot)
      r.player.z -= 9
      r.time = 9
      r.drop(0)
      r.pick()
      assert.equal(r.cargo.length, 1)
      assert.equal(r.cacheSignals.get(0), 8)
      assert.equal(r.reportCache(4000), false)
    }
  assert(!new Raid({ ...fresh(), mode: 'surge', strength: 'expert', scenario: 'rush' }).signalsEnabled)
})
check('rivals also publish a fixed cache position and cannot investigate their own signal', () => {
  const r = new Raid({ ...fresh(), mode: 'surge', strength: 'expert' }, 82)
  const b = r.bots[0],
    box = r.boxes[3]
  for (const d of r.drones) d.hp = 0
  for (const u of r.bots.slice(1)) u.hp = 0
  Object.assign(b, { x: box.x, z: box.z + 1.7, objective: 3, plan: 4, think: 8 })
  step(r, 2.2)
  assert(b.carried.includes(3))
  assert(r.cacheSignals.get(3)! > 9.8 && r.cacheSignals.get(3)! < 10.1)
  assert.notEqual(b.objective, -3)
})
check('adaptive render scale recovers after sustained headroom, ignoring pauses and short spikes', () => {
  const controller = new Resolution()
  controller.reset(1.2)
  let scale = 1.2
  function render(seconds: number, fps: number) {
    for (let frame = 0; frame < Math.round(seconds * fps); frame++) scale = controller.update(1 / fps) ?? scale
  }
  render(3, 20)
  assert.equal(scale, 1.2)
  render(1, 20)
  assert.equal(scale, 1.2 * 0.86)
  for (let i = 0; i < 30; i++) {
    assert.equal(controller.update(0), null)
    assert.equal(controller.update(2), null)
  }
  render(5, 60)
  assert(scale < 1.2)
  render(10, 60)
  assert.equal(scale, 1.2)
  render(40, 12)
  assert.equal(scale, 0.57)
  render(8, 33)
  assert.equal(scale, 0.57)
  render(80, 60)
  assert.equal(scale, 1.2)
  controller.reset(0.46)
  scale = 0.46
  render(50, 9)
  assert.equal(scale, 0.46)
  render(50, 60)
  assert.equal(scale, 0.46)
})
check('short reverse searches can extend, be recycled, and reach a distant spawn again', () => {
  for (const layout of [front, port]) {
    const grid = new Navigation(layout)
    const goal = grid.snap({ x: 6, z: 7 })
    const near = grid.snap({ x: 2, z: 3 })
    const far = grid.snap({ x: -26, z: -27 })
    const freshGrid = new Navigation(layout)
    const cost = freshGrid.cost(far, goal)
    assert(cost < 65535)
    assert.equal(grid.cost(goal, goal), 0)
    assert.equal(grid.cost(near, goal), freshGrid.cost(near, goal))
    assert.equal(grid.cost(far, goal), cost)
    const waypoint = freshGrid.next(far, goal)
    assert.deepEqual(grid.next(far, goal), waypoint)
    const seen = new Set<number>()
    for (let i = 0; i < 180; i++) {
      const q = grid.snap({ x: (i % 15) * 3 - 23, z: Math.floor(i / 15) * 3 - 20 })
      seen.add(grid.index(q))
      assert.equal(grid.cost(q, q), 0)
    }
    assert(seen.size > 96)
    assert.equal(grid.cost(far, goal), cost)
    assert.deepEqual(grid.next(far, goal), waypoint)
  }
})
console.log(count, 'additional checks passed')
