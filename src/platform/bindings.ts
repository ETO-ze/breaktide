import { roles, type Role } from '../game/catalog'

export const sections = ['移动与姿态', '装置与操作', '技能与支援', '地图与交流', '界面与整备']
// Physical codes allow punctuation, alternate layouts and mouse side buttons without relying on localized key strings.
export const controls = {
  forward: [0, '前进', 'KeyW'],
  left: [0, '左移', 'KeyA'],
  backward: [0, '后退', 'KeyS'],
  right: [0, '右移', 'KeyD'],
  run: [0, '奔跑 / 聚焦时屏息', 'ShiftLeft'],
  auto: [0, '自动奔跑', 'Equal'],
  quiet: [0, '切换静步', 'CapsLock'],
  jump: [0, '跳跃 / 翻越', 'Space'],
  crouch: [0, '切换蹲姿', 'KeyC'],
  duck: [0, '按住蹲下', 'ControlLeft'],
  prone: [0, '卧倒 / 起身', 'KeyZ'],
  leanL: [0, '向左侧身', 'KeyQ'],
  leanR: [0, '向右侧身', 'KeyE'],
  dive: [0, '向前奔跑时飞扑', 'KeyJ'],
  fire: [1, '发射 / 近战', 'Mouse0'],
  aim: [1, '按住聚焦', 'Mouse2'],
  charge: [1, '充能 / 长按选电芯', 'KeyR'],
  primary: [1, '主装置', 'Digit1'],
  backup: [1, '备用装置', 'Digit2'],
  melee: [1, '近战工具', 'Digit3'],
  other: [1, '袖珍装置 / 兵种工具', 'Digit4'],
  next: [1, '下一件装置', 'WheelDown'],
  prev: [1, '上一件装置', 'WheelUp'],
  single: [1, '单次 / 连续脉冲', 'KeyB'],
  zoom: [1, '切换聚焦倍率', 'KeyN'],
  lamp: [1, '照明', 'KeyU'],
  target: [1, '设备总开关 / 长按选择', 'KeyY'],
  night: [1, '夜视显示', 'Alt+KeyK'],
  inspect: [1, '检视当前装置', 'KeyI'],
  pick: [2, '交互 / 回收 / 救援', 'KeyF'],
  aux: [2, '背扶 / 放下 / 快捷交流', 'KeyH'],
  skill: [2, '干员技能', 'KeyX'],
  tool1: [2, '战术道具一', 'KeyV'],
  tool2: [2, '战术道具二', 'KeyG'],
  wheel: [2, '医疗 / 阵地支援', 'Digit5'],
  repair: [2, '工程维修', 'Digit6'],
  heal: [2, '快速使用恢复包', 'KeyK'],
  skillView: [2, '检视干员技能', 'Alt+KeyX'],
  toolView1: [2, '检视道具一', 'Alt+KeyV'],
  toolView2: [2, '检视道具二', 'Alt+KeyG'],
  dropHover: [4, '背包 · 放回指针处物资', 'Alt+KeyD'],
  map: [3, '战术地图', 'KeyM'],
  bag: [3, '背包 / 计分板', 'Tab'],
  mark: [3, '标记目标', 'Mouse1'],
  radio: [3, '小队指令（离线）', 'KeyT'],
  chat: [3, '小队文字', 'Enter'],
  emoji: [3, '表情信号', 'F2'],
  guide: [4, '干员档案与指南', 'F1'],
  health: [4, '健康状态', 'F3'],
  yes: [4, '弹窗确认', 'F4'],
  no: [4, '弹窗取消', 'F5'],
  deploy: [4, '重新整备（阵地）', 'F6'],
  pause: [4, '暂停', 'KeyP'],
  lookL: [0, '视角向左', 'ArrowLeft'],
  lookR: [0, '视角向右', 'ArrowRight'],
  lookU: [0, '视角向上', 'ArrowUp'],
  lookD: [0, '视角向下', 'ArrowDown'],
} as const
export type Action = keyof typeof controls
export type Bindings = Record<Action, string>
export type Scope = Role | 'all'
export const ids = Object.keys(controls) as Action[]
const held = new Set<Action>([
  'forward',
  'backward',
  'left',
  'right',
  'run',
  'aim',
  'fire',
  'duck',
  'leanL',
  'leanR',
  'lookL',
  'lookR',
  'lookU',
  'lookD',
])
export const defaults = () => Object.fromEntries(ids.map((a) => [a, controls[a][2]])) as Bindings
export const storageKey = 'breaktide.controls.pc.v1'
const labels: Record<string, string> = {
  Space: '空格',
  ShiftLeft: 'Shift',
  ShiftRight: '右 Shift',
  ControlLeft: 'Ctrl',
  ControlRight: '右 Ctrl',
  CapsLock: 'Caps',
  Equal: '=',
  Minus: '−',
  Backquote: '~',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Quote: "'",
  Semicolon: ';',
  Comma: ',',
  Period: '.',
  Slash: '/',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  WheelDown: '滚轮↓',
  WheelUp: '滚轮↑',
  Mouse0: '左键',
  Mouse1: '中键',
  Mouse2: '右键',
  Mouse3: '侧键1',
  Mouse4: '侧键2',
}
export const displayCode = (code: string) =>
  labels[code] || code.replace(/^(Alt\+)?(Key|Digit)/, '$1').replace('Numpad', 'Num ')
