import * as T from 'three'
import type { Raid } from '../game/simulation'
import { roles, gear, gearIds, type GearId, type Role } from '../game/catalog'
import { Batch, HALF, PI, dark, paint, steel, surface, v, type Palette, type Vec } from './geometry'
import { ringStrike } from './player-camera'

const black = 0x121b22,
  charcoal = 0x323c44,
  titanium = 0x9ca7aa,
  bronze = 0xb68647
const accents: Partial<Record<GearId, number>> = {
  echo: 0xbdf434,
  flux: 0xff8925,
  tide: 0x3cdefc,
  sun: 0x5fc6ff,
  spark: 0xadff5c,
  twin: 0xf35a32,
}
const shells: Partial<Record<GearId, number>> = {
  echo: 0x505a61,
  flux: 0xd4d3ca,
  tide: 0x296072,
  sun: 0xf7ae29,
  spark: 0x383d44,
  twin: 0xd2d4d3,
}
const clothColors: Record<Role, number> = {
  vanguard: 0x34404b,
  kite: 0x636948,
  drift: 0x8a674d,
  ember: 0x803c3c,
  pilot: 0xb5afa1,
  mender: 0x244264,
  warden: 0x263f59,
  bolt: 0xb87e2c,
}
export function buildDevice(p: Palette, id: GearId) {
  const rig = new T.Group(),
    b = new Batch(p)
  const accent = accents[id]!,
    shell = shells[id]!,
    bright = id === 'flux' || id === 'sun'
  const round = (at: Vec, size: Vec, tint: number) => b.part('round', at, size, tint, 'metal')
  // Fictional battery scanner: layered case, illuminated rails and a rear display.
  round([0, 0, 0], [0.208, 0.188, 0.562], black)
  round([0, 0.012, -0.116], [0.223, 0.183, 0.322], shell)
  round([0, 0.008, 0.148], [0.219, 0.188, 0.231], charcoal)
  round([0, -0.084, 0.006], [0.171, 0.052, 0.557], 0x263139)
  round([0, 0.007, -0.256], [0.243, 0.202, 0.089], black)
  round([0, 0.007, -0.295], [0.205, 0.172, 0.043], charcoal)
  b.tube(0, 0.002, -0.326, 0.078, 0.06, dark, 'metal', [HALF, 0, 0])
  b.tube(0, 0.002, -0.363, 0.053, 0.019, accent, 'lit', [HALF, 0, 0])
  for (const s of [-1, 1]) {
    round([s * 0.108, 0.005, 0.015], [0.032, 0.135, 0.399], steel)
    round([s * 0.116, 0.018, 0.158], [0.025, 0.129, 0.136], shell)
    b.box(s * 0.131, 0.043, 0.151, 0.003, 0.013, 0.078, accent, 'lit')
    b.box(s * 0.118, 0.061, -0.089, 0.012, 0.009, 0.2, accent, 'lit')
    round([s * 0.083, 0.095, -0.128], [0.046, 0.037, 0.197], charcoal)
    b.box(s * 0.094, 0.116, -0.125, 0.008, 0.0039, 0.162, accent, 'lit')
    round([s * 0.093, 0.093, 0.13], [0.034, 0.039, 0.244], shell)
    b.box(s * 0.092, 0.113, 0.158, 0.015, 0.003, 0.145, black)
    b.box(s * 0.092, 0.116, 0.135, 0.008, 0.003, 0.085, accent, 'lit')
    for (let i = 0; i < 7; i++)
      b.part('box', [s * 0.126, 0.012, -0.16 + i * 0.033], [0.008, 0.059, 0.018], black, 'flat', [0.23, 0, 0])
    for (const z of [-0.19, 0.069, 0.216]) {
      b.tube(s * 0.107, 0.074, z, 0.009, 0.009, titanium, 'metal', [0, 0, HALF])
      b.tube(s * 0.11, 0.074, z, 0.004, 0.011, 0x1a1e24, 'flat', [0, 0, HALF])
    }
    b.box(s * 0.077, 0.083, -0.006, 0.007, 0.031, 0.052, titanium, 'metal')
  }
  // Shockproof chassis and top cable guide.
  for (const z of [-0.223, -0.018, 0.232]) {
    round([0, 0.104, z], [0.197, 0.027, 0.032], black)
    for (const s of [-1, 1]) {
      b.tube(s * 0.067, 0.12, z, 0.008, 0.005, 0x818d99, 'metal')
      b.tube(s * 0.067, 0.123, z, 0.004, 0.004, 0x202b36)
    }
  }
  for (let i = 0; i < 6; i++) {
    b.box(0, 0.111, -0.19 + i * 0.027, 0.101, 0.017, 0.015, steel, 'metal')
    b.box(0, 0.122, -0.19 + i * 0.027, 0.09, 0.004, 0.003, titanium, 'metal')
  }
  round([0, 0.097, 0.052], [0.13, 0.019, 0.061], black)
  b.box(0, 0.108, 0.052, 0.098, 0.002, 0.034, steel)
  for (let i = 0; i < 4; i++)
    b.part('box', [0.03 - i * 0.02, 0.11, 0.052], [0.011, 0.001, 0.026], accent, 'metal', [0, -0.4, 0])
  // Back of the casing is tilted up to face the player.
  b.part('round', [0, 0.054, 0.202], [0.185, 0.141, 0.119], black, 'rubber', [-0.28, 0, 0])
  b.part('round', [0, 0.069, 0.236], [0.154, 0.109, 0.075], charcoal, 'metal', [-0.28, 0, 0])
  b.part('round', [0, 0.082, 0.271], [0.139, 0.084, 0.054], 0x11242a, 'metal', [-0.28, 0, 0])
  for (const s of [-1, 1]) {
    b.tube(0.082 * s, 0.083, 0.277, 0.006, 0.012, bronze, 'metal', [HALF, 0, 0])
    b.box(s * 0.081, -0.022, 0.285, 0.015, 0.04, 0.016, black)
  }
  if (bright) {
    round([0, 0.149, -0.08], [0.063, 0.035, 0.235], 0xdd7538)
    for (const s of [-1, 1]) round([0, 0.129, -0.08 + s * 0.1], [0.069, 0.058, 0.049], 0xa9673a)
    round([0, 0.168, -0.08], [0.034, 0.007, 0.15], black)
  }
  if (id === 'tide') {
    for (const k of [-1, 0, 1]) round([k * 0.069, 0.129, -0.22], [0.046, 0.046, 0.33], 0x194658)
    for (const k of [-1, 0, 1]) b.box(k * 0.069, 0.153, -0.22, 0.027, 0.006, 0.25, accent, 'lit')
  }
  if (id === 'sun') {
    for (const s of [-1, 1]) {
      round([s * 0.125, 0.054, -0.084], [0.094, 0.225, 0.338], shell)
      round([s * 0.135, 0.067, -0.097], [0.103, 0.176, 0.221], black)
      b.box(s * 0.135, 0.155, -0.097, 0.036, 0.009, 0.156, accent, 'lit')
    }
  }
  if (id === 'twin')
    for (const s of [-1, 1]) b.tube(s * 0.08, 0.119, -0.17, 0.026, 0.32, 0x9e7764, 'metal', [HALF, 0, 0])
  if (id === 'spark') round([0.1, 0.121, -0.038], [0.049, 0.014, 0.08], 0xa06624)
  b.flush(rig, false)
  return rig
}
function buildGloves(p: Palette, role: Role) {
  const g = new T.Group(),
    b = new Batch(p)
  const cloth = clothColors[role]
  const seam = role === 'pilot' ? 0xd56835 : role === 'warden' ? 0xbf9033 : 0x4b575e
  // The left palm cradles the front; fingertips fold up the left side of the case.
  b.part('round', [-0.046, -0.108, -0.094], [0.226, 0.09, 0.188], black, 'rubber', [0, -0.17, 0])
  for (let i = 0; i < 4; i++) {
    const z = -0.174 + i * 0.042,
      h = [0.064, 0.082, 0.086, 0.071][i]
    b.part('round', [-0.122, -0.062, z], [0.048, h, 0.042], 0x242e34, 'rubber', [0.085, 0, 0.19])
    b.part(
      'round',
      [-0.117, -0.026 - (i === 0 ? 0.013 : 0), z + 0.004],
      [0.044, 0.041, 0.04],
      black,
      'rubber',
      [-0.09, 0.15, 0.43]
    )
    b.part('round', [-0.147, -0.068, z], [0.009, 0.034, 0.03], 0x37454b, 'metal', [0, 0.07, 0.13])
  }
  b.part('round', [-0.114, -0.097, -0.012], [0.134, 0.107, 0.158], 0x1e282e, 'rubber', [-0.24, 0.4, 0.38])
  b.part('round', [-0.145, -0.065, 0.033], [0.067, 0.101, 0.068], 0x29383f, 'rubber', [0.28, 0.3, 0.57])
  b.part('round', [-0.127, -0.019, 0.055], [0.058, 0.065, 0.069], 0x1c2529, 'rubber', [0.5, 0, 0.32])
  const from = v(-0.147, -0.105, -0.049),
    to = v(-0.56, -0.31, 0.29)
  const along = (f: number) => from.clone().lerp(to, f).toArray() as Vec
  b.beam(along(0.02), along(0.25), 0.128, black, 'rubber', true)
  b.beam(along(0.18), along(1.3), 0.157, cloth, 'rubber', true)
  for (const [f, width, r, tint] of [
    [0.154, 0.035, 0.155, seam],
    [0.19, 0.085, 0.166, black],
    [0.3, 0.03, 0.17, seam],
    [0.43, 0.03, 0.17, black],
    [0.5, 0.02, 0.17, seam],
    [0.73, 0.03, 0.177, black],
    [0.82, 0.02, 0.17, seam],
  ]) {
    b.beam(along(f), along(f + width), r, tint, 'rubber', true)
  }
  b.part('round', [-0.251, -0.108, 0.043], [0.089, 0.036, 0.118], black, 'metal', [0.2, 0.79, -0.15])
  b.part('round', [-0.255, -0.088, 0.041], [0.067, 0.006, 0.078], 0x364751, 'metal', [0.2, 0.79, -0.15])
  b.part('box', [-0.255, -0.083, 0.042], [0.032, 0.004, 0.011], 0xaff434, 'lit', [0.2, 0.79, -0.15])
  b.part('round', [0.069, -0.132, 0.197], [0.17, 0.164, 0.132], black, 'rubber')
  b.beam([0.046, -0.118, 0.189], [0.254, -0.23, 0.422], 0.155, cloth, 'rubber', true)
  b.beam([0.08, -0.119, 0.21], [0.16, -0.146, 0.28], 0.16, black, 'rubber', true)
  b.flush(g, false)
  return g
}
/** Handheld induction loop. The inner traces spin independently of the palm
 * while the arm follows a short reach-and-return arc. */
