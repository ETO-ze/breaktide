import { loot, modes, roles, operators, rescueWindow, type Team, type Role } from './catalog'
import { bearing, clamp, distance, move, visible, wrap, type Point } from './harbor'
import { navigation, type Navigation } from './navigation'
import { Coordination } from './coordination'
import { service, respawnDelay, type Service, type Zone } from './frontline'
import type { Raid, Drone } from './simulation'

const paceMultiplier = (jam: number) => (jam > 0 ? 0.33 : 1)
// A slowed unit still has to make measurable progress. Express the minimum
// in the same movement units as the steering step so slowing isn't a blockage.
export const travelBlocked = (travel: number, remaining: number, jam: number) =>
  remaining > 1.5 && travel < 0.47 * paceMultiplier(jam)
const callsigns = [
  '澜',
  '帆',
  '沙',
  '鹰',
  '鲸',
  '涛',
  '角',
  '雾',
  '塔',
  '翼',
  '星',
  '灯',
  '鲸落',
  '双桨',
  '海隼',
  '深蓝',
  '落日',
  '千屿',
  '零度',
  '海燕',
  '孤舟',
  '铁岸',
  '潮头',
  '夜航',
  '砾石',
  '飞鱼',
  '青崖',
  '岩雀',
  '山海',
  '海岬',
  '北辰',
  '浮标',
]
const bases: Point[] = [
  { x: -18, z: 23 },
  { x: 26, z: -2 },
  { x: -29, z: -25 },
  { x: 12, z: 30 },
  { x: 13, z: -10 },
]
// An investigation is a navigation objective, never a combat target.
const investigateCache = -3
export type Bot = Service &
  Point & {
    y: number
    hp: number
    shield: number
    flash: number
    heading: number
    walk: number
    moving: number
    running: boolean
    target: number
    think: number
    wait: number
    guard: number
    respawn: number
    slot: number
    pace: number
    alert: number
    dest: Point
    step: Point
    route: number
    plan: number
    objective: number
    offset: number
    jam: number
    beam: number
    carried: number[]
    searchTime: number
    hold: number
    escaped: boolean
    cooldown: number
    power: number
    meds: number
    memory: Point | null
    remember: number
    cover: Point | null
    retreat: number
    rethink: number
    assistAt: number
    stuck: number
    last: Point
    lastMove: number
    displace: number
    chosenAt: number
  }
