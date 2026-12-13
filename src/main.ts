import { TouchEditor } from './ui/touch-editor'
import {
  credits,
  gear,
  gearIds,
  type EscortOrder,
  operators,
  loot,
  scenarios,
  modes,
  bySide,
  strengthNames,
  type Scenario,
  type Strength,
  type Scale,
  type Team,
  type Difficulty,
  type GearId,
  type Role,
  type Slot,
} from './game/catalog'
import { equip, readProfile, saveProfile, sell, settle, type Quality } from './game/profile'
import { encodeTransfer, decodeTransfer, replaceProgress, previousTransfer } from './game/transfer'
import { Raid, type Deployment } from './game/simulation'
import { Controls, isTouch } from './platform/input'
import { Sound } from './platform/audio'
import { showModel, hideModel, controlModel } from './render/turntable'
import { makeView, type View } from './render/world'
import { Hud } from './ui/hud'
import { Chart } from './ui/map'
import { profiles } from './platform/bindings'
import { KeyEditor } from './ui/keymap'
import { destination } from './ui/field-ui'
import { cellNames } from './game/field'
import { initialMenu, menuHTML, reportHTML, type Page } from './ui/menu'
import { deployPanel, confirmDialog, inspection, reviewSave, overlay, type Dialog } from './ui/panels'
import { art, logo, qs, slashes } from './ui/parts'

const menu = qs('#menu'),
  scene = qs('#scene'),
  canvas = qs<HTMLCanvasElement>('#world')
const hudElement = qs('#hud'),
  modal = qs('#modal'),
  toast = qs('#toast')
const p = readProfile(),
  ui = initialMenu(),
  sound = new Sound(),
  hud = new Hud(hudElement)
const dialogs: Dialog[] = []
let draft: Deployment | undefined
let pendingSave: typeof p | null = null
let transferText = ''
let r: Raid | undefined, view: View | undefined
let loading = false,
  reporting = false,
  guideTouch = false,
  canSave = true
let measuredAt = 0,
  drawn = 0
let last = 0,
  accumulated = 0,
  anim = 0,
  toastId = 0
const getTouch = () => ui.native || isTouch() || p.prefs.touch
const panel = () => dialogs[dialogs.length - 1]
const playing = () => (!loading && !panel() && r && !r.result ? r : undefined)
const input = new Controls(canvas, hud, playing, getTouch, () => p.prefs.sensitivity, action, panel)
const chart = new Chart()
const padEditor = new TouchEditor(modal, (saved) => {
  closePanel()
  if (saved) notice('触屏布局已保存')
})
const editor = new KeyEditor(
  modal,
  () => panel() === 'bindings',
  () => closePanel()
)
sound.enabled = p.prefs.sound

