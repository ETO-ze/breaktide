import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Raid, idle, type Input } from '../src/game/simulation'
import { fresh, settle } from '../src/game/profile'
import { blocked, bearing, distance, visible, wrap, clamp } from '../src/game/harbor'
import { randomStream } from '../src/game/bots'
import type { Scale, Scenario, Strength, Team } from '../src/game/catalog'

// Full fixed-step sessions with normal game inputs. A seated player tests
// AI autonomy. A moving controller tests the effect of a fallible teammate.
// It deliberately reacts only periodically, has a limited view, turns at
// finite speed and drifts off the target. It is not a human win-rate model.
function controller(r: Raid, seed: number) {
  const input = idle(),
    rand = randomStream(seed + 7919)
  let aim = 0,
    pitch = 0,
    next = 0,
    hold = 0
  return (): Input => {
    if (r.dead) return idle()
    if (r.time < next) return input
    const delay = 0.22 + rand() * 0.28
    next = r.time + delay
    if (r.hp < 46 && r.meds) r.heal()
    if (r.time < 1.25) return input
    if (!r.battle) {
      if (!r.cargo.length && r.nearby) r.pick()
      if (r.cargo.length && r.mode === 'surge') {
        const q = r.director.grid.next(r.player, r.evacuation)
        const road = bearing(r.player, q)
        r.look(clamp(wrap(road - r.yaw), -0.4, 0.4), 0)
        input.forward = r.inside ? 0 : Math.cos(road - r.yaw)
        input.right = r.inside ? 0 : Math.sin(road - r.yaw)
        next = r.time + 0.12
      } else input.forward = r.inside ? 0 : 1
      input.sprint = true
      input.fire = !!r.focusTarget && rand() > 0.15
      return input
    }
    const m = r.battle
    const zone = m.rush ? m.current : m.zones[(seed + Math.floor(r.time / 57)) % 3]
    const waypoint = r.director.grid.next(r.player, zone)
    const road = bearing(r.player, waypoint),
      moving = distance(r.player, zone) > 3.65
    let best = 22,
      direction = moving ? road : wrap(r.yaw + 0.5),
      targetY = -0.03
    for (const b of r.bots) {
      const d = distance(r.player, b)
      if (!b.hp || b.team === r.team || b.guard > 0 || d >= best) continue
      const yaw = bearing(r.player, b)
      if (d > 4 && Math.abs(wrap(yaw - r.yaw)) > 1.32) continue
      if (!visible(r.player, b, r.eyes, b.y, r.layout)) continue
      direction = yaw
      targetY = Math.atan2(b.y - r.eyes, d)
      best = d
    }
    if (best < 22) {
      aim = direction + (rand() - 0.5) * 0.244
      pitch = targetY + (rand() - 0.5) * 0.116
      hold += delay
    } else {
      aim = direction
      pitch = -0.031
      hold = 0
    }
    r.look(clamp(wrap(aim - r.yaw), -delay * 3, delay * 3), pitch - r.pitch)
    input.fire = hold > 0.48 && rand() > 0.21
    input.focus = false
    input.sprint = !input.fire
    input.forward = moving ? Math.cos(road - r.yaw) : 0
    input.right = moving ? Math.sin(road - r.yaw) : 0
    return input
  }
}
// A cache identifier has exactly one owner. Escaped rivals still own their
// goods. The warehouse may receive only the player's items after extraction.
function auditCargo(r: Raid) {
  const origins = [...r.origins, ...r.bots.flatMap((b) => b.carried), ...r.packs.flatMap((b) => b.origins)]
  assert.equal(origins.length, new Set(origins).size, 'duplicate goods')
  assert.equal(r.origins.length, r.cargo.length)
  for (const [index, box] of r.boxes.entries())
    assert.equal(box.opened, origins.includes(index), 'missing cargo ' + index)
  for (const [i, id] of r.origins.entries()) assert.equal(r.boxes[id].item, r.cargo[i].item)
}
function sample(
  scenario: Scenario,
  scale: Scale,
  team: Team,
  strength: Strength,
  seed: number,
  active: boolean
) {
  const p = fresh()
  Object.assign(p, { scenario, scale, strength, team, mode: team === 0 ? 'normal' : 'surge' })
  const r = new Raid(p, seed),
    drive = controller(r, seed),
    inactive = idle()
  let checked = 0,
    stalled = 0,
    clips = 0,
    streak = 0,
    coverSamples = 0,
    healthPacks = 0,
    cargoChecks = 0,
    peakPacks = 0
  const prev = r.bots.map(() => 1)
  for (let i = 0; i < 18120 && !r.result; i++) {
    r.step(1 / 60, active ? drive() : inactive)
    r.events.length = 0
    if (!r.battle && i % 15 === 0) {
      auditCargo(r)
      cargoChecks++
      peakPacks = Math.max(peakPacks, r.packs.length)
    }
    if (i % 60 === 0) {
      for (const b of r.bots)
        if (b.hp > 0) {
          checked++
          streak = Math.max(streak, b.stuck)
          if (b.cover) coverSamples++
          if (prev[b.id] > b.meds) healthPacks++
          prev[b.id] = b.meds
          if (b.stuck > 4) stalled++
          if (!Number.isFinite(b.x + b.z) || blocked(b.x, b.z, r.director.grid.radius, r.layout)) clips++
        }
    }
  }
  assert(r.result, 'unfinished match for seed ' + seed)
  assert.equal(clips, 0)
  if (!r.battle) {
    auditCargo(r)
    cargoChecks++
  }
  const row = settle(p, r.result)
  assert.equal(settle(p, r.result), row)
  assert.equal(p.matches + p.sorties, 1)
  assert.equal(p.warehouse.length, row.count)
  return {
    scenario,
    scale,
    team,
    strength,
    seed,
    active,
    outcome: row.outcome,
    seconds: row.duration,
    personal: r.kills,
    deaths: r.me.deaths,
    points: r.me.points,
    captures: r.me.captures,
    score: row.battle?.score,
    cargoChecks,
    peakPacks,
    aiRescues: r.bots.reduce((n, b) => n + b.revives, 0),
    aiDowns: r.bots.reduce((n, b) => n + b.deaths, 0),
    escaped: r.bots.filter((b) => b.escaped).length,
    checked,
    clips,
    stalled,
    streak,
    coverSamples,
    healthPacks,
  }
}
const repeats = Math.max(1, Math.min(50, Math.floor(Number(process.argv[3]) || 2)))
type Row = ReturnType<typeof sample>
type Args = Parameters<typeof sample>
if (!isMainThread) {
  const rows = (workerData as Args[]).map((a) => sample(...a))
  parentPort!.postMessage(rows)
} else {
  const tasks: Args[] = []
  for (const mode of ['extract', 'conquest', 'rush'] as Scenario[]) {
    for (const scale of (mode === 'extract' ? [8] : [8, 16, 32]) as Scale[])
      for (const active of [false, true]) {
        for (let trial = 0; trial < repeats; trial++)
          for (const s of ['rookie', 'regular', 'expert'] as Strength[])
            for (const team of [0, 1] as Team[]) {
              tasks.push([mode, scale, team, s, 181 + trial * 103 + team * 17, active])
            }
      }
  }
  const n = Math.min(3, Math.max(1, availableParallelism() - 1))
  const run = (jobs: Args[]) =>
    new Promise<Row[]>((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: jobs })
      w.once('message', resolve)
      w.once('error', reject)
      w.once('exit', (code) => {
        if (code) reject(new Error('Worker exited ' + code))
      })
    })
  const parts = await Promise.all(
    Array.from({ length: n }, (_, i) => run(tasks.filter((_, index) => index % n === i)))
  )
  const results: Row[] = tasks.map((_, idx) => parts[idx % n][Math.floor(idx / n)])
  const groups = []
  for (const mode of ['extract', 'conquest', 'rush'] as Scenario[]) {
    for (const scale of (mode === 'extract' ? [8] : [8, 16, 32]) as Scale[]) {
      for (const active of [false, true]) {
        const subset = results.filter((x) => x.scenario === mode && x.scale === scale && x.active === active)
        const wins = subset.filter((x) => ['victory', 'extracted'].includes(x.outcome))
        const group = {
          mode,
          size: mode === 'extract' ? 'solo' : scale,
          player: active ? 'moving' : 'idle',
          matches: subset.length,
          playerWins: wins.length,
          side0wins:
            mode === 'extract'
              ? '-'
              : subset.filter((t) => t.outcome === (t.team === 0 ? 'victory' : 'defeat')).length,
          avgSeconds: Math.round(subset.reduce((n, t) => n + t.seconds, 0) / subset.length),
          longStalls: subset.reduce((n, t) => n + t.stalled, 0),
        }
        groups.push(group)
        console.log(Object.values(group).join(' '))
      }
    }
  }
  const total = {
    matches: results.length,
    checks: results.reduce((n, t) => n + t.checked, 0),
    clips: results.reduce((n, t) => n + t.clips, 0),
    rescues: results.reduce((n, t) => n + t.aiRescues, 0),
    cargoChecks: results.reduce((n, t) => n + t.cargoChecks, 0),
    packsObserved: results.filter((t) => t.peakPacks > 0).length,
    stalls: results.reduce((n, t) => n + t.stalled, 0),
    maxStreak: Math.max(...results.map((r) => r.streak)),
  }
  mkdirSync('output', { recursive: true })
  writeFileSync('output/balance.json', JSON.stringify({ repeats, total, groups, results }, null, 2))
  console.log(total)
}
