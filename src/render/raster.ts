import type { Maps } from './geometry'
import type { ScreenPoint } from './world'

export type XYZ = [number, number, number]
type Vertex = { x: number; y: number; z: number; u: number; v: number }
type Ink = number | Uint32Array
type Paint = number | 'wall' | 'blue' | 'red' | 'deck'
const near = 0.055
const halfPi = Math.PI * 0.5
const axisColor = [0.72, 0.97, 0.79, 1.04, 1.14, 0.52]
const faces = [
  [0, 3, 7, 4],
  [2, 1, 5, 6],
  [1, 0, 4, 5],
  [3, 2, 6, 7],
  [7, 6, 5, 4],
  [0, 1, 2, 3],
]
function color(rgb: number, k = 1) {
  const r = Math.min(255, ((rgb >> 16) & 255) * k),
    g = Math.min(255, ((rgb >> 8) & 255) * k),
    b = Math.min(255, (rgb & 255) * k)
  return (255 << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)
}
function pixels(img: HTMLImageElement, w: number, h: number, backup: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0, w, h)
  try {
    const data = ctx.getImageData(0, 0, w, h)
    return new Uint32Array(data.data.buffer)
  } catch {
    return new Uint32Array(w * h).fill(color(backup))
  }
}
const blend = (a: number, b: number, k: number) => {
  const ak = 256 - k
  return (
    0xff000000 |
    ((((a & 0xff00ff) * ak + (b & 0xff00ff) * k) >>> 8) & 0xff00ff) |
    ((((a & 0xff00) * ak + (b & 0xff00) * k) >>> 8) & 0xff00)
  )
}
const tint = (a: number, k: number) => color(((a & 255) << 16) | (a & 65280) | ((a >> 16) & 255), k)
const clip = (a: Vertex, b: Vertex): Vertex => {
  const t = (near - a.z) / (b.z - a.z)
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: near,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
  }
}
/** Software 3D for browsers without usable WebGL. A reciprocal depth buffer
 * handles occlusion. Geometry is clipped before the perspective divide. */