function notice(t: string) {
  window.clearTimeout(toastId)
  toast.hidden = false
  toast.textContent = t
  toastId = window.setTimeout(() => {
    toast.hidden = true
  }, 2200)
}
function save() {
  const ok = saveProfile(p)
  if (!ok && canSave) notice('无法写入本地存档，进度仅保留到本次关闭')
  canSave = ok
}
function render() {
  if (r || loading || reporting) return
  profiles.role = p.role
  ui.full = !!document.fullscreenElement
  ui.touch = getTouch()
  const scroll = menu.querySelector('.page-' + ui.page + ' .screen')?.scrollTop || 0
  const stockScroll = menu.querySelector('.stock-grid')?.scrollTop || 0
  menu.innerHTML = menuHTML(p, ui)
  if (scroll) qs('.screen', menu).scrollTop = scroll
  if (stockScroll && menu.querySelector('.stock-grid')) qs('.stock-grid', menu).scrollTop = stockScroll
  menu.hidden = false
}
function home(page: Page = 'lobby') {
  if (r) return
  reporting = false
  ui.page = page
  if (page === 'gear') ui.item = p.loadout[ui.slot]
  if (page === 'warehouse') ui.cargoIndex = 0
  render()
}
function redrawPanel() {
  const d = panel()
  if (d !== 'inspect') hideModel()
  if (d !== 'deploy') draft = undefined
  modal.hidden = !d
  modal.classList.toggle('touch-mode', d === 'guide' ? guideTouch : getTouch())
  if (!d) {
    modal.innerHTML = ''
    menu.removeAttribute('inert')
    hudElement.removeAttribute('inert')
    return
  }
  menu.setAttribute('inert', '')
  hudElement.setAttribute('inert', '')
  if (d === 'touch-layout') {
    padEditor.open()
    return
  }
  if (d === 'bindings') {
    editor.render()
    return
  }
  if (d === 'deploy' && r && draft) {
    const scroll = modal.querySelector('.deploy-panel .dialog-body')?.scrollTop || 0
    modal.innerHTML = deployPanel(p, r, draft)
    if (scroll) qs('.dialog-body', modal).scrollTop = scroll
  } else if (d === 'review-save' && pendingSave) {
    modal.innerHTML = reviewSave(p, pendingSave)
  } else if (d === 'inspect') {
    const special = r?.field.melee ? 'loop' : r?.field.pocket ? 'pocket' : undefined
    const item = r ? (special ? r.loadout.secondary : r.device) : ui.page === 'gear' ? ui.item : undefined
    const current = r ? { ...p, role: r.role, loadout: r.loadout } : p
    modal.innerHTML = inspection(current, item, r)
    const holder = qs('#preview-canvas')
    const kit = { ...current.loadout }
    if (item) kit[gear[item].slot] = item
    void showModel(holder, { role: current.role, kit, special, slot: item ? gear[item].slot : undefined }).then(
      (ok) => {
        if (ok || !holder.isConnected) return
        const img = document.createElement('img')
        img.src = art(item ? 'item-' + gear[item].image : p.role)
        img.alt = '外观预览'
        holder.textContent = ''
        if (special) holder.textContent = r?.field.currentName || '装置预览'
        else holder.appendChild(img)
        holder.closest('.inspection')?.classList.add('no-model')
        qs('.stage-hint').textContent = '图形兼容模式 · 静态预览'
      }
    )
  } else if (d === 'unlock') {
    const g = gear[ui.item]
    modal.innerHTML = confirmDialog(
      '解锁战备',
      `消耗 ${credits(g.price)} 信用点，永久解锁并装备「${g.name}」。`,
      '确认解锁',
      'buy'
    )
  } else if (d === 'sell') {
    const c = p.warehouse[ui.cargoIndex]
    modal.innerHTML = confirmDialog(
      '出售货物',
      `出售「${loot[c.item].name}」可获得 ${credits(c.value)} 信用点。成交后无法撤销。`,
      '确认出售',
      'confirm-sale:one'
    )
  } else modal.innerHTML = overlay(d, p, ui.native, guideTouch, r)
  if (d === 'transfer') qs<HTMLTextAreaElement>('#save-code').value = transferText
  if (d !== 'review-save') pendingSave = null
  if (d === 'tactical' && r) chart.mount(qs<HTMLCanvasElement>('#tactical-map'), r, redrawPanel)
  if (d === 'chat') qs<HTMLInputElement>('#chat-text').focus()
}
function openPanel(d: Dialog) {
  if (loading || panel() === d) return
  if (d === 'bindings') editor.start(r?.role || p.role)
  if (d === 'tactical') chart.reset()
  if (d === 'guide') guideTouch = getTouch()
  dialogs.push(d)
  if (r) {
    stopLoop()
    input.clear()
    sound.ambience(false)
  }
  redrawPanel()
}
function closePanel(all = false) {
  if (!panel()) return
  if (panel() === 'touch-layout') padEditor.destroy()
  if (panel() === 'bindings') {
    profiles.role = r?.role || p.role
    if (r) hud.refreshKeys(r)
    else render()
  }
  if (all) dialogs.length = 0
  else dialogs.pop()
  redrawPanel()
  if (!panel() && r && !r.result) {
    r.assist = p.prefs.assist
    hud.setTouch(getTouch())
    input.capture()
    playLoop()
  }
}
function onBack() {
  if (loading) return true
  if (panel() === 'touch-layout') {
    padEditor.back()
    return true
  }
  if (panel()) {
    closePanel()
    return true
  }
  if (r) {
    openPanel('pause')
    return true
  }
  if (reporting || ui.page !== 'lobby') {
    home()
    return true
  }
  return false
}
function stopLoop() {
  cancelAnimationFrame(anim)
  anim = 0
}
function playLoop() {
  stopLoop()
  measuredAt = last = performance.now()
  drawn = 0
  qs('#stats-meter').hidden = !p.prefs.metrics
  accumulated = 0
  sound.ambience(true)
  anim = requestAnimationFrame(frame)
}
function deliver() {
  if (!r?.result) return
  stopLoop()
  const result = r.result,
    line = settle(p, result)
  save()
  r = undefined
  input.clear()
  dialogs.length = 0
  redrawPanel()
  sound.ambience(false)
  scene.hidden = hudElement.hidden = true
  hudElement.innerHTML = ''
  reporting = true
  menu.hidden = false
  menu.innerHTML = reportHTML(result, line)
}
function frame(now: number) {
  if (!r || !view || loading || panel()) return
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.2))
  last = now
  accumulated += dt
  const step = 1 / 60
  while (accumulated >= step && !r.result) {
    r.step(step, input.update(step))
    accumulated -= step
  }
  const events = r.events.splice(0)
  for (const e of events) {
    sound.play(e.sound)
    if (e.message) hud.message(e.message, r.time, e.sound === 'danger')
  }
  if (r.result) {
    deliver()
    return
  }
  view.canvas.classList.toggle('night-view', r.field.night)
  const rendered = view.draw(r, dt, events)
  if (p.prefs.metrics) {
    if (rendered !== false) drawn++
    if (now - measuredAt >= 1000) {
      const rate = Math.round((drawn * 1000) / (now - measuredAt))
      qs('#stats-meter').textContent =
        `${rate} FPS · ${view.kind === 'basic' ? '兼容' : view.kind.toUpperCase()} · ${view.canvas.width}×${view.canvas.height}`
      measuredAt = now
      drawn = 0
    }
  }
  if (profiles.role !== r.role) {
    profiles.role = r.role
    hud.refreshKeys(r)
  }
  hud.update(r, view, input.locked)
  anim = requestAnimationFrame(frame)
}
async function start() {
  if (loading || r) return
  loading = true
  reporting = false
  dialogs.length = 0
  redrawPanel()
  toast.hidden = true
  scene.hidden = false
  menu.hidden = true
  const cover = document.createElement('div')
  cover.className = 'loading'
  const mission = scenarios[p.scenario]
  const format =
    p.scenario === 'extract'
      ? modes[p.mode].name + '　' + (p.escort ? '三人小队' : '独自行动')
      : bySide(p.scenario, p.team) + '　' + p.scale + 'v' + p.scale
  cover.innerHTML = `<img src="${art(mission.art)}" alt="">
    <section class="launch-info">
      <div class="launch-mode">${slashes}${mission.name}<small>${mission.en}</small></div>
      <h2>${mission.map}</h2>
      <div class="launch-preset">${format}　<span> / </span>　${strengthNames[p.strength]}人机</div>
      <p>${mission.objective}</p>
    </section>
    <div class="launch-progress" role="status" aria-live="polite">
      <div><span></span><b></b></div><i><em></em></i>
    </div><div class="launch-role">${logo}<span>${operators[p.role].name}<small>${operators[p.role].skill}</small></span></div>`
  document.body.appendChild(cover)
  input.capture()
  const stage = async (step: number, name: string) => {
    qs('.launch-progress span', cover).textContent = name
    qs('.launch-progress b', cover).textContent = '0' + step + ' / 04'
    qs('.launch-progress em', cover).style.width = step * 25 + '%'
    // Yield for a paint before CPU-heavy scene construction on old WebViews.
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  }
  try {
    await stage(1, '生成离线对局')
    r = new Raid(p)
    await stage(2, '装载场景与角色')
    view = await makeView(canvas, r, getTouch(), p.prefs.quality)
    view.resize(p.prefs.quality)
    view.reset()
    await stage(3, '准备光影与特效')
    view.draw(r, 0, [])
    await stage(4, '初始化行动界面')
    profiles.role = r.role
    hud.init(r, getTouch())
    hud.update(r, view, input.locked)
    await new Promise(requestAnimationFrame)
    cover.remove()
    loading = false
    if (view.kind === 'basic' && p.prefs.quality !== 'basic') hud.message('图形兼容模式已开启', 0)
    if (document.hidden) openPanel('pause')
    else playLoop()
  } catch (err) {
    console.error(err)
    cover.remove()
    loading = false
    r = undefined
    input.clear()
    scene.hidden = hudElement.hidden = true
    home()
    openPanel('error')
  }
}
function settingsChanged() {
  save()
  if (!r) render()
  redrawPanel()
}
function action(tag: string) {
  const [op, id] = tag.split(':')
  if (loading) return
  if (!r || panel()) sound.play('click')
  if (
    panel() === 'more' &&
    ['target', 'single', 'zoom', 'lamp', 'night', 'repair', 'heal', 'clear-route'].includes(op)
  )
    closePanel(true)
  switch (op) {
    case 'start':
      void start()
      break
    case 'back':
      onBack()
      break
    case 'page':
      home(id as Page)
      break
    case 'role':
      p.role = id as Role
      save()
      render()
      break
    case 'slot':
      ui.slot = id as Slot
      home('gear')
      break
    case 'item':
      ui.item = id as GearId
      render()
      break
    case 'equip':
      if (!p.unlocked.includes(ui.item)) {
        openPanel('unlock')
        break
      }
      if (equip(p, ui.item)) {
        save()
        render()
        notice('已装备 ' + gear[ui.item].name)
      }
      break
    case 'buy':
      if (panel() === 'unlock' && equip(p, ui.item)) {
        closePanel()
        save()
        render()
        notice('已解锁并装备 ' + gear[ui.item].name)
      }
      break
    case 'cargo':
      ui.cargoIndex = Number(id)
      render()
      break
    case 'sell':
    case 'sell-all':
      if (p.warehouse.length) openPanel(op)
      break
    case 'confirm-sale': {
      if (!['sell', 'sell-all'].includes(panel())) break
      const income = sell(p, id === 'all' ? 'all' : ui.cargoIndex)
      ui.cargoIndex = Math.max(0, Math.min(ui.cargoIndex, p.warehouse.length - 1))
      closePanel()
      save()
      render()
      notice('出售成功，信用点 +' + credits(income))
      break
    }
    case 'guide-toggle':
      guideTouch = !guideTouch
      redrawPanel()
      break
    case 'scenario':
      p.scenario = id as Scenario
      save()
      render()
      break
    case 'escort':
      if (!r && p.scenario === 'extract') {
        p.escort = id === 'crew'
        settingsChanged()
      }
      break
    case 'escort-order':
      if (r?.escort && !r.dead && panel() === 'tactical') {
        r.field.order = undefined
        r.escortTo(id as EscortOrder)
        closePanel(true)
      }
      break
    case 'strength':
      p.strength = id as Strength
      settingsChanged()
      break
    case 'scale':
      p.scale = Number(id) as Scale
      settingsChanged()
      break
    case 'team':
      p.team = Number(id) as Team
      settingsChanged()
      break
    case 'store':
      p.presets[Number(id)] = { ...p.loadout }
      settingsChanged()
      notice('方案已保存')
      break
    case 'recall': {
      const saved = p.presets[Number(id)]
      if (saved) {
        p.loadout = { ...saved }
        ui.item = p.loadout[ui.slot]
        save()
        closePanel()
        render()
        notice('已应用战备方案')
      }
      break
    }
    case 'transfer':
      if (!r) {
        transferText = ''
        openPanel('transfer')
      }
      break
    case 'export-code': {
      if (r || panel() !== 'transfer') break
      const field = qs<HTMLTextAreaElement>('#save-code')
      field.value = transferText = encodeTransfer(p)
      field.readOnly = true
      field.focus()
      field.select()
      field.setSelectionRange(0, field.value.length)
      let copied = false
      try {
        copied = document.execCommand('copy')
      } catch {}
      field.readOnly = false
      notice(copied ? '已复制本机存档码' : '本机存档码已选中，可手动复制')
      break
    }
    case 'previous-code':
    case 'review-code':
      if (!r && panel() === 'transfer') {
        transferText = qs<HTMLTextAreaElement>('#save-code').value
        pendingSave = op === 'review-code' ? decodeTransfer(transferText) : previousTransfer()
        if (!pendingSave) {
          notice('存档码无效或不完整，请检查后重试')
          break
        }
        openPanel('review-save')
      }
      break
    case 'apply-save':
      if (!r && panel() === 'review-save' && pendingSave) {
        if (replaceProgress(p, pendingSave)) {
          transferText = ''
          pendingSave = null
          closePanel(true)
          home()
          notice('离线进度已恢复')
        } else notice('无法写入本机，当前进度未更改')
      }
      break
    case 'keys':
      if (panel() === 'bindings') editor.act(id)
      break
    case 'bindings':
      openPanel('bindings')
      break
    case 'inspect':
      openPanel('inspect')
      break
    case 'model':
      controlModel(id)
      break
    case 'presets':
      openPanel('presets')
      break
    case 'deploy':
      if (r?.battle && !r.result) {
        draft = r.queued || { role: r.role, kit: { ...r.loadout } }
        openPanel('deploy')
      }
      break
    case 'deploy-role':
      if (draft && panel() === 'deploy') {
        draft.role = id as Role
        redrawPanel()
      }
      break
    case 'deploy-slot':
      if (draft && panel() === 'deploy') {
        const slot = id as Slot
        const available = gearIds.filter((x) => gear[x].slot === slot && p.unlocked.includes(x))
        if (available.length > 1) {
          draft.kit[slot] = available[(available.indexOf(draft.kit[slot]) + 1) % available.length]
          redrawPanel()
        }
      }
      break
    case 'deploy-kit':
      if (r && draft && panel() === 'deploy') {
        if (id === 'now') draft = { role: r.role, kit: { ...r.loadout } }
        else if (id === 'entry') draft = { role: p.role, kit: { ...p.loadout } }
        else {
          const kit = p.presets[Number(id)]
          if (kit) draft.kit = { ...kit }
        }
        redrawPanel()
      }
      break
    case 'deploy-confirm':
      if (r?.battle && draft && panel() === 'deploy' && r.schedule(draft.role, draft.kit)) {
        notice(
          r.queued
            ? '下次部署 · ' + operators[draft.role].name + ' / ' + gear[draft.kit.device].name
            : '沿用当前配置'
        )
        closePanel(true)
      }
      break
    case 'order':
      if (r?.battle && !r.battle.rush) {
        r.field.order = undefined
        r.order(Number(id))
        closePanel(true)
      }
      break
    case 'giveup':
      if (r?.dead) openPanel('giveup')
      break
    case 'confirm-giveup':
      if (r?.dead && panel() === 'giveup') {
        r.rescue.release(-1)
        r.respawn = 0
        closePanel(true)
      }
      break
    case 'prone':
      r?.prone()
      break
    case 'dive':
      r?.dive()
      break
    case 'device':
      r?.field.select(Number(id))
      break
    case 'next':
      r?.field.rotate(1)
      break
    case 'prev':
      r?.field.rotate(-1)
      break
    case 'tool':
      r?.field.useTool(id === '1' ? 1 : 0)
      break
    case 'repair':
      r?.field.repair()
      break
    case 'mark':
      if (r && !r.dead) r.field.mark()
      break
    case 'map-clear':
      if (r && panel() === 'tactical') {
        r.field.clearMark()
        redrawPanel()
      }
      break
    case 'map-zoom':
      chart.scale(id)
      break
    case 'nav':
      if (r && panel() === 'tactical') {
        if (destination(r, id)) {
          chart.reset()
          redrawPanel()
        } else notice('没有可用的目标')
      }
      break
    case 'single':
      if (r) {
        r.field.single = !r.field.single
        r.signal('tick', r.field.single ? '单次脉冲' : '连续脉冲')
      }
      break
    case 'lamp':
      if (r) {
        r.field.lamp = !r.field.lamp
        r.signal('tick', r.field.lamp ? '已开启照明' : '已关闭照明')
      }
      break
    case 'target':
      if (r) {
        const enabled = !(r.field.range || r.field.lamp)
        r.field.range = r.field.lamp = enabled
        r.signal('tick', enabled ? '测距与照明已开启' : '测距与照明已关闭')
      }
      break
    case 'night':
      if (r) {
        r.field.night = !r.field.night
        r.signal('tick', r.field.night ? '夜视开启' : '夜视关闭')
      }
      break
    case 'toggle-device':
      if (r && panel() === 'devices' && (id === 'lamp' || id === 'range' || id === 'night')) {
        r.field[id] = !r.field[id]
        redrawPanel()
      }
      break
    case 'zoom':
      if (r) {
        r.field.zoom = 3 - r.field.zoom
        r.signal('tick', '聚焦倍率 ×' + r.field.zoom)
      }
      break
    case 'aux':
      if (r && !r.field.carry()) openPanel('radio')
      break
    case 'devices':
    case 'skillView':
    case 'toolView1':
    case 'toolView2':
    case 'health':
    case 'emoji':
    case 'chat':
    case 'radio':
    case 'wheel':
    case 'cell':
      if (r) openPanel(op)
      break
    case 'radio-order':
      if (r) {
        r.field.command(id)
        closePanel(true)
      }
      break
    case 'quick-heal':
      if (r) {
        r.heal()
        closePanel(true)
      }
      break
    case 'use-pack':
      if (r && panel() === 'wheel') {
        r.field.use(Number(id))
        closePanel(true)
      }
      break
    case 'use-cell':
      if (r && panel() === 'cell') {
        r.field.cell = Number(id)
        r.signal('ready', cellNames[r.field.cell] + '电芯')
        closePanel(true)
      }
      break
    case 'jump':
      r?.jump()
      break
    case 'crouch':
      r?.crouch()
      break
    case 'swap':
      if (r) r.field.select(id === undefined ? (r.secondary ? 0 : 1) : Number(id))
      break
    case 'mode':
      p.mode = id as Difficulty
      settingsChanged()
      break
    case 'full':
      if (document.fullscreenElement) document.exitFullscreen().catch(() => notice('无法退出全屏'))
      else if (document.fullscreenEnabled)
        document.documentElement.requestFullscreen().catch(() => notice('当前浏览器未允许全屏'))
      break
    case 'sound':
      p.prefs.sound = !p.prefs.sound
      sound.set(p.prefs.sound)
      if (sound.enabled) sound.play('click')
      settingsChanged()
      break
    case 'quality':
      p.prefs.quality = id as Quality
      if (view && r && id !== 'basic') {
        view.resize(p.prefs.quality)
        view.draw(r, 0, [])
      }
      settingsChanged()
      break
    case 'metrics':
      p.prefs.metrics = !p.prefs.metrics
      settingsChanged()
      break
    case 'assist':
      p.prefs.assist = !p.prefs.assist
      settingsChanged()
      break
    case 'touch':
      p.prefs.touch = !p.prefs.touch
      settingsChanged()
      break
    case 'clear-route':
      r?.field.clearMark()
      r?.signal('tick', '已清除标记')
      break
    case 'more':
    case 'touch-layout':
    case 'settings':
    case 'guide':
    case 'contracts':
    case 'map-select':
      openPanel(op)
      break
    case 'pause':
    case 'abandon':
    case 'inventory':
    case 'tactical':
      if (r) openPanel(op)
      break
    case 'close':
      closePanel()
      break
    case 'resume':
      closePanel(true)
      break
    case 'quit':
      if (r && panel() === 'abandon') {
        r.finish('abandoned')
        sound.play('lost')
        deliver()
      }
      break
    case 'pick':
      if (r) {
        if (!r.dead && !r.rescue.local && !r.rescue.nearby && r.field.preferredSite && r.field.activateSite())
          break
        if (!r.dead && !r.rescue.local && !r.rescue.nearby && r.nearby && loot[r.nearby.item].size > r.free)
          openPanel('inventory')
        else r.pick()
      }
      break
    case 'skill':
      r?.skill()
      break
    case 'heal':
      r?.heal()
      break
    case 'charge':
      r?.charge()
      break
    case 'drop':
      if (r) {
        r.drop(Number(id))
        redrawPanel()
      }
      break
  }
}
document.addEventListener('pointerdown', () => sound.init(), { capture: true, passive: true })
document.addEventListener('keydown', () => sound.init(), { capture: true })
document.addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  if (el.hasAttribute('data-veil')) {
    closePanel()
    return
  }
  const hit = el.closest<HTMLButtonElement>('button[data-do]')
  if (!hit || hit.disabled || !hit.dataset.do || hit.hasAttribute('data-pad')) return
  if (panel() && !modal.contains(hit)) return
  action(hit.dataset.do)
})
document.addEventListener('submit', (e) => {
  if ((e.target as HTMLElement).id !== 'radio-form' || !r || panel() !== 'chat') return
  e.preventDefault()
  const msg = qs<HTMLInputElement>('#chat-text').value.trim()
  if (!msg) return
  r.field.say('我', msg)
  const match: [RegExp, string][] = [
    [/集合|过来|支援|帮我/, 'here'],
    [/跟|随/, 'follow'],
    [/标记|前往/, 'move'],
    [/找|搜|货箱/, 'search'],
    [/撤|出口/, 'exit'],
    [/谢/, 'thanks'],
    [/收到|^ok$/i, 'ok'],
  ]
  const order =
    match.find(([pattern]) => pattern.test(msg))?.[1] || msg.toUpperCase().match(/[ABC]/)?.[0] || 'unknown'
  r.field.command(order)
  closePanel(true)
})
document.addEventListener('input', (e) => {
  const slider = e.target as HTMLInputElement
  if (slider.id !== 'sensitivity') return
  p.prefs.sensitivity = Number(slider.value)
  save()
  qs('#sens-value').textContent = p.prefs.sensitivity.toFixed(1) + '×'
})
document.addEventListener('fullscreenchange', render)
window.addEventListener('resize', () => {
  if (view && r && !loading) {
    view.resize(p.prefs.quality)
    if (panel()) view.draw(r, 0, [])
  }
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  if (playing()) openPanel('pause')
  notice('图形环境暂时中断，请稍后继续')
})
canvas.addEventListener('webglcontextrestored', () => {
  if (r && view) {
    view.resize(p.prefs.quality)
    view.draw(r, 0, [])
  }
})
window.breaktideBack = onBack
window.breaktidePause = () => {
  if (playing()) openPanel('pause')
}
render()
if (!saveProfile(p)) {
  canSave = false
  notice('本次无法写入存档')
}
