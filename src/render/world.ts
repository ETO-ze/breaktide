import * as T from 'three'
import { playerCamera } from './player-camera'
import type { GameEvent, Raid } from '../game/simulation'
import type { Quality } from '../game/profile'
import { Dock } from './dock'
import { Actors } from './actors'
import { Rig } from './rig'
import { loadMaps, materials, v, type Maps, type Palette } from './geometry'
import { BasicView } from './basic'
import { Resolution } from './resolution'

export type ScreenPoint = { x: number; y: number; inFront: boolean }
export interface View {
  readonly canvas: HTMLCanvasElement
  readonly kind: string
  draw(r: Raid, dt: number, events: GameEvent[]): void | boolean
  reset(): void
  resize(quality: Quality): void
  project(x: number, y: number, z: number): ScreenPoint
}
export class World implements View {
  readonly kind: 'webgl2' | 'webgl'
  private readonly renderer: T.WebGLRenderer
  private readonly camera = new T.PerspectiveCamera(66, 1, 0.05, 325)
  private readonly scene = new T.Scene()
  private dock!: Dock
  private actors!: Actors
  private readonly stages = new Map<string, { dock: Dock; actors: Actors }>()
  private readonly palette: Palette
  private readonly maps: Maps
  private readonly rig: Rig
  private readonly sun = new T.DirectionalLight(0xffe5bc, 3.09)
  private readonly lamp = new T.SpotLight(0xfff1d4, 3.8, 17, 0.43, 0.68, 0)
  private readonly coord = v()
  private readonly compact: boolean
  private previousQuality: Quality = 'auto'
  private readonly resolution = new Resolution()
  private readonly prepared = new Set<string>()

