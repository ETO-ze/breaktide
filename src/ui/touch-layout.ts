import { icon, type IconName, skillIcon } from './parts'
import { gear, operators, usedSlots } from '../game/catalog'
import { belts, jobNames, tools } from '../game/field'
import type { Raid } from '../game/simulation'

export type PadConfig = { x: number; y: number; size: number; opacity: number }
const pad = (
  name: string,
  x: number,
  y: number,
  width: number,
  glyph: IconName,
  action = '',
  short = '',
  opacity = 86,
  height = width
) => ({ name, x, y, width, height, glyph, action, short, opacity })
// Centres are percentages of the safe play area. Nominal sizes are relative to a 760 × 354 landscape viewport.
export const pads = {
  map: pad('战术地图', 7.1, 14, 90, 'Map', 'tactical', '', 97),
  leftFire: pad('左侧脉冲', 6.3, 40, 47, 'Crosshair', '', '', 67),
  auto: pad('自动跑 / 屏息', 15.5, 43, 37, 'ChevronsRight', 'auto', '', 79),
  quiet: pad('静步', 22.2, 50, 34, 'Waves', 'quiet', '', 73),
  stick: pad('移动摇杆', 13, 69, 98, 'ChevronDown', '', '', 80),
  aux: pad('背扶 / 放下', 26, 61, 35, 'Users', 'aux', '', 77),
  pick: pad('交互 / 救援', 31.6, 72, 42, 'PackageOpen', 'pick', '交互', 87),
  wheel: pad('医疗 / 支援', 24, 83, 43, 'HeartPulse', 'wheel', '', 91),
  bag: pad('背包 / 计分板', 30.3, 92.2, 41, 'Backpack', 'inventory', '', 95),
  primary: pad('主装置', 40.8, 92.2, 100, 'Zap', 'device:0', '主装置', 97, 42),
  backup: pad('备用装置', 53.9, 92.2, 86, 'Zap', 'swap', '备用', 94, 42),
  melee: pad('能量环', 63.1, 92.2, 39, 'Disc3', 'device:2', '', 88),
  other: pad('袖珍 / 兵种', 69.4, 92.2, 39, 'BatteryCharging', 'device:3', '', 89),
  skill: pad('干员技能', 68.2, 70.5, 48, 'Radar', 'skill', '', 96),
  tool1: pad('战术道具一', 74.6, 64, 39, 'Layers', 'tool:0', '', 88),
  tool2: pad('战术道具二', 74.2, 76.8, 39, 'Box', 'tool:1', '', 88),
  charge: pad('充能 / 选电芯', 78.5, 91.1, 44, 'RotateCcw', 'charge', '', 88),
  leanL: pad('左侧身', 79.7, 34.5, 37, 'ChevronLeft', 'leanL', '', 73),
  leanR: pad('右侧身', 86, 34.5, 37, 'ChevronRight', 'leanR', '', 73),
  focus: pad('聚焦', 94, 35.7, 49, 'Scan', '', '', 88),
  fire: pad('右侧脉冲', 85.4, 57.5, 68, 'Crosshair', '', '', 84),
  jump: pad('跳跃 / 翻越', 95.6, 55.8, 45, 'ArrowUpRight', 'jump', '', 89),
  crouch: pad('蹲下 / 起身', 94.6, 74.4, 44, 'ChevronDown', 'crouch', '', 89),
  prone: pad('卧倒', 87.1, 82.6, 43, 'Minus', 'prone', '', 87),
  dive: pad('奔跑飞扑', 94.3, 91.2, 39, 'ChevronsRight', 'dive', '', 82),
  mark: pad('标记目标', 74.2, 9, 37, 'MapPin', 'mark', '', 84),
  radio: pad('小队 / 文字', 81.6, 7.6, 36, 'Radio', 'radio', '', 84),
  more: pad('扩展操作', 88.8, 7.6, 36, 'Menu', 'more', '', 89),
  pause: pad('暂停设置', 96, 7.6, 36, 'Settings', 'pause', '', 88),
}
export type PadId = keyof typeof pads
export type TouchLayout = Record<PadId, PadConfig>
export const padIds = Object.keys(pads) as PadId[]
export const touchKey = 'breaktide.controls.touch.v1'
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export const defaults = () =>
  Object.fromEntries(
    padIds.map((id) => {
      const { x, y, opacity } = pads[id]
      return [id, { x, y, size: 100, opacity }]
    })
  ) as TouchLayout
