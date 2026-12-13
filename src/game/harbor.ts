import type { ItemId } from './catalog'

/** Metres, X east, -Z north. Shared by simulation, maps and renderer. */
export type Point = { x: number; z: number }
export type Kind = 'red' | 'blue' | 'shed' | 'tower' | 'block' | 'post' | 'pallet' | 'tank'
export type Solid = Point & { w: number; d: number; h: number; kind: Kind }
export const halfWidth = 34,
  halfDepth = 40,
  eye = 1.65
export const spawn: Point = { x: 0, z: 35 }
export const exit = { x: 0, z: -34, radius: 3.8, hold: 4, name: '北岸撤离区' }
export const surgeExits = [
  { ...exit, x: -24, z: -28.5, name: '西岸泊位' },
  { ...exit, x: 15.5, z: -36, name: '东岸货台' },
]
export const obstacles: Solid[] = []
export type Layout = { id: 'port' | 'front'; obstacles: Solid[]; halfDepth: number; halfWidth: number }
export const port: Layout = { id: 'port', obstacles, halfWidth, halfDepth }
export const front: Layout = { id: 'front', obstacles: [], halfWidth: 51, halfDepth: 60 }
function put(kind: Kind, x: number, z: number, w: number, d: number, h: number) {
  obstacles.push({ kind, x, z, w, d, h })
}
function box(kind: 'red' | 'blue', x: number, z: number, alongZ: boolean, stack = 1) {
  put(kind, x, z, alongZ ? 2.8 : 11.4, alongZ ? 11.4 : 2.8, stack * 2.85)
}
// South quay. The open central street connects the first case to the beacon.
box('red', -7.4, 26, true, 2)
box('blue', 8.4, 26, true)
box('blue', -16.2, 29, false)
box('red', 19.5, 31, false, 2)
put('pallet', 4.8, 26, 2.4, 2.4, 1.3)
put('block', -4.5, 21, 2.6, 1, 1.05)
put('shed', -26.4, 19, 9, 19, 6.2)
box('blue', -15, 16, true)
put('pallet', -21, 31, 3, 2, 2.2)
put('shed', 26.2, 17.8, 10, 14, 7.5)
box('red', 15.4, 17.5, true)
put('block', 12, 10, 4, 1, 1.1)
// Spreader support columns, never invisible walls.
for (const x of [-7.8, 7.8]) for (const z of [11, 17]) put('post', x, z, 1.5, 1.5, 8.8)
put('pallet', -4.4, 8.7, 3, 2.1, 2.15)
box('red', -18, 5, false, 2)
put('tank', -28.1, 0, 5.5, 5.5, 6.4)
put('tower', 12.5, 1.3, 10, 10, 14.2)
box('blue', 25, 4, false)
put('block', 4.5, 1, 3.5, 1, 1.05)
put('block', -4, -3, 4, 1, 1.05)
box('blue', -9.7, -9, true)
put('shed', -23.5, -12, 13, 10, 5.8)
put('pallet', -14.5, -10.4, 2, 3, 2.2)
put('tank', 24, -8, 5.6, 5.6, 7.5)
put('pallet', 29.5, -15, 3, 3, 2.5)
box('red', 9, -15.2, true, 2)
box('blue', 15, -14, true)
put('pallet', 4.7, -16, 2, 2, 1.7)
// North quay
box('red', -20, -23, false)
box('blue', -8, -26, false, 2)
put('block', -6, -20, 4, 1.25, 1.15)
put('block', 5.4, -24.6, 5.2, 1.3, 1.05)
box('blue', 21, -23, false, 2)
put('shed', 25, -32.5, 11, 8, 5.2)
box('red', -23, -34, false, 2)
put('pallet', 9.7, -31.5, 3, 3, 2.4)

// Two approaches built around the old radio station. The tide and reef halves
// rotate through 180 degrees so neither side has a shorter opening route.
function pair(kind: Kind, x: number, z: number, w: number, d: number, h: number) {
  for (const sign of [-1, 1])
    front.obstacles.push({
      kind: kind === 'blue' && sign === -1 ? 'red' : kind,
      x: x * sign,
      z: z * sign,
      w,
      d,
      h,
    })
}
function stack(x: number, z: number, alongZ = false, double = false) {
  pair('blue', x, z, alongZ ? 2.8 : 11.4, alongZ ? 11.4 : 2.8, double ? 5.7 : 2.85)
}
pair('shed', -39, 48, 14, 12, 6.4)
pair('tank', 37, 49, 6, 6, 8.5)
pair('tank', 44.5, 49, 6, 6, 7.3)
stack(-7.5, 44, false, true)
stack(-25, 44)
stack(23, 44)
pair('pallet', 9, 40, 2.6, 2.6, 1.8)
pair('block', -12.6, 41, 5, 1.2, 1.3)
stack(32, 33, true, true)
stack(-39, 31, true)
pair('tower', 12.8, 29.7, 10, 10, 12.8)
pair('pallet', 42, 31, 3.4, 2.7, 2.4)
pair('tank', -30, 31, 5.6, 5.6, 7.5)
stack(-5, 30, true)
pair('block', -21.2, 36, 5.5, 1, 1.15)
pair('block', -22.5, 26, 1, 4.5, 1.12)
pair('pallet', -13.5, 25.3, 2.5, 2, 1.6)
pair('block', 24, 23, 5, 1.1, 1.15)
stack(40, 18)
stack(-16.5, 18)
pair('shed', -39, 16, 12, 8, 5.5)
pair('pallet', -26, 12, 2.4, 3, 2.6)
pair('block', -33.5, 7, 4.7, 1.1, 1.25)
pair('shed', 20, 10, 12, 10, 5.8)
pair('block', 32, 12, 1.3, 5, 1.1)
stack(5.5, 13, true, true)
pair('pallet', -4.8, 11.5, 2.6, 2, 2.4)
pair('block', -3.45, 5, 5, 1, 1.05)
stack(-12, 4, true)
pair('pallet', -19, 1, 2.5, 3.2, 1.9)
pair('block', 28, 3.8, 4.5, 1.1, 1.15)
stack(43, 1, true, true)
pair('pallet', 37, 1, 1.8, 3, 1.6)
pair('block', -7, 0, 1, 4, 1.05)

