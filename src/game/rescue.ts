import { distance, visible, type Point } from './harbor'
import type { Raid } from './simulation'
import type { Service } from './frontline'
import type { Bot } from './bots'

// -1 is the local player. A link reserves one patient for one rescuer. Both
// endpoints must actually be on the field and the final action needs sight.
export const assistRange = 2.85
type Link = { from: number; to: number; elapsed: number; duration: number; started: boolean }
export class Rescue {
  private links = new Map<number, Link>()
  private recovered = new Set<number>()
  private nextCheck = 0
  constructor(private r: Raid) {}
  private unit(id: number) {
    return id === -1 ? this.r : this.r.bots[id]
  }
  private actor(id: number): Service {
    return id === -1 ? this.r.me : this.r.bots[id]
  }
  private pos(id: number): Point {
    return id === -1 ? this.r.player : this.r.bots[id]
  }
  private duration(id: number) {
    const role = this.actor(id).role
    return role === 'pilot' || role === 'mender' ? 0.85 : 1.22
  }
  private canReach(from: number, to: number) {
    const a = this.pos(from),
      b = this.pos(to)
    return distance(a, b) <= assistRange && visible(a, b, from === -1 ? this.r.eyes : 1.34, 0.71, this.r.layout)
  }
  available(id: number) {
    const u = this.unit(id)
    return (
      !!u &&
      (!!this.r.battle || (this.r.escort && this.actor(id).team === this.r.team)) &&
      !u.hp &&
      u.respawn > 0 &&
      !this.recovered.has(id)
    )
  }
  onDeploy(id: number) {
    this.recovered.delete(id)
    this.release(id)
  }
  release(id: number) {
    for (const [key, link] of this.links) if (key === id || link.to === id) this.links.delete(key)
  }
  incoming(id: number) {
    for (const link of this.links.values()) if (link.to === id) return link
  }
  get local() {
    return this.links.get(-1)
  }
  get nearby() {
    if ((!this.r.battle && !this.r.escort) || this.r.dead) return
    let best: Bot | undefined,
      n = Infinity
    for (const b of this.r.bots) {
      if (b.team !== this.r.team || b.hp || !this.available(b.id) || b.respawn < this.duration(-1)) continue
      const d = distance(this.r.player, b)
      if (d < n && this.canReach(-1, b.id) && !this.incoming(b.id)?.started) {
        best = b
        n = d
      }
    }
    return best
  }
  private assign(from: number, to: number) {
    const link = { from, to, elapsed: 0, duration: this.duration(from), started: false }
    this.links.set(from, link)
    if (from !== -1) this.r.bots[from].route = 0
    return link
  }
  toggle() {
    if ((!this.r.battle && !this.r.escort) || this.r.dead) return
    if (this.local) {
      this.links.delete(-1)
      this.r.signal('click', '已取消救援')
      return
    }
    const friend = this.nearby
    if (!friend) {
      this.r.signal('click', '靠近倒地队友即可救援')
      return
    }
    this.release(friend.id)
    this.assign(-1, friend.id).started = true
  }
  assisting(id: number) {
    return !!this.links.get(id)?.started
  }
  goal(id: number) {
    const link = this.links.get(id)
    if (link) return this.pos(link.to)
  }
  private recruit(to: number) {
    if (!this.available(to) || this.incoming(to) || this.r.field.carrying?.id === to) return
    const r = this.r,
      side = this.actor(to).team,
      patient = this.unit(to)
    let best = Infinity,
      chosen = -2
    for (const u of r.bots) {
      if (u.hp < (r.escort ? 1 : 33) || u.team !== side || u.jam > 0 || u.cover || this.links.has(u.id))
        continue
      if (!r.escort && u.role !== 'pilot' && u.role !== 'mender') continue
      const d = distance(u, this.pos(to))
      if (
        d > (r.escort ? 20 : 10) ||
        d > best ||
        patient.respawn < this.duration(u.id) + Math.max(0, d - assistRange) / 3.65 + 0.12
      )
        continue
      if (!this.canReach(u.id, to) && r.director.grid.cost(u, this.pos(to)) > (r.escort ? 22 : 10)) continue
      if (!r.escort && u.target !== -2 && d > 6) continue
      best = d
      chosen = u.id
    }
    if (chosen >= 0) this.assign(chosen, to)
  }
  private revive(link: Link) {
    const r = this.r,
      helper = this.actor(link.from),
      patient = this.actor(link.to)
    const u = this.unit(link.to)
    u.hp = 55
    u.shield = 0
    u.respawn = 0
    if (link.to === -1) {
      r.protection = 1.5
      r.healFx = 0.54
      r.hurt = 0
      r.signal('heal', helper.name + ' 已将你救起')
    } else {
      const b = r.bots[link.to]
      Object.assign(b, {
        guard: 1.5,
        alert: 0,
        flash: 0,
        think: 0,
        plan: 0,
        route: 0,
        stuck: 0,
        last: { x: b.x, z: b.z },
        lastMove: r.time,
        displace: 0,
        wait: 0.62,
        assistAt: -100,
        memory: null,
        remember: 0,
        power: 0,
        cover: null,
        retreat: 0,
        jam: 0,
      })
    }
    this.recovered.add(link.to)
    this.links.delete(link.from)
    helper.revives++
    helper.points += 100
    if (link.from === -1) r.signal('heal', '已救起 ' + patient.name + (r.battle ? '  +100' : ''))
    else {
      r.bots[link.from].route = 0
      if (r.escort && link.to !== -1) r.signal('heal', helper.name + ' 已救起 ' + patient.name)
    }
  }
  tick(dt: number) {
    const r = this.r
    if (!r.battle && !r.escort) return
    if (r.time >= this.nextCheck) {
      this.nextCheck = r.time + 0.24
      if (r.dead) this.recruit(-1)
      for (const b of r.bots) if (!b.hp) this.recruit(b.id)
    }
    for (const [who, link] of this.links) {
      const helper = this.unit(who)
      const interrupted =
        who === -1 ? r.hurt > 0.37 : 'flash' in helper && (helper.flash > 0.085 || helper.jam > 0)
      const lost =
        !helper.hp ||
        !this.available(link.to) ||
        this.unit(link.to).respawn + 0.001 < link.duration - link.elapsed
      const close = !lost && this.canReach(who, link.to)
      if (lost || interrupted || (!close && link.started)) {
        this.links.delete(who)
        if (who === -1 && !r.dead) r.signal('click', '救援中断')
        continue
      }
      if (!close) continue
      link.started = true
      link.elapsed += dt
      if (link.elapsed >= link.duration) this.revive(link)
    }
  }
}
