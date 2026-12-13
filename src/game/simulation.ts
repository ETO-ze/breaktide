import {
  escortNames,
  rescueWindow,
  type EscortOrder,
  gear,
  roles,
  slots,
  type GearId,
  loot,
  modes,
  operators,
  stats,
  usedSlots,
  type Cargo,
  type Difficulty,
  type Loadout,
  type Role,
  type Strength,
  type Team,
  type Scenario,
} from './catalog'
import {
  bearing,
  caches,
  clamp,
  distance,
  exit,
  surgeExits,
  eye,
  port,
  front,
  intersection,
  move,
  patrols,
  spawn,
  support,
  visible,
  wrap,
  type Cache,
  type Point,
  type Layout,
} from './harbor'
import { Director, randomStream, type Bot } from './bots'
import { Rescue } from './rescue'
import { Field } from './field'
import { bodyRadius, leanView, planVault, smooth, traverseVault } from './mobility'
import { Frontline, respawnDelay, service, type Service } from './frontline'
import type { Outcome, Profile, Result } from './profile'

export type Input = {
  forward: number
  right: number
  sprint: boolean
  fire: boolean
  focus: boolean
  lean?: number
  holdCrouch?: boolean
  quiet?: boolean
}
export const idle = (): Input => ({
  forward: 0,
  right: 0,
  sprint: false,
  fire: false,
  focus: false,
  lean: 0,
  holdCrouch: false,
  quiet: false,
})
export type Drone = Point & {
  origin: Point
  target: number
  hp: number
  y: number
  phase: number
  wait: number
  alert: boolean
  flash: number
  heading: number
}
export type Pack = Point & { by: string; origins: number[] }
export type Position = Point & { y: number }
export type Cue =
  | 'beam'
  | 'pickup'
  | 'ability'
  | 'heal'
  | 'charge'
  | 'ready'
  | 'pulse'
  | 'hit'
  | 'destroy'
  | 'danger'
  | 'hurt'
  | 'extract'
  | 'lost'
  | 'drop'
  | 'walk'
  | 'click'
  | 'beacon'
  | 'tick'
