import { clamp, distance, visible, zones } from '../game/harbor'
import type { Raid } from '../game/simulation'

export function drawMap(canvas: HTMLCanvasElement, r: Raid, large = false) {
  const c = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height
  const exit = r.evacuation
  const { halfDepth, halfWidth, obstacles } = r.layout
  const factor = large ? w / (halfWidth * 2) : w / 46
  const ox = large ? 0 : clamp(r.player.x, -halfWidth + 23, halfWidth - 23)
  const oz = large ? 0 : clamp(r.player.z, -halfDepth + 23, halfDepth - 23)
  const X = (x: number) => w / 2 + (x - ox) * factor,
    Y = (z: number) => h / 2 + (z - oz) * factor
  const s = large ? 1 : Math.max(0.68, w / 325)
  c.clearRect(0, 0, w, h)
  c.fillStyle = large ? '#172a33' : '#0a1c25ef'
  c.fillRect(0, 0, w, h)
  for (let x = -halfWidth; x <= halfWidth; x += 8) {
    c.fillStyle = '#9bd2fb19'
    c.fillRect(X(x), 0, 1.4, h)
  }
  for (let z = -halfDepth; z <= halfDepth; z += 8) c.fillRect(0, Y(z), w, 1.4)
  c.fillStyle = '#f6f4cb13'
  c.fillRect(X(-3.75), Y(0.5 - halfDepth), 7.5 * factor, (halfDepth * 2 - 1) * factor)
  for (const o of obstacles) {
    const a = X(o.x - o.w / 2),
      b = Y(o.z - o.d / 2),
      width = factor * o.w,
      height = factor * o.d
    c.fillStyle = '#081015ba'
    c.fillRect(a + 2, b + 3, width, height)
    c.fillStyle = o.kind === 'red' ? '#835853' : o.kind === 'blue' ? '#336177' : '#485c66'
    c.fillRect(a, b, width, height)
    c.strokeStyle = '#bce0fe55'
    c.lineWidth = 1.2
    c.strokeRect(a, b, width, height)
  }
  const circle = (x: number, z: number, rad: number, bg: string, border = '', line = 1) => {
    c.beginPath()
    c.arc(X(x), Y(z), rad, 0, Math.PI * 2)
    c.fillStyle = bg
    c.fill()
    if (border) {
      c.strokeStyle = border
      c.lineWidth = line
      c.stroke()
    }
  }
  if (r.battle) {
    for (const [i, zone] of r.battle.zones.entries()) {
      const active = r.battle.open(i)
      const color = !active
        ? '#81919a'
        : zone.contested
          ? '#ffd069'
          : zone.owner === null
            ? '#ebeff5'
            : zone.owner === r.team
              ? '#48cbff'
              : '#ff6956'
      circle(zone.x, zone.z, zone.radius * factor, color + '31', color, 2 * s)
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold ' + (large ? 30 : 22 * s) + 'px Arial'
      c.fillText(zone.code, X(zone.x), Y(zone.z))
    }
  } else {
    // Follow the same collision-aware graph as the AI. The minimap shows
    // the first leg. The tactical map shows the way around buildings.
    if (r.cargo.length && !r.inside) {
      c.save()
      c.strokeStyle = '#bcfc5fcf'
      c.lineWidth = large ? 3.3 : 2.6 * s
      c.setLineDash(large ? [9, 6] : [6, 5])
      c.beginPath()
      c.moveTo(X(r.player.x), Y(r.player.z))
      let at = r.player
      for (let k = 0; k < (large ? 46 : 6); k++) {
        const q = r.director.grid.next(at, exit)
        if (distance(at, q) < 0.04) break
        c.lineTo(X(q.x), Y(q.z))
        at = q
        if (distance(at, exit) <= exit.radius) {
          c.lineTo(X(exit.x), Y(exit.z))
          break
        }
        if (!large && distance(q, r.player) > 37) break
      }
      c.stroke()
      c.restore()
    }
    circle(exit.x, exit.z, factor * exit.radius, '#bdff3a38', '#beff47', 2.7 * s)
    c.strokeStyle = '#c1ff45'
    c.lineWidth = 4 * s
    c.beginPath()
    c.moveTo(X(exit.x) - 7 * s, Y(exit.z) + 4 * s)
    c.lineTo(X(exit.x), Y(exit.z) - 5 * s)
    c.lineTo(X(exit.x) + 7 * s, Y(exit.z) + 4 * s)
    c.stroke()
  }
  for (const p of r.field.stations) {
    const color = p.used ? '#738089' : p.type === 'supply' ? '#56edbb' : '#6edcff'
    const size = (large ? 13 : 10) * s
    circle(p.x, p.z, size, '#07151e', color, 2 * s)
    const x = X(p.x),
      y = Y(p.z)
    c.strokeStyle = c.fillStyle = color
    c.lineWidth = 2.5 * s
    if (p.type === 'supply') {
      c.fillRect(x - size * 0.62, y - 1.8 * s, size * 1.24, 3.6 * s)
      c.fillRect(x - 1.8 * s, y - size * 0.62, 3.6 * s, size * 1.24)
    } else {
      circle(p.x, p.z, 2 * s, color)
      for (const a of [0, Math.PI]) {
        c.beginPath()
        c.arc(x, y, 0.6 * size, a - 0.9, a + 0.9)
        c.stroke()
      }
    }
  }
  const clinic = r.field.clinic
  if (clinic) circle(clinic.x, clinic.z, 8 * factor, '#4bffc733', '#5df0bc', 2)
  const pin = r.field.marker
  if (pin) {
    c.save()
    c.lineWidth = large ? 4 : 2.8 * s
    c.strokeStyle = '#ffbb55'
    c.beginPath()
    c.moveTo(X(r.player.x), Y(r.player.z))
    for (const p of pin.route.slice(1)) c.lineTo(X(p.x), Y(p.z))
    c.stroke()
    circle(pin.x, pin.z, large ? 18 : 12 * s, '#ffab2644', '#ffb437', 3)
    circle(pin.x, pin.z, 4 * s, '#ffcf58')
    c.restore()
  }
  c.save()
  c.translate(X(r.player.x), Y(r.player.z))
  c.rotate(r.yaw)
  const grad = c.createLinearGradient(0, 0, 0, -15 * factor)
  grad.addColorStop(0, '#ddf5ff87')
  grad.addColorStop(1, '#aadcff00')
  c.fillStyle = grad
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-14 * factor, -15 * factor)
  c.lineTo(14 * factor, -15 * factor)
  c.closePath()
  c.fill()
  c.restore()
  if (r.scan) {
    const range = (((8 - r.active) * 12) % 19) * factor
    circle(r.player.x, r.player.z, range, '#c2ff4117', '#c2ff415d', 2)
  }
  for (const b of r.boxes) {
    if (b.opened || (!large && !r.scan && distance(r.player, b) > r.stats.radar)) continue
    c.save()
    c.translate(X(b.x), Y(b.z))
    c.rotate(0.785)
    c.fillStyle = '#ffcb62'
    c.fillRect(-6 * s, -6 * s, 12 * s, 12 * s)
    c.strokeStyle = '#372e1e'
    c.lineWidth = 1.7
    c.strokeRect(-6 * s, -6 * s, 12 * s, 12 * s)
    c.restore()
  }
  for (const [origin, until] of r.cacheSignals) {
    if (r.time >= until) continue
    const b = r.boxes[origin]
    const phase = (until - r.time) % 1
    circle(b.x, b.z, (20 - 5 * phase) * s, '#ff942a38', '#ff923d', 2.5 * s)
    circle(b.x, b.z, 4 * s, '#ff923d')
  }
  for (const pack of r.packs) {
    if (!large && !r.scan && distance(r.player, pack) > r.stats.radar) continue
    const x = X(pack.x),
      y = Y(pack.z)
    c.fillStyle = '#310946'
    c.fillRect(x - 8 * s, y - 6 * s, 16 * s, 12 * s)
    c.fillStyle = '#e090ff'
    c.fillRect(x - 6 * s, y - 4 * s, 12 * s, 8 * s)
    c.fillRect(x - 3 * s, y - 7 * s, 6 * s, 4 * s)
  }
  for (const d of r.drones) {
    if (d.hp > 0 && (r.scan || (distance(r.player, d) < r.stats.radar && visible(r.viewpoint, d, r.eyes, d.y))))
      circle(d.x, d.z, 6.4 * s, '#ff5b4c', '#602019', 1.8)
  }
  for (const b of r.bots) {
    const ally = b.team === r.team
    if (!b.hp) {
      if (ally && r.rescue.available(b.id)) {
        const x = X(b.x),
          y = Y(b.z)
        circle(b.x, b.z, 8 * s, '#102831', '#52ecab', 1.3)
        c.fillStyle = '#6effc6'
        c.fillRect(x - 5 * s, y - 1.45 * s, 10 * s, 2.9 * s)
        c.fillRect(x - 1.45 * s, y - 5 * s, 2.9 * s, 10 * s)
      }
      continue
    }
    if (
      !ally &&
      !r.scan &&
      (distance(b, r.player) > r.stats.radar || !visible(r.viewpoint, b, r.eyes, 1.3, r.layout))
    )
      continue
    circle(b.x, b.z, (r.battle ? 5.1 : 6.6) * s, ally ? '#5dcaff' : '#ff6956', '#071620', 1.3)
  }
  if (large && !r.battle) {
    c.font = 'bold 19px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (const zone of zones) {
      c.fillStyle = '#051219bd'
      c.fillRect(X(zone.x) - 48, Y(zone.z) - 14, 96, 28)
      c.fillStyle = '#e4f0f3'
      c.fillText(zone.name, X(zone.x), Y(zone.z))
    }
    c.font = 'bold 24px sans-serif'
    c.fillStyle = '#c1ff45'
    c.fillText('撤离', X(exit.x), Y(exit.z) < 60 ? Y(exit.z) + 56 : Y(exit.z) - 48)
  }
  c.save()
  c.translate(X(r.player.x), Y(r.player.z))
  c.rotate(r.yaw)
  c.fillStyle = 'white'
  c.strokeStyle = '#0f2433'
  c.lineWidth = 2.3 * s
  c.beginPath()
  c.moveTo(0, -18 * s)
  c.lineTo(11 * s, 12 * s)
  c.lineTo(0, 7 * s)
  c.lineTo(-11 * s, 12 * s)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
}

