import { blocked, caches, clamp, type Layout, type Point } from './harbor'

const radius = 0.38
type Field = { distance: Uint16Array; queue: Uint16Array; head: number; tail: number }
const grids = new Map<Layout, Navigation>()
export function navigation(map: Layout) {
  let grid = grids.get(map)
  if (!grid) {
    grid = new Navigation(map)
    grids.set(map, grid)
  }
  return grid
}

/** Shared reverse search trees. Corners are traversable only when both
 * adjacent squares are open. Sight lines and walkable paths are separate. */
export class Navigation {
  // Walking and route clearance must use the same body width. Otherwise a
  // bot pressed against an edge starts every path query inside that wall.
  readonly radius = radius
  readonly width: number
  readonly length: number
  private clear: Uint8Array
  private neighbours: number[][]
  private fields = new Map<number, Field>()
  private barriers: { x0: number; x1: number; z0: number; z1: number }[]
  constructor(readonly layout: Layout) {
    const { halfWidth, halfDepth } = layout
    this.width = halfWidth * 2 + 1
    this.length = this.width * (halfDepth * 2 + 1)
    if (this.length > 65535) throw new Error('Navigation map exceeds 16-bit cell indices')
    this.clear = new Uint8Array(this.length)
    this.neighbours = Array.from({ length: this.length }, () => [])
    const boxes = layout.id === 'front' ? [] : caches()
    const solids = [...layout.obstacles, ...boxes.map((b) => ({ ...b, w: 1.1, d: 0.8 }))]
    this.barriers = solids.map((o) => ({
      x0: o.x - o.w / 2 - radius,
      x1: o.x + o.w / 2 + radius,
      z0: o.z - o.d / 2 - radius,
      z1: o.z + o.d / 2 + radius,
    }))
    for (let i = 0; i < this.length; i++) {
      const p = this.position(i)
      if (
        !blocked(p.x, p.z, radius + 0.035, layout) &&
        !boxes.some((c) => Math.abs(p.x - c.x) < 0.98 && Math.abs(p.z - c.z) < 0.83)
      )
        this.clear[i] = 1
    }
    for (let i = 0; i < this.length; i++)
      if (this.clear[i]) {
        for (const dx of [-1, 0, 1])
          for (const dz of [-this.width, 0, this.width]) {
            if ((dx || dz) && this.clear[i + dx + dz] && this.clear[i + dx] && this.clear[i + dz])
              this.neighbours[i].push(i + dx + dz)
          }
      }
  }
  position(i: number): Point {
    return {
      x: (i % this.width) - this.layout.halfWidth,
      z: Math.floor(i / this.width) - this.layout.halfDepth,
    }
  }
  index(p: Point) {
    const { halfWidth: hw, halfDepth: hd } = this.layout
    const x = clamp(Math.round(p.x), 1 - hw, hw - 1),
      z = clamp(Math.round(p.z), 1 - hd, hd - 1)
    const i = (z + hd) * this.width + x + hw
    if (this.clear[i]) return i
    let dist = Infinity,
      best = 0
    for (let extent = 1; extent <= 10 && !best; extent++) {
      for (let a = -extent; a <= extent; a++)
        for (let b = -extent; b <= extent; b++) {
          const id = i + a + b * this.width
          if (!this.clear[id] || Math.abs(x + a) >= hw) continue
          const d = (x + a - p.x) ** 2 + (z + b - p.z) ** 2
          if (d < dist) {
            dist = d
            best = id
          }
        }
    }
    return best
  }
  snap(p: Point) {
    return this.position(this.index(p))
  }
  private field(source: number, target: number) {
    let field = this.fields.get(target)
    if (!field) {
      if (this.fields.size >= 96) {
        const expired = this.fields.keys().next().value!
        field = this.fields.get(expired)!
        this.fields.delete(expired)
      } else {
        field = {
          distance: new Uint16Array(this.length),
          queue: new Uint16Array(this.length),
          head: 0,
          tail: 0,
        }
      }
      field.distance.fill(65535)
      field.queue[0] = target
      field.distance[target] = 0
      field.head = 0
      field.tail = 1
      this.fields.set(target, field)
    }
    // Expand only up to this actor. BFS has already discovered every
    // cell one layer nearer the goal when the source is discovered. Keep
    // the frontier so the next requester can extend this exact search.
    const { distance, queue } = field
    let { head, tail } = field
    while (head < tail && distance[source] === 65535) {
      const cur = queue[head++],
        cost = distance[cur] + 1
      const list = this.neighbours[cur]
      for (let j = 0; j < list.length; j++) {
        const to = list[j]
        if (distance[to] > cost) {
          distance[to] = cost
          queue[tail++] = to
        }
      }
    }
    field.head = head
    field.tail = tail
    return distance
  }
  cost(at: Point, goal: Point) {
    const source = this.index(at)
    return this.field(source, this.index(goal))[source]
  }
  straight(p: Point, q: Point) {
    const dx = q.x - p.x || 1e-10,
      dz = q.z - p.z || 1e-10
    for (const b of this.barriers) {
      const x0 = (b.x0 - p.x) / dx,
        x1 = (b.x1 - p.x) / dx
      const enter = Math.max(0, Math.min(x0, x1)),
        leave = Math.min(1, Math.max(x0, x1))
      if (enter >= leave) continue
      const z0 = (b.z0 - p.z) / dz,
        z1 = (b.z1 - p.z) / dz
      if (Math.max(enter, Math.min(z0, z1)) < Math.min(leave, Math.max(z0, z1))) return false
    }
    return true
  }
  next(at: Point, goal: Point) {
    // Most short trips on a point have a direct route. Delay the full
    // graph search so a small change in the destination costs a single ray.
    const target = this.index(goal)
    const end = this.position(target)
    if (this.straight(at, end)) return end
    let idx = this.index(at)
    const distance = this.field(idx, target)
    let best = this.position(idx)
    for (let j = 0; j < 5 && distance[idx] > 0; j++) {
      let min = Infinity,
        to = idx
      for (const n of this.neighbours[idx]) {
        if (distance[n] >= distance[idx]) continue
        const q = this.position(n)
        const score = (q.x - end.x) ** 2 + (q.z - end.z) ** 2
        if (score < min) {
          to = n
          min = score
        }
      }
      if (to === idx) break
      const p = this.position(to)
      if (!this.straight(at, p)) break
      best = p
      idx = to
    }
    return best
  }
}
