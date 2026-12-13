import { bySide, type Scale, type Team, type Role, type Strength } from './catalog'
import { clamp, distance, front, type Point } from './harbor'
import { navigation } from './navigation'
import type { BattleRecord, Outcome } from './profile'
import type { Raid } from './simulation'

export type Service = {
  id: number
  name: string
  team: Team
  role: Role
  kills: number
  deaths: number
  captures: number
  assists: number
  revives: number
  points: number
}
export type Zone = Point & {
  code: string
  name: string
  radius: number
  owner: Team | null
  progress: number
  contested: boolean
  counts: [number, number]
}
export function service(id: number, name: string, team: Team, role: Role): Service {
  return { id, name, team, role, kills: 0, deaths: 0, captures: 0, assists: 0, revives: 0, points: 0 }
}
export const targetPoints = 240
export const respawnDelay = 4
export function areas(rush: boolean) {
  const spots: [number, number, string][] = rush
    ? [
        [-18, 28, '南岸机库'],
        [0, 0, '中继广场'],
        [18, -28, '北部电站'],
      ]
    : [
        [-31, 0, '西侧船台'],
        [0, 0, '中继广场'],
        [31, 0, '东侧货场'],
      ]
  return spots.map(
    ([x, z, name], i): Zone => ({
      x,
      z,
      name,
      code: 'ABC'[i],
      radius: rush ? 7.2 : 6.1,
      owner: rush ? 1 : null,
      progress: 0,
      contested: false,
      counts: [0, 0],
    })
  )
}
export class Frontline {
  readonly zones: Zone[]
  readonly score: [number, number] = [0, 0]
  readonly rush: boolean
  stage = 0
  tickets: number
  limit: number
  order = -1
  orderUntil = 0
  private starts = new Map<number, Point[]>()
  private nextScore = 1
  private defendTime = 0
  constructor(
    readonly scenario: 'conquest' | 'rush',
    readonly scale: Scale,
    readonly strength: Strength
  ) {
    this.rush = scenario === 'rush'
    this.zones = areas(this.rush)
    this.tickets = scale * 6
    this.limit = this.rush ? 180 : 240
  }
  get current() {
    return this.zones[Math.min(this.stage, 2)]
  }
  open(i: number) {
    return !this.rush || this.stage === i
  }
  label(team: Team) {
    return bySide(this.scenario, team)
  }
  spawn(team: Team, slot: number, phase = this.stage) {
    const key = phase * 2 + team
    if (!this.starts.has(key)) this.starts.set(key, [])
    const reserved = this.starts.get(key)!
    const grid = navigation(front)
    while (reserved.length <= slot) {
      const target = this.spawnCenter(team, reserved.length, phase)
      let p = grid.snap(target)
      const taken = (q: Point) => reserved.some((old) => (old.x - q.x) ** 2 + (old.z - q.z) ** 2 < 2)
      if (taken(p)) {
        // A projected spawn can overlap an earlier slot next to a building.
        // Fill the nearest unclaimed ring, keeping the original side of the map.
        let found = false
        for (let r = 1; r < 14 && !found; r++) {
          for (let dx = -r; dx <= r && !found; dx++)
            for (let dz = -r; dz <= r; dz++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
              const candidate = grid.snap({ x: p.x + dx, z: p.z + dz })
              if (!taken(candidate)) {
                p = candidate
                found = true
                break
              }
            }
        }
      }
      reserved.push(p)
    }
    return { ...reserved[slot] }
  }
  private spawnCenter(team: Team, slot: number, phase: number) {
    const s = team ? -1 : 1,
      lane = slot % 8
    const shift = lane ? Math.ceil(lane / 2) * (lane % 2 === 0 ? -1 : 1) : 0
    const base = this.zones[clamp(phase, 0, 2)]
    const z = this.rush ? base.z + s * 25 : s * 52
    const x = this.rush ? base.x * 0.94 : 0
    const zig = Math.floor(slot / 8) % 4
    return { x: x + (shift * (this.rush ? 3.4 : 5.2) + (zig % 2 ? 1.35 : 0)) * s, z: z + s * (zig * 1.6) }
  }
  ranking(r: Raid, team: Team) {
    return [r.me, ...r.bots]
      .filter((a) => a.team === team)
      .sort((a, b) => b.points - a.points || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id)
  }
  record(r: Raid): BattleRecord {
    const { deaths, captures, assists, revives, points, team } = r.me
    return {
      scenario: this.scenario,
      team,
      scale: this.scale,
      strength: this.strength,
      score: this.rush ? [this.stage, this.tickets] : [...this.score],
      deaths,
      captures,
      assists,
      revives,
      points,
      rank: 1 + this.ranking(r, team).findIndex((x) => x.id === -1),
    }
  }
  onDefeat(team: Team) {
    if (this.rush && team === 0) this.tickets = Math.max(0, this.tickets - 1)
  }
  private tally(r: Raid, z: Zone, team: Team) {
    const reward = (f: Service, pos: Point, hp: number) => {
      if (hp > 0 && f.team === team && distance(pos, z) <= z.radius) {
        f.captures++
        f.points += 200
      }
    }
    reward(r.me, r.player, r.hp)
    for (const b of r.bots) reward(b, b, b.hp)
    const friendly = team === r.team
    r.signal(friendly ? 'pickup' : 'danger', (friendly ? '我方占领 ' : '敌方占领 ') + z.code + ' · ' + z.name)
  }
  private updateZone(r: Raid, z: Zone, dt: number) {
    const playerPresent = r.hp > 0 && distance(r.player, z) <= z.radius
    z.counts[0] = 0
    z.counts[1] = 0
    if (playerPresent) z.counts[r.team] = r.role === 'drift' ? 1.5 : 1
    for (const b of r.bots)
      if (b.hp > 0 && distance(b, z) <= z.radius) z.counts[b.team] += b.role === 'drift' ? 1.5 : 1
    const [blue, red] = z.counts
    z.contested = blue > 0 && red > 0
    if (z.contested) return
    if (!blue && !red) {
      const origin = this.rush || z.owner === null ? 0 : z.owner === 0 ? 1 : -1
      const rate = (this.rush ? 0.018 : 0.06) * dt
      z.progress += clamp(origin - z.progress, -rate, rate)
      return
    }
    const team: Team = blue ? 0 : 1
    if (playerPresent) {
      this.defendTime += dt
      if (this.defendTime >= 2) {
        this.defendTime -= 2
        r.me.points += z.owner === r.team ? 5 : 15
      }
    }
    const count = blue + red
    const rate = (1 + 0.42 * Math.min(3, count - 1)) / (this.rush ? 13 : 7)
    if (this.rush) {
      z.progress = clamp(z.progress + (blue ? rate : -0.038) * dt, 0, 1)
      if (z.progress >= 1) {
        z.owner = 0
        this.tally(r, z, 0)
        this.stage++
        if (this.stage < 3) {
          this.tickets = Math.min(this.scale * 6, this.tickets + this.scale * 3)
          this.limit += 50
          r.signal('ability', '战线推进至 ' + this.current.code + ' · ' + this.current.name + '　时间 +50 秒')
        }
      }
    } else {
      const dir = team === 0 ? 1 : -1
      z.progress = clamp(z.progress + dir * rate * dt, -1, 1)
      if (z.owner !== null && z.owner !== team && z.progress * dir >= 0) z.owner = null
      if (z.owner !== team && z.progress * dir >= 1) {
        z.owner = team
        this.tally(r, z, team)
      }
    }
  }
  result(team: Team, winner: Team | null): Outcome {
    return winner === null ? 'draw' : team === winner ? 'victory' : 'defeat'
  }
  tick(r: Raid, dt: number) {
    if (r.time >= this.orderUntil) this.order = -1
    if (this.rush) {
      if (this.tickets <= 0 || r.time >= this.limit) {
        r.finish(this.result(r.team, 1))
        return
      }
      this.updateZone(r, this.current, dt)
      if (this.stage >= 3) r.finish(this.result(r.team, 0))
    } else {
      for (const z of this.zones) this.updateZone(r, z, dt)
      if (r.time >= this.nextScore) {
        this.nextScore++
        for (const z of this.zones)
          if (z.owner !== null) this.score[z.owner] = Math.min(targetPoints, this.score[z.owner] + 1)
      }
      if (r.time >= this.limit || Math.max(...this.score) >= targetPoints) {
        const [a, b] = this.score
        r.finish(this.result(r.team, a === b ? null : a > b ? 0 : 1))
      }
    }
  }
}
