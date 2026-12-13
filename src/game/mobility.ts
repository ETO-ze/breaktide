import { clamp, type Cache, type Layout, type Point } from './harbor'

export const bodyRadius = 0.39
const lensRadius = 0.185
const reach = 0.5

/** A ray in metres against an expanded XZ footprint. Returning both ends
 * lets the vault planner check the full crossing, not only its destination. */
function sweep(
  p: Point,
  dx: number,
  dz: number,
  x: number,
  z: number,
  w: number,
  d: number,
  r: number
): [number, number] | undefined {
  const ax = x - p.x,
    az = z - p.z
  const hx = w / 2 + r,
    hz = d / 2 + r
  let near = 0,
    far = Infinity
  if (Math.abs(dx) < 1e-8) {
    if (Math.abs(ax) > hx) return
  } else {
    const tx = ax / dx,
      span = hx / Math.abs(dx)
    near = Math.max(near, tx - span)
    far = tx + span
  }
  if (Math.abs(dz) < 1e-8) {
    if (Math.abs(az) > hz) return
  } else {
    const tz = az / dz,
      span = hz / Math.abs(dz)
    near = Math.max(near, tz - span)
    far = Math.min(far, tz + span)
  }
  if (near <= far) return [near, far]
}

function margin(layout: Layout, p: Point, dx: number, dz: number, r: number) {
  return Math.min(
    dx ? (layout.halfWidth - r - Math.sign(dx) * p.x) / Math.abs(dx) : Infinity,
    dz ? (layout.halfDepth - r - Math.sign(dz) * p.z) / Math.abs(dz) : Infinity
  )
}

/** Clip the entire eye path, including the near plane, against walls,
 * containers and cases. The standing body, pickups and capture zones stay put. */
export function leanView(
  view: Point,
  p: Point,
  yaw: number,
  eyes: number,
  desired: number,
  layout: Layout,
  boxes: Cache[]
) {
  const sign = Math.sign(desired),
    dx = Math.cos(yaw) * sign,
    dz = Math.sin(yaw) * sign
  let allowed = Math.min(Math.abs(desired) * reach, margin(layout, p, dx, dz, lensRadius))
  const limit = (x: number, z: number, w: number, d: number, h: number) => {
    if (
      h < eyes - lensRadius ||
      Math.abs(x - p.x) > w / 2 + reach + lensRadius ||
      Math.abs(z - p.z) > d / 2 + reach + lensRadius
    )
      return
    const hit = sweep(p, dx, dz, x, z, w, d, lensRadius)
    if (hit) allowed = Math.min(allowed, hit[0])
  }
  for (const o of layout.obstacles) limit(o.x, o.z, o.w, o.d, o.h)
  for (const c of boxes) {
    limit(c.x, c.z, 1.2, 0.89, 0.85)
    if (c.opened) limit(c.x, c.z - 0.37, 1.2, 0.16, 1.5)
  }
  allowed = Math.max(0, allowed)
  view.x = p.x + dx * allowed
  view.z = p.z + dz * allowed
  return (sign * allowed) / reach
}

type Vault = {
  x: number
  z: number
  dx: number
  dz: number
  height: number
  duration: number
  elapsed: number
}
export function planVault(p: Point, yaw: number, layout: Layout, boxes: Cache[]): Vault | undefined {
  const dx = Math.sin(yaw),
    dz = -Math.cos(yaw)
  const path: Array<{ start: number; end: number; top: number }> = []
  const add = (x: number, z: number, w: number, d: number, h: number) => {
    if (Math.abs(x - p.x) > w / 2 + 4.2 || Math.abs(z - p.z) > d / 2 + 4.2) return
    const hit = sweep(p, dx, dz, x, z, w, d, bodyRadius)
    if (hit && hit[0] < 3.7 && hit[1] > 0.001) path.push({ start: hit[0], end: hit[1], top: h })
  }
  for (const o of layout.obstacles) add(o.x, o.z, o.w, o.d, o.h)
  for (const c of boxes) add(c.x, c.z, 1.1, 0.8, c.opened ? 1.5 : 0.86)
  path.sort((a, b) => a.start - b.start)
  const wall = path[0]
  if (!wall || wall.start > 0.86 || wall.top > 1.5 || wall.end - wall.start > 2.5) return
  const length = wall.end + 0.26
  if (length >= margin(layout, p, dx, dz, bodyRadius) || path[1]?.start <= length) return
  return {
    x: p.x,
    z: p.z,
    dx: dx * length,
    dz: dz * length,
    height: wall.top + 0.08,
    duration: 0.5 + length * 0.1,
    elapsed: 0,
  }
}
export function smooth(t: number) {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}

/** Tuck the legs before crossing any part of the barrier. A first-person
 * camera then moves with the shoulders, not with the raised feet. */
export function traverseVault(plan: Vault, p: Point, dt: number) {
  plan.elapsed = Math.min(plan.duration, plan.elapsed + dt)
  const t = plan.elapsed / plan.duration
  const travel = smooth((t - 0.28) / 0.44)
  p.x = plan.x + travel * plan.dx
  p.z = plan.z + travel * plan.dz
  const crest = smooth(Math.min(t, 1 - t) / 0.28)
  const lift = Math.sin(t * Math.PI)
  return {
    done: t >= 1,
    elevation: plan.height * crest,
    tuck: plan.height * (crest * 0.52 - lift * 0.16),
    lift,
  }
}
