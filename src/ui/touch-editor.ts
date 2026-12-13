import { art, icon, qs } from './parts'
import {
  defaults,
  loadLayout,
  saveLayout,
  pads,
  padIds,
  type PadId,
  type PadConfig,
  type TouchLayout,
  placePads,
  padMarkup,
  boxOf,
} from './touch-layout'

type Drag = {
  id: number
  key: PadId | 'panel'
  x: number
  y: number
  left: number
  top: number
  started: boolean
}
type Prompt = 'reset' | 'cancel' | 'session'
const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))
const pct = (p: number) => Math.round(p * 100) / 100
const slider = (id: 'size' | 'opacity', title: string, min: number, max: number) =>
  `<label><span>${title}</span><input aria-label="${title}" type="range" min="${min}" max="${max}" step="1" id="touch-${id}"><output for="touch-${id}"></output></label>`

export class TouchEditor {
  private root!: HTMLElement
  private plane!: HTMLElement
  private panel!: HTMLElement
  private origin!: TouchLayout
  private draft!: TouchLayout
  private selected: PadId = 'fire'
  private nodes = {} as Record<PadId, HTMLElement>
  private drag?: Drag
  private prompt?: Prompt
  private observer?: ResizeObserver
  private position?: { x: number; y: number }
  constructor(
    private host: HTMLElement,
    private close: (saved: boolean) => void
  ) {}
  open() {
    if (this.root?.isConnected) {
      this.resize()
      return
    }
    this.origin = loadLayout()
    this.draft = loadLayout()
    this.position = this.drag = this.prompt = undefined
    this.host.innerHTML = `<section class="touch-editor" aria-label="触屏布局" role="dialog" aria-modal="true">
     <img class="te-bg" src="${art('port')}" alt="">
     <div class="touch-plane">${padMarkup()}<i class="te-x"></i><i class="te-y"></i><i class="te-ring"></i></div>
     <aside class="te-panel">
       <div class="te-top">
         <div data-edit="move" title="拖动面板"><i></i>触屏布局</div>
         <div class="te-picker"><select aria-label="选择按键">${padIds.map((k) => `<option value="${k}">${pads[k].name}</option>`).join('')}</select>${icon('ChevronDown', 14)}</div>
         <button type="button" data-edit="one" aria-label="重置选中按键" title="重置选中按键">${icon('RotateCcw', 16)}</button>
         <button type="button" data-edit="fold" aria-label="收起面板" aria-expanded="true">${icon('ChevronDown', 19)}</button>
       </div>
       <div class="te-fields">
         ${slider('size', '大小', 60, 160)}
         ${slider('opacity', '透明度', 15, 100)}
         <div class="te-buttons">
           <button type="button" data-edit="reset">恢复默认</button>
           <button type="button" data-edit="cancel">取消</button>
           <button type="button" data-edit="save">${icon('Check', 16)}保存</button>
         </div>
       </div>
       <span class="te-tip" role="status"></span>
     </aside>
     <div class="te-mask" hidden><article role="alertdialog" aria-modal="true" aria-labelledby="te-title">
       <h3 id="te-title"></h3><p></p>
       <div class="te-buttons"><button type="button" data-edit="stay">继续编辑</button><button type="button" data-edit="confirm"></button></div>
     </article></div>
   </section>`
    this.root = qs('.touch-editor', this.host)
    this.plane = qs('.touch-plane', this.root)
    this.panel = qs('.te-panel', this.root)
    for (const key of padIds) this.nodes[key] = qs('[data-pad="' + key + '"]', this.plane)
    this.root.addEventListener('click', (e) => this.click(e))
    // Chrome may discard the first synthetic click after the floating panel moves.
    // Replace it only for a cancelable touch that starts and ends on the same button.
    this.root.addEventListener(
      'touchend',
      (e) => {
        const button = (e.target as Element).closest<HTMLButtonElement>('button[data-edit]'),
          t = e.changedTouches[0]
        if (!e.cancelable || !button || !t) return
        e.preventDefault()
        if (!e.touches.length && button.contains(document.elementFromPoint(t.clientX, t.clientY)))
          button.click()
      },
      { passive: false }
    )
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
    this.root.addEventListener('pointerdown', (e) => this.down(e))
    this.root.addEventListener('pointermove', (e) => this.move(e))
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.root.addEventListener(type, (e) => this.up(e))
    this.root.addEventListener('input', (e) => this.input(e))
    this.root.addEventListener('change', (e) => this.input(e))
    this.root.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) this.back()
      }
    })
    this.select('fire')
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(this.plane)
  }
  destroy() {
    this.observer?.disconnect()
    this.drag = undefined
    this.root?.remove()
  }
  back() {
    if (this.prompt === 'session') this.close(false)
    else if (this.prompt) this.dismiss()
    else if (this.dirty()) this.ask('cancel')
    else this.close(false)
  }
  private dirty() {
    return padIds.some((k) => {
      const a = this.origin[k],
        b = this.draft[k]
      return a.x !== b.x || a.y !== b.y || a.size !== b.size || a.opacity !== b.opacity
    })
  }
  private ask(kind: Prompt) {
    this.prompt = kind
    const [title, body, ok] = {
      reset: ['恢复默认布局？', '重置所有按键的位置、大小和透明度。按「保存」后生效。', '确认恢复'],
      cancel: ['放弃本次修改？', '保留上次保存的触屏布局。', '放弃修改'],
      session: ['仅本次启动有效', '此设备暂时无法写入本地设置，重新打开后将使用原布局。', '知道了'],
    }[kind]
    const mask = qs('.te-mask', this.root)
    qs('h3', mask).textContent = title
    qs('p', mask).textContent = body
    qs('[data-edit=confirm]', mask).textContent = ok
    qs('[data-edit=stay]', mask).hidden = kind === 'session'
    mask.hidden = false
    this.panel.setAttribute('inert', '')
    this.plane.setAttribute('inert', '')
    qs(kind === 'session' ? '[data-edit=confirm]' : '[data-edit=stay]', mask).focus()
  }
  private dismiss() {
    this.prompt = undefined
    this.panel.removeAttribute('inert')
    this.plane.removeAttribute('inert')
    qs('.te-mask', this.root).hidden = true
  }
  private click(e: MouseEvent) {
    e.stopPropagation()
    const target = (e.target as Element).closest<HTMLElement>('button')
    if (!target || this.drag) return
    const id = target.dataset.edit
    if (this.prompt) {
      if (id === 'stay') this.dismiss()
      if (id === 'confirm') {
        if (this.prompt === 'reset') {
          this.dismiss()
          this.draft = defaults()
          this.select(this.selected)
        } else this.close(false)
      }
      return
    }
    if (target.dataset.pad) this.select(target.dataset.pad as PadId)
    if (id === 'cancel') this.back()
    if (id === 'reset') this.ask('reset')
    if (id === 'one') {
      this.draft[this.selected] = defaults()[this.selected]
      this.select(this.selected)
    }
    if (id === 'save') {
      if (saveLayout(this.draft)) this.close(true)
      else this.ask('session')
    }
    if (id === 'fold') {
      const folded = this.panel.classList.toggle('folded')
      target.setAttribute('aria-expanded', String(!folded))
      target.setAttribute('aria-label', folded ? '展开面板' : '收起面板')
      this.resize()
    }
  }
  private input(e: Event) {
    if (this.prompt) return
    const node = e.target as HTMLInputElement
    if (node.matches('select')) {
      this.select(node.value as PadId)
      return
    }
    if (node.id !== 'touch-size' && node.id !== 'touch-opacity') return
    const kind = node.id === 'touch-size' ? 'size' : 'opacity'
    this.draft[this.selected][kind] = Number(node.value)
    this.reading(kind)
    this.draw()
    if (e.type === 'change') this.avoid()
  }
  private reading(kind: 'size' | 'opacity') {
    const input = qs<HTMLInputElement>('#touch-' + kind, this.panel),
      n = this.draft[this.selected][kind]
    input.value = String(n)
    input.style.setProperty(
      '--fill',
      (100 * (n - Number(input.min))) / (Number(input.max) - Number(input.min)) + '%'
    )
    input.nextElementSibling!.textContent = n + '%'
  }
  private select(key: PadId) {
    this.selected = key
    for (const id of padIds) this.nodes[id].setAttribute('aria-pressed', String(id === key))
    qs<HTMLSelectElement>('select', this.panel).value = key
    this.reading('size')
    this.reading('opacity')
    this.resize()
  }
  private resize() {
    if (!this.root.isConnected) return
    this.draw()
    this.avoid()
  }
  private draw() {
    placePads(this.plane, this.draft)
    const w = this.plane.clientWidth,
      h = this.plane.clientHeight
    const item = this.selected,
      box = boxOf(item, this.draft[item], w, h)
    const ring = qs('.te-ring', this.plane)
    Object.assign(ring.style, {
      width: box.width + 'px',
      height: box.height + 'px',
      left: box.x + 'px',
      top: box.y + 'px',
      borderRadius: this.nodes[item].matches('.tp-slot,.tp-radar') ? '3px' : '50%',
    })
    qs('.te-x', this.plane).style.left = box.x + 'px'
    qs('.te-y', this.plane).style.top = box.y + 'px'
    let conflict = ''
    for (const key of padIds) {
      const other = boxOf(key, this.draft[key], w, h)
      const dx = Math.abs(box.x - other.x),
        dy = Math.abs(box.y - other.y)
      const overlap =
        key !== item &&
        (this.nodes[key].matches('.tp-round,.tp-joystick') && this.nodes[item].matches('.tp-round,.tp-joystick')
          ? Math.hypot(dx, dy) < (box.width + other.width) / 2 - 1
          : dx < (box.width + other.width) / 2 - 1 && dy < (box.height + other.height) / 2 - 1)
      this.nodes[key].classList.toggle('te-conflict', overlap)
      if (overlap && !conflict) conflict = pads[key].name
    }
    const label = qs('.te-tip', this.panel)
    label.classList.toggle('warning', !!conflict)
    label.textContent = conflict
      ? '与「' + conflict + '」重叠'
      : this.drag?.started && this.drag.key !== 'panel'
        ? 'X ' + Math.round((box.x * 100) / w) + '%　Y ' + Math.round((box.y * 100) / h) + '%'
        : '点选按键，拖动调整位置'
    this.panel.classList.toggle('changed', this.dirty())
  }
  private positionAt(x: number, y: number) {
    const w = this.plane.clientWidth,
      h = this.plane.clientHeight
    const left = clamp(x, w - this.panel.offsetWidth),
      top = clamp(y, h - this.panel.offsetHeight)
    this.panel.style.left = left + this.plane.offsetLeft + 'px'
    this.panel.style.top = top + this.plane.offsetTop + 'px'
    this.panel.classList.toggle('tip-above', top + this.panel.offsetHeight + 30 > h)
  }
  private avoid() {
    const w = this.plane.clientWidth,
      h = this.plane.clientHeight
    if (!w || !h) return
    const mw = this.panel.offsetWidth,
      mh = this.panel.offsetHeight
    const left = clamp((this.position?.x ?? 0.49) * w - mw / 2, w - mw)
    const top = clamp((this.position?.y ?? (w < h ? 0.12 : 0.01)) * h, h - mh)
    const b = boxOf(this.selected, this.draft[this.selected], w, h)
    const rx = b.width / 2 + 5,
      ry = b.height / 2 + 5
    const candidates = [
      [left, top],
      [left, b.y + ry],
      [left, b.y - ry - mh],
      [b.x - rx - mw, top],
      [b.x + rx, top],
    ]
    const next = candidates
      .filter(
        ([x, y]) =>
          x >= 0 &&
          y >= 0 &&
          x + mw <= w &&
          y + mh <= h &&
          (x + mw <= b.x - rx || x >= b.x + rx || y + mh <= b.y - ry || y >= b.y + ry)
      )
      .sort(([x, y], [u, v]) => Math.hypot(x - left, y - top) - Math.hypot(u - left, v - top))[0]
    this.positionAt(...((next || [left, top]) as [number, number]))
  }
  private down(e: PointerEvent) {
    if (this.prompt || this.drag || e.button !== 0) return
    const hit = (e.target as Element).closest<HTMLElement>('[data-pad],[data-edit="move"]')
    if (!hit) return
    e.preventDefault()
    const key = hit.dataset.pad as PadId | undefined
    if (key) this.select(key)
    const b = (key ? hit : this.panel).getBoundingClientRect(),
      o = this.plane.getBoundingClientRect()
    this.drag = {
      id: e.pointerId,
      key: key || 'panel',
      x: e.clientX,
      y: e.clientY,
      left: b.left - o.left + (key ? b.width / 2 : 0),
      top: b.top - o.top + (key ? b.height / 2 : 0),
      started: false,
    }
    hit.setPointerCapture(e.pointerId)
  }
  private move(e: PointerEvent) {
    const drag = this.drag
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.started && Math.hypot(dx, dy) < 3) return
    drag.started = true
    const w = this.plane.clientWidth,
      h = this.plane.clientHeight
    const x = drag.left + dx,
      y = drag.top + dy
    if (drag.key === 'panel') {
      this.positionAt(x, y)
      this.position = {
        x: (this.panel.offsetLeft - this.plane.offsetLeft + this.panel.offsetWidth / 2) / w,
        y: (this.panel.offsetTop - this.plane.offsetTop) / h,
      }
      return
    }
    this.root.classList.add('te-moving')
    const config: PadConfig = this.draft[drag.key]
    config.x = pct((100 * clamp(x, w)) / w)
    config.y = pct((100 * clamp(y, h)) / h)
    this.draw()
    const panel = this.panel.getBoundingClientRect()
    this.panel.classList.toggle(
      'te-fade',
      e.clientX > panel.left - 16 &&
        e.clientX < panel.right + 16 &&
        e.clientY > panel.top - 16 &&
        e.clientY < panel.bottom + 16
    )
  }
  private up(e: PointerEvent) {
    if (!this.drag || this.drag.id !== e.pointerId) return
    this.drag = undefined
    this.root.classList.remove('te-moving')
    this.panel.classList.remove('te-fade')
    this.resize()
  }
}
