import { distance, eye } from '../game/harbor'
import { playerCamera, ringStrike } from './player-camera'
import { type GameEvent, type Raid } from '../game/simulation'
import type { View } from './world'
import type { Maps } from './geometry'
import { Raster, rightAngle } from './raster'

const black = 0x192630,
  steel = 0x485965,
  cream = 0xe8dcbe,
  orange = 0xd1622e,
  amber = 0xffc238,
  lime = 0xb4fa33
/** Software mode uses the exact simulation and footprint of the main scene.
 * Smaller geometry and baked directional shades keep the CPU budget bounded. */
export class BasicView implements View {
  readonly kind = 'basic'
  private raster: Raster
  private x = 0
  private y = eye
  private z = 0
  private yaw = 0
  private pitch = 0
  private roll = 0
  private fov = 65
  private lastShot: { x: number; y: number; z: number } | undefined
  private ratio = 1
  private elapsed = 0
  private width = 0
  private height = 0
  constructor(
    readonly canvas: HTMLCanvasElement,
    maps: Maps
  ) {
    this.raster = new Raster(canvas, maps)
    this.resize()
  }
  resize() {
    this.ratio = innerWidth / innerHeight
    this.width = Math.round(Math.min(innerWidth * devicePixelRatio, Math.sqrt(204800 * this.ratio), 720))
    this.height = Math.round(this.width / this.ratio)
    this.raster.resize(this.width, this.height, this.ratio)
  }
  reset() {
    this.elapsed = 0
    this.lastShot = undefined
  }
  project(x: number, y: number, z: number) {
    return this.raster.project(x, y, z)
  }
  private camera() {
    this.raster.camera(this.x, this.y, this.z, this.yaw, this.pitch, this.fov, this.roll)
  }
  draw(r: Raid, dt: number, events: GameEvent[]) {
    this.elapsed += dt
    for (const e of events) if (e.impact) this.lastShot = e.impact
    if (dt > 0 && this.elapsed < 0.028) return false
    this.elapsed = 0
    const gfx = this.raster
    const pose = playerCamera(r, this.ratio)
    this.x = pose.x
    this.y = pose.y
    this.z = pose.z
    this.yaw = pose.yaw
    this.pitch = pose.pitch
    this.roll = pose.roll
    this.fov = pose.fov
    this.camera()
    gfx.start(this.yaw, this.pitch)
    this.dock(r)
    this.actors(r)
    if (r.field.lamp && !r.dead) gfx.illuminate()
    if (!r.dead) this.hand(r)
    gfx.present()
    this.camera()
    if (this.lastShot && r.kick > 0.24 && !r.field.melee) {
      const target = gfx.project(this.lastShot.x, this.lastShot.y, this.lastShot.z)
      const c = gfx.overlays()
      c.strokeStyle = r.device === 'echo' ? '#dfff84' : '#ffb44b'
      c.lineWidth = 1.6
      c.beginPath()
      c.moveTo(this.width * 0.59, this.height * 0.67)
      c.lineTo(target.x * this.width, target.y * this.height)
      c.stroke()
    }
  }
  private dock(r: Raid) {
    const { halfWidth: w, halfDepth: d, obstacles } = r.layout
    const g = this.raster
    g.box(0, -0.55, 0, w * 2, 1.1, d * 2, 'deck', 0, 10, 12)
    for (const s of [-1, 1]) {
      g.box(s * 3.8, 0.008, 2, 0.13, 0.016, d * 2 - 8, amber)
      g.box(s * (w - 0.35), 0.66, 0, 0.15, 0.12, d * 2, steel)
      g.box(0, 0.66, s * (d - 0.4), w * 2, 0.12, 0.15, steel)
      for (let i = -32; i <= 32; i += 8) {
        g.box(i, 0.5, s * (d - 0.4), 0.24, 1, 0.24, black)
        g.box(s * (w - 0.35), 0.5, i, 0.24, 1, 0.24, black)
      }
      for (const z of [-29, -4, 32]) {
        g.box(5.15 * s, 3.22, z, 0.12, 6.44, 0.12, steel)
        g.box(4.4 * s, 6.5, z, 1.64, 0.21, 0.47, cream)
      }
      g.box(s * 27, 10, -d - 13, 1.18, 22, 1.8, orange)
      g.box(s * 27, 21, -d - 13, 47, 1.27, 2.55, orange)
      if (!r.battle) g.box(s * 7.8, 8.4, 14, 1.6, 1, 6.1, orange)
    }
    for (let j = -36; j <= 36; j += 4) g.box(0, 0.012, j, 0.127, 0.024, 2.1, cream)
    if (!r.battle)
      for (const z of [11, 17]) {
        g.box(0, 8.5, z, 18, 0.93, 1.42, orange)
        g.box(0, 9.1, z, 18, 0.22, 1.46, black)
        g.box(0, 9.87, z, 18, 0.078, 1.29, amber)
        for (const s of [-1, 1]) g.box(s * 4, 7.94, z, 1.33, 0.12, 0.41, 0xffffcd)
      }
    g.box(0, 1.2, -73, 71, 4, 12, steel)
    for (let i = 0; i < 6; i++) g.box(i * 10 - 26, 4, -73, 9.81, 4 + (i % 3), 8, i % 2 ? 'red' : 'blue', 0, 2)
    for (const o of obstacles) {
      const { x, z, w, h, d, kind } = o
      if (kind === 'red' || kind === 'blue') {
        g.box(x, h / 2, z, w, h, d, kind, 0, 3.25, h / 2.85)
        g.box(x, 0.1, z, w + 0.08, 0.18, d + 0.08, steel)
        g.box(x, h - 0.1, z, w + 0.08, 0.18, d + 0.08, steel)
        if (h > 4) g.box(x, h / 2, z, w + 0.08, 0.2, d + 0.08, steel)
      } else if (kind === 'shed' || kind === 'tower') {
        g.box(x, h / 2, z, w, h, d, 'wall', 0, 2, 2)
        g.box(x, h - 0.16, z, w + 0.53, 0.32, d + 0.53, steel)
        g.box(x, h - 1.43, z, w + 0.16, 0.72, d + 0.16, orange)
        g.box(x, h - 2.82, z, w + 0.17, 1.23, d + 0.17, 0x274555)
        if (kind === 'tower') {
          g.box(x, h + 1.5, z, 7, 3.4, 7, 0x1b384c)
          g.box(x, h + 3.45, z, 9, 0.6, 9, cream)
          g.box(x, h + 3.92, z, 8.6, 0.42, 8.6, orange)
          g.box(x, h + 7, z, 0.23, 7, 0.23, steel)
          for (const yy of [4.7, 8.9]) {
            g.box(x, yy, z, w + 0.4, 0.28, d + 0.4, steel)
            g.box(x, yy - 1.1, z, w + 0.17, 1.23, d + 0.17, 0x274555)
          }
        }
      } else {
        g.box(
          x,
          h / 2,
          z,
          w,
          h,
          d,
          kind === 'block' ? 'wall' : kind === 'post' ? orange : kind === 'pallet' ? 0x75624c : 'wall'
        )
        if (kind === 'post') g.box(x, 0.62, z, w + 0.1, 1.24, d + 0.1, steel)
        g.box(
          x,
          kind === 'post' ? 1.44 : h * 0.8,
          z,
          w + 0.13,
          0.2,
          d + 0.13,
          kind === 'pallet' ? black : amber
        )
      }
    }
  }
  private actors(r: Raid) {
    const exit = r.evacuation
    const g = this.raster
    for (const site of r.field.stations) {
      const { x, z } = site
      const supply = site.type === 'supply'
      const color = site.used ? 0x436174 : supply ? 0x56edbb : 0x6edcff
      const range = distance(site, r.player)
      if (range > 50) continue
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        g.box(x + Math.sin(a) * 0.78, 0.023, z + Math.cos(a) * 0.78, 0.28, 0.036, 0.05, color, a)
      }
      if (site.used || range * range <= 0.7) continue
      const y = 0.78 + 0.056 * Math.sin(2.8 * r.time + x)
      const dx = Math.cos(r.yaw),
        dz = Math.sin(r.yaw)
      g.box(x, y, z, 0.068, 0.343, 0.068, color)
      if (supply) g.box(x, y, z, 0.343, 0.068, 0.068, color, -r.yaw)
      else
        for (const side of [-1, 1]) {
          g.box(x + dx * 0.113 * side, y + 0.059, z + dz * 0.113 * side, 0.047, 0.108, 0.047, color)
          g.box(x + dx * 0.196 * side, y + 0.059, z + dz * 0.196 * side, 0.035, 0.201, 0.035, color)
        }
    }
    for (const bag of r.packs) {
      g.box(bag.x, 0.191, bag.z, 0.72, 0.381, 0.53, 0x493158)
      g.box(bag.x, 0.37, bag.z, 0.78, 0.121, 0.56, 0xea8dff)
      g.box(bag.x, 0.91, bag.z, 0.155, 0.155, 0.155, 0xe899ff, r.time * 1.9)
    }
    for (const c of r.boxes) {
      const x = c.x,
        z = c.z
      g.box(x, 0.355, z, 1.1, 0.71, 0.8, black)
      g.box(
        x,
        c.opened ? 1.07 : 0.743,
        z - (c.opened ? 0.37 : 0),
        1.2,
        c.opened ? 0.85 : 0.2,
        c.opened ? 0.16 : 0.86,
        amber
      )
      for (const s of [-1, 1]) {
        g.box(x + s * 0.448, 0.37, z, 0.16, 0.73, 0.86, c.opened ? steel : amber)
        g.box(x, 0.35, z + s * 0.425, 0.36, 0.11, 0.058, 0xbac7c2)
      }
      if (!c.opened) g.box(x, 1.2 + 0.055 * Math.sin(r.time * 3), z, 0.14, 0.14, 0.14, amber, r.time * 1.2)
    }
    for (const d of r.drones) {
      if (!d.hp || distance(d, r.player) > 47) continue
      const x = d.x,
        z = d.z,
        y = d.y,
        angle = -d.heading
      g.box(x, y, z, 1.07, 0.41, 0.78, d.flash > 0 ? cream : steel, angle)
      g.box(x, y + 0.14, z, 0.64, 0.25, 0.81, orange, angle)
      g.box(x - 0.418 * Math.sin(angle), y, z - 0.418 * Math.cos(angle), 0.29, 0.23, 0.15, 0xff3730, angle)
      for (const s of [-1, 1]) {
        const dx = x + 0.81 * s * Math.cos(angle),
          dz = z - 0.81 * s * Math.sin(angle)
        g.box(dx, y + 0.085, dz, 0.7, 0.14, 0.6, black, angle)
        g.box(dx, y + 0.21, dz, 0.78, 0.04, 0.091, steel, r.time * 19 * s)
      }
    }
    for (const b of r.bots)
      if ((b.hp || r.rescue.available(b.id)) && distance(r.player, b) < 53) {
        const angle = -b.heading,
          ca = Math.cos(angle),
          sa = Math.sin(angle)
        const uniform = b.team === r.team ? 0x3a5766 : 0x68463c
        const badge = b.hp ? (b.team === r.team ? 0x38cdff : 0xff6452) : 0x5c6b74
        const part = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) =>
          g.box(
            b.x + x * ca + z * sa,
            b.hp ? y : Math.max(0.09, y - 0.43),
            b.z - x * sa + z * ca,
            w,
            h,
            d,
            c,
            angle
          )
        for (const s of [-1, 1]) {
          const walk = b.moving * s * Math.sin(b.walk)
          part(s * 0.103, 0.62, 0.078 * walk, 0.18, 0.48, 0.202, uniform)
          part(s * 0.112, 0.27, 0.187 * walk, 0.156, 0.41, 0.181, steel)
          part(s * 0.112, 0.094, 0.187 * walk - 0.046, 0.17, 0.173, 0.29, black)
          part(s * 0.278, 1.29, -0.037, 0.148, 0.329, 0.211, uniform)
          part(s * 0.278, 1.39, -0.038, 0.162, 0.084, 0.222, badge)
          part(s * 0.197, 1.17, -0.234, 0.164, 0.15, 0.39, black)
        }
        part(0, 1.168, 0, 0.447, 0.58, 0.353, b.flash > 0 ? cream : uniform)
        part(0, 1.22, 0.225, 0.32, 0.424, 0.19, black)
        part(0, 1.32, 0.329, 0.262, 0.051, 0.026, badge)
        part(0, 1.622, -0.072, 0.294, 0.312, 0.29, black)
        part(0, 1.73, -0.081, 0.319, 0.181, 0.342, uniform)
        part(0, 1.628, -0.223, 0.253, 0.086, 0.036, badge)
        part(0, 1.218, -0.375, 0.18, 0.172, 0.452, steel)
      }
    if (r.battle) {
      for (const [index, z] of r.battle.zones.entries())
        if (r.battle.open(index)) {
          const tint = z.contested ? amber : z.owner === null ? cream : z.owner === r.team ? 0x48c6ff : 0xff6245
          for (let i = 0; i < 32; i++) {
            const a = (i * Math.PI) / 16
            g.box(
              z.x + z.radius * Math.sin(a),
              0.039,
              z.z + z.radius * Math.cos(a),
              z.radius * 0.199,
              0.079,
              0.22,
              tint,
              a
            )
          }
          g.box(z.x, 4.2, z.z, 0.57, 0.57, 0.57, tint, r.time)
        }
      return
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16
      g.box(
        exit.x + exit.radius * Math.sin(a),
        0.034,
        exit.z + exit.radius * Math.cos(a),
        0.765,
        0.06,
        0.17,
        lime,
        a
      )
    }
    for (const x of [-3.7, 3.7]) g.box(exit.x + x, 1.5, exit.z, 0.172, 3, 0.172, lime)
    g.box(exit.x, 6, exit.z - 3.3, 0.33, 12, 0.33, lime)
  }
  private ring(r: Raid, sway: number) {
    const g = this.raster,
      swing = ringStrike(r)
    const x = 0.249 * Math.min(1.12, this.ratio / 1.65) - swing * 0.204
    const y = -0.125 + swing * 0.137 - r.actionWeight * 0.175
    const z = -0.725 - swing * 0.125
    g.camera(-sway * 0.01, 0, 0, 0, 0, 56, r.lean * 0.075 - swing * 0.43)
    for (let i = 0; i < 28; i++) {
      const t = (i * 2 * Math.PI) / 28
      const dx = Math.cos(t),
        dy = Math.sin(t)
      g.box(x + dx * 0.114, y + dy * 0.114, z, 0.037, 0.037, 0.055, i % 7 === 0 ? amber : steel)
      g.box(x + dx * 0.097, y + dy * 0.097, z + 0.032, 0.024, 0.024, 0.012, 0x5cecff)
    }
    g.box(x, y - 0.142, z, 0.093, 0.092, 0.09, black)
    for (let i = 0; i < 4; i++)
      g.box(x - 0.054 + i * 0.036, y - 0.164, z + 0.016, 0.031, 0.085, 0.095, i % 2 ? steel : black)
    g.box(x + 0.058, y - 0.243, z + 0.1, 0.164, 0.13, 0.199, black, -0.42)
    g.box(x + 0.12, y - 0.29, z + 0.22, 0.164, 0.165, 0.24, steel, -0.42)
    g.box(x + 0.066, y - 0.213, z + 0.143, 0.142, 0.022, 0.042, 0x3fd8ef, -0.42)
  }
  private hand(r: Raid) {
    const g = this.raster
    g.clearZ()
    const focus = r.aim * 0.108,
      sway = Math.sin(r.walk) * r.sway * (1 - r.steadiness * 0.9)
    if (r.field.melee) return this.ring(r, sway)
    const pocket = r.field.pocket
    const device = pocket ? r.loadout.secondary : r.device
    const tilt = Math.sin((pocket ? r.field.pocketWait / 1.4 : r.reload / r.stats.charge) * Math.PI)
    g.camera(
      focus - sway * 0.012,
      tilt * 0.23 + r.sway * Math.abs(sway) * -0.013 + r.actionWeight * 0.17,
      -0.045 * r.kick,
      0,
      0,
      56,
      r.lean * 0.055
    )
    const x = 0.25 * Math.min(1.18, this.ratio / 1.75)
    const y = -0.202,
      z = pocket ? -1.12 : r.secondary ? -0.9 : -0.78,
      accent = pocket
        ? 0x6cf5ff
        : device === 'echo' || device === 'spark'
          ? lime
          : device === 'tide' || device === 'sun'
            ? 0x5ae3ff
            : orange
    const casing =
      device === 'echo'
        ? 0x526374
        : device === 'sun'
          ? amber
          : device === 'tide'
            ? 0x2a5668
            : device === 'spark'
              ? black
              : cream
    const obj = (
      dx: number,
      dy: number,
      dz: number,
      w: number,
      h: number,
      d: number,
      tint: number,
      angle = 0.29
    ) => {
      g.box(x + dx + dz * 0.284, y + dy, z + dz * 0.96, w, h, d, tint, angle)
    }
    obj(0, 0, 0, 0.23, 0.174, 0.58, black)
    obj(0, 0.016, -0.084, 0.248, 0.177, 0.335, casing)
    obj(0, 0.029, 0.15, 0.24, 0.167, 0.184, casing)
    obj(0, 0.026, 0.258, 0.219, 0.16, 0.08, black)
    obj(0, 0.028, 0.308, 0.133, 0.075, 0.035, steel)
    obj(0, 0.03, 0.332, 0.111 * (pocket ? r.field.reserve / 8 : r.energy / r.stats.energy), 0.033, 0.01, accent)
    for (let i = 0; i < 7; i++) obj(0, 0.117, -0.22 + 0.03 * i, 0.119, 0.02, 0.019, black)
    for (const s of [-1, 1]) {
      obj(s * 0.094, 0.114, -0.029, 0.014, 0.015, 0.398, accent)
      obj(s * 0.129, 0.056, -0.061, 0.012, 0.017, 0.26, accent)
    }
    obj(-0.118, -0.107, -0.07, 0.183, 0.136, 0.197, black)
    obj(-0.235, -0.17, 0.013, 0.321, 0.141, 0.176, 0x2d3c46, 0.61)
    obj(-0.321, -0.205, 0.14, 0.171, 0.158, 0.31, 0x2d3c46, -0.79)
    obj(-0.493, -0.239, 0.286, 0.174, 0.187, 0.342, 0x24343d, -0.82)
    obj(0.055, -0.131, 0.171, 0.145, 0.14, 0.167, black)
    obj(0.11, -0.194, 0.299, 0.161, 0.164, 0.344, 0x273943, 0.68)
    for (let i = 0; i < 4; i++) obj(-0.134, -0.061, -0.172 + i * 0.046, 0.046, 0.082, 0.04, 0x384352)
    obj(-0.189, -0.081, -0.018, 0.039, 0.037, 0.099, accent, rightAngle)
  }
}