export class Chart {
  zoom = 1
  private x = 0
  private y = 0
  private el?: HTMLCanvasElement
  reset() {
    this.zoom = 1
    this.x = this.y = 0
  }
  private place() {
    if (!this.el) return
    const span = (this.zoom - 1) * 0.5
    this.x = clamp(this.x, -span, span)
    this.y = clamp(this.y, -span, span)
    this.el.style.transform = `translate(${this.x * 100}%,${this.y * 100}%) scale(${this.zoom})`
    this.el.dataset.zoom = String(this.zoom)
  }
  scale(id: string, px = 0, py = 0) {
    if (id === 'reset') this.reset()
    else {
      const prev = this.zoom
      this.zoom = clamp(prev + (id === 'in' ? 0.5 : -0.5), 1, 3.5)
      this.x = px - ((px - this.x) * this.zoom) / prev
      this.y = py - ((py - this.y) * this.zoom) / prev
    }
    this.place()
  }
  mount(canvas: HTMLCanvasElement, r: Raid, change: () => void) {
    this.el = canvas
    drawMap(canvas, r, true)
    this.place()
    const frame = canvas.parentElement!
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const b = frame.getBoundingClientRect()
        this.scale(
          e.deltaY < 0 ? 'in' : 'out',
          (e.clientX - b.left) / b.width - 0.5,
          (e.clientY - b.top) / b.height - 0.5
        )
      },
      { passive: false }
    )
    // Track contacts individually. A two-finger gesture never leaves a pin behind.
    const fingers = new Map<number, { x: number; y: number }>()
    let travel = 0
    const span = () => {
      const [a, b] = Array.from(fingers.values())
      const rect = frame.getBoundingClientRect()
      return {
        distance: Math.max(2, Math.hypot(a.x - b.x, a.y - b.y)),
        x: ((a.x + b.x) / 2 - rect.left) / rect.width - 0.5,
        y: ((a.y + b.y) / 2 - rect.top) / rect.height - 0.5,
      }
    }
    canvas.onpointerdown = (e) => {
      if (e.button !== 0 || fingers.size >= 2) return
      canvas.setPointerCapture(e.pointerId)
      travel = fingers.size ? Infinity : 0
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
    canvas.onpointermove = (e) => {
      const prev = fingers.get(e.pointerId)
      if (!prev) return
      const before = fingers.size === 2 ? span() : undefined
      const dx = e.clientX - prev.x,
        dy = e.clientY - prev.y
      travel += Math.hypot(dx, dy)
      prev.x = e.clientX
      prev.y = e.clientY
      if (before) {
        const next = span(),
          old = this.zoom
        this.zoom = clamp((old * next.distance) / before.distance, 1, 3.5)
        this.x = next.x - ((before.x - this.x) * this.zoom) / old
        this.y = next.y - ((before.y - this.y) * this.zoom) / old
      } else {
        this.x += dx / canvas.offsetWidth
        this.y += dy / canvas.offsetHeight
      }
      this.place()
    }
    canvas.onpointercancel = (e) => {
      fingers.delete(e.pointerId)
      travel = Infinity
    }
    canvas.oncontextmenu = (e) => {
      e.preventDefault()
      if (fingers.size) return
      r.field.clearMark()
      change()
    }
    canvas.onpointerup = (e) => {
      if (!fingers.delete(e.pointerId) || travel > 6 || fingers.size) return
      const b = canvas.getBoundingClientRect()
      const point = {
        x: ((e.clientX - b.left) / b.width - 0.5) * r.layout.halfWidth * 2,
        z: ((e.clientY - b.top) / b.height - 0.5) * r.layout.halfDepth * 2,
      }
      r.field.mark(point, '自定标记', false)
      change()
    }
  }
}