export const allowed = (code: string) =>
  typeof code === 'string' &&
  (Object.prototype.hasOwnProperty.call(labels, code) ||
    /^((Alt\+)?Key[A-Z]|Digit[0-9]|F[1-9]|F10|Numpad([0-9]|Enter|Add|Subtract|Decimal|Multiply|Divide)|Enter|Tab|Home|End|PageUp|PageDown|Insert|Delete|Backspace)$/.test(
      code
    ))
export const accepts = (a: Action, code: string) =>
  allowed(code) && (!held.has(a) || (!code.startsWith('Wheel') && !code.startsWith('Alt+')))
export const findAction = (table: Bindings, code: string) => ids.find((k) => table[k] === code)
export function assign(table: Bindings, a: Action, code: string): Bindings | null {
  if (!accepts(a, code)) return null
  const old = findAction(table, code)
  if (old && !accepts(old, table[a])) return null
  const result = { ...table }
  if (old) result[old] = table[a]
  result[a] = code
  return result
}
function validate(t: Bindings) {
  return t && ids.every((id) => accepts(id, t[id])) && new Set(ids.map((id) => t[id])).size === ids.length
}
export class Profiles {
  common = defaults()
  personal: Partial<Record<Role, Bindings>> = {}
  role?: Role
  get current() {
    return (this.role && this.personal[this.role]) || this.common
  }
  get(scope: Scope) {
    return scope === 'all' ? this.common : this.personal[scope] || this.common
  }
  set(scope: Scope, table: Bindings) {
    if (!validate(table)) return false
    if (scope === 'all') this.common = { ...table }
    else this.personal[scope] = { ...table }
    return true
  }
  reset(scope: Scope) {
    if (scope === 'all') {
      this.common = defaults()
      this.personal = {}
    } else delete this.personal[scope]
  }
  load(raw: string | null) {
    try {
      if (!raw) return
      const data = JSON.parse(raw)
      if (!this.set('all', data.common)) return
      this.personal = {}
      for (const role of roles) if (data.personal?.[role]) this.set(role, data.personal[role])
    } catch {
      /* use safe defaults when storage is unavailable */
    }
  }
  save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ common: this.common, personal: this.personal }))
      return true
    } catch {
      return false
    }
  }
}
export const profiles = new Profiles()
try {
  profiles.load(localStorage.getItem(storageKey))
} catch {}
export const bind = (a: Action) => displayCode(profiles.current[a])
export const wasd = () => (['forward', 'left', 'backward', 'right'] as Action[]).map(bind).join('')
