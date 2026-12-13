import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import { Raid, idle } from '../src/game/simulation'
import { fresh, settle } from '../src/game/profile'
import { bearing, clamp, distance, wrap, visible, blocked } from '../src/game/harbor'
import { roles, loot, valueOf, type Difficulty, type Strength } from '../src/game/catalog'
import { randomStream } from '../src/game/bots'

// A separate, slower exploration policy. It walks between marked supplies,
// spends time on site, looks around and commits to a return with a full bag
// or after one minute. It uses only game actions and cannot write to actors.
// It knows the static walkable map, so these results are not human win rates.
function run(seed: number, mode: Difficulty, strength: Strength, escort: boolean) {
  const p = fresh()
  Object.assign(p, { role: roles[seed % roles.length], mode, strength, escort })
  const r = new Raid(p, seed),
    rand = randomStream(58103 + seed),
    input = idle()
  let next = 0,
    stopUntil = 4,
    back = false,
    contacts = 0,
    bestBag = 0,
    damage = 0,
    lastHp = r.hp + r.shield,
    closeTime = 0,
    checks = 0,
    stalls = 0,
    maxStreak = 0
  for (let i = 0; i < 18120 && !r.result; i++) {
    if (!r.dead && r.time >= next) {
      const dt = 0.23 + rand() * 0.22
      next = r.time + dt
      if (r.hp < 60 && r.meds) r.heal()
      if (!r.rescue.local && r.rescue.nearby) r.pick()
      if (!r.rescue.local && r.nearby && r.free >= loot[r.nearby.item].size && !back) {
        const n = r.cargo.length
        r.pick()
        if (r.cargo.length > n) {
          stopUntil = r.time + 3.5 + rand() * 3
          bestBag = Math.max(bestBag, r.cargo.length)
        }
      }
      const options = r.boxes.filter((b) => !b.opened && loot[b.item].size <= r.free)
      if (!back && r.cargo.length && (r.time >= 60 || r.free === 0 || r.cargo.length >= 5 || !options.length)) {
        back = true
        if (escort) r.escortTo('exit')
      }
      // Prefer moving into the dock over walking back to the entrance.
      const cost = (b: (typeof r.boxes)[number]) => distance(r.player, b) + Math.max(0, b.z - r.player.z) * 2.8
      const nextCache = options.sort((a, b) => cost(a) - cost(b))[0]
      const target = back || !nextCache ? r.evacuation : nextCache
      const q = r.director.grid.next(r.player, target)
      const heading = bearing(r.player, q)
      let direction = heading,
        pitch = -0.035,
        nearest = 22
      for (const actor of [...r.bots, ...r.drones]) {
        if (!actor.hp || ('team' in actor && actor.team === r.team)) continue
        const d = distance(r.player, actor)
        const yaw = bearing(r.player, actor)
        if (
          d >= nearest ||
          Math.abs(wrap(yaw - r.yaw)) > 1.19 ||
          !visible(r.player, actor, r.eyes, actor.y, r.layout)
        )
          continue
        direction = yaw
        pitch = Math.atan2(actor.y - r.eyes, d)
        nearest = d
      }
      const found = nearest < 22
      if (found) {
        contacts++
        closeTime += dt
        direction += (rand() - 0.5) * 0.19
        pitch += (rand() - 0.5) * 0.12
        if (!r.cooldown) r.skill()
      } else closeTime = 0
      r.look(clamp(wrap(direction - r.yaw), -dt * 2.15, dt * 2.15), clamp(pitch - r.pitch, -0.25, 0.25))
      const paused = !!r.rescue.local || (back && r.inside) || r.time < stopUntil
      const speed = paused ? 0 : back ? 1 : 0.72
      input.forward = Math.cos(heading - r.yaw) * speed
      input.right = Math.sin(heading - r.yaw) * speed
      input.fire = !r.rescue.local && found && closeTime > 0.55 && rand() > 0.22
      input.sprint = back && r.time > 55 && !input.fire
    }
    r.step(1 / 60, input)
    r.events.length = 0
    damage += Math.max(0, lastHp - r.hp - r.shield)
    lastHp = r.hp + r.shield
    if (i % 60 === 0) {
      const all = [...r.origins, ...r.packs.flatMap((x) => x.origins), ...r.bots.flatMap((x) => x.carried)]
      assert.equal(new Set(all).size, all.length)
      assert.equal(r.boxes.filter((x) => x.opened).length, all.length)
      for (const b of r.bots)
        if (b.hp) {
          checks++
          assert(!blocked(b.x, b.z, r.director.grid.radius, r.layout))
          assert(Number.isFinite(b.x + b.z))
          if (b.stuck > 4) stalls++
          maxStreak = Math.max(maxStreak, b.stuck)
        }
    }
  }
  assert(r.result)
  const result = settle(p, r.result)
  assert.equal(p.warehouse.length, result.count)
  assert.equal(valueOf(p.warehouse), result.value)
  assert.equal(settle(p, r.result), result)
  return {
    seed,
    mode,
    strength,
    escort,
    role: p.role,
    outcome: result.outcome,
    duration: result.duration,
    damage: Math.round(damage),
    contacts,
    personal: r.kills,
    escaped: r.bots.filter((x) => x.escaped).length,
    bestBag,
    value: result.value,
    bonus: result.bonus,
    saves: result.squad?.rescues || 0,
    checks,
    stalls,
    maxStreak,
  }
}
const repeats = Math.min(100, Math.max(1, Math.floor(Number(process.argv[3]) || 4)))
const groups = [],
  results: ReturnType<typeof run>[] = []
for (const escort of [false, true])
  for (const mode of ['normal', 'surge'] as const)
    for (const strength of ['rookie', 'regular', 'expert'] as const) {
      const subset = Array.from({ length: repeats }, (_, i) => run(503 + 149 * i, mode, strength, escort))
      results.push(...subset)
      const mean = (key: 'duration' | 'damage' | 'personal' | 'bestBag' | 'value') =>
        Number((subset.reduce((n, row) => n + row[key], 0) / repeats).toFixed(1))
      const group = {
        escort,
        mode,
        strength,
        n: repeats,
        success: subset.filter((x) => x.outcome === 'extracted').length,
        seconds: mean('duration'),
        damage: mean('damage'),
        kills: mean('personal'),
        collected: mean('bestBag'),
        securedValue: mean('value'),
        saves: subset.reduce((t, x) => t + x.saves, 0),
      }
      groups.push(group)
      console.log(Object.values(group).join(' '))
    }
const total = {
  matches: results.length,
  checks: results.reduce((n, x) => n + x.checks, 0),
  stalls: results.reduce((n, x) => n + x.stalls, 0),
  maxStreak: Math.max(...results.map((x) => x.maxStreak)),
  saves: results.reduce((n, x) => n + x.saves, 0),
}
console.log(total)
mkdirSync('output', { recursive: true })
writeFileSync('output/patrol.json', JSON.stringify({ repeats, total, groups, results }, null, 2))