  constructor(
    public readonly canvas: HTMLCanvasElement,
    maps: Maps,
    r: Raid,
    compact: boolean,
    quality: Quality
  ) {
    this.compact = compact
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: !compact,
      powerPreference: 'high-performance',
      stencil: false,
    })
    this.kind = this.renderer.capabilities.isWebGL2 ? 'webgl2' : 'webgl'
    this.renderer.autoClear = false
    this.renderer.setClearColor(0xa6bbcb, 1)
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.scene.fog = new T.FogExp2(0xbdceda, 0.0144)
    const ambient = new T.HemisphereLight(0xc5e2ff, 0xb9ad9c, 1.42)
    this.sun.position.set(48, 52, -24)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(compact ? 1024 : 2048)
    Object.assign(this.sun.shadow.camera, { left: -54, right: 54, top: 54, bottom: -54, near: 1, far: 153 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.bias = -0.00031
    this.sun.shadow.normalBias = 0.038
    const rim = new T.DirectionalLight(0xddefff, 0.42)
    rim.position.set(2, 6, 5)
    this.lamp.visible = false
    this.scene.add(ambient, this.sun, rim, this.lamp, this.lamp.target)
    this.maps = maps
    const palette = (this.palette = materials(maps))
    if (this.kind === 'webgl' && !this.renderer.extensions.has('ANGLE_instanced_arrays')) {
      for (const mat of Object.values(palette)) mat.vertexColors = true
    }
    this.rig = new Rig(palette)
    this.stage(r)
    this.resize(quality)
  }
  stage(r: Raid) {
    const id = r.layout.id
    let set = this.stages.get(id)
    if (!set) {
      set = {
        dock: new Dock(this.palette, this.maps, this.compact || this.kind === 'webgl', r.layout),
        actors: new Actors(this.palette, r),
      }
      this.stages.set(id, set)
    }
    if (set.dock === this.dock) return
    if (this.dock) this.scene.remove(this.dock.group, this.actors.group)
    this.dock = set.dock
    this.actors = set.actors
    this.scene.add(this.dock.group, this.actors.group)
    const relay = id === 'front',
      size = relay ? 79 : 54
    this.sun.position.set(relay ? -68 : 48, relay ? 72 : 52, relay ? -31 : -24)
    this.sun.color.setHex(relay ? 0xffd39e : 0xffe5bc)
    this.scene.fog = new T.FogExp2(relay ? 0xd1caca : 0xbdceda, relay ? 0.0109 : 0.0144)
    Object.assign(this.sun.shadow.camera, {
      left: -size,
      right: size,
      top: size,
      bottom: -size,
      far: size * 2.9,
    })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.renderer.shadowMap.needsUpdate = true
  }
  reset() {
    this.actors.reset()
    this.resolution.reset()
  }
  resize(quality: Quality) {
    this.previousQuality = quality
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const cap =
      this.kind === 'webgl'
        ? quality === 'high'
          ? 0.7
          : quality === 'low'
            ? 0.24
            : 0.38
        : quality === 'low'
          ? 0.57
          : quality === 'high'
            ? this.compact
              ? 1.55
              : 2.35
            : this.compact
              ? 0.96
              : 1.76
    const desired = quality === 'low' ? 1 : quality === 'high' ? 2 : 1.45
    const scale = Math.min(Math.sqrt((cap * 1e6) / (w * h)), devicePixelRatio, desired)
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    const shadows = quality !== 'low' && this.kind === 'webgl2'
    this.renderer.shadowMap.enabled = shadows
    this.renderer.shadowMap.needsUpdate = shadows
    this.resolution.reset(scale)
  }
  project(x: number, y: number, z: number) {
    this.coord.set(x, y, z).project(this.camera)
    return {
      x: (1 + this.coord.x) * 0.5,
      y: (1 - this.coord.y) * 0.5,
      inFront: this.coord.z > 0 && this.coord.z <= 1,
    }
  }
  draw(r: Raid, dt: number, events: GameEvent[]) {
    const { camera, renderer } = this
    const pose = playerCamera(r, camera.aspect)
    if (camera.fov !== pose.fov) {
      camera.fov = pose.fov
      camera.updateProjectionMatrix()
    }
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(pose.pitch, -pose.yaw, pose.roll, 'YXZ')
    camera.updateMatrixWorld()
    this.lamp.visible = r.field.lamp && !r.dead
    if (this.lamp.visible) {
      this.lamp.position.copy(camera.position)
      camera.getWorldDirection(this.lamp.target.position).multiplyScalar(8).add(camera.position)
    }
    this.dock.update(r.player.x, r.player.z, r.time, r.field.stations)
    this.actors.tick(r, dt, camera, this.canvas.height)
    for (const e of events) this.actors.event(e, r, camera)
    this.rig.update(r, camera.aspect)
    // Compile the effects that are invisible on frame zero before any
    // player or AI can trigger them during the first encounter.
    if (!this.prepared.has(r.layout.id)) {
      renderer.compile(this.actors.group, camera, this.scene)
      this.prepared.add(r.layout.id)
    }
    renderer.clear()
    renderer.render(this.scene, camera)
    renderer.clearDepth()
    renderer.render(this.rig.scene, this.rig.camera)
    if (this.previousQuality === 'auto') {
      const scale = this.resolution.update(dt)
      if (scale !== null)
        renderer.setSize(
          Math.round(this.canvas.clientWidth * scale),
          Math.round(this.canvas.clientHeight * scale),
          false
        )
    }
  }
}
let maps: Maps | undefined, accelerated: World | undefined, software: BasicView | undefined
export async function makeView(
  canvas: HTMLCanvasElement,
  raid: Raid,
  compact: boolean,
  quality: Quality
): Promise<View> {
  maps ??= await loadMaps()
  let basic = quality === 'basic'
  if (!basic && !accelerated) {
    const options: WebGLContextAttributes = {
      alpha: false,
      antialias: !compact,
      powerPreference: 'high-performance',
      stencil: false,
    }
    const gl2 = canvas.getContext('webgl2', options)
    const gl = gl2 || canvas.getContext('webgl', options)
    if (!gl) basic = true
    if (gl && !gl2 && quality === 'auto') {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const desc = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''
      if (/swiftshader|software rasterizer|llvmpipe/i.test(desc)) basic = true
    }
    if (!basic) {
      try {
        accelerated = new World(canvas, maps, raid, compact, quality)
      } catch {
        basic = true
      }
    }
  }
  if (!basic && accelerated) {
    if (software) software.canvas.hidden = true
    canvas.style.opacity = '1'
    accelerated.stage(raid)
    return accelerated
  }
  if (!software) {
    const fallback = document.createElement('canvas')
    fallback.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none'
    canvas.after(fallback)
    software = new BasicView(fallback, maps)
  }
  canvas.style.opacity = '0'
  software.canvas.hidden = false
  return software
}
