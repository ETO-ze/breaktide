import {
  Activity,
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Backpack,
  BadgeCheck,
  BatteryCharging,
  BookOpen,
  Box,
  Boxes,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  CircleCheck,
  CircleHelp,
  Clock3,
  Coins,
  Compass,
  Cross,
  Crosshair,
  Disc3,
  DoorOpen,
  Drone,
  Expand,
  Eye,
  FileCheck2,
  Gamepad2,
  HardDrive,
  HeartPulse,
  History,
  Keyboard,
  Layers,
  Lock,
  Map,
  MapPin,
  Maximize,
  Menu,
  Minimize,
  Minus,
  MousePointer2,
  Navigation,
  Package,
  PackageOpen,
  PanelTopOpen,
  Pause,
  Play,
  Plus,
  Radio,
  Radar,
  RotateCcw,
  Scan,
  ScanLine,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Signal,
  SlidersHorizontal,
  Smartphone,
  Square,
  Star,
  Swords,
  Target,
  Timer,
  Trash2,
  TriangleAlert,
  Trophy,
  User,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
} from 'lucide'
import { credits, gear, operators, roles, jobs, type GearId, type Role } from '../game/catalog'
declare global {
  interface Window {
    __ART__?: Record<string, string>
    breaktideBack?: () => boolean
    breaktidePause?: () => void
  }
}
const library = {
  Activity,
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Backpack,
  BadgeCheck,
  BatteryCharging,
  BookOpen,
  Box,
  Boxes,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  CircleCheck,
  CircleHelp,
  Clock3,
  Coins,
  Compass,
  Cross,
  Crosshair,
  Disc3,
  DoorOpen,
  Drone,
  Expand,
  Eye,
  FileCheck2,
  Gamepad2,
  HardDrive,
  HeartPulse,
  History,
  Keyboard,
  Layers,
  Lock,
  Map,
  MapPin,
  Maximize,
  Menu,
  Minimize,
  Minus,
  MousePointer2,
  Navigation,
  Package,
  PackageOpen,
  PanelTopOpen,
  Pause,
  Play,
  Plus,
  Radio,
  Radar,
  RotateCcw,
  Scan,
  ScanLine,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Signal,
  SlidersHorizontal,
  Smartphone,
  Square,
  Star,
  Swords,
  Target,
  Timer,
  Trash2,
  TriangleAlert,
  Trophy,
  User,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
}
export type IconName = keyof typeof library
export function icon(name: IconName, size = 20) {
  const paths = library[name]
    .map(
      ([tag, props]) =>
        `<${tag} ${Object.entries(props)
          .filter(([k]) => k !== 'key')
          .map(([k, v]) => `${k}="${v}"`)
          .join(' ')} />`
    )
    .join('')
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
}
export const art = (name: string) => {
  const path = 'art/' + name + '.webp'
  return window.__ART__?.[path] || path
}
export const logo = `<svg class="logo" width="60" height="48" viewBox="0 0 84 64" fill="currentColor" aria-hidden="true"><path d="M0 50 33 0h22L22 50zm28 0 16-24h14L71 6h12L55 50zm-7 7h30l-5 7H16z"/></svg>`
export const coin = `<svg class="coin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 1 22 6.5V17.5L12 23 2 17.5V6.5Z" fill="#eac383"/><path d="M12 4 19.3 8V16L12 20 4.7 16V8Z" stroke="#5e482c" stroke-width="1.35"/><path fill="#53442e" d="M6.9 15.3 11 8.7h2.7l-4.1 6.6Zm4.3 0 4.1-6.6h2.2l-4.1 6.6Z"/></svg>`
export const price = (v: number) => `<span class="price">${coin}${credits(v)}</span>`
export const slashes = '<span class="slashes" aria-hidden="true"><i></i><i></i><i></i></span>'
export const arrows = `<svg class="arrows" viewBox="0 0 44 34" fill="currentColor" aria-hidden="true"><path d="M0 0h11l12 17-12 17H0l12-17z" opacity=".36"/><path d="M17 0h11l12 17-12 17H17l12-17Z"/></svg>`
export function button(action: string, label: string, ic?: IconName, cls = 'secondary') {
  return `<button type="button" class="${cls}" data-do="${action}">${ic ? icon(ic) : ''}${label}</button>`
}
export function square(action: string, label: string, ic: IconName, cls = '') {
  return `<button type="button" class="icon-button ${cls}" data-do="${action}" title="${label}" aria-label="${label}">${icon(ic, 22)}</button>`
}
export const skillIcon: Record<Role, IconName> = {
  vanguard: 'Radar',
  kite: 'Signal',
  drift: 'ChevronsRight',
  ember: 'Zap',
  pilot: 'Cross',
  mender: 'HeartPulse',
  warden: 'ShieldCheck',
  bolt: 'BatteryCharging',
}
export const pic = (id: number, cls = 'item-pic') =>
  `<img src="${art('item-' + id)}" class="${cls}" alt="" draggable="false">`
export const portrait = (r: Role) => `<img class="face" src="${art('face-' + r)}" alt="" draggable="false">`
export const gearTile = (id: GearId) =>
  `<button type="button" data-do="slot:${gear[id].slot}" class="gear-tile" aria-label="更换${gear[id].name}" title="${gear[id].name}">${pic(gear[id].image)}<span>${gear[id].name}</span></button>`
export function portraits(selected: Role, full = false) {
  const list = full
    ? roles
    : jobs.map((job) =>
        operators[selected].job === job ? selected : roles.find((k) => operators[k].job === job)!
      )
  return `<div class="portraits ${full ? 'roster' : 'quick'}">${list.map((r) => `<button type="button" class="portrait ${r === selected ? 'chosen' : ''}" data-do="role:${r}" aria-pressed="${r === selected}" aria-label="选择${operators[r].name}" title="${operators[r].name} · ${operators[r].job}">${portrait(r)}${full ? '<em>' + operators[r].name + '</em>' : ''}${r === selected ? '<span>' + icon('Check', 14) + '</span>' : ''}</button>`).join('')}</div>`
}
export const qs = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) =>
  root.querySelector<T>(selector)!
export function titleLine(name: string, en: string) {
  return `<div class="titleline">${slashes}<h2>${name}</h2><b>${en}</b></div>`
}
export const key = (str: string) => `<kbd>${str}</kbd>`
export const date = (time: number) => {
  const d = new Date(time)
  return (
    [d.getMonth() + 1, d.getDate()].map((s) => String(s).padStart(2, '0')).join('/') +
    '  ' +
    [d.getHours(), d.getMinutes()].map((s) => String(s).padStart(2, '0')).join(':')
  )
}
