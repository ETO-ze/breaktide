import {
  controls,
  sections,
  profiles,
  ids,
  displayCode,
  assign,
  allowed,
  findAction,
  defaults,
  type Action,
  type Scope,
} from '../platform/bindings'
import { roles, operators, type Role } from '../game/catalog'
import { button, icon, square, titleLine } from './parts'
type Pending = { action: Action; code: string; other: Action }
export class KeyEditor {
  private scope: Scope = 'all'
  private section = 0
  private capture?: Action
  private conflict?: Pending
  private restoring = false
  private warning = ''
  private note = ''
  private top = 0
  constructor(
    private host: HTMLElement,
    private isOpen: () => boolean,
    private close: () => void
  ) {
    document.addEventListener(
      'keydown',
      (e) => {
        if (!this.isOpen()) return
        if (e.code === 'Escape') {
          e.stopImmediatePropagation()
          e.preventDefault()
          if (e.repeat) return
          if (this.capture || this.conflict || this.restoring) this.act('cancel')
          else this.close()
        } else if (this.capture) {
          e.stopImmediatePropagation()
          e.preventDefault()
          if (e.repeat || e.code.startsWith('Alt')) return
          this.choose((e.altKey ? 'Alt+' : '') + e.code)
        } else {
          e.stopImmediatePropagation()
          if (this.conflict || this.restoring) {
            const code = (e.altKey ? 'Alt+' : '') + e.code
            const a = findAction(profiles.current, code)
            if (a === 'no' || a === 'yes') {
              e.preventDefault()
              if (!e.repeat) this.act(a === 'no' ? 'cancel' : this.conflict ? 'swap' : 'reset')
            }
          }
        }
      },
      true
    )
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.isOpen() || !this.capture || e.pointerType !== 'mouse') return
        if ((e.target as Element)?.closest('[data-do="keys:cancel"]')) return
        e.stopImmediatePropagation()
        e.preventDefault()
        this.choose('Mouse' + e.button)
      },
      true
    )
    document.addEventListener(
      'wheel',
      (e) => {
        if (!this.isOpen() || !this.capture || !e.deltaY) return
        e.stopImmediatePropagation()
        e.preventDefault()
        this.choose(e.deltaY > 0 ? 'WheelDown' : 'WheelUp')
      },
      { passive: false, capture: true }
    )
    document.addEventListener('contextmenu', (e) => {
      if (this.isOpen()) e.preventDefault()
    })
    document.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement
      if (this.isOpen() && el.id === 'scope') {
        this.scope = el.value as Scope
        this.act('cancel')
      }
    })
  }
  start(role: Role) {
    this.scope = profiles.personal[role] ? role : 'all'
    this.top = this.section = 0
    this.clear()
  }
  private clear() {
    this.note = this.warning = ''
    this.capture = this.conflict = undefined
    this.restoring = false
  }
  private choose(code: string) {
    const name = this.capture!
    const table = profiles.get(this.scope)
    const other = findAction(table, code)
    if (!allowed(code) || !assign(table, name, code)) {
      this.warning = allowed(code)
        ? '持续按住的操作不能绑定滚轮或 Alt 组合，请换一个键'
        : '该键由浏览器或系统保留，请重新选择'
      this.render()
      return
    }
    this.clear()
    if (other && other !== name) this.conflict = { action: name, code, other }
    else if (!other) this.save(name, code)
    this.render()
  }
  private save(name: Action, code: string) {
    const next = assign(profiles.get(this.scope), name, code)
    if (!next || !profiles.set(this.scope, next)) return
    this.note = profiles.save() ? '按键已保存' : '本次生效 · 浏览器无法写入'
  }
  act(id: string) {
    this.top = this.host.querySelector('.keys-table')?.scrollTop || 0
    const conflict = this.conflict,
      reset = this.restoring
    this.clear()
    if (id.startsWith('page-')) {
      this.section = Number(id.substring(5))
      this.top = 0
    }
    if (id.startsWith('set-')) this.capture = id.substring(4) as Action
    if (id === 'restore') this.restoring = true
    if (id === 'reset' && reset) {
      profiles.reset(this.scope)
      this.note = profiles.save()
        ? this.scope === 'all'
          ? '已恢复默认键位'
          : '已恢复为通用方案'
        : '本次生效 · 浏览器无法写入'
    }
    if (id === 'swap' && conflict) this.save(conflict.action, conflict.code)
    this.render()
  }
  render() {
    const table = profiles.get(this.scope),
      base = this.scope === 'all' ? defaults() : profiles.common
    const category = ids.filter((id) => controls[id][0] === this.section)
    const pending = this.conflict
    const keycap = (code: string) => '<kbd>' + displayCode(code) + '</kbd>'
    const scopeName = this.scope === 'all' ? '通用' : operators[this.scope].name
    const prompt = this.capture
      ? `<h3>绑定「${controls[this.capture][1]}」</h3>
      <div class="listening">${icon('Keyboard', 38)}<strong>请按新键</strong></div>
      <p>支持键盘、Alt + 字母、鼠标按键与滚轮。Esc 取消。</p>${this.warning ? '<p class="warn">' + this.warning + '</p>' : ''}`
      : pending
        ? `<h3>按键已被占用</h3><p>${keycap(pending.code)} 当前用于「${controls[pending.other][1]}」。交换后</p>
      <div class="swap-preview"><span>${controls[pending.action][1]} ${keycap(pending.code)}</span><span>${controls[pending.other][1]} ${keycap(table[pending.action])}</span></div>`
        : this.restoring
          ? `<h3>${this.scope === 'all' ? '恢复全部默认键位？' : '取消此干员的独立键位？'}</h3>
      <p>${this.scope === 'all' ? '通用及全部干员的自定义键位将被重置。其他设置与存档不受影响。' : scopeName + '将重新跟随通用键位，其他干员保持不变。'}</p>`
          : ''
    this.host.innerHTML = `<div class="veil" data-veil></div><section class="panel dialog key-settings" aria-label="键鼠设置" role="dialog" aria-modal="true">
      <header>${titleLine('键鼠设置', 'PC CONTROLS')}${square('close', '关闭', 'X')}</header>
      <div class="keys-top"><label>操作方案　<select id="scope" aria-label="操作方案"><option value="all">全部干员 · 通用</option>${roles.map((role) => `<option value="${role}" ${this.scope === role ? 'selected' : ''}>${operators[role].name}${profiles.personal[role] ? ' · 独立' : ''}</option>`).join('')}</select></label>
      <span>${this.scope === 'all' ? '通用改动不影响已独立设置的干员' : profiles.personal[this.scope] ? '正在使用独立键位' : '首次改键会复制当前通用方案'}</span></div>
      <div class="keys-body">
      <nav aria-label="操作分类">${sections.map((s, i) => `<button data-do="keys:page-${i}" aria-pressed="${i === this.section}"><small>0${i + 1}</small>${s}</button>`).join('')}</nav>
      <div class="keys-table"><div class="key-line key-titles"><span>操作</span><span>${this.scope === 'all' ? '默认' : '通用'}</span><span>当前绑定</span></div>
      ${category.map((id) => `<div class="key-line ${table[id] !== base[id] ? 'modified' : ''}"><b>${controls[id][1]}</b><span>${displayCode(base[id])}</span><button aria-label="修改${controls[id][1]}" data-do="keys:set-${id}">${keycap(table[id])}${icon('Keyboard', 18)}</button></div>`).join('')}
      </div></div>
      <footer>${button('keys:restore', this.scope === 'all' ? '恢复默认' : '跟随通用', 'RotateCcw')}<small role="status">${this.note || '点击按键修改 · 自动保存到本机'}</small>${button('close', '完成', 'Check', 'primary')}</footer>
      ${prompt ? `<div class="keys-mask"><article role="alertdialog">${prompt}<div class="buttons">${button('keys:cancel', '取消')}${pending ? button('keys:swap', '交换按键', 'Check', 'primary') : this.restoring ? button('keys:reset', '确认恢复', 'Check', 'primary') : ''}</div></article></div>` : ''}
    </section>`
    this.host.querySelector('.keys-table')!.scrollTop = this.top
    if (prompt) {
      for (const el of this.host.querySelectorAll<HTMLElement>('.key-settings > :not(.keys-mask)'))
        el.setAttribute('inert', '')
      this.host.querySelector<HTMLElement>('[data-do="keys:cancel"]')?.focus()
    }
  }
}