export function randomStream(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
}
function recruit(id: number, slot: number, team: Team, role: Role, pos: Point, rand: () => number): Bot {
  return {
    ...service(id, callsigns[slot % 32] + '-' + String(team + 1) + String((slot % 9) + 1), team, role),
    ...pos,
    slot,
    y: 1.28,
    hp: 100,
    shield: role === 'warden' ? 32 : 20,
    flash: 0,
    heading: team ? Math.PI : 0,
    walk: rand() * 6,
    moving: 0,
    running: false,
    target: -2,
    think: rand() * 0.19,
    wait: 0.8,
    guard: 0,
    respawn: 0,
    pace: 4.8 + rand() * 1.18,
    alert: 0,
    dest: pos,
    step: pos,
    route: 0,
    plan: 0,
    objective: -1,
    offset: rand() * Math.PI * 2,
    jam: 0,
    beam: 0,
    carried: [],
    searchTime: 0,
    hold: 0,
    escaped: false,
    cooldown: 3 + rand() * 10,
    power: 0,
    meds: 1,
    memory: null,
    remember: 0,
    cover: null,
    retreat: 0,
    rethink: 0,
    assistAt: -100,
    stuck: 0,
    last: pos,
    lastMove: 0,
    displace: 0,
    chosenAt: 0,
  }
}
export class Director {
  readonly units: Bot[] = []
  readonly grid: Navigation
  private acc = 0
  private teamPlan: Coordination
  private skill: number
  constructor(
    private r: Raid,
    private random: () => number
  ) {
    const { battle, team, layout } = r
    this.grid = navigation(layout)
    this.teamPlan = new Coordination(r)
    this.skill = r.strength === 'rookie' ? 0 : r.strength === 'regular' ? 1 : 2
    const add = (side: Team, slot: number, pos: Point) => {
      const id = this.units.length
      this.units.push(recruit(id, slot, side, roles[(slot + side * 3) % roles.length], pos, this.random))
    }
    if (battle) {
      for (const side of [0, 1] as Team[])
        for (let i = side === team ? 1 : 0; i < battle.scale; i++) add(side, i, battle.spawn(side, i))
    } else {
      for (let i = 0; i < modes[r.mode].rivals; i++) add(1, i, this.grid.snap(bases[i]))
      if (r.escort) {
        const partners: Role[] = [
          r.role === 'mender' ? 'pilot' : 'mender',
          r.role === 'bolt' ? 'warden' : 'bolt',
        ]
        for (const [slot, role] of partners.entries()) {
          const start = this.grid.snap({ x: r.player.x + (slot ? 2 : -2), z: r.player.z + 1 })
          const member = recruit(this.units.length, slot, 0, role, start, this.random)
          member.name = operators[role].name
          this.units.push(member)
        }
      }
    }
  }
  private sees(b: Bot, other: Point) {
    if (other === this.r.player || other === this.r.viewpoint)
      return visible(b, this.r.viewpoint, 1.45, this.r.eyes - 0.14, this.r.layout)
    return visible(b, other, 1.45, 'origin' in other ? (other as Drone).y : 1.37, this.r.layout)
  }
  private hostile(b: Bot, other: Bot) {
    // Rival recovery crews compete individually. Only the player's two
    // escorts form a team in that mode.
    return other !== b && (other.team !== b.team || (!this.r.battle && b.team !== this.r.team))
  }
  private veteran(b: Bot) {
    return this.skill === 2 && b.team !== this.r.team
  }
  investigate(at: Point, owner: number, lifetime: number) {
    const rivals = this.units
      .filter(
        (b) =>
          b.hp > 0 &&
          b.id !== owner &&
          b.team !== this.r.team &&
          b.objective !== -2 &&
          b.searchTime <= 0 &&
          !b.cover &&
          b.carried.length < 2 + (b.slot % 2) &&
          distance(at, b) < 25
      )
      .map((b) => ({ b, cost: this.grid.cost(b, at) }))
      .filter(({ cost }) => cost <= 27)
      .sort((a, b) => a.cost - b.cost)
    for (const { b } of rivals.slice(0, 2)) {
      b.objective = investigateCache
      b.dest = this.grid.snap(at)
      b.plan = lifetime
      b.route = 0
      b.think = 0
      b.alert = 3.2
      if (b.target === -2) {
        b.memory = { x: at.x, z: at.z }
        b.remember = 4
      }
    }
  }
  hearPulse() {
    for (const b of this.units) {
      if (!b.hp || b.team === this.r.team || b.alert > 0) continue
      const range = this.veteran(b) ? 18 : this.skill === 1 ? 11 : 6
      if (distance(this.r.player, b) < range) {
        b.alert = 1.7
        if (b.target === -2) b.think = Math.min(0.09, b.think)
      }
    }
  }
  private search(b: Bot) {
    const r = this.r,
      range = r.battle ? 30 : 18
    let best = Infinity,
      id = -2
    const consider = (target: number, p: Point) => {
      const dx = p.x - b.x,
        dz = p.z - b.z,
        d2 = dx * dx + dz * dz
      if (d2 > range * range) return
      const known = target === b.target
      const angle = Math.abs(wrap(bearing(b, p) - b.heading))
      if (!known && angle > 1.49 && d2 > 60 && b.alert <= 0) return
      const score =
        (d2 * (known ? 0.61 : 1) + angle * 7) * (target === -1 && this.veteran(b) && b.alert > 0 ? 0.72 : 1)
      if (score < best && this.sees(b, p)) {
        id = target
        best = score
      }
    }
    if (b.team !== r.team && r.hp > 0 && r.protection <= 0) consider(-1, r.viewpoint)
    for (const other of this.units)
      if (other.hp > 0 && other.guard <= 0 && this.hostile(b, other)) consider(other.id, other)
    // -1 is the local player, -2 is idle, -3 and below are patrol drones.
    if (!r.battle)
      for (let i = 0; i < r.drones.length; i++) {
        const drone = r.drones[i]
        if (drone.hp > 0 && distance(b, drone) < 14) consider(-3 - i, drone)
      }
    if (id !== -2) {
      const found = id === -1 ? r.viewpoint : id >= 0 ? this.units[id] : r.drones[-3 - id]
      b.memory = { x: found.x, z: found.z }
      b.remember = this.veteran(b) ? 2.8 : 1.65
    }
    if (id !== b.target) {
      b.target = id
      b.wait = Math.max(
        b.wait,
        (0.48 + this.random() * 0.51) * (id === -1 ? [1.65, 1.1, 0.7][this.skill] : this.veteran(b) ? 0.9 : 1)
      )
      if (id !== -2) b.alert = 2.2
    }
    b.think = (this.veteran(b) ? 0.085 : 0.14) + this.random() * 0.1
  }
  private recover(b: Bot) {
    const r = this.r
    if (b.hp < 43 && b.meds > 0 && b.target === -2 && b.alert <= 0) {
      b.meds--
      b.hp = Math.min(100, b.hp + 45)
    }
    if (b.cooldown > 0) return
    if (r.battle && b.role === 'vanguard' && b.target !== -2 && b.memory) {
      // A scout shares a last seen position, never a live wall-tracking target.
      for (const u of this.units)
        if (u !== b && u.hp && u.team === b.team && u.target === -2 && distance(b, u) < 15) {
          u.memory = { ...b.memory }
          u.remember = 2.1
          u.alert = 1.1
        }
      b.power = 2
      b.cooldown = 22
    }
    if (r.battle && b.role === 'kite' && b.target !== -2) {
      let jammed = 0
      for (const u of this.units)
        if (u.hp && u.team !== b.team && u.guard <= 0 && u.jam <= 0 && distance(b, u) < 9 && this.sees(b, u)) {
          u.jam = 0.84
          jammed++
        }
      if (jammed) {
        b.power = 1
        b.cooldown = 23
      }
    }
    if (b.role === 'pilot' && b.hp < 65) {
      b.hp = Math.min(100, b.hp + 55)
      b.cooldown = 25
    }
    if (b.role === 'warden' && b.target !== -2 && b.hp < 85) {
      b.shield = Math.min(32, b.shield + 25)
      b.cooldown = 26
    }
    if (b.role === 'ember' && b.target !== -2) {
      b.power = 4
      b.cooldown = 24
    }
    if (b.role === 'drift' && b.target === -2 && distance(b, b.dest) > 10) {
      b.power = 5
      b.cooldown = 20
    }
    if ((b.role === 'mender' || b.role === 'bolt') && (r.battle || b.team === r.team)) {
      const healing = b.role === 'mender'
      let helped = false
      for (const u of this.units) {
        if (!u.hp || u.team !== b.team || distance(b, u) > 12) continue
        if (healing && u.hp < 66) {
          u.hp = Math.min(100, u.hp + 32)
          helped = true
        }
        if (!healing && u.shield < 8) {
          u.shield = 20
          helped = true
        }
      }
      if (r.hp > 0 && r.team === b.team && distance(b, r.player) < 12) {
        if (healing && r.hp < 75) {
          r.hp = Math.min(100, r.hp + 32)
          r.healFx = 0.45
          r.signal('heal', b.name + ' 提供恢复')
          helped = true
        }
        if (!healing && r.shield < 12) {
          r.shield = Math.min(r.stats.shield, r.shield + 25)
          r.signal('heal', b.name + ' 修复护盾')
          helped = true
        }
      }
      if (helped) {
        b.points += 20
        b.cooldown = 24
      }
    }
  }
  private engage(b: Bot, dt: number) {
    if (b.target === -2) return
    const r = this.r,
      player = b.target === -1,
      enemy = b.target >= 0 ? this.units[b.target] : undefined
    const drone = b.target <= -3 ? r.drones[-3 - b.target] : undefined
    const p = enemy || drone || r.viewpoint
    if ((enemy?.hp ?? drone?.hp ?? r.hp) <= 0 || (enemy?.guard ?? (player ? r.protection : 0)) > 0) {
      b.target = -2
      b.think = 0
      return
    }
    const angle = wrap(bearing(b, b.memory ?? p) - b.heading)
    b.heading = wrap(b.heading + clamp(angle, -dt * 5.4, dt * 5.4))
    if (b.wait > 0 || Math.abs(angle) > 0.19 || b.jam > 0) return
    const d = distance(b, p)
    if (d > (r.battle ? 31 : 19) || !this.sees(b, p)) {
      b.target = -2
      b.think = 0
      return
    }
    const pace = player ? [1.35, 1, 0.79][this.skill] : this.veteran(b) ? 0.96 : 1
    b.wait =
      (0.41 + this.random() * 0.32) *
      pace *
      (b.role === 'ember' && b.power > 0 ? 0.72 : 1) *
      (r.battle ? 1 : 1.25)
    const base = player ? [0.47, 0.7, 0.89][this.skill] : 0.71
    const hit = this.random() < base * (1 - Math.min(0.45, d * 0.012)) * (player && r.sway > 0.86 ? 0.88 : 1)
    const amount = player ? (r.battle ? [13, 18, 22][this.skill] : [8, 13, 16][this.skill]) : 24
    b.beam = 0.11
    b.guard = 0
    r.trace(b, p, drone ? drone.y : enemy ? 1.21 : r.eyes - 0.15, hit)
    if (!hit) return
    if (enemy) this.damage(enemy, amount, b)
    else if (drone) {
      drone.hp = Math.max(0, drone.hp - amount)
      drone.flash = 0.13
      if (!drone.hp && distance(drone, r.player) < 22) r.events.push({ sound: 'destroy', drone })
    } else r.injure(amount, b)
  }
  damage(b: Bot, amount: number, from: Bot | Drone | null) {
    if (b.hp <= 0 || b.guard > 0) return
    const r = this.r,
      attacker = !from ? r.me : 'id' in from ? from : null
    if (attacker && attacker.team === b.team && (r.battle || b.team === r.team)) return
    const shieldLoss = Math.min(amount, b.shield)
    b.shield -= shieldLoss
    b.hp = Math.max(0, b.hp - (amount - shieldLoss))
    b.flash = 0.13
    b.alert = 3
    b.think = 0
    if (!from) b.assistAt = r.time
    if (b.target === -2) b.heading = bearing(b, from || r.player)
    if (b.hp > 0) {
      if (r.battle && b.hp < 39 && b.meds && b.rethink <= 0 && b.retreat <= 0) {
        b.rethink = 4
        const threat = from || r.player,
          z = r.battle.zones[b.objective]
        const critical = z && z.contested && z.counts[b.team] <= 1.5 && distance(z, b) < z.radius
        if (!critical && this.sees(b, threat)) {
          const spot = this.teamPlan.shelter(b, threat)
          if (spot) {
            b.cover = spot
            b.route = 0
            b.retreat = this.veteran(b) ? 2.3 : 2.8
          }
        }
      }
      return
    }
    r.rescue.release(b.id)
    b.deaths++
    b.respawn = r.battle ? respawnDelay : r.escort && b.team === r.team ? rescueWindow : 0
    if (!r.battle && b.team === r.team) {
      if (!r.rescue.available(b.id)) b.respawn = 0
      r.signal('danger', b.name + (b.respawn ? ' 倒地 · 可救援' : ' 已离场'))
    }
    b.target = -2
    b.guard = 0
    b.moving = 0
    if (attacker) {
      attacker.kills++
      attacker.points += 100
    }
    r.battle?.onDefeat(b.team)
    if (from && 'id' in from && from.team === r.team && r.time - b.assistAt < 6) {
      r.me.assists++
      r.me.points += 45
      r.signal('hit', '协助压制 +45')
    }
    const carrying = !!b.carried.length
    if (!r.battle) r.spill(b)
    if (attacker) r.feed(attacker, b)
    if (!from) {
      r.rivalKills++
      r.signal(
        'destroy',
        r.battle ? '压制 ' + b.name + '  +100' : carrying ? '竞争者已离场 · 掉落物资包' : '竞争者已离场'
      )
    }
  }
  private deploy(b: Bot) {
    const { battle } = this.r
    if (!battle) return
    this.r.rescue.onDeploy(b.id)
    const pos = battle.spawn(b.team, b.slot)
    Object.assign(b, pos, {
      hp: 100,
      shield: b.role === 'warden' ? 32 : 20,
      meds: 1,
      wait: 0.8,
      guard: 2.4,
      heading: b.team ? Math.PI : 0,
      jam: 0,
      alert: 0,
      remember: 0,
      memory: null,
      cover: null,
      retreat: 0,
      rethink: 0,
      power: 0,
      last: pos,
      lastMove: this.r.time,
      stuck: 0,
      displace: 0,
      assistAt: -100,
      objective: -1,
      plan: 0,
      route: 0,
      think: 0,
      target: -2,
      moving: 0,
    })
  }
  private loot(b: Bot, dt: number) {
    const r = this.r
    if (r.packs.length && b.carried.length < 2 + (b.slot % 2) && b.target === -2) {
      const bag = r.packs.find((p) => distance(b, p) < 2.35 && visible(b, p, 1.41, 0.36))
      if (bag) {
        b.searchTime += dt
        if (b.searchTime < 1.65) return
        const origin = r.takeFrom(bag)
        if (origin >= 0) b.carried.push(origin)
        b.searchTime = 0
        b.plan = 0
        b.route = 0
        b.objective = -1
      }
    }
    const previous = r.boxes[b.objective]
    if (previous && !previous.opened && distance(b, previous) < 2.35 && visible(b, previous, 1.4, 0.78)) {
      if (b.target !== -2) {
        b.searchTime = Math.max(0, b.searchTime - dt)
        return
      }
      b.searchTime += dt
      if (b.searchTime < 1.9 + 0.68 * b.slot) return
      previous.opened = true
      b.carried.push(b.objective)
      r.reportCache(b.objective, b.id)
      b.objective = -1
      b.plan = 0
      b.route = 0
    }
    b.searchTime = 0
    if (b.carried.length >= 2 + (b.slot % 2) || (b.carried.length && r.remain < 50)) {
      b.dest = r.evacuation
      b.objective = -2
      b.plan = 1
      return
    }
    if (b.objective === investigateCache && distance(b, b.dest) < 1.7) b.plan = Math.min(0.8, b.plan)
    if (b.plan > 0 && !previous?.opened) return
    let best = Infinity,
      idx = -1
    for (let i = 0; i < r.boxes.length; i++) {
      const c = r.boxes[i]
      if (c.opened || (c.z > 30 && r.time < 38) || this.units.some((o) => o !== b && o.hp && o.objective === i))
        continue
      const cost = this.grid.cost(b, c) - Math.min(10, loot[c.item].price / 650) * (b.slot % 2 ? 0.97 : 0.31)
      if (cost < best) {
        best = cost
        idx = i
      }
    }
    b.objective = idx
    b.dest = idx < 0 ? r.evacuation : this.grid.snap(r.boxes[idx])
    if (idx === -1 && b.carried.length) b.objective = -2
    b.plan = 2.45
    b.route = 0
  }
  private follow(b: Bot) {
    const r = this.r,
      lead = r.crew.find((u) => u.hp > 0 && u.slot === 1) || r.crew.find((u) => u.hp > 0)
    const delta = distance(b, r.player)
    let dest: Point = r.player
    // One scout takes a short lead, the other stays with the player. Neither
    // opens a cache or receives a second copy of the player's rewards.
    if (!r.dead && delta < 10) {
      if (lead === b && r.escortOrder !== 'follow' && !(r.inside && r.escortOrder === 'exit')) {
        const target = r.escortOrder === 'exit' ? r.evacuation : r.nearest.box
        if (target) {
          const a = this.grid.next(r.player, target)
          const d = distance(a, r.player),
            k = Math.min(1, 6.5 / Math.max(0.01, d))
          dest = { x: r.player.x + (a.x - r.player.x) * k, z: r.player.z + (a.z - r.player.z) * k }
          // Lead from the edge of an open lane, keeping the player's view
          // unobstructed. At narrow corners, keep the original waypoint.
          if (d > 1.5) {
            const atCache = r.escortOrder === 'search' && distance(target, r.player) < 7
            const pivot = atCache ? target : dest
            const heading = bearing(r.player, pivot)
            const side = (pivot.x < r.player.x ? -1 : 1) * (atCache ? 1.1 : 1.85)
            const back = atCache ? 1.05 : 0
            const offset = this.grid.snap({
              x: pivot.x + Math.cos(heading) * side - Math.sin(heading) * back,
              z: pivot.z + Math.sin(heading) * side + Math.cos(heading) * back,
            })
            if (distance(offset, pivot) < (atCache ? 1.95 : 2.35) && this.grid.straight(r.player, offset))
              dest = offset
          }
        }
      } else {
        const lateral = b.slot ? 2.35 : -2.35
        const x = Math.sin(r.yaw),
          z = -Math.cos(r.yaw)
        const side = {
          x: r.player.x - z * lateral - x * 1.6,
          z: r.player.z + x * lateral - z * 1.6,
        }
        dest = this.grid.straight(r.player, side) ? side : r.player
      }
    }
    b.dest = this.grid.snap(dest)
    b.plan = 0.22
    b.route = 0
  }
  private choose(b: Bot) {
    const r = this.r,
      m = r.battle!
    let id = m.stage
    const obey = m.order >= 0 && b.team === r.team && b.slot < 4
    if (!m.rush) {
      if (obey) id = m.order
      else if (r.time < 16) id = b.team === 0 ? b.slot % 3 : 2 - (b.slot % 3)
      else id = this.teamPlan.objective(b, this.veteran(b), this.random)
    }
    const z: Zone = m.zones[id]
    const changed = id !== b.objective
    if (changed) {
      b.objective = id
      b.chosenAt = r.time
      b.route = 0
    }
    if (changed || distance(b, b.dest) < 2 || b.stuck > 1) {
      // A group holds the circle, the rest spread along its edges and rotate.
      const extra = m.scale === 32 && b.team === 0 && (b.slot === 11 || b.slot === 19)
      const reserve = m.rush && z.counts[b.team] < 1 && r.time > 13 && b.slot % (m.scale / 4) === 1
      const perimeter =
        (m.rush
          ? b.slot % (m.scale / 4) !== 0 && !extra && !reserve
          : b.slot % 5 === 2 && z.counts[b.team] >= 1) && !obey
      const range = perimeter ? z.radius + 2.9 + this.random() * 8.4 : 1.35 + this.random() * (z.radius - 2.6)
      const angle =
        perimeter && m.rush
          ? Math.PI * (b.team === 0 ? 0.5 : 1.5) + Math.sin(b.offset + Math.floor(r.time / 20)) * 1.56
          : perimeter
            ? b.offset + this.random() * 0.74
            : b.offset + Math.floor(r.time / 9) * 1.3
      let dest = this.grid.snap({ x: z.x + Math.cos(angle) * range, z: z.z + Math.sin(angle) * range })
      if (!perimeter && distance(dest, z) > z.radius - 0.5) dest = this.grid.snap(z)
      b.dest = dest
    }
    b.plan = (this.veteran(b) ? 0.8 : 1.25) + this.random() * 1.75
  }
  private steer(b: Bot, dt: number) {
    const r = this.r
    const dest = r.rescue.goal(b.id) || b.cover || r.field.commandFor(b) || b.dest
    b.route -= dt
    if (b.route <= 0 || distance(b, b.step) < 0.29) {
      b.step = this.grid.next(b, dest)
      b.route = 0.21 + this.random() * 0.11
    }
    const d = distance(b, b.step)
    const remaining = distance(b, dest)
    const engaged = b.target !== -2
    b.running = (!engaged && remaining > 8) || !!b.cover
    const escort = !r.battle && b.team === r.team
    const pace = r.battle ? b.pace : escort ? 5.65 : b.objective === investigateCache ? 5.15 : 3.12
    let speed = pace * (b.running ? 1.13 : engaged ? 0.67 : 0.84)
    if (escort && (distance(b, r.player) > 7.7 || (r.escortOrder !== 'follow' && remaining > 2.45))) {
      b.running = true
      speed = 8.15
    }
    if (b.role === 'drift' && b.power > 0) speed *= 1.3
    speed *= paceMultiplier(b.jam)
    const heading = bearing(b, b.step)
    const canMove = remaining > 0.44 && d > 0.04
    let vx = canMove ? Math.sin(heading) : 0,
      vz = canMove ? -Math.cos(heading) : 0
    if (engaged && !b.cover && b.stuck < 2 && (remaining < 6 || (this.veteran(b) && remaining < 12))) {
      const strafe = this.veteran(b)
        ? 0.83 * Math.sin(r.time * 2.75 + b.offset)
        : 0.56 * Math.sin(r.time * 1.94 + b.offset)
      vx = vx * 0.65 + Math.cos(b.heading) * strafe
      vz = vz * 0.65 + Math.sin(b.heading) * strafe
    }
    const avoid = (p: Point, factor: number) => {
      const dx = b.x - p.x,
        dz = b.z - p.z,
        dist = dx * dx + dz * dz
      if (dist < 1.55 && dist > 0.0001) {
        const spacing = b.stuck >= 2 ? 0.83 : 1.245
        if (dist >= spacing * spacing) return
        const k = (spacing / Math.sqrt(dist) - 1) * factor
        vx += dx * k
        vz += dz * k
        // Pass on the right when meeting face to face. At a blocked corner
        // tighten spacing briefly so separation cannot cancel the next step.
        if (b.stuck >= 2 && dx * Math.sin(heading) - dz * Math.cos(heading) < -0.2) {
          vx += Math.cos(heading) * 0.32
          vz += Math.sin(heading) * 0.32
        }
      }
    }
    if (r.hp > 0) avoid(r.player, 1.5)
    for (const other of this.units) if (b !== other && other.hp > 0) avoid(other, 1.12)
    if (canMove && b.stuck >= 2) {
      // Keep the sideways component of separation, but don't let a crowd
      // erase all forward motion when two groups meet at the same opening.
      const nx = Math.sin(heading),
        nz = -Math.cos(heading)
      const push = Math.max(0, 0.7 - (vx * nx + vz * nz))
      vx += push * nx
      vz += push * nz
    }
    if (b.displace > 0 && b.stuck < 2) {
      b.displace -= dt
      vx += Math.cos(heading) * Math.cos(b.offset) * 1.3
      vz += Math.sin(heading) * Math.cos(b.offset) * 1.3
    }
    const norm = Math.max(1, Math.sqrt(vx * vx + vz * vz))
    const x = b.x,
      z = b.z
    move(b, (speed * dt * vx) / norm, (speed * dt * vz) / norm, this.grid.radius, r.boxes, r.layout)
    // A separation force can press the bot back into a corner beside a
    // stationary teammate. Retry only an obstructed tick along the actual
    // walkable segment. Use the same speed budget and world collision check.
    if (canMove && b.stuck >= 2 && Math.hypot(x - b.x, z - b.z) < speed * dt * 0.2) {
      const retry = { x, z }
      const stride = Math.min(speed * dt, d)
      move(retry, Math.sin(heading) * stride, -Math.cos(heading) * stride, this.grid.radius, r.boxes, r.layout)
      if (Math.hypot(retry.x - x, retry.z - z) > Math.hypot(x - b.x, z - b.z)) {
        b.x = retry.x
        b.z = retry.z
      }
    }
    const travel = Math.hypot(x - b.x, z - b.z)
    b.moving += (clamp(travel / (dt * 3.4), 0, 1) - b.moving) * 0.25
    b.walk += travel * 2.22
    if (!engaged) {
      const desired =
        b.remember > 0 && b.memory
          ? bearing(b, b.memory)
          : canMove
            ? heading
            : (b.team ? Math.PI : 0) + Math.sin(r.time * 1.1 + b.offset) * 1.53
      b.heading = wrap(b.heading + clamp(wrap(desired - b.heading), -dt * 4.5, dt * 4.5))
    }
    if (r.time > b.lastMove + 0.6) {
      b.stuck = travelBlocked(distance(b, b.last), remaining, b.jam) ? b.stuck + 1 : 0
      b.last = { x: b.x, z: b.z }
      b.lastMove = r.time
      if (b.stuck > 0) {
        b.route = 0
        b.displace = b.stuck >= 2 ? 0 : 0.28
        b.plan = 0
        b.offset += 1.6
      }
    }
  }
  private holdPosition(b: Bot) {
    // Time spent completing a rescue or searching cargo is intentional.
    // Start a fresh travel sample when the interaction ends.
    b.running = false
    b.moving = b.stuck = b.displace = 0
    b.lastMove = this.r.time
    b.last = { x: b.x, z: b.z }
  }
  private update(b: Bot, dt: number) {
    const r = this.r
    if (b.hp <= 0) {
      if (b.respawn > 0 && (b.respawn -= dt) <= 0) {
        if (r.battle) this.deploy(b)
        else if (r.escort && b.team === r.team) r.signal('danger', b.name + ' 未获救援，已离场')
      }
      return
    }
    b.flash = Math.max(0, b.flash - dt)
    b.beam -= dt
    b.jam -= dt
    b.power -= dt
    b.cooldown -= dt
    b.guard -= dt
    b.alert -= dt
    b.think -= dt
    b.plan -= dt
    b.wait -= dt
    b.remember -= dt
    b.rethink -= dt
    b.retreat -= dt
    if (b.cover) {
      if (b.retreat <= 0 || b.stuck > 1 || b.hp > 58) {
        b.cover = null
        b.route = 0
      } else if (distance(b, b.cover) < 0.8 && b.target === -2 && b.retreat < 1.15 && b.meds > 0) {
        b.meds--
        b.hp = Math.min(100, b.hp + 45)
        b.cover = null
        b.route = 0
      }
    }
    if (b.think <= 0) {
      this.search(b)
      this.recover(b)
    }
    if (r.battle) {
      if (b.plan <= 0 || !r.battle.open(b.objective)) this.choose(b)
    } else if (b.team === r.team) {
      if (b.plan <= 0) this.follow(b)
    } else {
      this.loot(b, dt)
      if (b.objective === -2 && distance(b, r.evacuation) < r.evacuation.radius) {
        b.hold += dt
        if (b.hold >= r.evacuation.hold) {
          b.hp = 0
          b.escaped = true
          r.signal('tick', '竞争者 ' + b.name + ' 已携货撤离')
          return
        }
      } else b.hold = 0
    }
    if (r.rescue.assisting(b.id)) {
      this.holdPosition(b)
      return
    }
    this.engage(b, dt)
    if (b.searchTime > 0 && b.target === -2) this.holdPosition(b)
    else this.steer(b, dt)
  }
  tick(dt: number) {
    this.acc += dt
    while (this.acc >= 1 / 30) {
      this.acc -= 1 / 30
      for (const b of this.units) {
        this.update(b, 1 / 30)
        if (this.r.result) return
      }
    }
  }
}
