import * as T from 'three'
import { gear, type GearId, type Loadout, type Role, type Slot } from '../game/catalog'
import { clamp } from '../game/harbor'
import { loadMaps, materials, paint, surface, type Palette } from './geometry'
import { buildDevice, buildLoop } from './rig'
import { Squad } from './squad'
import { Operator } from './operator'

type Selection = { role: Role; kit: Loadout; slot?: Slot; special?: 'loop' | 'pocket' }
const isDevice = (s?: Slot) => s === 'device' || s === 'secondary'

// A single transparent WebGL canvas is reused for every inspection. Nothing
// in this view updates the player profile or advances a game.
class Turntable {
  private renderer: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(34, 1, 0.035, 15)
  private scene = new T.Scene()
  private pivot = new T.Group()
  private squad?: Squad
  private operator?: Operator
  private focus = 0.936
  private models = new Map<string, T.Group>()
  private palette?: Promise<Palette>
  private current?: Selection
  private spin = true
  private stride = false
  private yaw = 0
  private pitch = 0
  private zoom = 1
  private frame = 0
  private last = 0
  private time = 0
  private fast: boolean
  private drag?: { pointer: number; x: number; y: number }
  private generation = 0

  constructor(canvas: HTMLCanvasElement) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
      stencil: false,
    }))
    renderer.setClearColor(0x000000, 0)
    this.fast = renderer.capabilities.isWebGL2 || renderer.extensions.has('ANGLE_instanced_arrays')
    if (!this.fast) this.squad = new Squad(false, true)
    const sun = new T.DirectionalLight(0xffecd7, 3.19)
    sun.position.set(-2, 3, 3)
    const side = new T.DirectionalLight(0xa9dbff, 3.6)
    side.position.set(1, 1, -2)
    const rim = new T.DirectionalLight(0xc8ffe4, 1.28)
    rim.position.set(2, 0.8, 1)
    this.scene.add(new T.HemisphereLight(0xe6f2ff, 0x979b9a, 1.4), sun, side, rim, this.pivot)
    canvas.setAttribute('aria-label', '拖动旋转模型，可上下查看')
    canvas.addEventListener('pointerdown', (e) => {
      if (this.drag) return
      this.drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
      canvas.setPointerCapture(e.pointerId)
      this.spin = false
      this.labels()
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.drag?.pointer !== e.pointerId) return
      const factor = 5 / Math.max(185, canvas.clientWidth)
      this.yaw += (e.clientX - this.drag.x) * factor
      this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * factor, -1.12, 1.12)
      this.drag.x = e.clientX
      this.drag.y = e.clientY
    })
    canvas.addEventListener('lostpointercapture', () => {
      this.drag = undefined
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0012), 0.72, this.maxZoom)
      },
      { passive: false }
    )
  }
  private get maxZoom() {
    return isDevice(this.current?.slot) ? 1.88 : 2.68
  }
  close() {
    this.generation++
    cancelAnimationFrame(this.frame)
    this.current = undefined
    this.drag = undefined
    this.renderer.domElement.remove()
  }
  private labels() {
    const bar = this.renderer.domElement.closest('.inspection')
    for (const what of ['spin', 'stride']) {
      bar
        ?.querySelector('[data-do="model:' + what + '"]')
        ?.setAttribute('aria-pressed', String(what === 'spin' ? this.spin : this.stride))
    }
  }
  control(action: string) {
    if (action === 'spin') this.spin = !this.spin
    if (action === 'stride') this.stride = !this.stride
    if (action === 'larger') this.zoom = Math.min(this.maxZoom, this.zoom + 0.19)
    if (action === 'smaller') this.zoom = Math.max(0.72, this.zoom - 0.19)
    if (action === 'reset') {
      this.spin = !matchMedia('(prefers-reduced-motion:reduce)').matches
      this.stride = false
      this.zoom = 1
      const slot = this.current?.slot
      this.yaw = isDevice(slot) ? 0.96 : slot === 'bag' ? 2.76 : -0.48
      this.focus =
        slot === 'helmet' ? 1.612 : slot === 'bag' || slot === 'vest' ? 1.22 : slot === 'suit' ? 1.29 : 1.49
      this.pitch = isDevice(slot) ? 0.32 : 0.071
      this.time = 0
    }
    this.labels()
  }
  private getOperator(s: Selection) {
    if (this.squad) return this.squad.group
    const { role, kit } = s
    const old = this.operator
    if (!old || old.role !== role || (Object.keys(kit) as Slot[]).some((k) => kit[k] !== old.kit[k])) {
      old?.dispose()
      this.operator = new Operator(role, { ...kit }, this.renderer.capabilities.isWebGL2)
    }
    return this.operator!.root
  }
  private async getDevice(id: GearId, special?: Selection['special']) {
    const key = special === 'loop' ? 'loop' : special ? 'pocket-' + id : id
    if (!this.models.has(key)) {
      this.palette ??= loadMaps().then((maps) => {
        const p = materials(maps)
        if (!this.fast) for (const m of Object.values(p)) m.vertexColors = true
        return p
      })
      const palette = await this.palette
      if (!this.models.has(key)) {
        if (special === 'loop') {
          const object = new T.Group()
          const ring = buildLoop(palette, false).hand
          ring.scale.setScalar(1.15)
          ring.position.y = 0.09
          object.add(ring)
          this.models.set(key, object)
          return object
        }
        const object = buildDevice(palette, id)
        if (special === 'pocket') object.scale.setScalar(0.83)
        const screen = paint(192, 96, (c) => {
          c.fillStyle = '#0b1b22'
          c.fillRect(0, 0, 192, 96)
          c.font = 'bold 60px Arial'
          c.fillStyle = '#c8ff46'
          c.textAlign = 'center'
          c.fillText(String(special === 'pocket' ? 8 : gear[id].energy), 96, 70)
        })
        surface(object, new T.MeshBasicMaterial({ map: screen }), [0, 0.09, 0.3], 0.127, 0.071, 0, -0.28)
        this.models.set(key, object)
      }
    }
    return this.models.get(key)!
  }
  async open(holder: HTMLElement, s: Selection) {
    this.close()
    const generation = this.generation
    this.current = s
    this.pivot.clear()
    const isItem = isDevice(s.slot)
    const object = isItem ? await this.getDevice(s.kit[s.slot!], s.special) : this.getOperator(s)
    if (generation !== this.generation || !holder.isConnected) return
    object.position.y = isItem ? -0.015 : -0.934
    this.pivot.add(object)
    holder.textContent = ''
    holder.appendChild(this.renderer.domElement)
    this.control('reset')
    this.last = 0
    this.frame = requestAnimationFrame((t) => this.tick(t))
  }
  private tick(now: number) {
    if (!this.current) return
    const canvas = this.renderer.domElement
    const slot = this.current.slot,
      isItem = isDevice(slot)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || !canvas.isConnected) {
      this.close()
      return
    }
    const density = Math.min(devicePixelRatio, 1.7, Math.sqrt(1.6e6 / (w * h)))
    if (canvas.width !== Math.round(w * density) || canvas.height !== Math.round(h * density)) {
      this.renderer.setSize(Math.round(w * density), Math.round(h * density), false)
    }
    const dt = this.last ? Math.min(0.045, (now - this.last) / 1000) : 0
    if (!dt || dt > 0.022 || this.drag) {
      this.last = now
      this.time += dt
      if (this.spin) this.yaw += dt * 0.39
      this.pivot.rotation.set(this.pitch, this.yaw, 0, 'XYZ')
      if (!isItem) {
        // Put the inspected slot at the pivot as the user zooms in, so
        // rotating the model keeps the head or pack inside the viewport.
        this.pivot.children[0].position.y =
          -0.934 - (this.focus - 0.934) * clamp((1 - 1 / this.zoom) * 1.58, 0, 1)
      }
      this.camera.position.z =
        (isItem ? Math.max(1.22, (1.47 * h) / w) : Math.max(3.54, (2.32 * h) / w)) / this.zoom
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
      if (!isItem) {
        this.squad?.preview(this.current.role, this.current.kit, this.time, this.stride)
        this.operator?.update(this.time, this.stride)
      }
      this.renderer.render(this.scene, this.camera)
    }
    this.frame = requestAnimationFrame((t) => this.tick(t))
  }
}
let preview: Turntable | undefined
export async function showModel(holder: HTMLElement, s: Selection) {
  const test = document.createElement('canvas')
  if (
    !preview &&
    (!window.WebGLRenderingContext ||
      (!test.getContext('webgl2', { antialias: true, alpha: true }) &&
        !test.getContext('webgl', { antialias: true, alpha: true })))
  )
    return false
  try {
    preview ??= new Turntable(test)
    await preview.open(holder, s)
    return true
  } catch {
    preview?.close()
    return false
  }
}
export function controlModel(action: string) {
  preview?.control(action)
}
export function hideModel() {
  preview?.close()
}
