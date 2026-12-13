import { rescueWindow } from '../game/catalog'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Bot } from '../game/bots'
import { respawnDelay } from '../game/frontline'
import { distance, visible } from '../game/harbor'
import type { Role, Loadout } from '../game/catalog'
import type { Raid } from '../game/simulation'
import { fabric, uniformShapes, uniforms } from './uniform'
import { v, up, HALF, shadowMat, type Vec } from './geometry'

/** One stream per primitive for the entire animated squad. A small CPU
 * triangle stream handles old GLES drivers without instancing. */
class Stream {
  private instances?: T.InstancedMesh
  private vertices?: T.BufferGeometry
  private n = 0
  private matrix = new T.Matrix3()
  private color = new T.Color()
  private count = 0
  private indexCount = 0
  private source!: Float32Array
  private normals!: Float32Array
  private output!: Float32Array
  private outputNormal!: Float32Array
  private outputColor!: Float32Array
  constructor(
    group: T.Group,
    shape: T.BufferGeometry,
    private capacity: number,
    mat: T.Material,
    hardware: boolean
  ) {
    if (hardware) {
      const mesh = (this.instances = new T.InstancedMesh(shape, mat, capacity))
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0, new T.Color())
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      group.add(mesh)
    } else {
      const g = (this.vertices = new T.BufferGeometry())
      // Older WebViews may not expose hardware instancing. Keep one
      // indexed mesh for each stream and transform each unique vertex once.
      this.source = shape.getAttribute('position').array as Float32Array
      this.normals = shape.getAttribute('normal').array as Float32Array
      this.count = shape.getAttribute('position').count
      const size = capacity * this.count
      this.indexCount = shape.index?.count ?? this.count
      if (size > 65535) throw new Error('16-bit actor vertex limit exceeded')
      const indices = new Uint16Array(capacity * this.indexCount)
      for (let k = 0; k < capacity; k++)
        for (let i = 0; i < this.indexCount; i++) {
          indices[k * this.indexCount + i] = k * this.count + (shape.index?.getX(i) ?? i)
        }
      g.setIndex(new T.BufferAttribute(indices, 1))
      const stream = (key: string) => {
        const array = new Float32Array(size * 3)
        g.setAttribute(key, new T.BufferAttribute(array, 3).setUsage(T.DynamicDrawUsage))
        return array
      }
      this.output = stream('position')
      this.outputNormal = stream('normal')
      this.outputColor = stream('color')
      if (mat instanceof T.MeshBasicMaterial && mat.map) {
        const uv = new Float32Array(size * 2)
        for (let k = 0; k < capacity; k++) uv.set(shape.getAttribute('uv').array, k * this.count * 2)
        g.setAttribute('uv', new T.BufferAttribute(uv, 2))
      }
      const m = mat.clone()
      m.vertexColors = true
      const mesh = new T.Mesh(g, m)
      mesh.frustumCulled = false
      group.add(mesh)
    }
  }
  add(matrix: T.Matrix4, tint: number) {
    this.color.setHex(tint)
    if (this.instances) {
      if (this.n >= this.capacity) return
      this.instances.setMatrixAt(this.n, matrix)
      this.instances.setColorAt(this.n++, this.color)
    } else {
      if (this.n >= this.capacity) return
      const p = this.source,
        o = this.output,
        a = matrix.elements
      const n = this.normals,
        b = this.matrix.getNormalMatrix(matrix).elements,
        d = this.outputNormal
      const colors = this.outputColor,
        tint = this.color
      let j = this.n++ * this.count * 3
      for (let i = 0; i < p.length; i += 3, j += 3) {
        const x = p[i],
          y = p[i + 1],
          z = p[i + 2]
        o[j] = x * a[0] + y * a[4] + z * a[8] + a[12]
        o[j + 1] = x * a[1] + y * a[5] + z * a[9] + a[13]
        o[j + 2] = x * a[2] + y * a[6] + z * a[10] + a[14]
        const nx = n[i],
          ny = n[i + 1],
          nz = n[i + 2]
        d[j] = nx * b[0] + ny * b[3] + nz * b[6]
        d[j + 1] = nx * b[1] + ny * b[4] + nz * b[7]
        d[j + 2] = nx * b[2] + ny * b[5] + nz * b[8]
        colors[j] = tint.r
        colors[j + 1] = tint.g
        colors[j + 2] = tint.b
      }
    }
  }
  flush() {
    if (this.instances) {
      this.instances.count = this.n
      if (this.n) {
        const matrix = this.instances.instanceMatrix,
          tint = this.instances.instanceColor!
        matrix.clearUpdateRanges()
        matrix.addUpdateRange(0, this.n * 16)
        tint.clearUpdateRanges()
        tint.addUpdateRange(0, this.n * 3)
        matrix.needsUpdate = tint.needsUpdate = true
      }
    } else {
      this.vertices!.setDrawRange(0, this.n * this.indexCount)
      if (!this.n) {
        return
      }
      for (const attr of Object.values(this.vertices!.attributes)) {
        if (attr instanceof T.BufferAttribute && attr.usage === T.DynamicDrawUsage) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, this.n * this.count * attr.itemSize)
          attr.needsUpdate = true
        }
      }
    }
    this.n = 0
  }
}
const black = 0x121a21,
  webbing = 0x272f34,
  grey = 0x596067
