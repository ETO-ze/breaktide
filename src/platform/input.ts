import { TouchInput } from './touch-input'
import { profiles, findAction, type Action } from './bindings'
import { clamp } from '../game/harbor'
import { idle, type Raid } from '../game/simulation'
import type { Hud } from '../ui/hud'

export const isTouch = () =>
  matchMedia('(pointer:coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer:fine)').matches)
export class Controls {
  input = idle()
  private keys = new Set<string>()
  private stickX = 0
  private stickY = 0
  private moving: number | null = null
  private aiming: number | null = null
  private pads = new TouchInput(
    () => this.raid(),
    (tag) => {
      if (tag === 'auto' || tag === 'quiet') {
        this.auto = tag === 'auto' && !this.auto
        this.quiet = tag === 'quiet' && !this.quiet
        const r = this.raid()
        r?.signal('tick', this.auto ? '自动奔跑' : this.quiet ? '静步开启' : '恢复手动移动')
        return
      }
      if (['crouch', 'prone', 'pick'].includes(tag)) this.auto = false
      this.action(tag)
    }
  )
  private lookAt = { x: 0, y: 0 }
  private dragDistance = 0
  private wasLocked = false
  private auto = false
  private quiet = false
  private heldCharge = 0
  private heldTarget = 0
  private mouseSuppressed = false
  private role = ''
  private lastWheel = 0
  constructor(
    private canvas: HTMLCanvasElement,
    private hud: Hud,
    private raid: () => Raid | undefined,
    private touch: () => boolean,
    private sensitivity: () => number,
    private action: (s: string) => void,
    private panel: () => string | undefined
  ) {
    document.addEventListener('pointerlockchange', () => {
      const lost = this.wasLocked && !this.locked
      this.wasLocked = this.locked
      if (lost && this.raid()) this.action('pause')
    })
    document.addEventListener('mousemove', (e) => {
      if (this.locked) this.look(e.movementX, e.movementY, false)
    })
    document.addEventListener('contextmenu', (e) => {
      if (this.raid()) e.preventDefault()
    })
    // Touch pads dispatch on pointer events. The emulated click would otherwise land
    // on a newly opened dialog or its backdrop after the finger is lifted.
    const consumePadTouch = (e: TouchEvent) => {
      if (e.cancelable && (e.target as Element)?.closest('#hud.touch [data-pad]')) e.preventDefault()
    }
    document.addEventListener('touchstart', consumePadTouch, { capture: true, passive: false })
    document.addEventListener('touchend', consumePadTouch, { capture: true, passive: false })
    document.addEventListener('pointerdown', (e) => this.down(e))
    document.addEventListener('pointermove', (e) => this.move(e))
    document.addEventListener('pointerup', (e) => this.up(e))
    document.addEventListener('pointercancel', (e) => this.up(e))
    document.addEventListener('lostpointercapture', (e) => this.up(e))
    document.addEventListener('keydown', (e) => this.keyDown(e))
    document.addEventListener('keyup', (e) => {
      this.release(e.code)
      this.release('Alt+' + e.code)
    })
    document.addEventListener('mousedown', (e) => {
      if (!this.raid()) {
        if (
          this.panel() === 'bindings' ||
          (e.target as Element).closest('button,select,input,textarea,canvas,a,[data-veil]')
        )
          return
        const a = findAction(profiles.current, 'Mouse' + e.button)
        if (a && this.panel() && this.menuAction(a)) e.preventDefault()
        return
      }
      if (!this.locked && e.target !== this.canvas) return
      if (this.mouseSuppressed && e.button === 0) return
      e.preventDefault()
      this.press('Mouse' + e.button)
    })
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseSuppressed = false
      this.release('Mouse' + e.button)
    })
    document.addEventListener(
      'wheel',
      (e) => {
        if (!e.deltaY || this.touch()) return
        if (!this.raid()) {
          const d = this.panel()
          if (!d || d === 'bindings' || (e.target as Element).closest('input,select,textarea,canvas')) return
          const action = findAction(profiles.current, e.deltaY > 0 ? 'WheelDown' : 'WheelUp')
          if (action && this.menuAction(action)) e.preventDefault()
          return
        }
        e.preventDefault()
        if (e.timeStamp - this.lastWheel < 85) return
        this.lastWheel = e.timeStamp
        const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'
        this.press(code)
        this.release(code)
      },
      { passive: false }
    )
    window.addEventListener('blur', () => {
      if (this.raid()) this.action('pause')
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.raid()) this.action('pause')
    })
  }
  get locked() {
    return document.pointerLockElement === this.canvas
  }
  capture() {
    if (this.touch() || this.locked || !this.canvas.requestPointerLock) return
    try {
      const promise = this.canvas.requestPointerLock()
      if (promise) promise.catch(() => {})
    } catch {
      /* Drag and keyboard remain available without pointer lock. */
    }
  }
  clear() {
    this.keys.clear()
    this.input = idle()
    this.stickX = this.stickY = 0
    this.moving = this.aiming = null
    this.pads.clear()
    this.auto = this.quiet = this.mouseSuppressed = false
    this.stopCharge()
    this.stopTarget()
    if (!this.hudRootHidden()) {
      this.hud.stick.querySelector('i')!.style.transform = ''
      this.hud.stick.classList.remove('running')
    }
    if (this.locked) document.exitPointerLock()
  }
  private hudRootHidden() {
    return !document.getElementById('move-stick')
  }
  private look(dx: number, dy: number, touch: boolean) {
    const raid = this.raid()
    if (!raid) return
    const scale =
      this.sensitivity() * (touch ? 3.2 / Math.max(515, innerWidth) : 0.00235) * (1 - 0.35 * raid.aim)
    raid.look(dx * scale, -dy * scale)
  }
  private down(e: PointerEvent) {
    const r = this.raid()
    if (!r) return
    const el = e.target as HTMLElement
    if (e.pointerType === 'mouse' && this.locked) return
    const pad = el.closest<HTMLElement>('#hud.touch [data-pad]')
    if (pad) {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      e.preventDefault()
      const id = pad.dataset.pad
      if (id === 'stick') {
        if (this.moving !== null) return
        this.auto = false
        this.moving = e.pointerId
        pad.setPointerCapture(e.pointerId)
        this.joystick(e.clientX, e.clientY)
      } else {
        if (['fire', 'leftFire', 'focus', 'crouch', 'prone', 'leanL', 'leanR'].includes(id!)) this.auto = false
        if (['fire', 'focus', 'leanL', 'leanR'].includes(id!) && this.aiming === null) this.beginLook(e)
        this.pads.down(e, pad, r)
      }
      return
    }
    if (el === this.canvas) {
      if (e.pointerType === 'mouse') {
        if (e.button !== 0) return
        this.mouseSuppressed = true
        this.capture()
      }
      if (this.aiming === null) {
        this.beginLook(e)
        el.setPointerCapture(e.pointerId)
      }
    }
  }
  private beginLook(e: PointerEvent) {
    this.aiming = e.pointerId
    this.lookAt = { x: e.clientX, y: e.clientY }
    this.dragDistance = 0
  }
  private joystick(x: number, y: number) {
    const el = this.hud.stick,
      rect = el.getBoundingClientRect()
    const dx = x - (rect.left + rect.width * 0.5),
      dy = y - (rect.top + rect.height * 0.5)
    const reach = Math.max(1, rect.width * 0.34),
      distance = Math.hypot(dx, dy)
    const scale = Math.max(reach, distance)
    this.stickX = distance > 4 ? dx / scale : 0
    this.stickY = distance > 4 ? -dy / scale : 0
    el.querySelector('i')!.style.transform = `translate(${this.stickX * reach}px,${-this.stickY * reach}px)`
    el.classList.toggle('running', this.stickY > 0.88)
  }
  private move(e: PointerEvent) {
    if (!this.raid() || (this.locked && e.pointerType === 'mouse')) return
    if (this.moving === e.pointerId) this.joystick(e.clientX, e.clientY)
    if (this.aiming === e.pointerId) {
      const dx = e.clientX - this.lookAt.x,
        dy = e.clientY - this.lookAt.y
      this.lookAt = { x: e.clientX, y: e.clientY }
      this.dragDistance += Math.abs(dx) + Math.abs(dy)
      this.look(dx, dy, e.pointerType !== 'mouse')
    }
  }
  private up(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button === 0 && this.mouseSuppressed) {
      if (this.aiming === e.pointerId && this.dragDistance < 3 && e.type === 'pointerup') {
        this.press('Mouse0')
        this.release('Mouse0')
      }
      this.mouseSuppressed = false
    }
    if (e.type === 'pointercancel' && e.pointerType === 'mouse') {
      for (let i = 0; i < 5; i++) this.release('Mouse' + i)
    }
    if (e.pointerId === this.moving) {
      this.moving = null
      this.stickX = this.stickY = 0
      this.hud.stick.querySelector('i')!.style.transform = ''
      this.hud.stick.classList.remove('running')
    }
    if (e.pointerId === this.aiming) this.aiming = null
    this.pads.up(e)
  }
  private stopTarget() {
    window.clearTimeout(this.heldTarget)
    this.heldTarget = 0
  }
  private stopCharge() {
    window.clearTimeout(this.heldCharge)
    this.heldCharge = 0
  }
  private release(code: string) {
    if (!this.keys.delete(code)) return
    if (this.heldTarget && profiles.current.target === code) {
      this.stopTarget()
      if (this.raid()) this.action('target')
    }
    if (this.heldCharge && profiles.current.charge === code) {
      this.stopCharge()
      this.raid()?.charge()
    }
  }
  private keyDown(e: KeyboardEvent) {
    if (e.metaKey || e.isComposing) return
    const code = (e.altKey ? 'Alt+' : '') + e.code
    if (code === 'Escape') {
      if (!e.repeat) this.action('back')
      e.preventDefault()
      return
    }
    if ((e.target as HTMLElement)?.matches('input,select,textarea,[contenteditable]')) return
    const id = findAction(profiles.current, code)
    if (!this.raid()) {
      if (!id || e.repeat) return
      if (this.menuAction(id)) e.preventDefault()
      return
    }
    if (!id) return
    // Ctrl is a hold action in this game. Suppress browser accelerators only while actively playing.
    e.preventDefault()
    if (!e.repeat) this.press(code)
  }
  private menuAction(id: Action) {
    const d = this.panel()
    if (id === 'guide' && !d) {
      this.action('guide')
      return true
    }
    if (!d) return false
    if (id === 'dropHover' && d === 'inventory') {
      const drop = document.querySelector<HTMLButtonElement>('.cargo-list>div:hover .drop-btn')
      drop?.click()
      return true
    }
    if (id === 'no') {
      this.action('close')
      return true
    }
    if (id === 'yes') {
      const confirm = document.querySelector<HTMLButtonElement>(
        d === 'deploy'
          ? '#modal [data-do="deploy-confirm"]'
          : '#modal .dialog .buttons [data-do]:not(:disabled):last-child'
      )
      if (confirm && ['giveup', 'abandon', 'sell', 'sell-all', 'review-save', 'unlock', 'deploy'].includes(d))
        confirm.click()
      return true
    }
    const close: Partial<Record<Action, string>> = {
      map: 'tactical',
      bag: 'inventory',
      deploy: 'deploy',
      guide: 'guide',
      inspect: 'inspect',
      pause: 'pause',
      health: 'health',
      wheel: 'wheel',
      radio: 'radio',
      emoji: 'emoji',
      aux: 'radio',
    }
    if (close[id] === d || (id === 'target' && d === 'devices') || id === d) {
      this.action('close')
      return true
    }
    if (['wheel', 'radio', 'emoji', 'cell', 'devices'].includes(d)) {
      if (id === 'primary' || id === 'backup' || id === 'melee' || id === 'other') {
        const i = ['primary', 'backup', 'melee', 'other'].indexOf(id)
        document.querySelectorAll<HTMLButtonElement>('#modal .wheel-option')[i]?.click()
        return true
      }
    }
    return false
  }
  private press(code: string) {
    const a = findAction(profiles.current, code)
    if (!a || this.keys.has(code)) return
    const r = this.raid()
    if (!r) {
      return
    }
    this.keys.add(code)
    if (['forward', 'backward', 'prone', 'crouch', 'quiet', 'duck', 'aim', 'fire'].includes(a))
      this.auto = false
    if (a === 'fire') {
      if (r.dead) r.field.command('help')
      else r.pulse()
      return
    }
    if (a === 'auto') {
      this.auto = !this.auto
      this.quiet = false
      r.signal('tick', this.auto ? '自动奔跑' : '结束自动奔跑')
      return
    }
    if (a === 'quiet') {
      this.quiet = !this.quiet
      return
    }
    if (a === 'run') this.quiet = false
    if (a === 'target') {
      this.heldTarget = window.setTimeout(() => {
        this.heldTarget = 0
        if (this.raid() === r && this.keys.has(code) && !r.dead) this.action('devices')
      }, 380)
      return
    }
    if (a === 'charge') {
      this.heldCharge = window.setTimeout(() => {
        this.heldCharge = 0
        if (this.raid() === r && this.keys.has(code) && !r.dead) {
          if (r.field.pocket || r.field.melee) r.charge()
          else this.action('cell')
        }
      }, 380)
      return
    }
    if (a === 'jump' && r.dead) {
      this.action('giveup')
      return
    }
    const acts: Partial<Record<Action, string>> = {
      primary: 'device:0',
      backup: 'device:1',
      melee: 'device:2',
      other: 'device:3',
      map: 'tactical',
      bag: 'inventory',
      tool1: 'tool:0',
      tool2: 'tool:1',
      inspect: 'inspect',
    }
    if (
      ![
        'forward',
        'backward',
        'right',
        'left',
        'run',
        'duck',
        'aim',
        'leanL',
        'leanR',
        'lookL',
        'lookR',
        'lookU',
        'lookD',
        'yes',
        'no',
      ].includes(a)
    )
      this.action(acts[a] || a)
  }
  update(dt: number) {
    const r = this.raid()
    if (r && (this.role !== r.role || r.dead)) {
      if ((this.role && this.role !== r.role) || r.dead) {
        this.keys.clear()
        this.pads.clear()
        this.stopCharge()
        this.stopTarget()
        this.quiet = this.auto = false
      }
      profiles.role = r.role
      this.role = r.role
    }
    const codes = profiles.current
    const key = (a: Action) => Number(this.keys.has(codes[a]))
    this.input.right = clamp(key('right') - key('left') + this.stickX, -1, 1)
    this.input.forward = clamp((this.auto ? 1 : key('forward')) - key('backward') + this.stickY, -1, 1)
    this.input.sprint = !!(
      this.auto ||
      this.pads.breath ||
      key('run') ||
      (this.stickY > 0.88 && !this.quiet && !this.pads.focused)
    )
    this.input.fire = this.pads.firing || !!key('fire')
    this.input.focus = this.pads.focused || !!key('aim')
    this.input.holdCrouch = this.pads.duck || !!key('duck')
    this.input.lean = this.pads.leaning || key('leanR') - key('leanL')
    this.input.quiet = this.quiet
    r?.look(
      (key('lookR') - key('lookL')) * dt * 1.72 * this.sensitivity(),
      (key('lookU') - key('lookD')) * dt * 1.15 * this.sensitivity()
    )
    return this.input
  }
}