export class Raster {
  private ctx: CanvasRenderingContext2D
  private image!: ImageData
  private frame!: Uint32Array
  private depth!: Float32Array
  private sky: Uint32Array
  private paints = new Map<Paint, Ink[]>()
  private sy = 0
  private cy = 1
  private sp = 0
  private cp = 1
  private sr = 0
  private cr = 1
  private skyRows!: Int32Array
  private cx = 0
  private cy0 = 0
  private cz = 0
  private focal = 1
  private aspectCorrection = 1
  private focalX = 1
  private w = 0
  private h = 0
  constructor(
    readonly canvas: HTMLCanvasElement,
    images: Maps
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
    this.sky = pixels(images.sky, 1024, 256, 0x94b4c4)
    for (const name of ['deck', 'wall', 'red', 'blue'] as const) {
      const raw = pixels(
        images[name],
        128,
        128,
        { deck: 0x736e67, wall: 0xb4b2af, red: 0xb56336, blue: 0x296777 }[name]
      )
      this.paints.set(
        name,
        axisColor.map((k) => raw.map((px) => tint(px, k * 0.94)))
      )
    }
  }
  resize(w: number, h: number, aspect = w / h) {
    // The raster is rounded to integer pixels but displayed at the CSS
    // viewport's exact aspect. Match the WebGL projection at that size.
    this.aspectCorrection = w / (h * aspect)
    this.canvas.width = this.w = w
    this.canvas.height = this.h = h
    this.image = this.ctx.createImageData(w, h)
    this.frame = new Uint32Array(this.image.data.buffer)
    this.depth = new Float32Array(w * h)
    this.skyRows = new Int32Array(h + w + 3)
  }
  camera(x: number, y: number, z: number, yaw: number, pitch: number, fov: number, roll = 0) {
    this.cx = x
    this.cy0 = y
    this.cz = z
    this.sy = Math.sin(yaw)
    this.cy = Math.cos(yaw)
    this.sp = Math.sin(pitch)
    this.cp = Math.cos(pitch)
    this.sr = Math.sin(roll)
    this.cr = Math.cos(roll)
    this.focal = (this.h * 0.5) / Math.tan((fov * Math.PI) / 360)
    this.focalX = this.focal * this.aspectCorrection
  }
  clearZ() {
    this.depth.fill(0)
  }
  start(yaw: number, pitch: number) {
    const { w, h, sky, frame } = this
    this.clearZ()
    const left = Math.floor(160 + (yaw / Math.PI) * 512 - (w * 0.5 * 300) / this.focalX)
    // Project the horizon with the same roll as the solids. Reuse elevation
    // lookups across pixels instead of calling atan2 once per pixel.
    if (Math.abs(this.sr) > 0.007) {
      const { skyRows, sr, cr } = this
      const mid = (skyRows.length - 1) >> 1,
        sea = color(0x436876),
        sy = sr / this.aspectCorrection,
        step = 300 / this.focalX
      for (let i = 0; i < skyRows.length; i++) {
        const tilt = pitch + Math.atan2(mid - i, this.focal)
        skyRows[i] = tilt < 0 ? -1 : Math.max(0, Math.min(255, (241 - tilt * 153) | 0)) << 10
      }
      let pixel = 0
      for (let y = 0; y < h; y++) {
        let u = left + (sr * (y - h * 0.5) * this.aspectCorrection + (1 - cr) * w * 0.5) * step
        let v = mid + 0.5 + cr * (y - h * 0.5) + sy * w * 0.5
        for (let x = 0; x < w; x++, u += cr * step, v -= sy) {
          const row = skyRows[v | 0]
          frame[pixel++] = row < 0 ? sea : sky[row + ((u | 0) & 1023)]
        }
      }
      return
    }
    for (let y = 0; y < h; y++) {
      const elevation = pitch + Math.atan2(h * 0.5 - y, this.focal)
      const v = Math.max(0, Math.min(255, (241 - elevation * 153) | 0)) << 10
      const row = w * y
      if (elevation < 0) {
        frame.fill(color(0x436876), row, row + w)
      } else {
        for (let x = 0; x < w; x++) frame[row + x] = sky[v + (((left + (x * 300) / this.focalX) | 0) & 1023)]
      }
    }
  }
  present() {
    this.ctx.putImageData(this.image, 0, 0)
  }
  /** Simulate a local lamp in software before clearing the world depth
   * for the hand pass. Sky and far surfaces receive no light. */
  illuminate() {
    const { frame, depth, w, h } = this
    const radius = Math.tan(0.43) * this.focal
    const inv = 1 / (radius * radius),
      warm = color(0xfff1d4)
    const left = Math.max(0, Math.floor(w / 2 - radius)),
      right = Math.min(w, Math.ceil(w / 2 + radius))
    for (let y = Math.max(0, Math.floor(h / 2 - radius)); y < h && y < h / 2 + radius; y++) {
      const row = (y - h / 2) ** 2
      for (let x = left, i = y * w + left; x < right; x++, i++) {
        if (depth[i] <= 1 / 17) continue
        const falloff = 1 - ((x - w / 2) ** 2 + row) * inv
        if (falloff > 0)
          frame[i] = blend(
            frame[i],
            warm,
            Math.floor(99 * falloff * falloff * Math.min(1, (depth[i] - 1 / 17) * 22))
          )
      }
    }
  }
  private transform(x: number, y: number, z: number): Vertex {
    x -= this.cx
    y -= this.cy0
    z -= this.cz
    const f = x * this.sy - z * this.cy
    const right = x * this.cy + z * this.sy,
      down = f * this.sp - y * this.cp
    return {
      x: right * this.cr - down * this.sr,
      y: right * this.sr + down * this.cr,
      z: f * this.cp + y * this.sp,
      u: 0,
      v: 0,
    }
  }
  project(x: number, y: number, z: number): ScreenPoint {
    const p = this.transform(x, y, z)
    return {
      x: 0.5 + (p.x * this.focalX) / p.z / this.w,
      y: 0.5 + (p.y * this.focal) / p.z / this.h,
      inFront: p.z > near,
    }
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
    yaw = 0,
    repeat = 1,
    repeatV = 1
  ) {
    const a = Math.sin(yaw),
      b = Math.cos(yaw)
    const xx = this.cx - x,
      zz = this.cz - z,
      lx = xx * b - zz * a,
      lz = xx * a + zz * b,
      ly = this.cy0 - y
    const distance = -xx * this.sy + zz * this.cy
    if (distance * this.cp - ly * this.sp < -(w + h + d) * 0.75) return
    const lateral = -xx * this.cy - zz * this.sy
    if (
      Math.abs(lateral) >
      (Math.max(0, distance * this.cp - ly * this.sp) *
        (this.w / this.aspectCorrection + Math.abs(this.sr) * this.h)) /
        (2 * this.focal) +
        (w + h + d) * 1.8
    )
      return
    w *= 0.5
    h *= 0.5
    d *= 0.5
    const pv = (sx: number, sy: number, sz: number) =>
      this.transform(x + b * sx * w + a * sz * d, y + sy * h, z - a * sx * w + b * sz * d)
    const pts = [
      pv(-1, -1, -1),
      pv(1, -1, -1),
      pv(1, -1, 1),
      pv(-1, -1, 1),
      pv(-1, 1, -1),
      pv(1, 1, -1),
      pv(1, 1, 1),
      pv(-1, 1, 1),
    ]
    const keep = [lx < -w, lx > w, lz < -d, lz > d, ly > h, ly < -h]
    let palette = this.paints.get(paint)
    if (!palette) {
      palette = axisColor.map((k) => color(paint as number, k))
      this.paints.set(paint, palette)
    }
    const fog = Math.min(172, Math.max(0, ((distance - 15) * 2) | 0))
    for (let i = 0; i < 6; i++) {
      if (!keep[i]) continue
      const quad = faces[i].map((k) => pts[k])
      quad[0].u = quad[3].u = 0
      quad[1].u = quad[2].u = repeat * 128
      quad[0].v = quad[1].v = repeatV * 128
      quad[2].v = quad[3].v = 0
      let p = quad
      if (quad.some((q) => q.z < near)) {
        p = []
        for (let j = 0; j < 4; j++) {
          const from = quad[j],
            to = quad[(j + 1) % 4]
          if (from.z >= near) p.push(from)
          if (from.z < near !== to.z < near) p.push(clip(from, to))
        }
      }
      if (p.length < 3) continue
      const projected = p.map((q) => {
        const inv = 1 / q.z
        return {
          x: this.w * 0.5 + q.x * this.focalX * inv,
          y: this.h * 0.5 + q.y * this.focal * inv,
          z: inv,
          u: q.u * inv,
          v: q.v * inv,
        }
      })
      for (let j = 2; j < projected.length; j++)
        this.triangle(projected[0], projected[j - 1], projected[j], palette[i], fog)
    }
  }
  private triangle(a: Vertex, b: Vertex, c: Vertex, ink: Ink, fog: number) {
    if (a.y > b.y) {
      const q = a
      a = b
      b = q
    }
    if (a.y > c.y) {
      const q = a
      a = c
      c = q
    }
    if (b.y > c.y) {
      const q = b
      b = c
      c = q
    }
    const from = Math.max(0, Math.ceil(a.y)),
      to = Math.min(this.h, Math.ceil(c.y))
    if (to <= from || Math.max(a.x, b.x, c.x) < 0 || Math.min(a.x, b.x, c.x) >= this.w) return
    const flat = typeof ink === 'number'
    const solid = flat ? blend(ink, 0xffd3c6b1, fog) : 0
    const { frame, depth, w } = this
    for (let y = from; y < to; y++) {
      const t = (y - a.y) / (c.y - a.y)
      const start = y < b.y ? a : b,
        end = y < b.y ? b : c
      const s = (y - start.y) / (end.y - start.y)
      let left = a.x + (c.x - a.x) * t,
        right = start.x + (end.x - start.x) * s
      let lz = a.z + (c.z - a.z) * t,
        rz = start.z + (end.z - start.z) * s
      let lu = a.u + (c.u - a.u) * t,
        ru = start.u + (end.u - start.u) * s
      let lv = a.v + (c.v - a.v) * t,
        rv = start.v + (end.v - start.v) * s
      if (left > right) {
        let q = left
        left = right
        right = q
        q = lz
        lz = rz
        rz = q
        q = lu
        lu = ru
        ru = q
        q = lv
        lv = rv
        rv = q
      }
      const x0 = Math.max(0, Math.ceil(left)),
        x1 = Math.min(w, Math.ceil(right))
      if (x0 >= x1) continue
      const k = 1 / (right - left),
        dz = (rz - lz) * k,
        du = (ru - lu) * k,
        dv = (rv - lv) * k
      const shift = x0 - left
      let iz = lz + dz * shift,
        u = lu + du * shift,
        v = lv + dv * shift
      const stop = y * w + x1
      for (let i = y * w + x0; i < stop; i++, iz += dz, u += du, v += dv) {
        if (iz <= depth[i]) continue
        depth[i] = iz
        if (flat) frame[i] = solid
        else {
          const px = ink[(((v / iz) & 127) << 7) + ((u / iz) & 127)]
          frame[i] = fog ? blend(px, 0xffd3c6b1, fog) : px
        }
      }
    }
  }
  overlays() {
    return this.ctx
  }
}
export const rightAngle = halfPi