export type GameEvent = {
  sound: Cue
  message?: string
  impact?: Position
  drone?: Drone
  trace?: { from: Position; to: Position; friendly: boolean }
}
export const reach = 2.95
export type Deployment = { role: Role; kit: Loadout }
export class Raid {
  readonly id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  private readonly locker: ReadonlySet<GearId>
  private nextKit?: Deployment
  get role() {
    return this.me.role
  }
  get queued(): Deployment | undefined {
    const next = this.nextKit
    return next && { role: next.role, kit: { ...next.kit } }
  }
  schedule(role: Role, kit: Loadout) {
    if (!this.battle || this.result || !roles.includes(role)) return false
    if (!slots.every((slot) => gear[kit[slot]]?.slot === slot && this.locker.has(kit[slot]))) return false
    const same = role === this.role && slots.every((slot) => kit[slot] === this.loadout[slot])
    this.nextKit = same ? undefined : { role, kit: { ...kit } }
    return true
  }
  readonly mode: Difficulty
  readonly loadout: Loadout
  readonly scenario: Scenario
  readonly layout: Layout
  readonly evacuation: typeof exit
  readonly strength: Strength
  readonly team: Team
  readonly escort: boolean
  readonly crew: Bot[]
  escortOrder: EscortOrder = 'follow'
  readonly battle?: Frontline
  readonly me: Service
  readonly rescue = new Rescue(this)
  readonly field = new Field(this)
  readonly director: Director
  readonly boxes: Cache[]
  readonly packs: Pack[] = []
  // Keep even expired entries. Returning an item to its cache must not
  // turn it into an unlimited source of fresh signals.
  readonly cacheSignals = new Map<number, number>()
  get signalsEnabled() {
    return !this.battle && this.mode === 'surge' && this.strength === 'expert'
  }
  reportCache(origin: number, by = -1) {
    if (!this.signalsEnabled || !this.boxes[origin]?.opened || this.cacheSignals.has(origin)) return false
    const lifetime = 8
    this.cacheSignals.set(origin, this.time + lifetime)
    this.director.investigate(this.boxes[origin], by, lifetime)
    return true
  }
  readonly devices: ReturnType<typeof stats>[]
  readonly log: { time: number; text: string; team: Team }[] = []
  readonly cells: number[]
  private slot = 0
  get stats() {
    return this.devices[this.slot]
  }
  get energy() {
    return this.cells[this.slot]
  }
  set energy(n: number) {
    this.cells[this.slot] = n
  }
  get secondary() {
    return this.slot === 1
  }
  get device() {
    return this.secondary ? this.loadout.secondary : this.loadout.device
  }
  get bots() {
    return this.director.units
  }
  get droneKills() {
    return this.kills - this.rivalKills
  }
  get kills() {
    return this.me.kills
  }
  set kills(n: number) {
    this.me.kills = n
  }
  get dead() {
    return this.hp <= 0
  }
  get lives() {
    return this.bots.filter((b) => b.hp > 0 && b.team !== this.team).length
  }
  get invulnerable() {
    return this.protection > 0 || this.guarded
  }
  rivalKills = 0
  respawn = 0
  protection = 0
  defeatedBy = ''
  readonly player: Point = { ...spawn }
  readonly cargo: Cargo[] = []
  readonly drones: Drone[]
  readonly events: GameEvent[] = []
  readonly origins: number[] = []
  result: Result | null = null
  time = 0
  remain: number
  hold = 0
  hp = 100
  shield: number
  meds = 2
  elevation = 0
  stance = 0
  private proneDepth = 0
  private kneeling = false
  private heldCrouch = false
  proneActive = false
  get crouched() {
    return this.kneeling || this.heldCrouch || this.proneActive
  }
  private diveQueued = false
  private jumpQueued = false
  private diveYaw = 0
  private diveTime = 0
  get diving() {
    return this.diveTime > 0
  }
  private vault: ReturnType<typeof planVault>
  get vaulting() {
    return !!this.vault
  }
  actionWeight = 0
  private tuck = 0
  private sideEye: Point = { ...spawn }
  lean = 0
  quiet = false
  sprinting = false
  breath = 1
  steady = false
  steadiness = 0
  private exhausted = false
  private vertical = 0
  private landed = 0
  get eyes() {
    return (
      eye +
      this.elevation -
      0.82 * this.stance -
      0.4 * this.proneDepth -
      0.066 * Math.abs(this.lean) -
      this.tuck
    )
  }
  get viewpoint() {
    return this.lean ? this.sideEye : this.player
  }
  private placeEyes(desired: number) {
    this.lean = desired
    if (desired)
      this.lean = leanView(this.sideEye, this.player, this.yaw, this.eyes, desired, this.layout, this.boxes)
  }
  yaw = 0
  pitch = -0.035
  sway = 0
  walk = 0
  kick = 0
  aim = 0
  cooldown = 0
  active = 0
  reload = 0
  fireWait = 0
  hurt = 0
  hit = 0
  hitFrom = 0
  healFx = 0
  assist = true
  private footsteps = 0
  private warning = 0
  constructor(profile: Profile, seed = Math.floor(Math.random() * 4294967296)) {
    this.locker = new Set(profile.unlocked)
    this.mode = profile.mode
    this.scenario = profile.scenario
    this.escort = this.scenario === 'extract' && profile.escort === true
    this.evacuation = this.mode === 'surge' ? surgeExits[seed & 1] : exit
    this.strength = profile.strength
    this.team = profile.scenario === 'extract' ? 0 : profile.team
    this.me = service(-1, '我', this.team, profile.role)
    if (profile.scenario !== 'extract') {
      this.battle = new Frontline(profile.scenario, profile.scale, profile.strength)
      Object.assign(this.player, this.battle.spawn(this.team, 0))
      this.yaw = this.team ? Math.PI : 0
      this.protection = 2.4
    }
    this.layout = this.battle ? front : port
    this.boxes = this.battle ? [] : caches()
    // The three introductory caches stay put. Keep the same total loot
    // value in every run while changing where the other finds turn up.
    const shuffle = randomStream(seed ^ 0xa29183c7)
    for (let i = this.boxes.length - 1; i > 3; i--) {
      const j = 3 + Math.floor(shuffle() * (i - 2)),
        a = this.boxes[i],
        b = this.boxes[j]
      const v = a.item
      a.item = b.item
      b.item = v
    }
    this.loadout = { ...profile.loadout }
    this.devices = [stats(this.loadout, this.role), stats(this.loadout, this.role, true)]
    this.cells = this.devices.map((d) => d.energy)
    this.shield = this.stats.shield
    this.meds = this.stats.meds
    this.remain = this.battle?.limit ?? modes[this.mode].time
    this.assist = profile.prefs.assist
    this.director = new Director(this, randomStream(seed))
    this.crew = this.escort ? this.bots.filter((b) => b.team === this.team) : []
    this.drones = this.battle
      ? []
      : patrols
          .slice(0, modes[this.mode].droneCount)
          .map((p, i) => (i === 7 ? { x: this.evacuation.x, z: this.evacuation.z + 1 } : p))
          .map((origin, idx) => ({
            ...origin,
            origin,
            target: -2,
            hp: this.mode === 'surge' ? 115 : 90,
            y: 2.25,
            phase: idx * 2.7,
            wait: 2,
            alert: false,
            flash: 0,
            heading: Math.PI,
          }))
  }
  get scan() {
    return (this.active > 0 && this.role === 'vanguard') || this.field.sonar > 0
  }
  get guarded() {
    return this.active > 0 && this.role === 'warden'
  }
  get inside() {
    return !this.dead && !this.battle && distance(this.player, this.evacuation) <= this.evacuation.radius
  }
  get free() {
    return this.stats.capacity - usedSlots(this.cargo)
  }
  get nearest() {
    let nearest: (Cache & { pack?: Pack }) | undefined,
      dist = Infinity
    for (const c of this.boxes) {
      if (c.opened) continue
      const d = distance(this.player, c)
      if (d < dist && (d > this.stats.reach || visible(this.player, c, this.eyes, 0.8))) {
        nearest = c
        dist = d
      }
    }
    for (const pack of this.packs) {
      const d = distance(this.player, pack)
      if (
        d >= dist ||
        !pack.origins.length ||
        (d <= this.stats.reach && !visible(this.player, pack, this.eyes, 0.36))
      )
        continue
      const origin = this.preferred(pack)
      nearest = { x: pack.x, z: pack.z, item: this.boxes[origin].item, opened: false, pack }
      dist = d
    }
    return { box: nearest, dist }
  }
  spill(b: Bot) {
    if (this.battle || !b.carried.length || b.escaped) return
    const origins = b.carried
      .splice(0)
      .sort((a, c) => loot[this.boxes[c].item].price - loot[this.boxes[a].item].price)
    this.packs.push({ x: b.x, z: b.z, by: b.name, origins })
  }
  private preferred(pack: Pack) {
    const free = this.free
    return pack.origins.find((i) => loot[this.boxes[i].item].size <= free) ?? pack.origins[0]
  }
  takeFrom(pack: Pack, origin = pack.origins[0]) {
    const p = this.packs.indexOf(pack),
      k = pack.origins.indexOf(origin)
    if (p < 0 || k < 0) return -1
    pack.origins.splice(k, 1)
    if (!pack.origins.length) this.packs.splice(p, 1)
    return origin
  }
  get nearby() {
    const { box, dist } = this.nearest
    return dist <= this.stats.reach ? box : undefined
  }
  get focusTarget() {
    const view = this.viewpoint
    let score = Infinity,
      target: Drone | Bot | undefined
    const consider = (d: Bot | Drone, bot: boolean) => {
      if (d.hp <= 0) return
      const dist = distance(view, d)
      if (dist > 40) return
      const dy = wrap(bearing(view, d) - this.yaw)
      const dp = Math.atan2(d.y - this.eyes, dist) - this.pitch
      const offset = Math.hypot(dy, dp * (bot ? 0.71 : 1))
      const margin = Math.atan2(bot ? 0.44 : 0.72, dist) + (this.assist ? (bot ? 0.052 : 0.094) : 0.005)
      const value = offset + dist * 0.001
      if (offset <= margin && value < score && visible(view, d, this.eyes, d.y, this.layout)) {
        score = value
        target = d
      }
    }
    for (const d of this.drones) consider(d, false)
    for (const b of this.bots) if (b.team !== this.team && b.guard <= 0) consider(b, true)
    return target
  }
  signal(sound: Cue, message?: string) {
    this.events.push({ sound, message })
  }
  feed(a: Service, b: Service) {
    this.log.unshift({ time: this.time, text: a.name + '  ›  ' + b.name, team: a.team })
    this.log.length = Math.min(this.log.length, 4)
  }
  trace(b: Bot, p: Point, y: number, hit: boolean) {
    if (distance(this.player, b) > 39 && distance(this.player, p) > 22) return
    const x = p.x + (hit ? 0 : Math.cos(b.offset) * 1.6),
      z = p.z + (hit ? 0 : Math.sin(b.offset) * 1.6)
    this.events.push({
      sound: 'beam',
      trace: {
        from: { x: b.x, z: b.z, y: 1.34 },
        to: { x, z, y: hit ? y : y + 0.67 },
        friendly: b.team === this.team,
      },
    })
  }
  order(index: number) {
    if (!this.battle || this.battle.rush || !this.battle.zones[index]) return
    this.battle.order = index
    this.battle.orderUntil = this.time + 24
    for (const b of this.bots) if (b.team === this.team && b.slot < 4) b.plan = 0
    this.signal('ability', '分队前往 ' + this.battle.zones[index].code + ' 点')
  }
  escortTo(order: EscortOrder) {
    if (!this.escort || this.dead || this.result || !Object.prototype.hasOwnProperty.call(escortNames, order))
      return
    if (order === 'exit' && !this.cargo.length) {
      this.signal('click', '至少带一件货物再引导撤离')
      return
    }
    if (order === 'search' && !this.boxes.some((box) => !box.opened)) {
      this.signal('click', '港区的货箱已经全部回收')
      return
    }
    if (!this.crew.some((b) => b.hp)) return
    this.escortOrder = order
    for (const b of this.crew) b.plan = b.route = 0
    this.signal('ability', '小队指令 · ' + escortNames[order])
  }
  swap(next?: number) {
    if (this.result || this.dead) return
    const s = next ?? 1 - this.slot
    if (s === this.slot || !(s === 0 || s === 1)) return
    this.slot = s
    this.reload = 0
    this.fireWait = Math.max(this.fireWait, 0.24)
    this.kick = 0.5
    this.signal('ready')
    if (!this.energy) this.charge()
  }
  look(dx: number, dy: number) {
    if (this.result || this.dead) return
    this.yaw = wrap(this.yaw + dx)
    this.pitch = clamp(this.pitch + dy, -1.18, 1.13)
    if (this.lean) this.placeEyes(this.lean)
  }
  pick() {
    if (this.result || this.dead) return
    if (this.battle || (this.escort && (this.rescue.local || this.rescue.nearby))) {
      this.rescue.toggle()
      return
    }
    const c = this.nearby
    if (!c) {
      this.signal('click', '靠近黄色货箱后即可回收')
      return
    }
    const l = loot[c.item]
    if (l.size > this.free) {
      this.signal('click', `需要 ${l.size} 格空间，请整理背包`)
      return
    }
    const origin = c.pack ? this.takeFrom(c.pack, this.preferred(c.pack)) : this.boxes.indexOf(c)
    if (origin < 0) return
    this.boxes[origin].opened = true
    const value = Math.round(l.price * modes[this.mode].factor)
    this.origins.push(origin)
    this.cargo.push({ item: c.item, value })
    if (this.escortOrder === 'search') this.escortOrder = 'follow'
    const notice = !c.pack && this.reportCache(origin) ? ' · 开箱信号 8 秒' : ''
    this.signal('pickup', `已回收  ${l.name}  +${value.toLocaleString('en-US')}${notice}`)
  }
  drop(index: number) {
    if (this.result || this.dead || !Number.isInteger(index) || index < 0 || index >= this.cargo.length) return
    this.boxes[this.origins.splice(index, 1)[0]].opened = false
    this.cargo.splice(index, 1)
    if (!this.cargo.length) {
      this.hold = 0
      if (this.escortOrder === 'exit') this.escortOrder = 'follow'
    }
    this.signal('drop', '已放回原货箱')
  }
  charge() {
    if (this.result || this.dead || this.reload > 0 || this.field.melee) return
    if (this.field.pocket) return this.field.chargePocket()
    if (this.energy === this.stats.energy) {
      this.signal('click', '能量已满')
      return
    }
    this.reload = this.stats.charge
    this.signal('charge')
  }
  heal() {
    if (this.result || this.dead) return
    if (!this.meds) {
      this.signal('click', '恢复包已用完')
      return
    }
    if (this.hp >= 100) {
      this.signal('click', '生命已满')
      return
    }
    this.hp = Math.min(100, this.hp + this.stats.healing)
    this.healFx = 0.55
    this.meds--
    this.signal('heal', '已使用恢复包')
  }
  skill() {
    if (this.result || this.dead) return
    const config = operators[this.role]
    if (this.cooldown > 0) {
      this.signal('click', `技能还需 ${Math.ceil(this.cooldown)} 秒`)
      return
    }
    if (this.role === 'pilot') {
      if (this.hp >= 100) {
        this.signal('click', '生命已满')
        return
      }
      this.hp = Math.min(100, this.hp + 55)
      this.healFx = 0.55
    }
    if (this.role === 'ember') {
      this.reload = 0
      this.energy = this.stats.energy
      this.field.refillPocket()
    }
    if (this.role === 'mender' || this.role === 'bolt') {
      const medical = this.role === 'mender'
      let helped = 0
      const before = medical ? this.hp : this.shield
      if (medical) this.hp = Math.min(100, this.hp + 38)
      else this.shield = Math.min(this.stats.shield, this.shield + 42)
      for (const b of this.bots)
        if (b.hp > 0 && b.team === this.team && distance(this.player, b) <= 15) {
          const cap = b.role === 'warden' ? 32 : 20
          if (medical && b.hp < 100) {
            b.hp = Math.min(100, b.hp + 38)
            helped++
          }
          if (!medical && b.shield < cap) {
            b.shield = Math.min(cap, b.shield + 42)
            helped++
          }
        }
      if (!helped && before === (medical ? this.hp : this.shield)) {
        this.signal('click', medical ? '附近队员生命已满' : '附近队员护盾已满')
        return
      }
      this.me.points += helped * 20
      this.healFx = 0.55
    }
    this.active = config.duration
    this.cooldown = config.cooldown
    this.signal('ability', config.skill + '已启动')
  }
  injure(amount: number, source: Bot | Drone) {
    if (this.dead || this.result) return
    if (!this.invulnerable) {
      const loss = Math.min(this.shield, amount)
      this.shield -= loss
      this.hp = Math.max(0, this.hp - amount + loss)
      this.hurt = 0.48
      this.hitFrom = bearing(this.player, source)
    }
    this.events.push({ sound: this.invulnerable ? 'tick' : 'hurt', drone: 'id' in source ? undefined : source })
    if (this.dead) {
      this.me.deaths++
      this.resetPosture()
      this.rescue.release(-1)
      if ('id' in source) {
        source.kills++
        source.points += 100
        this.defeatedBy = source.name
        this.feed(source, this.me)
      }
      if (!this.battle) {
        this.hold = 0
        this.respawn = this.escort ? rescueWindow : 0
        this.aim = this.sway = this.active = this.reload = 0
        if (!this.rescue.available(-1) || !this.crew.some((b) => b.hp)) this.finish('lost')
        else for (const b of this.crew) b.plan = b.route = 0
        return
      }
      this.battle.onDefeat(this.team)
      this.respawn = respawnDelay
      this.aim = this.sway = this.active = this.reload = 0
    }
  }
  private deploy() {
    if (!this.battle) return
    // A rescue never reaches this branch. A queued change survives that rescue
    // and cannot refill health, consumables or cooldowns while still deployed.
    const next = this.nextKit
    if (next) {
      this.me.role = next.role
      Object.assign(this.loadout, next.kit)
      this.devices[0] = stats(this.loadout, this.role)
      this.devices[1] = stats(this.loadout, this.role, true)
      this.nextKit = undefined
    }
    this.slot = 0
    Object.assign(this.player, this.battle.spawn(this.team, 0))
    this.hp = 100
    this.shield = this.stats.shield
    this.meds = this.stats.meds
    this.cells[0] = this.devices[0].energy
    this.cells[1] = this.devices[1].energy
    this.protection = 2.6
    this.pitch = -0.035
    this.yaw = this.team ? Math.PI : 0
    this.resetPosture()
    this.breath = 1
    this.exhausted = false
    this.vertical = this.elevation = this.landed = this.stance = 0
    this.respawn = 0
    this.rescue.onDeploy(-1)
    this.field.reset()
    this.signal('ready', next ? operators[this.role].name + ' · 新战备已部署' : '已重新部署')
  }
  pulse() {
    if (this.result || this.dead || this.diving || this.vaulting || this.fireWait > 0 || this.reload > 0) return
    if (this.field.melee) return this.field.swingTool()
    if (this.field.pocket && this.field.pocketWait > 0) return
    if (this.field.pocket ? this.field.reserve <= 0 : this.energy <= 0) {
      this.charge()
      return
    }
    this.protection = 0
    if (this.rescue.local) this.rescue.toggle()
    this.director.hearPulse()
    if (!(this.role === 'ember' && this.active > 0)) this.field.consume()
    this.kick = 1
    this.fireWait = this.field.interval
    const d = this.focusTarget
    let impact: Position
    if (d) {
      if ('id' in d) this.director.damage(d, this.field.power, null)
      else {
        d.hp = Math.max(0, d.hp - this.field.power)
        d.flash = 0.12
      }
      this.hit = 0.14
      impact = { x: d.x, z: d.z, y: d.y }
      if (d.hp) this.signal('hit')
      else if (!('id' in d)) {
        this.kills++
        this.events.push({ sound: 'destroy', message: '巡逻机已清除', drone: d })
      }
    } else {
      const dist = this.pitch < -0.005 ? Math.min(42, this.eyes / -Math.tan(this.pitch)) : 42
      const view = this.viewpoint
      const end = { x: view.x + Math.sin(this.yaw) * dist, z: view.z - Math.cos(this.yaw) * dist }
      const ratio = intersection(view, end, this.eyes, this.eyes + Math.tan(this.pitch) * dist, this.layout)
      impact = {
        x: view.x + Math.sin(this.yaw) * dist * ratio,
        z: view.z - Math.cos(this.yaw) * dist * ratio,
        y: this.eyes + Math.tan(this.pitch) * dist * ratio,
      }
    }
    this.events.push({ sound: 'pulse', impact })
    if (this.field.pocket ? !this.field.reserve : !this.energy) this.charge()
  }
  finish(outcome: Outcome) {
    if (
      this.result ||
      (outcome === 'extracted' && (!this.cargo.length || !this.inside || this.hold < this.evacuation.hold))
    )
      return
    this.result = {
      outcome,
      id: this.id,
      at: Date.now(),
      role: this.role,
      mode: this.mode,
      duration: Math.max(0, Math.ceil(this.time - 1e-7)),
      kills: this.kills,
      cargo: this.cargo.slice(),
      rivals: this.rivalKills,
      ...(this.escort
        ? {
            squad: {
              standing: Number(!this.dead) + this.crew.filter((b) => b.hp).length,
              rescues: this.me.revives + this.crew.reduce((n, b) => n + b.revives, 0),
            },
          }
        : {}),
      battle: this.battle?.record(this),
    }
    this.signal(outcome === 'extracted' || outcome === 'victory' ? 'extract' : 'lost')
  }
  private updateDrones(dt: number) {
    const rules = modes[this.mode]
    for (const d of this.drones) {
      if (!d.hp) continue
      d.flash = Math.max(0, d.flash - dt)
      d.y = 2.17 + 0.24 * Math.sin(this.time * 2 + d.phase)
      const range = this.mode === 'surge' ? 18 : 15.5
      let target = -2,
        dist = distance(d, this.viewpoint)
      if (this.role === 'kite' && this.active > 0 && dist <= 18) {
        d.alert = false
        d.target = -2
        continue
      }
      let best = range
      if (!this.dead && dist < range && visible(this.viewpoint, d, this.eyes, d.y)) {
        best = dist * (d.target === -1 ? 0.72 : 1)
        target = -1
      }
      for (const b of this.bots) {
        if (!b.hp) continue
        const delta = distance(d, b)
        if (delta < range && delta * (d.target === b.id ? 0.72 : 1) < best && visible(b, d, 1.36, d.y)) {
          best = delta * (d.target === b.id ? 0.72 : 1)
          dist = delta
          target = b.id
        }
      }
      const rival = target >= 0 ? this.bots[target] : undefined
      const dest = rival || this.viewpoint
      if (target !== -2 && target !== d.target) {
        d.wait = this.mode === 'surge' ? 1.4 : 2.1
        if (!rival && this.warning <= 0) {
          this.signal('danger', '巡逻机接近')
          this.warning = 4
        }
      }
      d.target = target
      d.alert = target === -1
      if (target !== -2) {
        d.heading = bearing(d, dest)
        const speed = dist > 8 ? 1.7 : dist < 4 ? -1.45 : 0
        const drift = 0.76 * Math.cos(this.time * 1.04 + d.phase)
        move(
          d,
          (Math.sin(d.heading) * speed + Math.cos(d.heading) * drift) * dt,
          (-Math.cos(d.heading) * speed + Math.sin(d.heading) * drift) * dt,
          0.7
        )
        d.wait -= dt
        if (d.wait <= 0) {
          d.wait = rules.hitDelay
          if (rival) {
            this.director.damage(rival, rules.damage, d)
            if (distance(d, this.player) < 30)
              this.events.push({
                sound: 'beam',
                trace: {
                  from: { x: d.x, y: d.y, z: d.z },
                  to: { x: rival.x, y: 1.26, z: rival.z },
                  friendly: false,
                },
              })
          } else this.injure(rules.damage, d)
          if (this.result) return
        }
      } else {
        const dest = {
          x: d.origin.x + 2.2 * Math.sin(this.time * 0.46 + d.phase),
          z: d.origin.z + 1.6 * Math.sin(this.time * 0.62 + d.phase * 0.6),
        }
        d.heading = bearing(d, dest)
        const step = Math.min(dt * 1.25, distance(d, dest))
        move(d, Math.sin(d.heading) * step, -Math.cos(d.heading) * step, 0.68)
      }
    }
  }
  private resetPosture() {
    this.kneeling = this.heldCrouch = this.proneActive = this.diveQueued = this.jumpQueued = false
    this.diveTime =
      this.actionWeight =
      this.tuck =
      this.lean =
      this.steadiness =
      this.proneDepth =
      this.stance =
        0
    this.sprinting = this.quiet = this.steady = false
    this.vault = undefined
    this.footsteps = this.vertical = this.landed = 0
    this.elevation = support(this.player, bodyRadius, this.layout, this.boxes)
  }
  crouch() {
    if (this.result || this.dead || this.diving || this.vaulting) return
    this.kneeling = this.proneActive || !this.kneeling
    this.proneActive = false
  }
  prone() {
    if (this.result || this.dead || this.diving || this.vaulting || this.vertical !== 0) return
    this.proneActive = !this.proneActive
    this.kneeling = false
  }
  dive() {
    if (!this.result && !this.dead && !this.diving && !this.vaulting) this.diveQueued = true
  }
  jump() {
    if (this.result || this.dead || this.diving || this.vaulting || this.landed > 0 || this.vertical !== 0)
      return
    if (this.elevation > support(this.player, bodyRadius, this.layout, this.boxes) + 0.01) return
    // Read forward movement on the first tick, even when W and Space arrive
    // in the same event batch. A neutral jump still allows landing on top.
    this.jumpQueued = true
    this.kneeling = this.proneActive = false
  }
  private motion(dt: number, input: Input) {
    this.landed = Math.max(0, this.landed - dt)
    if (this.jumpQueued) {
      this.jumpQueued = false
      if (!this.elevation && input.forward > 0.3)
        this.vault = planVault(this.player, this.yaw, this.layout, this.boxes)
      if (!this.vault) this.vertical = 6.64
      this.signal('walk')
    }
    this.heldCrouch = !!input.holdCrouch && !this.vertical && !this.vault
    if (this.diveQueued) {
      this.diveQueued = false
      if (
        input.sprint &&
        input.forward > 0.3 &&
        !input.fire &&
        !input.focus &&
        !this.crouched &&
        !this.vertical &&
        !this.vault &&
        !this.landed
      ) {
        this.diveTime = 0.54
        this.diveYaw = this.yaw
        this.proneActive = true
        this.signal('walk')
      } else this.signal('click', '向前奔跑时可飞扑')
    }
    this.actionWeight = this.tuck = 0
    if (this.diving) {
      this.diveTime = Math.max(0, this.diveTime - dt)
      const progress = 1 - this.diveTime / 0.54
      this.actionWeight = Math.sin(progress * Math.PI)
      this.stance = smooth(progress * 1.22)
      this.proneDepth = smooth((progress - 0.35) / 0.65)
      this.tuck = -0.12 * this.actionWeight
      if (!this.diving) {
        this.landed = 0.17
        this.signal('walk')
      }
    } else {
      this.stance = clamp(this.stance + dt * (this.crouched ? 6.5 : -6.5), 0, 1)
      this.proneDepth = clamp(this.proneDepth + dt * (this.proneActive ? 3.2 : -4), 0, 1)
    }
    if (this.vault) {
      const step = traverseVault(this.vault, this.player, dt)
      this.elevation = step.elevation
      this.actionWeight = step.lift
      this.tuck = step.tuck
      if (step.done) {
        this.vault = undefined
        this.landed = 0.14
        this.signal('walk')
      }
      return
    }
    if (!this.vertical && !this.elevation) return
    const floor = support(this.player, bodyRadius, this.layout, this.boxes)
    const falling = this.vertical
    this.vertical -= dt * 15.25
    this.elevation += this.vertical * dt
    if (this.elevation <= floor) {
      this.elevation = floor
      if (falling < -2) {
        this.signal('walk')
        this.landed = 0.14
      }
      this.vertical = 0
    }
  }
  private control(dt: number, input: Input) {
    this.motion(dt, input)
    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) {
        this.energy = this.stats.energy
        this.signal('ready')
      }
    }
    const focused = input.focus && !this.diving && !this.vaulting && !this.field.melee
    this.aim += ((focused ? 1 : 0) - this.aim) * Math.min(dt * 15, 1)
    const hold = focused && input.sprint
    if (!hold && this.breath >= 0.35) this.exhausted = false
    this.steady = hold && !this.exhausted
    this.breath = clamp(this.breath + (this.steady ? -dt / 4.5 : dt / 6), 0, 1)
    if (this.breath <= 0) {
      this.exhausted = true
      this.steady = false
    }
    this.steadiness += ((this.steady ? 1 : 0) - this.steadiness) * Math.min(1, dt * 12)
    const amount = Math.hypot(input.forward, input.right)
    const desired = this.diving || this.vaulting ? 0 : clamp(input.lean || 0, -1, 1)
    const sprint = input.sprint && !this.crouched && !input.focus && !input.fire && !this.vaulting && !desired
    this.sprinting = sprint && amount > 0.025
    this.quiet = !!input.quiet && !this.sprinting && !this.diving && !this.vaulting
    const speed =
      this.stats.speed *
      (this.field.boost > 0 ? 1.3 : 1) *
      (this.field.carrying ? 0.62 : 1) *
      (1 - 0.52 * this.stance) *
      (1 - 0.49 * this.proneDepth) *
      (this.quiet ? 0.52 : 1) *
      (1 - 0.25 * Math.abs(desired)) *
      (this.role === 'drift' && this.active > 0 ? 1.4 : 1) *
      (sprint ? 7.3 : 4.7) *
      (1 - this.aim * 0.45)
    if (!this.vault && (amount > 0.025 || this.diving)) {
      const f = this.diving
          ? (2.1 + this.diveTime * 12.2) * dt
          : (input.forward / Math.max(1, amount)) * dt * speed,
        r = this.diving ? 0 : (input.right / Math.max(1, amount)) * dt * speed,
        heading = this.diving ? this.diveYaw : this.yaw
      const before = { ...this.player }
      move(
        this.player,
        Math.sin(heading) * f + Math.cos(heading) * r,
        -Math.cos(heading) * f + Math.sin(heading) * r,
        bodyRadius,
        this.boxes,
        this.layout,
        this.elevation
      )
      const travel = distance(this.player, before)
      this.walk += travel * 2.22
      if (!this.vertical && !this.quiet && !this.proneActive) this.footsteps += travel
      if (this.footsteps > 1.85) {
        this.footsteps = 0
        this.signal('walk')
      }
      this.sway += (Math.min(1, travel / (dt * 5)) - this.sway) * dt * 9
    } else this.sway *= Math.max(0, 1 - dt * 10)
    this.placeEyes(
      this.diving || this.vaulting ? 0 : this.lean + clamp(desired - this.lean, -dt * 7.5, dt * 7.5)
    )
    if (input.fire && !this.field.single) this.pulse()
  }
  step(dt: number, input: Input) {
    if (this.result || dt <= 0) return
    // Integrating fixed steps may land a few nanoseconds either side of the
    // limit. Resolve that tick at the deadline, including in the result log.
    const limit = this.battle?.limit ?? modes[this.mode].time
    const now = this.time + dt
    this.time = now >= limit - 1e-7 ? limit : now
    this.remain = limit - this.time
    if (!this.battle && this.remain <= 0) {
      this.finish('timeout')
      return
    }
    for (const key of [
      'warning',
      'hurt',
      'hit',
      'healFx',
      'cooldown',
      'active',
      'fireWait',
      'protection',
    ] as const)
      this[key] = Math.max(0, this[key] - dt)
    this.kick = Math.max(0, this.kick - dt * 7.5)
    this.field.tick(dt)
    if (this.dead) {
      this.respawn -= dt
      if (this.respawn <= 0) {
        if (this.battle) this.deploy()
        else return this.finish('lost')
      }
    } else this.control(dt, input)
    if (this.role === 'kite' && this.active > 0) {
      for (const b of this.bots) if (b.team !== this.team && distance(this.player, b) <= 18) b.jam = 0.09
    }
    if (this.battle || this.escort) this.rescue.tick(dt)
    this.director.tick(dt)
    if (this.result) return
    if (this.battle) {
      this.battle.tick(this, dt)
      return
    }
    this.updateDrones(dt)
    if (this.result) return
    if (this.dead && !this.crew.some((b) => b.hp)) return this.finish('lost')
    if (this.inside && this.cargo.length) {
      const prev = this.hold
      this.hold += dt
      if (prev === 0 || Math.floor(prev) !== Math.floor(this.hold)) this.signal('beacon')
      if (this.hold >= this.evacuation.hold) this.finish('extracted')
    } else {
      if (this.hold) this.signal('click', '已离开撤离范围')
      this.hold = 0
    }
  }
}