export type Cache = Point & { item: ItemId; opened: boolean }
export function caches(): Cache[] {
  return (
    [
      [-1.35, 30.6, 'disk'],
      [-3.5, 16.2, 'disk'],
      [5.2, 6.5, 'core'],
      [-11.5, 24, 'core'],
      [19.0, 24.5, 'chip'],
      [-23.4, 0, 'ship'],
      [-5, -9, 'compass'],
      [19, -6, 'archive'],
      [-29, -19.5, 'core'],
      [4, -21, 'core'],
      [-14.2, -30.2, 'archive'],
      [23.2, -26.4, 'radio'],
      [-11.5, 34.6, 'disk'],
      [30, 9, 'chip'],
    ] as [number, number, ItemId][]
  ).map(([x, z, item]) => ({ x, z, item, opened: false }))
}
export const patrols: Point[] = [
  { x: 0, z: 14.5 },
  { x: -11, z: 10.5 },
  { x: 2.5, z: -8 },
  { x: 20, z: -16.5 },
  { x: -3, z: -29.8 },
  { x: 15, z: 25.2 },
  { x: -21, z: -2 },
  { x: 3, z: -20 },
]
export const zones = [
  { x: 0, z: 36.6, name: '南堤入口' },
  { x: -21, z: 16, name: '西货场' },
  { x: 23, z: 19, name: '修理库' },
  { x: 13, z: 1.5, name: '调度塔' },
  { x: -21, z: -11, name: '机务区' },
  { x: 21, z: -21, name: '东货场' },
  { x: 0, z: -29, name: '北岸码头' },
]
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const wrap = (rad: number) => Math.atan2(Math.sin(rad), Math.cos(rad))
export const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
export function blocked(x: number, z: number, r = 0.38, layout: Layout = port, feet = 0) {
  const { halfWidth, halfDepth, obstacles } = layout
  if (Math.abs(x) + r >= halfWidth || Math.abs(z) + r >= halfDepth) return true
  for (const o of obstacles)
    if (o.h > feet + 0.003 && Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r) return true
  return false
}
export function move(
  point: Point,
  dx: number,
  dz: number,
  r = 0.38,
  boxes?: Cache[],
  layout: Layout = port,
  feet = 0
) {
  const canStand = (x: number, z: number) =>
    !blocked(x, z, r, layout, feet) &&
    !(feet < 0.797 && boxes?.some((c) => Math.abs(c.x - x) < 0.55 + r && Math.abs(c.z - z) < 0.4 + r))
  if (canStand(point.x + dx, point.z)) point.x += dx
  if (canStand(point.x, point.z + dz)) point.z += dz
}
// Vertical support at the player's feet. The same horizontal margins are
// used for ascending, landing and stepping off the edge of a low barrier.
export function support(p: Point, r: number, layout: Layout, boxes: Cache[]) {
  let highest = 0
  for (const o of layout.obstacles) {
    if (o.h > highest && Math.abs(p.x - o.x) < o.w / 2 + r && Math.abs(p.z - o.z) < o.d / 2 + r) highest = o.h
  }
  if (highest < 0.8 && boxes.some((c) => Math.abs(c.x - p.x) < 0.55 + r && Math.abs(c.z - p.z) < 0.4 + r))
    highest = 0.8
  return highest
}
/** Slab intersection along the segment. Covers wall-height checks for elevated drones. */
export function intersection(from: Point, to: Point, y0 = eye, y1 = eye, layout: Layout = port) {
  const dx = to.x - from.x || 1e-10,
    dz = to.z - from.z || 1e-10
  let nearest = 1
  const low = Math.min(y0, y1)
  const xmin = Math.min(from.x, to.x),
    xmax = Math.max(from.x, to.x)
  const zmin = Math.min(from.z, to.z),
    zmax = Math.max(from.z, to.z)
  for (const o of layout.obstacles) {
    if (
      o.h < low ||
      o.x + o.w / 2 < xmin ||
      o.x - o.w / 2 > xmax ||
      o.z + o.d / 2 < zmin ||
      o.z - o.d / 2 > zmax
    )
      continue
    const x1 = (o.x - o.w / 2 - from.x) / dx,
      x2 = (o.x + o.w / 2 - from.x) / dx
    const z1 = (o.z - o.d / 2 - from.z) / dz,
      z2 = (o.z + o.d / 2 - from.z) / dz
    const enter = Math.max(0, Math.min(x1, x2), Math.min(z1, z2))
    const leave = Math.min(nearest, Math.max(x1, x2), Math.max(z1, z2))
    if (enter > leave || Math.min(y0 + (y1 - y0) * enter, y0 + (y1 - y0) * leave) > o.h) continue
    const at = y0 + (y1 - y0) * enter <= o.h ? enter : (o.h - y0) / (y1 - y0)
    nearest = Math.min(nearest, at)
  }
  return nearest
}
export function visible(from: Point, to: Point, y0 = eye, y1 = eye, layout: Layout = port) {
  return intersection(from, to, y0, y1, layout) >= 0.9999
}
