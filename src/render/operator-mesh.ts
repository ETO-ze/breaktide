import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { art } from '../ui/parts'
import { operators, type Role } from '../game/catalog'
import { HALF, paint, seeded, up, v, type Vec } from './geometry'
import { skin, fabric } from './uniform'

// The uniform is modelled in millimetres, with local +Z facing the viewer.
// Each rigid bone has a handful of materials. Bake trims, seams, fabric
// panels and fasteners into one indexed mesh per material before animation.
export const ink = 0x141e25,
  strap = 0x28353c,
  graphite = 0x394952,
  alloy = 0x82939b,
  edge = 0x5c6970,
  dark = 0x0d1216,
  snow = 0xe1e1d6,
  copper = 0xcc7330
const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.165)
const angular = new T.BoxGeometry()
const sphere = new T.SphereGeometry(0.5, 14, 10)
const column = new T.CylinderGeometry(0.5, 0.5, 1, 16)
const identity: Vec = [0, 0, 0],
  unit: Vec = [1, 1, 1]
const transform = new T.Object3D(),
  normal = new T.Matrix3(),
  point = v(),
  color = new T.Color()
const delta = v()
type Surface = 'panel' | 'cloth' | 'led' | 'visor'
type Hull = [number, number, number, number?]
const bag = () => ({
  p: [] as number[],
  n: [] as number[],
  uv: [] as number[],
  i: [] as number[],
  c: [] as number[],
})
type Data = ReturnType<typeof bag>
export class Sculpt {
  private streams = new Map<Surface, Data>()
  constructor(
    private node: T.Group,
    private palette: OperatorPaint
  ) {}
  private bake(shape: T.BufferGeometry, tint: number, surface: Surface) {
    let stream = this.streams.get(surface)
    if (!stream) {
      stream = bag()
      this.streams.set(surface, stream)
    }
    const { p, n, c, uv, i } = stream
    const base = p.length / 3
    color.setHex(tint)
    transform.updateMatrix()
    normal.getNormalMatrix(transform.matrix)
    const pos = shape.attributes.position,
      norms = shape.attributes.normal,
      coord = shape.attributes.uv
    for (let j = 0; j < pos.count; j++) {
      point.fromBufferAttribute(pos, j).applyMatrix4(transform.matrix)
      p.push(point.x, point.y, point.z)
      point.fromBufferAttribute(norms, j).applyNormalMatrix(normal)
      n.push(point.x, point.y, point.z)
      c.push(color.r, color.g, color.b)
      uv.push(coord.getX(j), coord.getY(j))
    }
    if (shape.index) for (let j = 0; j < shape.index.count; j++) i.push(base + shape.index.getX(j))
    else for (let j = 0; j < pos.count; j++) i.push(base + j)
  }
  piece(
    shape: T.BufferGeometry,
    at: Vec,
    size: Vec,
    tint: number,
    rot: Vec = identity,
    surface: Surface = 'panel'
  ) {
    transform.position.set(...at)
    transform.rotation.set(...rot, 'YXZ')
    transform.scale.set(...size)
    this.bake(shape, tint, surface)
  }
  plate(at: Vec, size: Vec, tint: number, rot: Vec = identity, surface: Surface = 'panel') {
    this.piece(rounded, at, size, tint, rot, surface)
  }
  bar(at: Vec, size: Vec, tint: number, rot: Vec = identity, surface: Surface = 'panel') {
    this.piece(angular, at, size, tint, rot, surface)
  }
  oval(at: Vec, size: Vec, tint: number, rot: Vec = identity, surface: Surface = 'panel') {
    this.piece(sphere, at, size, tint, rot, surface)
  }
  hull(
    at: Vec,
    sections: Hull[],
    tint: number,
    surface: Surface = 'cloth',
    curve = 0.88,
    rot: Vec = identity,
    edges = 20
  ) {
    this.piece(skin(sections, edges, curve), at, unit, tint, rot, surface)
  }
  band(
    from: Vec,
    to: Vec,
    width: number,
    depth: number,
    tint: number,
    surface: Surface = 'panel',
    round = false
  ) {
    delta.set(...to).sub(point.set(...from))
    transform.position.copy(point).addScaledVector(delta, 0.5)
    transform.scale.set(width, delta.length(), depth)
    transform.quaternion.setFromUnitVectors(up, delta.normalize())
    this.bake(round ? column : rounded, tint, surface)
  }
  tube(path: Vec[], radius: number, tint: number, surface: Surface = 'panel', segments = path.length * 3) {
    const curve = new T.CatmullRomCurve3(path.map((p) => v(...p)))
    this.piece(new T.TubeGeometry(curve, segments, radius, 7), identity, unit, tint, identity, surface)
  }
  disc(at: Vec, radius: number, depth: number, tint: number, yaw = 0, surface: Surface = 'panel') {
    this.piece(column, at, [radius * 2, depth, radius * 2], tint, [HALF, yaw, 0], surface)
  }
  label(at: Vec, w: number, h: number, yaw = 0) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), this.palette.patch)
    m.position.set(...at)
    m.rotation.y = yaw
    this.node.add(m)
  }
  finish() {
    for (const [name, { p, n, c, uv, i }] of this.streams) {
      if (p.length / 3 >= 65535) throw new Error('Operator inspection exceeds the 16-bit index budget')
      const shape = new T.BufferGeometry()
      for (const [key, a] of Object.entries({ position: p, normal: n, color: c, uv }))
        shape.setAttribute(key, new T.Float32BufferAttribute(a, key === 'uv' ? 2 : 3))
      shape.setIndex(i)
      this.node.add(new T.Mesh(shape, this.palette[name]))
    }
    this.streams.clear()
  }
}