export function normalize(raw: unknown) {
  const result = defaults()
  if (!raw || typeof raw !== 'object') return result
  for (const id of padIds) {
    const p = (raw as TouchLayout)[id]
    if (!p || ![p.x, p.y, p.size, p.opacity].every(Number.isFinite)) continue
    result[id] = {
      x: clamp(p.x, 0, 100),
      y: clamp(p.y, 0, 100),
      size: clamp(p.size, 60, 160),
      opacity: clamp(p.opacity, 15, 100),
    }
  }
  return result
}
let session: TouchLayout | undefined
export function loadLayout(): TouchLayout {
  if (session) return normalize(session)
  try {
    return normalize(JSON.parse(localStorage.getItem(touchKey) || 'null'))
  } catch {
    return defaults()
  }
}
export function saveLayout(layout: TouchLayout) {
  session = normalize(layout)
  try {
    localStorage.setItem(touchKey, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}
export function boxOf(id: PadId, p: PadConfig, w: number, h: number) {
  const def = pads[id],
    u = (Math.min(w / 760, h / 354, 2) * p.size) / 100
  const width = Math.min(w, Math.max(20, def.width * u)),
    height = Math.min(h, Math.max(20, def.height * u))
  return {
    width,
    height,
    x: clamp((w * p.x) / 100, width / 2, w - width / 2),
    y: clamp((h * p.y) / 100, height / 2, h - height / 2),
  }
}
export function placePads(plane: HTMLElement, layout: TouchLayout) {
  const w = plane.clientWidth,
    h = plane.clientHeight
  if (!w || !h) return
  for (const el of plane.querySelectorAll<HTMLElement>('[data-pad]')) {
    const id = el.dataset.pad as PadId,
      p = layout[id]
    const { x, y, width, height } = boxOf(id, p, w, h)
    Object.assign(el.style, {
      width: width + 'px',
      height: height + 'px',
      left: x + 'px',
      top: y + 'px',
      opacity: String(p.opacity / 100),
      fontSize: clamp(height * 0.245, 8, 23) + 'px',
    })
  }
}
const poses: Partial<Record<PadId, string>> = {
  jump: 'M12 8l-3 6 5 2 1 6M9 14l-5-1-2 4M5 8l6 2 6-2 2-6',
  crouch: 'M13 9l-6 5 8 2-3 5H5M11 11l4 2 6-1',
  prone: 'M2 17l6-2 6 1 3-3 4 3M3 20h18',
  dive: 'M2 9l5 4 6-1 4 3h5M2 14l4 1M4 19h16',
  quiet: 'M12 8l-2 6 4 3-1 5M10 14l-4 6H3M5 10l6-1 6 4 4-2',
  leanL: 'M9 8l5 5v8M14 13l-6 2-4-3M4 4H1v16',
  leanR: 'M15 8l-5 5v8M10 13l6 2 4-3M20 4h3v16',
}
const heads: Partial<Record<PadId, string>> = {
  jump: '13 5',
  crouch: '16 6',
  prone: '17 10',
  dive: '16 9',
  quiet: '13 5',
  leanL: '7 5',
  leanR: '17 5',
}
function glyph(id: PadId) {
  const d = poses[id],
    head = heads[id]
  if (!d || !head) return icon(pads[id].glyph, 23)
  const [x, y] = head.split(' ')
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/><circle cx="${x}" cy="${y}" r="2" fill="currentColor" stroke-width="1"/></svg>`
}
export function padMarkup(live = false) {
  return padIds
    .map((id) => {
      const p = pads[id],
        domId = id === 'stick' ? 'move-stick' : id === 'fire' || id === 'focus' ? id : ''
      const kind =
        id === 'primary' || id === 'backup'
          ? 'slot'
          : id === 'stick'
            ? 'joystick'
            : id === 'map'
              ? 'radar'
              : 'round'
      const inside =
        kind === 'joystick'
          ? `<span>${glyph(id)}</span><i></i>`
          : kind === 'slot'
            ? `<span>${p.short}</span><strong>${id === 'primary' ? '24' : '12'}<small> / ${id === 'primary' ? '24' : '12'}</small></strong><i></i>`
            : `${glyph(id)}<b>${p.short}</b>`
      return `<button type="button" class="touch-pad tp-${kind}" data-pad="${id}" ${live && domId ? 'id="' + domId + '"' : ''} ${live && p.action ? 'data-do="' + p.action + '"' : ''} aria-label="${p.name}">${inside}</button>`
    })
    .join('')
}
const write = (node: Element, value: string) => {
  if (node.textContent !== value) node.textContent = value
}
export class TouchDisplay {
  private layout = loadLayout()
  private nodes = {} as Record<PadId, HTMLElement>
  private lastRole = ''
  private slots = ['', '']
  private lastKit = ''
  private lastW = 0
  private lastH = 0
  private isBattle = false
  constructor(
    private plane: HTMLElement,
    private mini: HTMLCanvasElement,
    private owner: HTMLElement
  ) {
    for (const el of plane.querySelectorAll<HTMLElement>('[data-pad]')) this.nodes[el.dataset.pad as PadId] = el
  }
  enable(value: boolean) {
    this.plane.hidden = !value
    if (value) {
      this.nodes.map.append(this.mini)
      this.layout = loadLayout()
      this.resize()
    } else this.owner.prepend(this.mini)
  }
  resize() {
    this.lastW = innerWidth
    this.lastH = innerHeight
    placePads(this.plane, this.layout)
  }
  update(r: Raid) {
    if (this.lastW !== innerWidth || this.lastH !== innerHeight) this.resize()
    const n = this.nodes,
      f = r.field
    if (this.lastRole !== r.role || this.isBattle !== !!r.battle) {
      this.lastRole = r.role
      this.isBattle = !!r.battle
      this.lastKit = ''
      const update = (id: PadId, g: IconName, label: string) => {
        n[id].querySelector('svg')!.outerHTML = icon(g)
        n[id].setAttribute('aria-label', label)
      }
      update('bag', r.battle ? 'Trophy' : 'Backpack', r.battle ? '计分板' : '背包')
      update('skill', skillIcon[r.role], operators[r.role].skill)
      update('wheel', r.battle ? 'Radio' : 'HeartPulse', r.battle ? '阵地支援' : '医疗轮盘')
      update('other', r.battle ? 'Shield' : 'BatteryCharging', r.battle ? jobNames[f.job] : '流萤')
      const belt = belts[r.role]
      for (const [i, id] of (['tool1', 'tool2'] as const).entries()) {
        const tool = belt[i]
        const icons = {
          wave: 'ScanLine',
          burst: 'Disc3',
          reserve: 'BatteryCharging',
          barrier: 'Shield',
          beacon: 'Cross',
          boost: 'ChevronsRight',
        } as const
        update(id, icons[tool], tools[tool][0])
      }
    }
    const slot = f.melee ? 2 : f.pocket ? 3 : r.secondary ? 1 : 0
    for (const [i, id] of (['primary', 'backup'] as const).entries()) {
      const el = n[id],
        value = r.cells[i],
        max = r.devices[i].energy
      const name = gear[i ? r.loadout.secondary : r.loadout.device].name
      const label = (i ? '副' : '主') + ' · ' + name
      const charge = slot === i && r.reload > 0 ? r.reload.toFixed(1) + 's' : String(value)
      const key = label + '/' + charge + '/' + slot + '/' + f.single + '/' + f.cell
      if (this.slots[i] !== key) {
        this.slots[i] = key
        el.classList.toggle('on', slot === i)
        write(el.querySelector('span')!, label)
        el.querySelector('strong')!.innerHTML =
          charge + '<small> / ' + max + (slot === i ? '　' + (f.single ? '单' : '连') : '') + '</small>'
        el.querySelector('i')!.style.width = (100 * value) / max + '%'
      }
    }
    const counts = [
      r.active ? Math.ceil(r.active) : Math.ceil(r.cooldown),
      Math.ceil(f.beltCd[0]),
      Math.ceil(f.beltCd[1]),
      Math.ceil(f.jobCd),
      Math.ceil(f.supportCd),
      r.meds,
      f.budget,
      r.kills,
      r.me.deaths,
      usedSlots(r.cargo),
      f.reserve,
      slot,
      r.stats.capacity,
      !!r.active,
    ].join('|')
    if (this.lastKit !== counts) {
      this.lastKit = counts
      const label = (id: PadId, t: string) => write(n[id].querySelector('b')!, t)
      const cooldown = (id: PadId, time: number, fallback = '', active = false) => {
        label(id, time ? Math.ceil(time) + 's' : fallback)
        n[id].classList.toggle('cooling', time > 0 && !active)
        n[id].classList.toggle('on', active)
      }
      cooldown('skill', r.active || r.cooldown, '', r.active > 0)
      cooldown('tool1', f.beltCd[0])
      cooldown('tool2', f.beltCd[1])
      cooldown('other', f.jobCd, r.battle ? '' : String(f.reserve), slot === 3)
      cooldown('wheel', f.supportCd, String(r.battle ? f.budget : r.meds))
      label('bag', r.battle ? r.kills + '/' + r.me.deaths : usedSlots(r.cargo) + '/' + r.stats.capacity)
      n.melee.classList.toggle('on', slot === 2)
    }
    n.crouch.classList.toggle('on', r.crouched && !r.proneActive)
    n.prone.classList.toggle('on', r.proneActive)
    n.quiet.classList.toggle('on', r.quiet)
    n.focus.classList.toggle('on', r.aim > 0.45)
    n.leanL.classList.toggle('on', r.lean < -0.05)
    n.leanR.classList.toggle('on', r.lean > 0.05)
    n.aux.classList.toggle('on', !!f.carrying)
    n.mark.classList.toggle('on', !!f.marker)
    n.charge.classList.toggle('on', !!(f.pocket ? f.pocketWait : r.reload))
    n.auto.classList.toggle('on', r.sprinting || r.steady)
    n.pick.classList.toggle('ready', !!(r.nearby || r.rescue.nearby || f.nearSite))
  }
}
