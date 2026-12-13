import type { PadId } from '../ui/touch-layout'
import type { Raid } from '../game/simulation'
type Contact = { id: PadId; el: HTMLElement; at: number; timer?: number; handled?: boolean; focusing?: boolean }
const holds: Partial<Record<PadId, string>> = {
  charge: 'cell',
  radio: 'chat',
  skill: 'skillView',
  tool1: 'toolView1',
  tool2: 'toolView2',
  primary: 'inspect',
  backup: 'inspect',
  melee: 'inspect',
  mark: 'clear-route',
  wheel: 'heal',
  more: 'touch-layout',
}
const taps: Partial<Record<PadId, string>> = {
  primary: 'device:0',
  backup: 'device:1',
  melee: 'device:2',
  other: 'device:3',
}
export class TouchInput {
  private fingers = new Map<number, Contact>()
  private toggleFocus = false
  private lean = 0
  private hold(id: PadId) {
    for (const c of this.fingers.values()) if (c.id === id) return true
    return false
  }
  get firing() {
    return this.hold('fire') || this.hold('leftFire')
  }
  get focused() {
    return this.toggleFocus || this.hold('focus')
  }
  get duck() {
    return this.hold('crouch')
  }
  get leaning() {
    return this.hold('leanL') ? -1 : this.hold('leanR') ? 1 : this.lean
  }
  get breath() {
    for (const c of this.fingers.values()) if (c.focusing) return true
    return false
  }
  constructor(
    private raid: () => Raid | undefined,
    private act: (s: string) => void
  ) {}
  down(e: PointerEvent, el: HTMLElement, r: Raid) {
    const id = el.dataset.pad as PadId
    if (this.hold(id)) return
    const contact: Contact = { el, id, at: performance.now(), focusing: id === 'auto' && this.focused }
    this.fingers.set(e.pointerId, contact)
    el.setPointerCapture(e.pointerId)
    el.classList.add('held')
    if (id === 'fire' || id === 'leftFire') {
      if (r.dead) r.field.command('help')
      else r.pulse()
      return
    }
    if (id === 'jump' || id === 'dive') {
      this.act(r.dead ? 'giveup' : id)
      contact.handled = true
      return
    }
    const holdAction = holds[id]
    if (holdAction)
      contact.timer = window.setTimeout(() => {
        if (this.fingers.get(e.pointerId) !== contact || this.raid() !== r || r.dead) return
        contact.handled = true
        if (id === 'charge' && (r.field.pocket || r.field.melee)) {
          r.charge()
          return
        }
        if (id === 'primary' || id === 'backup' || id === 'melee') this.act(taps[id]!)
        this.act(holdAction)
      }, 380)
  }
  up(e: PointerEvent) {
    const c = this.fingers.get(e.pointerId)
    if (!c) return
    window.clearTimeout(c.timer)
    this.fingers.delete(e.pointerId)
    c.el.classList.remove('held')
    const r = this.raid()
    if (e.type !== 'pointerup' || !r || c.handled || c.focusing) return
    const id = c.id,
      tap = performance.now() - c.at < 240
    if (id === 'focus') {
      this.toggleFocus = tap && !this.toggleFocus
      return
    }
    if (id === 'leanL' || id === 'leanR') {
      const dir = id === 'leanL' ? -1 : 1
      this.lean = tap && this.lean !== dir ? dir : 0
      return
    }
    if (id === 'crouch' && !tap) return
    if (id === 'auto' || id === 'prone') this.lean = 0
    const tag = taps[id] || c.el.dataset.do
    if (tag) this.act(tag)
  }
  clear() {
    this.toggleFocus = false
    this.lean = 0
    for (const c of this.fingers.values()) {
      window.clearTimeout(c.timer)
      c.el.classList.remove('held')
    }
    this.fingers.clear()
  }
}