const glass: Record<Role, [string, string, string]> = {
  vanguard: ['#401103', '#ff9327', '#fff5bb'],
  kite: ['#04161a', '#328572', '#b8ffe1'],
  drift: ['#160f0d', '#955738', '#ffe0ac'],
  ember: ['#3c120d', '#ff5930', '#ffe5c8'],
  pilot: ['#0d2428', '#318184', '#c4faff'],
  mender: ['#142139', '#2b6c93', '#cce6ff'],
  warden: ['#01273b', '#19ceee', '#dcffff'],
  bolt: ['#212323', '#abb7bc', '#fffade'],
}
export class OperatorPaint {
  readonly panel = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x343c42, shininess: 32 })
  readonly cloth = fabric(true)
  readonly led = new T.MeshBasicMaterial({ vertexColors: true })
  readonly visor: T.MeshMatcapMaterial
  readonly patch: T.MeshPhongMaterial
  constructor(role: Role, detail = true) {
    this.cloth.vertexColors = true
    if (detail) {
      // CC0 woven cotton normal map by Rob Tuytel. The runtime never requests
      // resources from the author site. The file is packed into the portable HTML.
      const normalMap = new T.TextureLoader().load(art('operator-weave'))
      normalMap.wrapS = normalMap.wrapT = T.RepeatWrapping
      normalMap.repeat.set(2, 1)
      this.cloth.normalMap = normalMap
      this.cloth.normalScale.set(0.46, 0.46)
    }
    const [low, mid, high] = glass[role]
    const matcap = paint(256, 256, (c) => {
      const g = c.createLinearGradient(104, 0, 155, 256)
      for (const [s, color] of [
        [0, low],
        [0.15, mid],
        [0.4, high],
        [0.45, mid],
        [0.57, mid],
        [0.59, low],
        [0.76, low],
        [0.89, mid],
        [1, low],
      ] as const)
        g.addColorStop(s, color)
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
      const rnd = seeded(558)
      c.fillStyle = low + 'c4'
      for (let x = 0; x < 256; ) {
        const h = 3 + rnd() * 12
        c.fillRect(x, 183 - x * 0.205 - h, 8, h + 8)
        if (rnd() < 0.3) c.fillRect(x, 146 - x * 0.205, 1.5, 39)
        x += 3 + rnd() * 8
      }
      c.fillStyle = '#ffffffb0'
      c.rotate(-0.31)
      c.fillRect(25, 99, 23, 58)
      c.fillRect(52, 99, 5, 58)
      c.fillRect(122, 143, 84, 3)
      const glint = c.createRadialGradient(170, 139, 2, 170, 139, 35)
      glint.addColorStop(0, '#ffffff')
      glint.addColorStop(1, '#ffffff00')
      c.fillStyle = glint
      c.fillRect(132, 100, 82, 82)
    })
    this.visor = new T.MeshMatcapMaterial({ matcap, vertexColors: true })
    const tag = paint(256, 80, (c) => {
      c.fillStyle = '#152129'
      c.fillRect(0, 0, 256, 80)
      c.fillStyle = operators[role].color
      for (let i = 0; i < 3; i++) {
        c.fillRect(14, 12 + i * 20, 12 + i * 10, 11)
      }
      c.fillStyle = '#f7f4ec'
      c.font = 'bold 45px Arial'
      c.textBaseline = 'middle'
      c.fillText(operators[role].en, 62, 41, 181)
    })
    this.patch = new T.MeshPhongMaterial({ map: tag, specular: 0x101214 })
  }
  dispose() {
    this.cloth.map?.dispose()
    this.cloth.normalMap?.dispose()
    this.visor.matcap?.dispose()
    this.patch.map?.dispose()
    for (const m of [this.cloth, this.panel, this.led, this.visor, this.patch]) m.dispose()
  }
}