export function buildLoop(p: Palette, withArm = true) {
  const hand = new T.Group(),
    rotor = new T.Group(),
    hard = new Batch(p),
    light = new Batch(p)
  const cyan = 0x45e9ff
  const radial = (radius: number, i: number, z: number): Vec => {
    const theta = (i * PI) / 16
    return [Math.cos(theta) * radius, Math.sin(theta) * radius, z]
  }
  for (let i = 0; i < 32; i++) {
    const theta = (i * PI) / 16
    const shoulder = i % 8 === 0
    hard.part('box', radial(0.121, i, -0.005), [0.034, 0.026, 0.041], black, 'rubber', [0, 0, theta])
    hard.part(
      'round',
      radial(0.126, i, 0.008),
      [shoulder ? 0.039 : 0.025, 0.024, shoulder ? 0.055 : 0.034],
      shoulder ? 0xe5942d : i % 4 === 0 ? titanium : charcoal,
      'metal',
      [0, 0, theta]
    )
    hard.part('box', radial(0.103, i, 0.013), [0.007, 0.021, 0.022], cyan, 'lit', [0, 0, theta])
    if (shoulder) {
      const [x, y] = radial(0.126, i, 0)
      hard.tube(x, y, 0.036, 0.007, 0.003, black, 'flat', [HALF, 0, 0])
      hard.tube(x, y, 0.039, 0.003, 0.002, 0xedfaff, 'lit', [HALF, 0, 0])
    }
    if (i % 8 < 6)
      light.part('box', radial(0.088, i, 0), [0.0035, 0.017, 0.013], 0xc6fbff, 'lit', [0, 0, theta])
    if (i % 8 === 0) light.part('round', radial(0.087, i, 0), [0.017, 0.017, 0.018], cyan, 'lit', [0, 0, theta])
  }
  hard.part('round', [0, -0.144, 0.007], [0.096, 0.073, 0.09], steel, 'metal')
  hard.part('round', [0, -0.134, 0.053], [0.068, 0.035, 0.014], black, 'rubber')
  for (let i = -1; i <= 1; i++) hard.box(i * 0.017, -0.134, 0.061, 0.009, 0.019, 0.003, cyan, 'lit')
  hard.tube(0, -0.222, 0, 0.039, 0.136, 0x323e46, 'rubber')
  if (withArm) {
    hard.part('round', [0.034, -0.213, 0.044], [0.116, 0.127, 0.087], black, 'rubber', [0.14, -0.11, -0.15])
    for (let i = 0; i < 4; i++) {
      const y = -0.172 - i * 0.029
      const w = [0.077, 0.084, 0.077, 0.067][i]
      hard.part('round', [-0.02, y, 0.004], [w, 0.032, 0.089], 0x2e3941, 'rubber', [0.08, 0.19, 0.05])
      hard.part('round', [-0.024, y, 0.045], [w * 0.69, 0.028, 0.025], 0x424e55, 'rubber', [0.09, 0.13, 0.04])
    }
    hard.part('round', [0.012, -0.176, 0.066], [0.096, 0.039, 0.047], 0x21292f, 'rubber', [0.18, 0.12, -0.35])
    hard.part('round', [-0.035, -0.168, 0.063], [0.043, 0.038, 0.041], black, 'rubber', [0.19, -0.21, 0.08])
    const base = v(0.042, -0.231, 0.049),
      elbow = v(0.254, -0.406, 0.381)
    const at = (t: number) => base.clone().lerp(elbow, t).toArray() as Vec
    hard.beam(at(0), at(1.1), 0.14, 0x364856, 'rubber', true)
    for (const [t, w, scale, col] of [
      [0.06, 0.11, 0.136, black],
      [0.18, 0.09, 0.15, 0x49565a],
      [0.245, 0.021, 0.152, cyan],
      [0.31, 0.12, 0.154, black],
      [0.48, 0.045, 0.16, steel],
    ]) {
      hard.beam(at(t), at(t + w), scale, col, col === cyan ? 'lit' : 'rubber', true)
    }
  }
  hard.flush(hand, false)
  light.flush(rotor, false)
  hand.add(rotor)
  return { hand, rotor }
}
export class Rig {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(54, 1, 0.013, 4)
  private body = new T.Group()
  private groups: Record<string, T.Group>
  private hand: Record<Role, T.Group>
  private display = paint(1024, 512, () => {})
  private glow: T.Sprite
  private last = ''
  private equipped?: T.Group
  private gloves?: T.Group
  private loop: ReturnType<typeof buildLoop>
  constructor(p: Palette) {
    this.groups = Object.fromEntries(
      gearIds.filter((id) => gear[id].power).map((id) => [id, buildDevice(p, id)])
    )
    this.hand = Object.fromEntries(roles.map((role) => [role, buildGloves(p, role)])) as Record<Role, T.Group>
    this.display.repeat.set(1 / 8, 1 / 8)
    surface(this.body, new T.MeshBasicMaterial({ map: this.display }), [0, 0.09, 0.3], 0.127, 0.071, 0, -0.28)
    const soft = paint(96, 96, (c) => {
      const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
      g.addColorStop(0, '#fff')
      g.addColorStop(0.4, '#fffc')
      g.addColorStop(1, '#fff0')
      c.fillStyle = g
      c.fillRect(0, 0, 96, 96)
    })
    this.glow = new T.Sprite(
      new T.SpriteMaterial({ map: soft, depthWrite: false, blending: T.AdditiveBlending, transparent: true })
    )
    this.glow.position.set(0, 0.03, -0.39)
    this.body.add(this.glow)
    this.loop = buildLoop(p)
    this.scene.add(this.body, this.loop.hand)
    const key = new T.DirectionalLight(0xffecd1, 2.4)
    key.position.set(-3, 4, -1.4)
    const rim = new T.DirectionalLight(0xc7e8ff, 1.65)
    rim.position.set(3, 2, 3)
    this.scene.add(new T.HemisphereLight(0xcce4f5, 0x94877e, 1.8), key, rim)
  }
  private screen(energy: number, id: GearId, progress: number, max: number) {
    // One upload per loadout. Selecting a different atlas cell only changes
    // the texture matrix, avoiding a WebView canvas readback during play.
    const key = id + '-' + max
    if (key !== this.last) {
      this.last = key
      const canvas = this.display.image as HTMLCanvasElement
      const c = canvas.getContext('2d')!
      c.fillStyle = '#0a141a'
      c.fillRect(0, 0, canvas.width, canvas.height)
      c.font = 'bold 36px Arial'
      c.textAlign = 'center'
      // The largest available energy reserve is 40. The last 13 cells
      // after the digits show each charge state, from empty to full.
      for (let tile = 0; tile <= max + 13; tile++) {
        const x = (tile % 8) * 128,
          y = Math.floor(tile / 8) * 64
        const charging = tile > max
        const n = charging ? tile - max - 1 : Math.ceil((tile * 12) / max)
        c.fillStyle = charging ? '#ffad42' : id === 'echo' ? '#c2ff38' : '#ffe29a'
        c.fillText(charging ? '++' : String(tile).padStart(2, '0'), x + 64, y + 43)
        for (let i = 0; i < 12; i++) {
          if (i === n) c.fillStyle = '#273134'
          c.fillRect(x + 8 + i * 9.5, y + 51, 7, 5.5)
        }
      }
      this.display.needsUpdate = true
    }
    const tile = progress > 0 ? max + 1 + Math.min(12, Math.floor(progress * 13)) : energy
    this.display.offset.set((tile % 8) / 8, (7 - Math.floor(tile / 8)) / 8)
  }
  update(r: Raid, aspect: number) {
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect
      this.camera.updateProjectionMatrix()
    }
    const focus = r.aim
    const motion = 1 - r.steadiness * 0.95
    const stride = Math.sin(r.walk) * r.sway * motion
    const breathe = Math.sin(r.time * 1.75) * 0.003 * motion
    this.body.visible = !r.dead && !r.field.melee
    this.loop.hand.visible = !r.dead && r.field.melee
    if (r.dead) return
    if (r.field.melee) {
      const swing = ringStrike(r)
      this.loop.hand.position.set(
        0.258 * Math.min(1.18, aspect / 1.65) * (1 - 0.83 * swing) + stride * 0.012,
        -0.12 + breathe + 0.009 * Math.abs(stride) + swing * 0.119 - r.actionWeight * 0.2,
        -0.688 - 0.167 * swing
      )
      this.loop.hand.rotation.set(
        0.12 - 0.27 * swing,
        0.42 - 0.45 * swing,
        -0.16 + 0.57 * swing - r.lean * 0.05,
        'YXZ'
      )
      this.loop.rotor.rotation.z = r.time * 0.93 + swing * 1.85
      this.loop.rotor.position.z = -swing * 0.15
      this.loop.rotor.scale.setScalar(1 + 0.42 * swing)
      return
    }
    const pocket = r.field.pocket
    const device = pocket ? r.loadout.secondary : r.device
    this.body.scale.setScalar(pocket ? 0.61 : r.secondary ? 0.79 : 1)
    if (this.equipped !== this.groups[device]) {
      if (this.equipped) this.body.remove(this.equipped)
      this.equipped = this.groups[device]
      this.body.add(this.equipped)
    }
    if (this.gloves !== this.hand[r.role]) {
      if (this.gloves) this.body.remove(this.gloves)
      this.gloves = this.hand[r.role]
      this.body.add(this.gloves)
    }
    const charging = pocket ? r.field.pocketWait / 1.4 : r.reload / r.stats.charge
    const tilt = Math.sin(charging * PI)
    this.body.position.set(
      ((pocket ? 0.216 : 0.242) - focus * 0.14) * Math.min(1.25, aspect / 1.65) +
        stride * 0.014 -
        r.lean * 0.018,
      (pocket ? -0.184 : -0.221) +
        breathe +
        Math.abs(stride) * 0.014 -
        0.175 * tilt -
        0.016 * focus -
        r.actionWeight * 0.16,
      -0.782 + r.kick * 0.045 + tilt * 0.09
    )
    this.body.rotation.set(
      0.076 + 0.018 * stride + 0.066 * r.kick - 0.44 * tilt - r.actionWeight * 0.36,
      0.27 - 0.14 * focus + stride * 0.021,
      -0.064 + 0.027 * stride - 0.75 * tilt - r.lean * 0.065 - r.actionWeight * 0.32,
      'YXZ'
    )
    this.screen(
      pocket ? r.field.reserve : r.energy,
      device,
      charging > 0 ? 1 - charging : 0,
      pocket ? 8 : r.stats.energy
    )
    this.glow.material.color.set(pocket ? 0x57f9ff : accents[device]!)
    this.glow.material.opacity = r.kick * 0.9
    this.glow.scale.setScalar(0.3 + 0.29 * r.kick)
  }
}