type Pose = Pick<
  Bot,
  | 'hp'
  | 'respawn'
  | 'jam'
  | 'guard'
  | 'flash'
  | 'role'
  | 'walk'
  | 'moving'
  | 'running'
  | 'offset'
  | 'x'
  | 'z'
  | 'heading'
  | 'target'
  | 'beam'
>
export class Squad {
  readonly group = new T.Group()
  private box: Stream
  private limb: Stream
  private hard: Stream
  private jacket: Stream
  private helmet: Stream
  private soft: Stream
  private light: Stream
  private shadow: Stream
  private frustum = new T.Frustum()
  private projection = new T.Matrix4()
  private bounds = new T.Sphere(v(), 1.25)
  private root = new T.Object3D()
  private piece = new T.Object3D()
  private transform = new T.Matrix4()
  private diff = v()
  private temp = v()
  constructor(
    private fast: boolean,
    single = false
  ) {
    const lit = new T.MeshPhongMaterial({ specular: 0x243039, shininess: 12 })
    const cube = new T.BoxGeometry()
    const bevel = fast ? new RoundedBoxGeometry(1, 1, 1, 1, 0.19) : cube
    const shapes = uniformShapes(fast),
      textile = fabric(fast)
    const limit = (n: number) => (single ? Math.min(n, 80) : n)
    this.box = new Stream(this.group, cube, limit(fast ? 3600 : 2400), lit, fast)
    this.hard = new Stream(this.group, bevel, limit(fast ? 3840 : 2180), lit, fast)
    this.limb = new Stream(this.group, shapes.limb, limit(780), textile, fast)
    this.jacket = new Stream(this.group, shapes.jacket, limit(134), textile, fast)
    this.helmet = new Stream(this.group, shapes.helmet, limit(fast ? 220 : 84), lit, fast)
    this.soft = new Stream(this.group, shapes.soft, limit(fast ? 1250 : 840), textile, fast)
    this.light = new Stream(this.group, cube, limit(920), new T.MeshBasicMaterial(), fast)
    this.shadow = new Stream(this.group, new T.PlaneGeometry(), 64, shadowMat(), fast)
  }
  private part(
    stream: Stream,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    rx = 0,
    rz = 0,
    ry = 0
  ) {
    const p = this.piece
    p.position.set(x, y, z)
    p.scale.set(w, h, d)
    p.rotation.set(rx, ry, rz, 'YXZ')
    p.updateMatrix()
    stream.add(this.transform.multiplyMatrices(this.root.matrix, p.matrix), color)
  }
  private segment(a: Vec, b: Vec, r: number, tint: number, depth = r, stream = this.limb) {
    const p = this.piece
    this.diff.set(...b).sub(this.temp.set(...a))
    p.position.copy(this.temp).addScaledVector(this.diff, 0.5)
    p.scale.set(r, this.diff.length(), depth)
    p.quaternion.setFromUnitVectors(up, this.diff.normalize())
    p.updateMatrix()
    stream.add(this.transform.multiplyMatrices(this.root.matrix, p.matrix), tint)
  }
  private agent(
    b: Pose,
    time: number,
    dist: number,
    friend: boolean,
    helping: boolean,
    kit?: Loadout,
    delay = respawnDelay,
    pixels = Infinity
  ) {
    const down = b.hp <= 0
    const pose = down ? Math.min(1, Math.max(0, delay - b.respawn) * 2.6) : helping ? 0.65 : 0
    const kneel = pose * pose * (3 - 2 * pose)
    const stripe = down
      ? 0x515f65
      : helping
        ? 0x68ffb5
        : b.jam > 0
          ? 0xf3d071
          : b.guard > 0
            ? 0xeefcff
            : friend
              ? 0x4bcaff
              : 0xff634c
    const [base, lining, pants, accent] = uniforms[b.role]
    const coat = !down && b.flash > 0.065 ? 0xffffff : base
    const plate =
      !down && b.flash > 0.065
        ? 0xf8bf8f
        : kit?.suit === 'seal'
          ? 0x425960
          : kit?.suit === 'shell'
            ? 0x445357
            : friend
              ? 0x283e4d
              : 0x583b36
    const heavy = b.role === 'warden' || b.role === 'bolt' || kit?.suit === 'shell'
    const { box, light } = this
    const hard = dist < 19 ? this.hard : box
    const small = pixels < (this.fast ? 35 : 48)
    // Keep the small CPU stream well below its 16-bit vertex limit, even
    // if every participant is visible near the camera simultaneously.
    const detail = pixels >= 60 && dist < (this.fast ? 24 : 12),
      fine = pixels >= 112 && dist < 12 && (this.fast || !!kit)
    const rounded = dist < (this.fast ? 26 : 8) ? this.soft : hard
    const hood = b.role === 'vanguard'
    const scout = b.role === 'kite' || b.role === 'drift'
    const close = this.fast && fine && !kit && pixels >= 145
    const covered = hood || b.role === 'warden' || b.role === 'bolt'
    const hair = b.role === 'mender' ? 0x74675d : b.role === 'kite' ? 0x8c6442 : 0x211c21
    const complexion =
      b.role === 'ember' ? 0x784833 : b.role === 'drift' || b.role === 'mender' ? 0xac7958 : 0xdba98a
    const gloves = 0x192229
    const root = this.root
    const phase = b.walk
    const stride = b.moving
    const running = b.running && stride > 0.5
    const cycle = Math.cos(phase)
    const bob =
      (0.024 * Math.abs(cycle) - 0.027) * stride -
      0.025 * (running ? 1 : 0) +
      0.006 * Math.sin(time * 2 + b.offset)
    const hip = 0.92 + bob - 0.41 * kneel,
      chest = hip + 0.333,
      head = hip + 0.728
    const lean = (running ? -0.092 : -0.046) - kneel * 0.115
    root.position.set(b.x, 0, b.z)
    root.rotation.y = -b.heading
    root.updateMatrix()
    this.part(this.shadow, 0, 0.019, 0, 1.52, 1.21, 1, 0xffffff, -HALF)
    // Heel and knee follow separate arcs. The planted foot stays on the deck.
    for (const sign of [-1, 1]) {
      const forward = cycle * sign * stride * (running ? 0.388 : 0.294)
      const lift = Math.max(0, sign * Math.sin(phase)) * stride * (running ? 0.234 : 0.154)
      const top: Vec = [sign * 0.104, hip - 0.009, 0]
      const foot: Vec = [sign * 0.143, 0.125 + lift, forward + sign * 0.083]
      const a = (top[1] - foot[1]) * 0.5
      const bend = Math.sqrt(Math.max(0.003, 0.394 * 0.394 - a * a - foot[2] * foot[2] * 0.25))
      const knee: Vec = [sign * 0.151, (top[1] + foot[1]) * 0.5 - 0.01, foot[2] * 0.5 - bend]
      if (kneel) {
        const tuck = sign === -1
        foot[2] += ((tuck ? 0.34 : -0.326) - foot[2]) * kneel
        knee[1] += ((tuck ? 0.116 : 0.487) - knee[1]) * kneel
        knee[2] += ((tuck ? -0.056 : -0.385) - knee[2]) * kneel
      }
      const legs = small ? box : this.limb
      this.segment(top, knee, 0.218, pants, 0.235, legs)
      this.segment(knee, foot, 0.169, pants, 0.204, legs)
      if (small && pixels < 27) continue
      this.part(
        small ? box : hard,
        foot[0],
        foot[1] - 0.038,
        foot[2] - 0.065,
        0.165,
        0.14,
        0.308,
        black,
        lift * 0.98,
        -sign * 0.042,
        -sign * 0.13
      )
      if (detail) {
        this.part(rounded, knee[0], knee[1], knee[2], 0.187, 0.21, 0.205, webbing)
        this.part(hard, knee[0], knee[1] - 0.012, knee[2] - 0.082, 0.152, 0.17, 0.073, plate, -0.16)
        this.part(hard, sign * 0.221, knee[1] + 0.197, knee[2] * 0.45, 0.083, 0.184, 0.165, coat)
        this.part(
          box,
          foot[0],
          foot[1] - 0.097,
          foot[2] - 0.062,
          0.166,
          0.054,
          0.3,
          0x0b1014,
          lift * 0.98,
          0,
          -sign * 0.13
        )
        if (fine) {
          this.part(hard, sign * 0.229, knee[1] + 0.255, knee[2] * 0.45, 0.088, 0.052, 0.175, black)
          this.part(hard, sign * 0.224, knee[1] + 0.137, knee[2] * 0.47, 0.092, 0.035, 0.145, plate)
          this.part(hard, knee[0], knee[1] + 0.014, knee[2] - 0.114, 0.117, 0.065, 0.025, grey)
          this.part(hard, foot[0], foot[1] + 0.072, foot[2] - 0.012, 0.171, 0.171, 0.184, black, lift)
          this.part(box, foot[0], foot[1] + 0.132, foot[2] - 0.026, 0.17, 0.031, 0.18, plate, lift)
        }
      }
    }
    const forwardLean = lean - 0.014 * stride * Math.sin(phase)
    // At long range a full figure can occupy fewer pixels than a single
    // boot in the foreground. Keep the same animated joints, team lights,
    // equipment, silhouette and casualty pose with fewer moving pieces.
    if (small) {
      this.part(box, 0, chest - 0.06, forwardLean, heavy ? 0.5 : 0.45, 0.74, 0.36, coat, -0.122)
      this.part(box, 0, chest + 0.02, lean - 0.095, 0.422, 0.446, 0.264, plate, -0.124)
      this.part(box, 0, chest + 0.02, lean + 0.212, 0.35, 0.46, 0.225, webbing, -0.14)
      this.part(light, 0, chest + 0.08, lean + 0.337, 0.218, 0.055, 0.031, stripe)
      this.part(box, 0, head, lean - 0.076, 0.282, 0.328, 0.305, black, -0.04)
      this.part(box, 0, head + 0.084, lean - 0.07, heavy || hood ? 0.353 : 0.31, 0.211, 0.364, coat)
      this.part(light, 0, head + 0.005, lean - 0.242, 0.241, 0.056, 0.036, stripe)
      const raised = b.target !== -2 && !down && !helping
      const h = chest + (raised ? 0.07 : -0.05) - 0.14 * kneel
      for (const s of [-1, 1]) {
        const elbow: Vec = [s * 0.324, h - 0.122, lean - (s === 1 ? 0.131 : 0.202)]
        this.segment([s * 0.253, chest + 0.174, lean], elbow, 0.192, coat, 0.197, box)
        this.segment(elbow, [s * 0.09, h - 0.026, lean - (s === 1 ? 0.36 : 0.531)], 0.154, webbing, 0.162, box)
      }
      if (!down && !helping) {
        this.part(box, 0, h, lean - 0.447, 0.168, 0.15, 0.504, black, raised ? 0 : -0.14)
        this.part(light, 0, h, lean - 0.7, 0.089, 0.086, 0.016, b.beam > 0 ? 0xffffff : stripe)
      }
      return
    }
    this.part(rounded, 0, hip, 0.018, 0.426, 0.271, 0.289, webbing)
    this.part(
      !this.fast && dist > 16 ? box : this.jacket,
      0,
      chest,
      forwardLean,
      heavy ? 0.494 : 0.46,
      0.598,
      0.348,
      coat,
      -0.149
    )
    this.part(hard, 0, chest + 0.021, lean - 0.073, heavy ? 0.44 : 0.387, 0.425, 0.254, plate, -0.123)
    this.part(hard, 0, chest + 0.04, lean + 0.218, 0.332, 0.451, 0.222, webbing, -0.14)
    this.part(light, 0, chest + 0.025, lean + 0.34, 0.172, 0.032, 0.017, stripe)
    this.part(rounded, 0, chest + 0.239, lean - 0.036, 0.365, 0.17, 0.345, lining, -0.08)
    // Separate collar, breathing mask, face guard and outer headwear.
    const hx = lean - 0.086
    this.part(rounded, 0, head, hx, 0.254, 0.29, 0.289, close && !covered ? complexion : black, 0.043)
    this.part(
      !this.fast && dist > 14 ? hard : this.helmet,
      0,
      head + (hood ? 0.058 : scout ? 0.09 : 0.085),
      hx + 0.012,
      hood ? 0.34 : heavy ? 0.332 : 0.298,
      hood ? 0.273 : scout ? 0.148 : 0.201,
      hood ? 0.356 : heavy ? 0.36 : 0.335,
      close && !covered && b.role !== 'kite' ? hair : coat,
      -0.06
    )
    const lens =
      b.role === 'vanguard' ? 0xffa437 : b.role === 'bolt' ? 0xcfdce3 : b.role === 'warden' ? 0x4cdbfb : stripe
    if (!detail) this.part(light, 0, head + 0.014, hx - 0.15, 0.215, 0.049, 0.038, lens)
    if (detail) {
      if (hood) this.part(rounded, 0, head - 0.041, hx + 0.063, 0.341, 0.355, 0.274, coat, 0.08)
      if (b.role === 'kite' || b.role === 'bolt')
        this.part(hard, 0, head + 0.055, hx - 0.14, 0.263, 0.027, 0.158, coat, -0.137)
      if (b.role === 'ember') this.part(rounded, 0, head + 0.133, hx + 0.117, 0.153, 0.156, 0.169, hair)
      this.part(hard, 0, head + 0.003, hx - 0.123, 0.228, 0.1, 0.088, black, 0.02)
      this.part(
        rounded,
        0,
        head - 0.074,
        hx - 0.12,
        0.179,
        0.126,
        0.135,
        covered || b.role === 'ember' ? webbing : lining,
        0.27
      )
      if (close) {
        // The lit arm bands remain team colours. Use silhouette and material
        // for profession-specific details so a red jacket is never an ID.
        if (!covered) {
          this.part(rounded, 0, head - 0.019, hx + 0.083, 0.267, 0.292, 0.206, hair)
          if (b.role === 'kite')
            for (let i = 0; i < 5; i++)
              this.part(
                rounded,
                0.138 + 0.014 * Math.cos(i * 3),
                head - 0.066 - i * 0.048,
                hx + 0.132,
                0.064,
                0.092,
                0.065,
                i % 2 ? 0xc19462 : hair
              )
          if (b.role === 'pilot')
            for (const j of [-1, 1])
              this.part(rounded, j * 0.119, head - 0.05, hx + 0.057, 0.088, 0.289, 0.23, hair, -0.09)
          if (b.role === 'ember') this.part(hard, 0, head + 0.086, hx - 0.144, 0.216, 0.045, 0.044, accent)
        }
        if (b.role === 'warden') {
          this.part(rounded, 0.048, head - 0.142, hx - 0.202, 0.079, 0.191, 0.079, black, 0.51, -0.52)
          this.part(rounded, 0.118, head - 0.212, hx - 0.212, 0.141, 0.086, 0.081, webbing, 0.04, 0.51)
        }
        for (const j of [-1, 1]) {
          this.part(hard, j * 0.107, chest + 0.161, lean + 0.312, 0.048, 0.178, 0.095, lining)
          this.part(box, j * 0.104, chest + 0.223, lean + 0.361, 0.065, 0.028, 0.021, accent)
          if (heavy) {
            this.part(
              hard,
              j * 0.271,
              chest + 0.188,
              lean - 0.013,
              0.207,
              0.127,
              0.233,
              plate,
              -0.083,
              -j * 0.21
            )
            this.part(box, j * 0.291, chest + 0.216, lean - 0.027, 0.118, 0.083, 0.241, coat, -0.083, -j * 0.21)
          } else if (!covered) {
            this.part(
              hard,
              j * 0.127,
              chest + 0.191,
              lean - 0.144,
              0.041,
              0.126,
              0.109,
              lining,
              -0.48,
              -j * 0.17
            )
          }
        }
      }
      for (const s of [-1, 1]) {
        this.part(
          light,
          s * 0.049,
          head + 0.011,
          hx - 0.166,
          0.096,
          0.044,
          0.032,
          lens,
          0.02,
          -s * 0.055,
          -s * 0.19
        )
        if (fine) {
          this.part(
            light,
            s * 0.053,
            head + 0.027,
            hx - 0.182,
            0.064,
            0.008,
            0.016,
            0xffefce,
            0.02,
            -s * 0.055,
            -s * 0.19
          )
          this.part(hard, s * 0.028, head - 0.075, hx - 0.178, 0.035, 0.098, 0.014, black, 0.27)
          this.part(box, s * 0.069, head - 0.062, hx - 0.15, 0.04, 0.052, 0.046, grey, 0.25, 0, -s * 0.47)
        }
      }
      if (b.role === 'warden' || b.role === 'bolt') {
        this.part(hard, 0, head + 0.089, hx - 0.15, 0.104, 0.083, 0.065, black)
        this.part(light, 0, head + 0.09, hx - 0.185, 0.065, 0.037, 0.024, b.role === 'bolt' ? 0xffdf85 : stripe)
      }
      if (fine) {
        this.part(hard, 0, chest + 0.115, lean + 0.338, 0.269, 0.138, 0.066, plate, -0.125)
        this.part(box, 0, chest + 0.129, lean + 0.377, 0.102, 0.024, 0.016, stripe)
        this.part(hard, 0, chest - 0.09, lean + 0.36, 0.242, 0.124, 0.059, black, -0.125)
        for (let i = 0; i < 3; i++)
          this.part(box, 0, chest - 0.068 - i * 0.032, lean + 0.39, 0.175, 0.009, 0.018, webbing)
        if (b.role !== 'pilot' && b.role !== 'mender')
          for (let i = 0; i < 3; i++)
            this.part(box, 0, chest + 0.088 - i * 0.044, lean - 0.224, 0.297, 0.026, 0.033, black, -0.123)
      }
      this.part(box, 0, chest + 0.132, lean - 0.239, 0.253, 0.032, 0.035, stripe)
      this.part(hard, 0, hip + 0.061, 0.005, 0.44, 0.097, 0.322, black)
      this.part(box, 0, hip + 0.06, -0.176, 0.1, 0.063, 0.023, grey)
      for (const k of [-1, 0, 1]) {
        this.part(hard, k * 0.115, chest - 0.069, lean - 0.205, 0.1, 0.148, 0.074, webbing, -0.085)
        if (fine) {
          this.part(hard, k * 0.115, chest - 0.025, lean - 0.234, 0.095, 0.051, 0.031, black, -0.085)
          this.part(box, k * 0.115, chest - 0.05, lean - 0.245, 0.027, 0.025, 0.031, grey)
        }
      }
      this.part(hard, 0.131, chest + 0.073, lean + 0.359, 0.061, 0.204, 0.067, black)
      this.part(box, 0.13, chest + 0.354, lean + 0.34, 0.014, 0.39, 0.024, black, -0.08)
      if (b.role === 'pilot' || b.role === 'mender') {
        this.part(box, 0, chest - 0.063, lean + 0.402, 0.128, 0.041, 0.018, 0xf5ece3)
        this.part(box, 0, chest - 0.063, lean + 0.402, 0.04, 0.14, 0.019, 0xf5ece3)
      }
    }
    if (kit) {
      if (kit.helmet !== 'cap') {
        const abyss = kit.helmet === 'abyss'
        this.part(
          this.helmet,
          0,
          head + 0.093,
          hx + 0.013,
          abyss ? 0.392 : 0.362,
          0.227,
          0.41,
          abyss ? 0x183a4a : 0x515a4c,
          -0.065
        )
        for (const side of [-1, 1]) {
          this.part(hard, side * 0.174, head + 0.02, hx - 0.027, 0.067, 0.141, 0.175, webbing)
          this.part(light, side * 0.205, head + 0.03, hx - 0.041, 0.012, 0.031, 0.073, stripe)
        }
        if (abyss) {
          this.part(hard, 0, head - 0.054, hx - 0.159, 0.234, 0.145, 0.098, plate, 0.18)
          this.part(light, 0, head + 0.013, hx - 0.194, 0.227, 0.049, 0.021, 0x6df5ff)
        }
      }
      if (kit.suit !== 'weave') {
        for (const side of [-1, 1]) {
          this.part(
            hard,
            side * 0.296,
            chest + 0.202,
            lean - 0.02,
            heavy ? 0.21 : 0.146,
            0.136,
            0.257,
            plate,
            -0.1,
            side * 0.33
          )
          this.part(hard, side * 0.246, chest - 0.047, lean, 0.073, 0.192, 0.224, plate)
          if (heavy) this.part(hard, side * 0.214, hip - 0.172, 0.003, 0.111, 0.214, 0.197, plate, 0.17)
        }
      }
      if (kit.bag !== 'scout') {
        const bulk = kit.bag === 'cargo'
        this.part(
          hard,
          0,
          chest + 0.035,
          lean + 0.367,
          bulk ? 0.409 : 0.351,
          bulk ? 0.601 : 0.505,
          bulk ? 0.235 : 0.137,
          bulk ? 0x615747 : 0x30473f,
          -0.107
        )
        this.part(hard, 0, chest - 0.032, lean + (bulk ? 0.497 : 0.457), 0.267, 0.257, 0.073, webbing, -0.107)
        for (const side of [-1, 1]) {
          this.part(
            hard,
            side * 0.123,
            chest + 0.061,
            lean + (bulk ? 0.502 : 0.467),
            0.024,
            0.396,
            0.029,
            black,
            -0.107
          )
          this.part(
            hard,
            side * 0.2,
            chest + 0.003,
            lean + 0.351,
            0.124,
            bulk ? 0.275 : 0.222,
            0.153,
            plate,
            -0.107
          )
          this.part(
            light,
            side * 0.123,
            chest + 0.113,
            lean + (bulk ? 0.519 : 0.484),
            0.029,
            0.041,
            0.019,
            stripe,
            -0.107
          )
        }
        if (bulk) this.part(hard, 0, chest + 0.304, lean + 0.324, 0.46, 0.151, 0.174, 0x53533f)
      }
      if (kit.vest === 'aid') {
        this.part(hard, 0, chest + 0.05, lean - 0.244, 0.21, 0.141, 0.065, 0xae483e)
        this.part(box, 0, chest + 0.05, lean - 0.281, 0.102, 0.026, 0.017, 0xffffff)
        this.part(box, 0, chest + 0.05, lean - 0.281, 0.026, 0.102, 0.017, 0xffffff)
      }
      if (kit.vest === 'cell')
        for (const k of [-1, 0, 1]) {
          this.part(hard, k * 0.104, chest + 0.03, lean - 0.247, 0.086, 0.18, 0.06, grey)
          this.part(light, k * 0.104, chest + 0.074, lean - 0.282, 0.042, 0.022, 0.023, 0xd7fe66)
        }
    }
    // Elbows flex toward the handheld sensor when a target is acquired.
    const raised = b.target !== -2 && !down && !helping
    const h = chest + (raised ? 0.066 : -0.046) + stride * Math.sin(phase) * 0.034 - 0.131 * kneel
    const off = running ? 0.074 : 0
    for (const s of [-1, 1]) {
      const shoulder: Vec = [s * 0.248, chest + 0.142, lean - 0.017]
      const elbow: Vec = [s * (raised ? 0.342 : 0.305), h - 0.102, lean - (s === 1 ? 0.138 : 0.244)]
      const palm: Vec = [s * 0.11 + off, h - 0.035, lean - (s === 1 ? 0.363 : 0.534)]
      this.segment(shoulder, elbow, 0.182, coat, 0.185)
      this.segment(elbow, palm, 0.146, webbing, 0.145)
      this.part(rounded, ...shoulder, heavy ? 0.225 : 0.196, 0.236, 0.236, coat, -0.22, s * 0.2)
      this.part(hard, s * 0.311, chest + 0.133, lean - 0.064, 0.072, 0.144, 0.151, plate, -0.34, s * 0.18)
      this.part(light, s * 0.323, chest + 0.128, lean - 0.066, 0.067, 0.035, 0.163, stripe, -0.34, s * 0.18)
      this.part(rounded, ...palm, 0.14, 0.127, 0.174, gloves)
      if (detail) this.part(rounded, ...elbow, 0.173, 0.163, 0.178, webbing)
      if (fine) {
        this.part(hard, s * 0.144, head, hx, 0.054, 0.142, 0.131, black, -0.16)
        this.part(hard, s * 0.165, head + 0.004, hx, 0.039, 0.113, 0.09, grey, -0.16)
        this.part(box, s * 0.187, head + 0.004, hx, 0.015, 0.054, 0.057, black, -0.16)
        this.part(hard, elbow[0], elbow[1] - 0.019, elbow[2] + 0.056, 0.135, 0.115, 0.077, black, -0.22)
        this.part(hard, s * 0.114, chest + 0.121, lean + 0.31, 0.037, 0.065, 0.096, grey)
        this.part(hard, s * 0.201, hip + 0.064, -0.042, 0.079, 0.125, 0.147, plate)
        this.part(box, s * 0.195, hip + 0.082, -0.109, 0.081, 0.047, 0.05, black)
        this.part(box, s * 0.153, chest + 0.166, lean - 0.209, 0.06, 0.18, 0.048, black, -0.31)
        this.part(box, s * 0.114, chest + 0.095, lean + 0.348, 0.035, 0.337, 0.029, black)
      }
    }
    if (down || helping) return
    this.part(hard, off, h, lean - 0.438, 0.164, 0.15, 0.494, black, raised ? 0 : -0.14)
    this.part(hard, off, h, lean - 0.561, 0.174, 0.146, 0.19, grey)
    this.part(hard, off, h, lean - 0.66, 0.134, 0.118, 0.083, black)
    this.part(light, off, h, lean - 0.704, 0.086, 0.072, 0.018, b.beam > 0 ? 0xffffff : stripe)
    if (fine) {
      this.part(hard, off, h + 0.067, lean - 0.431, 0.117, 0.061, 0.164, webbing)
      for (const s of [-1, 1])
        this.part(light, off + s * 0.086, h + 0.03, lean - 0.52, 0.012, 0.021, 0.148, stripe)
    }
  }
  preview(role: Role, kit: Loadout, time: number, moving: boolean) {
    this.agent(
      {
        role,
        walk: time * 8,
        hp: 100,
        respawn: 0,
        jam: 0,
        guard: 0,
        flash: 0,
        moving: moving ? 0.94 : 0,
        running: false,
        offset: 0,
        x: 0,
        z: 0,
        heading: Math.PI,
        target: -2,
        beam: 0,
      },
      time,
      2,
      true,
      false,
      kit
    )
    this.flush()
  }
  private flush() {
    for (const stream of [
      this.box,
      this.hard,
      this.limb,
      this.light,
      this.shadow,
      this.jacket,
      this.helmet,
      this.soft,
    ])
      stream.flush()
  }
  tick(r: Raid, camera: T.Camera, height: number) {
    this.frustum.setFromProjectionMatrix(
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    const view = camera.matrixWorldInverse.elements
    const projected = height * Math.abs(camera.projectionMatrix.elements[5]) * 0.93
    for (const b of r.bots) {
      if (!b.hp && (b.respawn <= 0 || (!r.rescue.available(b.id) && b.respawn < respawnDelay - 0.65))) continue
      const dist = distance(b, r.player)
      this.bounds.center.set(b.x, 0.93, b.z)
      if (dist > 75 || dist < 0.58 || !this.frustum.intersectsSphere(this.bounds)) continue
      // Test both edges before omitting a fully occluded figure.
      if (dist > 5 && !visible(r.viewpoint, b, r.eyes, 1.94, r.layout)) {
        const dx = ((b.z - r.viewpoint.z) * 0.46) / dist,
          dz = ((r.viewpoint.x - b.x) * 0.46) / dist
        if (
          !visible(r.viewpoint, { x: b.x + dx, z: b.z + dz }, r.eyes, 1.8, r.layout) &&
          !visible(r.viewpoint, { x: b.x - dx, z: b.z - dz }, r.eyes, 1.8, r.layout)
        )
          continue
      }
      const depth = -(view[2] * b.x + view[6] * 0.93 + view[10] * b.z + view[14])
      this.agent(
        b,
        r.time,
        dist,
        b.team === r.team,
        r.rescue.assisting(b.id),
        undefined,
        r.escort ? rescueWindow : respawnDelay,
        projected / Math.max(0.1, depth)
      )
    }
    this.flush()
  }
}
