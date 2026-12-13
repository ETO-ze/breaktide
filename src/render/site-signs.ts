import * as T from 'three'
import { paint, seeded, type Vec } from './geometry'

type Plate = {
  text: string
  sub: string
  bg: string
  fg: string
  accent?: string
}

type Instance = { pos: Vec; width: number; height: number; yaw: number; plate: number }

/**
 * Opaque one-sided printed plates. Bake the type once and submit all signage
 * as one unindexed mesh, including on WebGL 1 without instanced arrays.
 */
export class SiteSigns {
  private plates: Plate[] = []
  private byName = new Map<string, number>()
  private items: Instance[] = []

  put(
    pos: Vec,
    width: number,
    height: number,
    yaw: number,
    text: string,
    sub = '',
    bg = '#1a3341',
    fg = '#f4f3e2',
    accent?: string
  ) {
    const key = [text, sub, bg, fg, accent].join('|')
    let id = this.byName.get(key)
    if (id === undefined) {
      id = this.plates.push({ text, sub, bg, fg, accent }) - 1
      this.byName.set(key, id)
    }
    this.items.push({ pos, width, height, yaw, plate: id })
  }

  finish(group: T.Group, compact: boolean) {
    const count = this.plates.length
    if (!count) return
    const size = compact ? 1024 : 2048
    const cols = Math.max(2, Math.ceil(Math.sqrt(count / 2.6)))
    const rows = Math.ceil(count / cols)
    const w = Math.floor(size / cols),
      h = Math.floor(size / rows)
    const atlas = paint(size, size, (ctx) => {
      this.plates.forEach(({ text, sub, bg, fg, accent }, i) => {
        ctx.save()
        ctx.translate((i % cols) * w, Math.floor(i / cols) * h)
        ctx.scale(w / 512, h / 160)
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, 512, 160)
        const alias = !!accent
        const start = alias ? 48 : 20
        const middle = (512 + start - 20) / 2
        if (alias) {
          ctx.fillStyle = accent!
          ctx.fillRect(10, 8, 21, 144)
          ctx.fillStyle = '#ffffffa6'
          ctx.fillRect(40, 13, 452, 1.6)
          ctx.fillRect(40, 145, 452, 1.6)
          for (const x of [39, 487])
            for (const y of [22, 138]) {
              ctx.fillStyle = '#101923bd'
              ctx.fillRect(x, y, 5, 4)
            }
        }
        ctx.fillStyle = fg
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font =
          '900 ' +
          (sub ? (alias ? 76 : 83) : 106) +
          'px "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif'
        const sx = text.length < 2 ? 3.65 : text.length === 2 ? 2.5 : 1
        ctx.save()
        ctx.translate(middle, sub ? 62 : 83)
        ctx.scale(sx, 1)
        ctx.fillText(text, 0, 0, (512 - 2 * start) / sx)
        ctx.restore()
        if (sub) {
          ctx.font = '700 ' + (alias ? 25 : 28) + 'px Arial, "Microsoft YaHei", sans-serif'
          const spread = sub.length <= 3 ? 3 : 1
          ctx.save()
          ctx.translate(middle, 119)
          ctx.scale(spread, 1)
          ctx.fillText(sub, 0, 0, (512 - 2 * start - 8) / spread)
          ctx.restore()
        }
        const rng = seeded(i * 219 + 71)
        ctx.fillStyle = '#00000035'
        for (let k = 0; k < 300; k++) ctx.fillRect(rng() * 508, rng() * 157, 1 + rng() * 3, 1 + rng() * 2)
        ctx.restore()
      })
    })
    const p: number[] = [],
      normals: number[] = [],
      uv: number[] = []
    for (const {
      pos: [x, y, z],
      width,
      height,
      yaw,
      plate,
    } of this.items) {
      const left = (plate % cols) * w,
        top = Math.floor(plate / cols) * h
      const c = Math.cos(yaw),
        s = Math.sin(yaw)
      // Inset UV bounds so neighbouring plates do not bleed onto distant signs.
      for (const i of [0, 1, 2, 2, 1, 3]) {
        const u = i & 1,
          v = i >> 1
        p.push(x + c * width * (u - 0.5), y + (v - 0.5) * height, z - s * width * (u - 0.5))
        normals.push(s, 0, c)
        uv.push((left + w * (0.017 + 0.966 * u)) / size, 1 - (top + h * (0.965 - 0.93 * v)) / size)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    const mat = new T.MeshLambertMaterial({
      map: atlas,
      emissive: 0x262626,
      emissiveMap: atlas,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.name = 'Port authority / wayfinding'
    group.add(mesh)
    this.items.length = 0
    this.byName.clear()
    this.plates.length = 0
  }
}
