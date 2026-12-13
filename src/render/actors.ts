import * as T from 'three'
import { Squad } from './squad'
import { exit, patrols } from '../game/harbor'
import type { GameEvent, Raid } from '../game/simulation'
import {
  Batch,
  HALF,
  dark,
  orange,
  paint,
  shadowMat,
  steel,
  surface,
  v,
  white,
  yellow,
  type Palette,
} from './geometry'

function droneModel(m: Palette) {
  const b = new Batch(m),
    g = new T.Group()
  b.part('round', [0, 0, 0], [0.9, 0.49, 0.76], dark, 'metal')
  b.part('round', [0, 0.09, 0], [0.98, 0.31, 0.86], 0xd4c7b4, 'metal')
  b.part('round', [0, 0.14, 0], [0.52, 0.34, 0.89], orange, 'metal')
  b.part('round', [0, -0.06, -0.362], [0.69, 0.31, 0.244], 0x1b232d, 'metal')
  b.tube(0, -0.06, -0.493, 0.148, 0.095, 0x242a32, 'flat', [HALF, 0, 0])
  b.tube(0, -0.06, -0.55, 0.104, 0.038, 0xff322a, 'lit', [HALF, 0, 0])
  b.tube(0, -0.06, -0.58, 0.06, 0.034, 0xffbea3, 'lit', [HALF, 0, 0])
  for (const s of [-1, 1]) {
    b.box(0.24 * s, -0.08, -0.485, 0.12, 0.039, 0.032, 0xff5a35, 'lit')
    b.beam([s * 0.34, 0.05, 0], [s * 0.76, 0.19, 0], 0.122, steel)
    b.tube(s * 0.78, 0.205, 0, 0.355, 0.117, 0x24313a)
    b.tube(s * 0.78, 0.268, 0, 0.305, 0.018, 0x0d1a23)
    b.tube(s * 0.78, 0.275, 0, 0.093, 0.138, orange)
    b.tube(s * 0.78, 0.147, 0, 0.28, 0.079, 0x4d5862)
    b.tube(s * 0.78, 0.104, 0, 0.18, 0.035, 0xff502f, 'lit')
    b.beam([s * 0.23, -0.2, 0.16], [s * 0.37, -0.36, 0.2], 0.06, steel)
    b.box(s * 0.37, -0.362, 0.1, 0.072, 0.052, 0.34, dark)
  }
  b.flush(g, false)
  const hit = new T.Mesh(
    new T.SphereGeometry(0.65, 10, 8),
    new T.MeshBasicMaterial({
      color: 0xffdeb2,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    })
  )
  hit.name = 'flash'
  g.add(hit)
  for (const s of [-1, 1]) {
    const rotor = new T.Group()
    rotor.name = s === 1 ? 'r' : 'l'
    rotor.position.set(s * 0.78, 0.305, 0)
    b.box(0, 0, 0, 0.61, 0.021, 0.062, steel)
    b.box(0, 0, 0, 0.062, 0.021, 0.61, steel)
    b.flush(rotor, false)
    g.add(rotor)
  }
  return g
}
function salvage(m: Palette) {
  const b = new Batch(m),
    g = new T.Group()
  b.part('round', [0, 0.212, 0], [0.708, 0.381, 0.529], 0x383148, 'rubber')
  b.part('round', [0, 0.347, 0], [0.756, 0.135, 0.536], 0x674b79, 'metal')
  for (const s of [-1, 1]) {
    b.box(0, 0.228, s * 0.258, 0.451, 0.159, 0.093, 0x171323)
    b.box(0, 0.254, s * 0.313, 0.216, 0.031, 0.015, 0xe991ff, 'lit')
    b.box(s * 0.22, 0.242, 0, 0.077, 0.388, 0.55, dark)
    b.box(s * 0.22, 0.414, 0, 0.071, 0.026, 0.48, 0xe484ff, 'lit')
  }
  b.tube(0, 0.45, 0, 0.141, 0.034, 0xeb92ff, 'lit')
  b.flush(g, false)
  const beacon = new T.Mesh(
    new T.OctahedronGeometry(0.113),
    new T.MeshBasicMaterial({ color: 0xe899ff, wireframe: true })
  )
  beacon.position.y = 0.91
  g.add(beacon)
  return { g, beacon }
}
function caseModels(m: Palette, raid: Raid) {
  const b = new Batch(m),
    closed = new T.Group(),
    open = new T.Group()
  for (const c of raid.boxes) {
    b.box(c.x, 0.07, c.z, 1.17, 0.13, 0.83, dark)
    b.box(c.x, 0.36, c.z, 1.14, 0.51, 0.81, 0x5a6467, 'metal')
    for (const s of [-1, 1]) {
      b.box(c.x, 0.38, c.z + s * 0.405, 0.68, 0.36, 0.022, 0x202d30)
      b.box(c.x, 0.43, c.z + s * 0.425, 0.35, 0.07, 0.05, 0x9da5a5)
      b.box(c.x + s * 0.457, 0.357, c.z, 0.144, 0.55, 0.882, 0xe99e28, 'metal')
      b.box(c.x + s * 0.561, 0.354, c.z, 0.072, 0.45, 0.55, dark)
    }
  }
  b.flush(closed)
  b.part('round', [0, 0.084, 0], [1.21, 0.206, 0.916], yellow, 'metal')
  b.box(0, 0.202, 0, 0.68, 0.038, 0.4, steel)
  for (const s of [-1, 1]) {
    b.box(0.459 * s, 0.1, 0, 0.134, 0.216, 0.924, dark)
    b.box(0, 0.09, 0.465 * s, 0.47, 0.064, 0.024, 0xffde65, 'lit')
    b.box(0.59 * s, 0.093, 0, 0.036, 0.057, 0.43, 0xffde65, 'lit')
  }
  b.box(0, 0.227, 0, 0.37, 0.022, 0.078, 0xffec7a, 'lit')
  b.flush(open, false)
  return { cases: closed, lid: open }
}
function makeExit(m: Palette) {
  const g = new T.Group()
  const b = new Batch(m)
  const ring = new T.Mesh(
    new T.RingGeometry(exit.radius - 0.145, exit.radius, 64),
    new T.MeshBasicMaterial({ color: 0xb9ff34, side: T.DoubleSide })
  )
  ring.rotation.x = -HALF
  ring.position.y = 0.035
  g.add(ring)
  const glow = paint(32, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#acff3800')
    grad.addColorStop(0.73, '#acff381e')
    grad.addColorStop(0.95, '#acff3863')
    grad.addColorStop(1, '#d4ff93da')
    c.fillStyle = grad
    c.fillRect(0, 0, 32, 256)
  })
  const material = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const field = new T.Mesh(new T.CylinderGeometry(exit.radius, exit.radius, 2.4, 64, 1, true), material)
  field.position.y = 1.22
  g.add(field)
  const beam = new T.Mesh(new T.CylinderGeometry(0.62, 0.26, 31, 12, 1, true), material.clone())
  beam.position.set(0, 15.5, -3.32)
  g.add(beam)
  for (const s of [-1, 1]) {
    b.box(s * 3.7, 0.36, 0, 0.57, 0.71, 0.57, steel, 'metal')
    b.tube(s * 3.7, 1.52, 0, 0.096, 2.6, 0xc9ff59, 'lit')
    b.tube(s * 3.7, 2.8, 0, 0.155, 0.38, dark)
    b.tube(s * 3.7, 3.09, 0, 0.12, 0.18, 0xbaff39, 'lit')
  }
  b.box(0, 0.32, -3.32, 1.35, 0.6, 0.83, 0x434b4d, 'metal')
  b.tube(0, 0.79, -3.32, 0.32, 0.32, 0xc7ff46, 'lit')
  b.flush(g, false)
  g.position.set(exit.x, 0, exit.z)
  return { g, material, beam }
}
function objective() {
  const g = new T.Group()
  const core = new T.MeshBasicMaterial({
    color: 0xc1e2ed,
    transparent: true,
    opacity: 0.86,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const floor = new T.Mesh(new T.RingGeometry(0.977, 1, 64), core)
  floor.rotation.x = -HALF
  floor.position.y = 0.049
  g.add(floor)
  const fill = core.clone()
  fill.opacity = 0.098
  const field = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 64, 1, true), fill)
  field.position.y = 0.52
  g.add(field)
  const beacon = new T.Mesh(new T.OctahedronGeometry(1), core)
  beacon.scale.set(0.061, 0.54, 0.061)
  beacon.position.y = 4.59
  g.add(beacon)
  const disc = new T.Mesh(new T.RingGeometry(0.097, 0.122, 32), core)
  disc.rotation.x = -HALF
  disc.position.y = 0.044
  g.add(disc)
  return { g, core, fill, beacon }
}
type Flash = { ray: T.Mesh<T.CylinderGeometry, T.MeshBasicMaterial>; age: number; max: number }
type Spark = { p: T.Vector3; vel: T.Vector3; age: number; color: T.Color }
export class Actors {
  readonly group = new T.Group()
  private squad: Squad
  private objectives = [objective(), objective(), objective()]
  private drones: { model: T.Group; flash: T.Object3D; shadow: T.Mesh; left: T.Object3D; right: T.Object3D }[] =
    []
  private boxes: { lid: T.Group; marker: T.Mesh }[] = []
  private packs: ReturnType<typeof salvage>[] = []
  private extraction: ReturnType<typeof makeExit>
  private rays: Flash[] = []
  private sparks: Spark[] = []
  private cloud: T.Points
  private tracer = 0
  private tmp = v()
  constructor(m: Palette, raid: Raid) {
    this.squad = new Squad(!m.flat.vertexColors)
    this.group.add(this.squad.group)
    for (const o of this.objectives) this.group.add(o.g)
    const { cases, lid } = caseModels(m, raid)
    this.group.add(cases)
    const holo = new T.Mesh(
      new T.OctahedronGeometry(0.121),
      new T.MeshBasicMaterial({ color: 0xffd550, wireframe: true })
    )
    for (const c of raid.boxes) {
      const top = lid.clone(),
        marker = holo.clone()
      top.position.set(c.x, 0.615, c.z)
      marker.position.set(c.x, 1.21, c.z)
      this.boxes.push({ lid: top, marker })
      this.group.add(top, marker)
    }
    if (!raid.battle)
      for (let i = 0; i < 5; i++) {
        const pack = salvage(m)
        this.packs.push(pack)
        this.group.add(pack.g)
      }
    const drone = droneModel(m),
      shadow = shadowMat()
    for (let i = 0; i < patrols.length; i++) {
      const model = drone.clone(),
        floor = surface(this.group, shadow, [0, 0.026, 0], 2.5, 1.44, 0, -HALF)
      this.drones.push({
        model,
        shadow: floor,
        flash: model.getObjectByName('flash')!,
        left: model.getObjectByName('l')!,
        right: model.getObjectByName('r')!,
      })
      this.group.add(model)
    }
    this.extraction = makeExit(m)
    this.group.add(this.extraction.g)
    const rayShape = new T.CylinderGeometry(0.014, 0.016, 1, 5)
    for (let i = 0; i < 32; i++) {
      const ray = new T.Mesh(
        rayShape,
        new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })
      )
      ray.visible = false
      this.rays.push({ ray, age: 0, max: 0.095 })
      this.group.add(ray)
    }
    const points = new T.BufferGeometry()
    const soft = paint(32, 32, (c) => {
      const fill = c.createRadialGradient(16, 16, 0, 16, 16, 16)
      fill.addColorStop(0, '#fff')
      fill.addColorStop(0.4, '#fff9')
      fill.addColorStop(1, '#fff0')
      c.fillStyle = fill
      c.fillRect(0, 0, 32, 32)
    })
    for (const key of ['position', 'color'])
      points.setAttribute(key, new T.BufferAttribute(new Float32Array(144 * 3), 3).setUsage(T.DynamicDrawUsage))
    this.cloud = new T.Points(
      points,
      new T.PointsMaterial({
        size: 0.057,
        map: soft,
        transparent: true,
        vertexColors: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      })
    )
    this.cloud.frustumCulled = false
    this.group.add(this.cloud)
  }
  reset() {
    for (const r of this.rays) {
      r.ray.visible = false
      r.age = 0
    }
    this.sparks = []
  }
  private beam(a: T.Vector3, b: T.Vector3, color: number) {
    const t = this.rays[this.tracer++ % this.rays.length]
    t.age = t.max
    t.ray.visible = true
    t.ray.material.color.set(color)
    t.ray.position.addVectors(a, b).multiplyScalar(0.5)
    t.ray.scale.y = a.distanceTo(b)
    t.ray.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, this.tmp.subVectors(b, a).normalize())
  }
  private burst(pos: T.Vector3, n: number, color: number) {
    for (let i = 0; i < n; i++) {
      if (this.sparks.length >= 144) this.sparks.shift()
      this.sparks.push({
        p: pos.clone(),
        vel: v(Math.random() * 6 - 3, Math.random() * 5 - 1, Math.random() * 6 - 3),
        age: 0.12 + Math.random() * (n > 10 ? 0.43 : 0.14),
        color: new T.Color(i % 4 ? color : white),
      })
    }
  }
  event(e: GameEvent, r: Raid, camera: T.Camera) {
    if (e.trace) {
      const { from, to, friendly } = e.trace
      this.beam(v(from.x, from.y, from.z), v(to.x, to.y, to.z), friendly ? 0x56dcff : 0xff5937)
    }
    if (e.impact) {
      const end = v(e.impact.x, e.impact.y, e.impact.z)
      const origin = v(0.27, -0.24, -0.86).applyQuaternion(camera.quaternion).add(camera.position)
      this.beam(origin, end, r.device === 'echo' ? 0xc9ff54 : 0xff9933)
      if (origin.distanceTo(end) < 39) this.burst(end, 6, 0xffd866)
    }
    if (e.drone) {
      const src = v(e.drone.x, e.drone.y, e.drone.z)
      if (e.sound === 'destroy') this.burst(src, 34, 0xff8b28)
      else this.beam(src, v(r.viewpoint.x, r.eyes - 0.29, r.viewpoint.z), 0xff451e)
    }
  }
  tick(r: Raid, dt: number, camera: T.Camera, height: number) {
    this.squad.tick(r, camera, height)
    this.extraction.g.visible = !r.battle
    this.extraction.g.position.set(r.evacuation.x, 0, r.evacuation.z)
    for (const [i, o] of this.objectives.entries()) {
      const z = r.battle?.zones[i]
      o.g.visible = !!z && !!r.battle?.open(i)
      if (!z || !o.g.visible) continue
      o.g.position.set(z.x, 0, z.z)
      o.g.scale.set(z.radius, 1, z.radius)
      o.beacon.rotation.y = r.time * 1.8
      o.beacon.position.y = 4.59 + 0.14 * Math.sin(r.time * 2.5)
      o.core.color.setHex(
        z.contested ? 0xffbd49 : z.owner === null ? 0xe9f1f3 : z.owner === r.team ? 0x4dc8ff : 0xff644d
      )
      o.fill.color.copy(o.core.color)
      o.fill.opacity = 0.085 + 0.04 * Math.sin(r.time * 4)
    }
    for (const [idx, b] of this.boxes.entries()) {
      const c = r.boxes[idx]
      b.lid.rotation.x = c.opened ? 1.21 : 0
      b.lid.position.set(c.x, c.opened ? 1.04 : 0.615, c.z - (c.opened ? 0.33 : 0))
      b.marker.visible = !c.opened
      b.marker.rotation.y = r.time * 1.6
      b.marker.position.y = 1.18 + 0.084 * Math.sin(r.time * 3 + idx)
    }
    for (const [idx, item] of this.packs.entries()) {
      const pos = r.packs[idx]
      item.g.visible = !!pos
      if (!pos) continue
      item.g.position.set(pos.x, 0, pos.z)
      item.beacon.position.y = 0.91 + 0.084 * Math.sin(r.time * 3 + idx)
      item.beacon.rotation.y = r.time * 1.9
    }
    for (const [idx, g] of this.drones.entries()) {
      const d = r.drones[idx]
      g.model.visible = g.shadow.visible = !!d?.hp
      if (!g.model.visible) continue
      g.model.position.set(d.x, d.y, d.z)
      g.model.rotation.set(
        0.034 * Math.sin(r.time * 2.5 + idx),
        -d.heading,
        0.072 * Math.cos(r.time * 2 + idx),
        'YXZ'
      )
      g.left.rotation.y = r.time * 38
      g.right.rotation.y = -r.time * 38
      g.shadow.position.set(d.x, 0.025, d.z)
      g.flash.visible = d.flash > 0.056
    }
    this.extraction.material.opacity = 0.72 + 0.22 * Math.sin(r.time * 3)
    this.extraction.beam.material.opacity = 0.9 + 0.1 * Math.sin(r.time * 5)
    for (const t of this.rays)
      if (t.age > 0) {
        t.ray.material.opacity = t.age / t.max
        t.age -= dt
        t.ray.visible = t.age > 0
      }
    const g = this.cloud.geometry
    const pos = g.getAttribute('position'),
      colors = g.getAttribute('color')
    this.sparks = this.sparks.filter((s) => s.age > 0)
    this.sparks.forEach((s, i) => {
      s.age -= dt
      s.p.addScaledVector(s.vel, dt)
      s.vel.y -= dt * 9.8
      const k = Math.min(1, Math.max(s.age * 8, 0))
      pos.setXYZ(i, s.p.x, s.p.y, s.p.z)
      colors.setXYZ(i, s.color.r * k, s.color.g * k, s.color.b * k)
    })
    this.cloud.visible = this.sparks.length > 0
    pos.needsUpdate = colors.needsUpdate = true
    g.setDrawRange(0, this.sparks.length)
  }
}
