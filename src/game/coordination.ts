import { type Bot } from './bots'
import { distance, clamp, type Point, visible } from './harbor'
import type { Raid } from './simulation'
import type { Team } from './catalog'

// Each side compares only the public flags and its own living players. The
// plan never reads a hidden opponent position or changes scores or hit points.
type Plan = { next: number; focus: number; priority: number[]; target: number[] }
const blank = (): Plan => ({ next: 0, focus: -1, priority: [0, 0, 0], target: [0, 0, 0] })
export class Coordination {
  private teams = [blank(), blank()]
  constructor(private r: Raid) {}
  private review(side: Team, experienced: boolean) {
    const r = this.r,
      m = r.battle!,
      p = this.teams[side]
    if (r.time < p.next) return p
    p.next = r.time + (experienced ? 2.7 : 4.5)
    const local = [0, 0, 0]
    let total = 0
    for (const u of r.bots)
      if (u.hp && u.team === side) {
        total++
        for (let i = 0; i < 3; i++) if (distance(m.zones[i], u) < 13) local[i]++
      }
    if (side === r.team && r.hp)
      for (let i = 0; i < 3; i++)
        if (distance(m.zones[i], r.player) < 13) {
          local[i]++
          total++
          break
        }
    const behind = m.score[1 - side] - m.score[side]
    const held = m.zones.filter((z) => z.owner === side).length
    let best = -Infinity,
      focus = 0,
      sum = 0
    for (let i = 0; i < 3; i++) {
      const z = m.zones[i],
        ours = z.owner === side,
        neutral = z.owner === null
      const progress = side === 0 ? z.progress : -z.progress
      const danger = ours && (z.contested || progress < 0.92)
      const opening = neutral || (!ours && progress > -0.62)
      // A threatened flag gets reinforcements. A lone rear guard stays
      // behind after the group moves on, even if the point is quiet.
      let score = ours ? (danger ? 1.55 : 0.48) : opening ? 1.45 : 1.04
      if (z.contested) score += 0.24
      if (!ours && held < 2) score += 0.24
      if (!ours && behind > 35) score += 0.15
      const weight = score + (i === p.focus ? 0.14 : 0) + Math.min(0.22, 0.055 * local[i])
      if (weight > best) {
        best = weight
        focus = i
      }
      p.priority[i] = score
      sum += score
    }
    const extra = experienced ? 0.9 : 0.48
    p.priority[focus] += extra
    p.focus = focus
    for (let i = 0; i < 3; i++) p.target[i] = Math.max(1, (total * p.priority[i]) / (sum + extra))
    return p
  }
  objective(b: Bot, experienced: boolean, random: () => number) {
    const r = this.r,
      m = r.battle!,
      p = this.review(b.team, experienced)
    const assigned = [0, 0, 0]
    for (const u of r.bots)
      if (u !== b && u.hp && u.team === b.team && u.objective >= 0) assigned[u.objective]++
    if (b.team === r.team && r.hp > 0) {
      for (let i = 0; i < 3; i++) if (distance(r.player, m.zones[i]) < 8) assigned[i]++
    }
    const courier = b.role === 'drift' || b.role === 'ember' || b.slot % 4 === 1
    let id = b.objective,
      best = Infinity
    for (let i = 0; i < 3; i++) {
      const z = m.zones[i]
      const deficit = clamp(p.target[i] - assigned[i], -2, 2.5)
      let cost = distance(z, b) * (courier ? 0.52 : 0.74)
      cost -= deficit * (experienced ? 13.5 : 10)
      cost -= p.priority[i] * (courier ? 8 : 5)
      if (assigned[i] === 0 && z.owner === b.team) cost -= 10
      if (i === b.objective) {
        cost -= r.time - b.chosenAt < 6 ? 17 : 4
        if (distance(z, b) <= z.radius && z.contested) cost -= 15
      }
      cost += random() * (experienced ? 4 : 10)
      if (cost < best) {
        best = cost
        id = i
      }
    }
    return id
  }
  // A damaged agent looks for a nearby point out of sight, along its
  // current route if possible. Restrict searches to reachable short steps.
  shelter(b: Bot, threat: Point) {
    const r = this.r,
      grid = r.director.grid
    let best = Infinity,
      choice: Point | undefined
    for (let i = 0; i < 14; i++) {
      const a = b.offset + i * 2.39996,
        d = 2.8 + i * 0.39
      const q = grid.snap({ x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d })
      const step = distance(b, q)
      if (step > 8 || step < 1 || !grid.straight(b, q)) continue
      if (visible(q, threat, 1.4, 1.45, r.layout)) continue
      const cost = step * 1.4 + distance(q, b.dest) * 0.4
      if (cost < best) {
        best = cost
        choice = q
      }
    }
    return choice
  }
}
