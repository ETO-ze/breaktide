import { bearing, clamp, distance, intersection, visible, wrap, type Point, type Layout } from './harbor'
import { navigation } from './navigation'
import { operators, type Role } from './catalog'
import type { Raid } from './simulation'
import type { Bot } from './bots'

export type Station = Point & { name: string; type: 'supply' | 'relay'; used: boolean }
export type Destination = Point & { name: string; route: Point[]; distance: number }
export const tools = {
  wave: ['回波仪', '短时显示全图单位与未开货箱', 20],
  burst: ['干扰环', '周围对手暂时减速并停止行动', 23],
  reserve: ['蓄能匣', '立即充满主备装置', 19],
  barrier: ['护盾片', '为自己恢复 30 点护盾', 20],
  beacon: ['护理站', '为附近友军持续恢复生命', 24],
  boost: ['机动靴', '短时提升移动速度', 19],
} as const
type Tool = keyof typeof tools
export const belts: Record<Role, [Tool, Tool]> = {
  vanguard: ['burst', 'reserve'],
  kite: ['wave', 'boost'],
  drift: ['reserve', 'burst'],
  ember: ['boost', 'barrier'],
  pilot: ['beacon', 'reserve'],
  mender: ['barrier', 'wave'],
  warden: ['burst', 'beacon'],
  bolt: ['barrier', 'boost'],
}
export const packNames = ['恢复包', '护盾片', '蓄能匣']
export const supportNames = ['全域扫描', '分队补给', '应急护盾']
export const costs = [100, 150, 200]
export const jobNames = { 侦察: '战区扫描', 支援: '分队治疗', 工程: '分队护盾', 突击: '快速机动' }
export const cellNames = ['标准', '高能', '节能']
export function stationSites(layout: Layout): Station[] {
  const grid = navigation(layout)
  const coords =
    layout.id === 'front'
      ? [
          [6, 35],
          [-9, 8],
          [9, -8],
          [-6, -35],
        ]
      : [
          [4, 31],
          [-7, 9],
          [6, -13],
          [-12, -29],
        ]
  return coords.map(([x, z], i) => ({
    ...grid.snap({ x, z }),
    name: ['南侧补给', '西侧中继', '东侧中继', '北侧补给'][i],
    type: i === 0 || i === 3 ? 'supply' : 'relay',
    used: false,
  }))
}
export class Field {
  zoom = 1
  lamp = false
  single = false
  range = false
  night = false
  melee = false
  pocket = false
  swing = 0
  sonar = 0
  boost = 0
  cell = 0
  reserve = 8
  beltCd = [0, 0]
  jobCd = 0
  repairCd = 0
  shields = 1
  batteries = 1
  spent = 0
  supportCd = 0
  marker?: Destination
  carrying?: Bot
  order?: Point & { until: number; follow: boolean }
  clinic?: Point & { until: number; next: number }
  private sites?: Station[]
  private routeAt = 0
  private jam = 0
  private reloadCell = 0
  private markOrigin?: Point
  private modded = false
  radioLog: { speaker: string; text: string }[] = []
  constructor(private r: Raid) {}
  get job() {
    return operators[this.r.role].job
  }
  get stations() {
    return (this.sites ??= stationSites(this.r.layout))
  }
  get nearSite() {
    const r = this.r
    if (r.dead || r.result) return
    return this.stations.find(
      (s) => !s.used && distance(s, r.player) <= 2.6 && visible(r.player, s, r.eyes, 1.1, r.layout)
    )
  }
  get preferredSite() {
    const site = this.nearSite
    if (!site) return
    const r = this.r,
      c = r.nearby
    return c && distance(c, r.player) < distance(site, r.player) ? undefined : site
  }
  activateSite() {
    const site = this.nearSite,
      r = this.r
    if (!site) return false
    site.used = true
    if (site.type === 'supply') {
      r.meds = Math.min(r.meds + 1, r.stats.meds + 2)
      this.stock()
    } else {
      this.sonar = Math.max(12, this.sonar)
      r.cooldown = 0
    }
    if (r.battle) r.me.points += 50
    if (this.marker && distance(this.marker, site) < 1.6) this.clearMark()
    r.signal(
      'ability',
      site.name +
        (site.type === 'supply' ? ' · 恢复包 +1，装置已充满' : ' · 侦察 12 秒，技能就绪') +
        (r.battle ? '　+50' : '')
    )
    return true
  }
  get budget() {
    return Math.max(0, 100 + this.r.me.points - this.spent)
  }
  get power() {
    return this.pocket ? 24 : this.r.stats.power * [1, 1.45, 0.69][this.cell]
  }
  get interval() {
    return this.pocket ? 0.29 : this.r.stats.interval * [1, 1.45, 1.1][this.cell]
  }
  get currentName() {
    return this.melee ? '近战 · 能量环' : this.pocket ? '袖珍 · 流萤' : ''
  }
  reset() {
    this.melee = this.pocket = this.lamp = this.night = this.range = false
    this.swing = this.sonar = this.boost = this.jam = this.reloadCell = this.repairCd = this.jobCd = 0
    this.modded = false
    this.clinic = undefined
    this.carrying = undefined
    this.reserve = 8
    this.beltCd = [0, 0]
    this.shields = this.batteries = 1
  }
  select(n: number) {
    const r = this.r
    if (r.dead || r.result) return
    if (n === 3 && r.battle) {
      this.useJob()
      return
    }
    const changed = this.melee || this.pocket
    this.melee = n === 2
    this.pocket = n === 3
    if (n < 2) r.swap(n)
    else r.reload = 0
    if (changed || n > 1) {
      r.fireWait = Math.max(0.18, r.fireWait)
      r.signal('ready', this.currentName || '切换装置')
    }
  }
  rotate(dir: number) {
    const total = this.r.battle ? 3 : 4
    const i = this.melee ? 2 : this.pocket ? 3 : this.r.secondary ? 1 : 0
    this.select((i + dir + total) % total)
  }
  chargePocket() {
    if (!this.reloadCell && this.reserve < 8) {
      this.reloadCell = 1.4
      this.r.signal('charge', '袖珍装置充能中')
    }
  }
  get pocketWait() {
    return this.reloadCell
  }
  consume() {
    if (this.pocket) {
      this.reserve--
      return
    }
    if (this.cell === 2) {
      this.modded = !this.modded
      if (!this.modded) return
    }
    this.r.energy = Math.max(0, this.r.energy - (this.cell === 1 ? 2 : 1))
  }
  // A short-range pulse uses the same visibility and damage paths as the other game devices.
  swingTool() {
    const r = this.r
    if (r.fireWait || this.swing || r.dead || r.result || !this.melee) return
    this.swing = 0.35
    r.fireWait = 0.56
    r.protection = 0
    if (r.rescue.local) r.rescue.toggle()
    let near = 2.4,
      target: Bot | undefined
    for (const b of r.bots) {
      if (!b.hp || b.guard > 0 || b.team === r.team) continue
      const d = distance(r.player, b)
      if (
        d < near &&
        Math.abs(wrap(bearing(r.player, b) - r.yaw)) < 0.83 &&
        visible(r.viewpoint, b, r.eyes, b.y, r.layout)
      ) {
        near = d
        target = b
      }
    }
    if (!target) {
      r.signal('walk')
      return
    }
    r.director.damage(target, 66, null)
    r.hit = 0.16
    r.signal('hit')
  }
  refillPocket() {
    this.reloadCell = 0
    this.reserve = 8
  }
  private stock() {
    const r = this.r
    r.reload = 0
    this.refillPocket()
    r.cells[0] = r.devices[0].energy
    r.cells[1] = r.devices[1].energy
  }
  private assist(shield: boolean, amount: number, around: Point = this.r.player, radius = 13) {
    const r = this.r
    let gained = 0
    const help = (u: Bot | Raid, cap: number) => {
      const field = shield ? 'shield' : 'hp'
      const more = Math.max(0, Math.min(amount, (shield ? cap : 100) - u[field]))
      u[field] += more
      gained += more
    }
    if (!r.dead && distance(r.player, around) <= radius) help(r, r.stats.shield)
    for (const b of r.bots)
      if (b.team === r.team && b.hp && distance(b, around) <= radius) help(b, b.role === 'warden' ? 32 : 20)
    return gained
  }
  useTool(slot: 0 | 1) {
    const r = this.r
    if (r.dead || r.result) return
    const id = belts[r.role][slot],
      [name, , delay] = tools[id]
    if (this.beltCd[slot] > 0) return r.signal('click', name + '冷却中')
    if (id === 'reserve') this.stock()
    if (id === 'wave') this.sonar = Math.max(this.sonar, 6)
    if (id === 'boost') this.boost = 6
    if (id === 'burst') this.jam = 4
    if (id === 'barrier') {
      if (r.shield >= r.stats.shield) return r.signal('click', '护盾已满')
      r.shield = Math.min(r.stats.shield, r.shield + 30)
      r.healFx = 0.5
    }
    if (id === 'beacon') this.clinic = { ...r.player, until: r.time + 8, next: r.time }
    this.beltCd[slot] = delay
    r.signal('ability', name + ' · ' + tools[id][1])
  }
  useJob() {
    const r = this.r
    if (!r.battle || r.dead || r.result) return
    if (this.jobCd > 0) return r.signal('click', '兵种工具冷却 ' + Math.ceil(this.jobCd) + ' 秒')
    if (this.job === '侦察') this.sonar = Math.max(this.sonar, 5)
    else if (this.job === '突击') this.boost = 7
    else if (!this.assist(this.job === '工程', 30)) return r.signal('click', '附近队员无需补给')
    this.jobCd = 24
    r.signal('ability', jobNames[this.job] + '已启用')
  }
  repair() {
    const r = this.r
    if (r.dead || r.result) return
    if (this.job !== '工程') return r.signal('click', '仅工程干员携带维修工具')
    if (this.repairCd > 0) return r.signal('click', '维修冷却 ' + Math.ceil(this.repairCd) + ' 秒')
    if (!this.assist(true, 18, r.player, 5)) return r.signal('click', '附近护盾完好')
    this.repairCd = 12
    r.signal('heal', '近场维护 · 护盾修复')
  }
  use(index: number) {
    const r = this.r
    if (r.dead || r.result || ![0, 1, 2].includes(index)) return
    if (r.battle) {
      if (this.supportCd > 0) return r.signal('click', '支援冷却 ' + Math.ceil(this.supportCd) + ' 秒')
      if (this.budget < costs[index]) return r.signal('click', '支援点不足，占领或救援可得分')
      if (index === 0) this.sonar = Math.max(this.sonar, 10)
      if (index === 1) {
        this.stock()
        r.meds = Math.min(r.meds + 1, r.stats.meds + 2)
        this.assist(false, 45, r.player, 20)
      }
      if (index === 2) {
        r.protection = Math.max(r.protection, 6)
        for (const b of r.bots)
          if (b.team === r.team && b.hp && distance(b, r.player) < 15) b.guard = Math.max(b.guard, 5)
      }
      this.spent += costs[index]
      this.supportCd = 18
      r.signal('ability', supportNames[index] + '已响应')
      return
    }
    if (index === 0) return r.heal()
    if (index === 1) {
      if (!this.shields) return r.signal('click', '护盾片已用完')
      if (r.shield === r.stats.shield) return r.signal('click', '护盾已满')
      this.shields--
      r.shield = r.stats.shield
    } else {
      if (!this.batteries) return r.signal('click', '蓄能匣已用完')
      if (this.reserve === 8 && r.cells.every((n, i) => n === r.devices[i].energy))
        return r.signal('click', '能量已满')
      this.stock()
      this.batteries--
    }
    r.healFx = 0.5
    r.signal('heal', '已使用' + packNames[index])
  }
  carry() {
    const r = this.r
    if (this.carrying) {
      this.carrying = undefined
      r.signal('ready', '已放下队友')
      return true
    }
    const b = r.rescue.nearby
    if (!b || r.dead || r.result) return false
    r.rescue.release(-1)
    r.rescue.release(b.id)
    this.carrying = b
    r.signal('ability', '正在背扶 ' + b.name + ' · 交互开始救援')
    return true
  }
  rangedPoint() {
    const r = this.r,
      target = r.focusTarget
    if (target) return { x: target.x, z: target.z }
    const start = r.viewpoint
    const length = Math.min(85, r.pitch < -0.01 ? -r.eyes / Math.tan(r.pitch) : 85)
    const dx = Math.sin(r.yaw) * length,
      dz = -Math.cos(r.yaw) * length
    const ratio = intersection(
      start,
      { x: start.x + dx, z: start.z + dz },
      r.eyes,
      r.eyes + Math.tan(r.pitch) * length,
      r.layout
    )
    return {
      x: clamp(start.x + ratio * dx, 1 - r.layout.halfWidth, r.layout.halfWidth - 1),
      z: clamp(start.z + ratio * dz, 1 - r.layout.halfDepth, r.layout.halfDepth - 1),
    }
  }
  clearMark() {
    this.marker = undefined
    this.order = undefined
    this.markOrigin = undefined
  }
  mark(p: Point = this.rangedPoint(), name = '自定标记', notify = true) {
    const r = this.r
    if (!Number.isFinite(p.x + p.z)) return
    const goal = r.director.grid.snap(p)
    const z = r.battle?.zones.find((z) => distance(z, p) < z.radius)
    const site = this.stations.find((s) => distance(s, p) < 2)
    const box = r.boxes.find((b) => !b.opened && distance(b, p) < 1.6)
    this.marker = { ...goal, name: site?.name ?? z?.name ?? (box ? '货箱' : name), route: [], distance: 0 }
    this.repath()
    if (notify) r.signal('tick', '已标记 ' + this.marker.name + ' · ' + Math.ceil(this.marker.distance) + ' m')
  }
  repath() {
    const p = this.marker,
      r = this.r
    if (!p) return
    const grid = r.director.grid
    this.markOrigin = { ...r.player }
    this.routeAt = r.time + 0.35
    const route = [this.markOrigin]
    let at = this.markOrigin,
      total = 0
    for (let i = 0; i < 128; i++) {
      if (distance(at, p) < 0.01) break
      const q = grid.next(at, p)
      const ds = distance(at, q)
      if (ds < 0.005) break
      total += ds
      route.push(q)
      at = q
    }
    p.route = route
    p.distance = total
  }
  commandFor(b: Bot) {
    if (!this.order || b.team !== this.r.team || b.slot >= 4 || this.r.time >= this.order.until) return
    return this.order.follow ? this.r.player : this.order
  }
  say(speaker: string, text: string) {
    this.radioLog.unshift({ speaker, text })
    this.radioLog.length = Math.min(this.radioLog.length, 10)
    this.r.signal('tick', speaker + ' · ' + text)
  }
  command(s: string) {
    const r = this.r,
      m = r.battle
    const reply = (t: string) => this.say(r.bots.find((b) => b.team === r.team && b.hp)?.name || '行动台', t)
    if (s === 'here') this.mark(r.player, '集合点', false)
    if (s === 'move' || s === 'follow' || s === 'here') {
      if (s === 'move' && !this.marker) {
        reply('先在地图上标记目的地')
        return
      }
      if (!m && !r.escort) {
        reply('独行模式，未编入队友')
        return
      }
      this.order = { ...(this.marker || r.player), follow: s === 'follow', until: r.time + 20 }
      for (const b of r.bots) if (b.team === r.team && b.slot < 4) b.route = 0
      reply(s === 'follow' ? '收到，跟随 20 秒' : s === 'here' ? '收到，向你集合' : '收到，前往标记点')
    } else if (!m && s === 'exit') {
      this.mark(r.evacuation, r.evacuation.name, false)
      if (r.escort && r.cargo.length) {
        this.order = undefined
        r.escortTo('exit')
      }
      reply('已规划至' + r.evacuation.name + '的路线')
    } else if (!m && s === 'search') {
      const box = r.nearest.box
      if (box) this.mark(box, '物资', false)
      if (r.escort) {
        this.order = undefined
        r.escortTo('search')
      }
      reply(box ? '已标记最近的货物' : '货物已全部回收')
    } else if (m && /^[ABC]$/.test(s)) {
      const index = 'ABC'.indexOf(s)
      if (!m.open(index)) {
        reply('该区尚未开放或已突破')
        return
      }
      this.mark(m.zones[index], s + ' 区', false)
      this.order = undefined
      if (!m.rush) r.order(index)
      reply('前往 ' + s + ' 区')
    } else if (s === 'ok' || s === 'thanks' || s === 'help') {
      this.say('我', s === 'ok' ? '收到！' : s === 'thanks' ? '谢谢！' : '需要支援！')
      if (s === 'help' && (m || r.escort)) this.command('here')
    } else reply(m ? '可输入 A、B、C、集合或跟随' : '可输入找箱、撤离、集合或跟随')
  }
  tick(dt: number) {
    const r = this.r
    for (const k of ['swing', 'sonar', 'boost', 'jam', 'supportCd', 'repairCd', 'jobCd'] as const)
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt)
    for (let i = 0; i < 2; i++) if (this.beltCd[i]) this.beltCd[i] = Math.max(0, this.beltCd[i] - dt)
    if (this.reloadCell > 0 && (this.reloadCell -= dt) <= 0) {
      this.refillPocket()
      r.signal('ready')
    }
    if (this.order && r.time >= this.order.until) this.order = undefined
    if (
      this.marker &&
      r.time >= this.routeAt &&
      (!this.markOrigin || distance(this.markOrigin, r.player) > 0.5)
    )
      this.repath()
    if (this.carrying) {
      const b = this.carrying
      if (!r.rescue.available(b.id) || r.dead || r.hurt > 0.4 || r.rescue.local) this.carrying = undefined
      else {
        b.x = r.player.x
        b.z = r.player.z
      }
    }
    if (this.jam)
      for (const b of r.bots) if (b.hp && b.team !== r.team && distance(r.player, b) < 10) b.jam = 0.12
    if (this.clinic) {
      if (this.clinic.until <= r.time) this.clinic = undefined
      else if (this.clinic.next <= r.time) {
        this.assist(false, 7, this.clinic, 8)
        this.clinic.next = r.time + 1
      }
    }
  }
}
