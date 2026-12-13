import { TouchDisplay, padMarkup } from './touch-layout'
import { bind, wasd } from '../platform/bindings'
import { badges } from './field-ui'
import { cellNames } from '../game/field'
import {
  escortNames,
  credits,
  gear,
  loot,
  modes,
  scenarios,
  operators,
  timer,
  usedSlots,
  valueOf,
} from '../game/catalog'
import { bearing, clamp, distance, visible, wrap } from '../game/harbor'
import { type Raid } from '../game/simulation'
import type { View } from '../render/world'
import { drawMap } from './map'
import { coin, icon, key, pic, portrait, price, qs, skillIcon, square } from './parts'

const directions = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
const angleName = (angle: number) => directions[Math.round((angle + 360) / 45) % 8]
const setText = (e: HTMLElement, t: string | number) => {
  const s = String(t)
  if (e.textContent !== s) e.textContent = s
}
const setWidth = (e: HTMLElement, n: number) => {
  e.style.width = (n * 100).toFixed(1) + '%'
}
const projectMark = (node: HTMLElement, point: { x: number; y: number; inFront: boolean }, low = 0.89) => {
  const hidden = !point.inFront || point.x < 0.045 || point.x > 0.955 || point.y < 0.095 || point.y > low
  node.hidden = hidden
  if (!hidden) {
    node.style.left = (point.x * 100).toFixed(2) + '%'
    node.style.top = (point.y * 100).toFixed(2) + '%'
  }
}
function html(r: Raid) {
  const op = operators[r.role],
    m = r.battle
  return `<div class="edges"></div><div id="tint"></div><div id="hit-dir"><i></i></div>
    <div id="kit-bar"></div><div id="pin" hidden></div><div id="range-display" hidden></div>
    <div id="pc-info"></div><div id="near-stations"></div><button data-do="pick" id="station-use" hidden></button>
    <div id="stats-meter" hidden></div>
    <div class="radar-wrap">
      <button id="mini-button" data-do="tactical" aria-label="战术地图"><canvas id="mini-map" width="304" height="304"></canvas><span class="north">N</span>${key(bind('map'))}</button>
      <div class="locale">${icon('MapPin', 14)}<span>${scenarios[r.scenario].map}</span><i></i>${m ? m.scale + 'v' + m.scale : modes[r.mode].name}</div>
    </div>
    <div id="bearing"><div id="ticks"></div><i></i><b id="direction"></b></div>
    <div id="clock">${icon('Timer', 17)}<b>${timer(r.remain)}</b></div>
    <div id="combat-bar" ${m ? '' : 'hidden'}><div class="force friendly"><b id="friendly-count"></b><span id="friendly-title"></span></div><div class="force hostile"><b id="hostile-count"></b><span id="hostile-title"></span></div></div>
    <div id="zones"></div>
    <div class="hud-right">
      <button data-do="inventory" id="bag" aria-label="${m ? '计分板' : '行动背包'}">${icon(m ? 'Trophy' : 'Backpack', 23)}<b></b>${key(bind('bag'))}</button>
      ${square('pause', '暂停', 'Pause')}
      <div id="mission"><span id="objective"></span><span id="worth" ${m ? 'hidden' : ''}>${coin}<b>0</b></span></div>
      ${r.escort ? `<button data-do="tactical" id="crew-control" aria-label="小队指令，打开战术地图"><b id="crew-mode"></b>${r.crew.map((b, i) => `<span>${b.name} <em id="crew-${i}"></em></span>`).join('')}</button>` : ''}
    </div>
    <div id="targets"></div><div id="feed"></div>
    <div id="rejoin" hidden><div><small>信号中断</small><strong></strong><b></b><span id="down-options"></span><div id="touch-down"><button data-do="radio-order:help">请求救援</button><button data-do="giveup">放弃救援</button></div><button id="change-class" data-do="deploy">${icon('Layers', 17)}<span>重新整备</span>${key(bind('deploy'))}</button></div></div>
    <div class="waypoint" id="escape">${icon('ArrowUpRight', 19)}<span></span></div>
    <div id="nearest-box" class="waypoint">${icon('Box', 18)}<span></span></div>
    <div class="aim" id="reticle"><i></i><i></i><i></i><i></i><em></em></div><div id="hitmark">${icon('X', 33)}</div>
    <div id="message" role="status" hidden></div><div id="threat-message" role="alert" hidden></div>
    <div id="evac" hidden><span>${icon('Radio', 19)}<strong></strong><b></b></span><div class="meter"><i></i></div></div>
    <button id="pickup" data-do="pick" hidden></button>
    <button id="rescue" data-do="pick" hidden>${icon('Cross', 18)}<strong></strong>${key(bind('pick'))}<i></i></button>
    <div class="health-group">
      <div class="avatar">${portrait(r.role)}</div>
      <div class="life"><span><span id="local-role">${op.name}</span><strong>${icon('Shield', 14)}<b id="shield"></b></strong></span>
      <div class="meter armour"><i></i></div>
      <div class="hp-row">${icon('Plus', 18)}<div class="meter health"><i></i></div><b id="hp">100</b></div></div>
    </div>
    <div class="actions">
      <button class="heal-btn" data-do="heal" aria-label="恢复包">${icon('HeartPulse', 25)}<b></b>${key(bind('heal'))}</button>
      <button class="skill-btn" data-do="skill" aria-label="${op.skill}">${icon(skillIcon[r.role], 30)}<b></b>${key(bind('skill'))}</button>
      <span id="skill-name">${op.skill}</span>
    </div>
    <div class="touch-plane" hidden>${padMarkup(true)}</div>
    <div id="motion-buttons">${square('jump', '跳跃', 'ChevronDown', 'jump-button')}${square('crouch', '蹲下或起身', 'ChevronDown', 'crouch-button')}</div>
    <div id="stance" hidden>蹲姿　${key(bind('crouch'))}</div>
    <button id="swap" data-do="swap" aria-label="切换主备装置">${icon('RotateCcw', 18)}<b></b>${key(bind('backup'))}</button>
    <button id="power" data-do="charge" aria-label="电池充能">
      <span class="power-label">${icon('Zap', 16)}<span id="device"></span></span>
      <div id="charge"><b></b><span id="max-cell"></span>${icon('BatteryCharging', 19)}${key(bind('charge'))}</div>
      <div class="meter"><i></i></div>
    </button>
    <div id="tutorial"></div><div class="scan-lines" hidden></div>`
}

export class Hud {
  private fields!: Record<string, HTMLElement>
  private touchDisplay?: TouchDisplay
  private kitState = ''
  private stations: HTMLElement[] = []
  private ticks: HTMLElement[] = []
  private people: HTMLElement[] = []
  private areas: HTMLElement[] = []
  private zoneIcons: HTMLElement[] = []
  private shown = new Uint8Array(0)
  private viewport = ''
  private reserved: DOMRect[] = []
  private lastFeed = ''
  private enemies: HTMLElement[] = []
  private scanBoxes: HTMLElement[] = []
  private prevBox = ''
  private lastMap = -1
  private notifyUntil = 0
  private alertUntil = 0
  private tutorial = ''
  private objective = ''
  private actualTouch = false
  private activeRole = ''
  constructor(private root: HTMLElement) {}
  init(r: Raid, touch: boolean) {
    this.root.classList.toggle('arena', !!r.battle)
    this.activeRole = r.role
    this.root.innerHTML = html(r)
    this.root.hidden = false
    this.fields = {}
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.fields[el.id] = el
    const f = this.fields
    for (const [name, sel] of Object.entries({
      rescueText: '#rescue strong',
      rescueFill: '#rescue i',
      swapName: '#swap b',
      retry: '#rejoin strong',
      killer: '#rejoin b',
      nextClass: '#change-class span',
      hpbar: '.health i',
      spbar: '.armour i',
      skill: '.skill-btn',
      heal: '.heal-btn',
      meds: '.heal-btn b',
      time: '#clock b',
      battery: '#charge b',
      powerbar: '#power i',
      ready: '.skill-btn b',
      worthValue: '#worth b',
      used: '#bag b',
      scan: '.scan-lines',
      stay: '#evac strong',
      hold: '#evac b',
      evacBar: '#evac i',
      exitText: '#escape span',
      nearText: '#nearest-box span',
    }))
      f[name] = qs(sel, this.root)
    const marker = (cls: string, inside: string) => {
      const e = document.createElement('div')
      e.className = cls
      e.innerHTML = inside
      f.targets.append(e)
      return e
    }
    this.shown = new Uint8Array(r.bots.length)
    this.people = r.bots.map((b) =>
      marker(
        'unit-tag ' + (b.team === r.team ? 'friendly' : 'hostile'),
        `<i></i><em>AI · ${b.name}</em><span><b></b></span>`
      )
    )
    this.areas = r.battle?.zones.map((z) => marker('point-tag', `<b>${z.code}</b><span></span>`)) ?? []
    this.zoneIcons =
      r.battle?.zones.map((z) => {
        const mark = document.createElement('span')
        mark.textContent = z.code
        f.zones.append(mark)
        return mark
      }) ?? []
    this.lastFeed = ''
    this.enemies = r.drones.map(() => marker('drone-mark', '<i></i><div><span></span></div>'))
    this.scanBoxes = r.boxes.map(() => marker('scan-box', icon('Box', 17)))
    this.ticks = Array.from({ length: 13 }, () => {
      const b = document.createElement('span')
      f.ticks.append(b)
      return b
    })
    this.objective = this.tutorial = this.prevBox = ''
    this.lastMap = -1
    this.notifyUntil = this.alertUntil = 0
    this.touchDisplay = new TouchDisplay(
      qs('.touch-plane', this.root),
      f['mini-map'] as HTMLCanvasElement,
      f['mini-button']
    )
    this.setTouch(touch)
    this.stations = r.field.stations.map((p) => {
      const e = document.createElement('span')
      e.className = 'site ' + p.type
      e.innerHTML = icon(p.type === 'relay' ? 'Radio' : 'Plus', 16) + '<small></small>'
      f['near-stations'].append(e)
      return e
    })
    this.refreshKeys(r)
  }
  refreshKeys(r: Raid) {
    this.kitState = this.prevBox = this.tutorial = ''
    this.viewport = ''
    const pairs: Record<string, string> = {
      '#mini-button': bind('map'),
      '#bag': bind('bag'),
      '#change-class': bind('deploy'),
      '#rescue': bind('pick'),
      '.heal-btn': bind('heal'),
      '.skill-btn': bind('skill'),
      '#stance': bind('crouch'),
      '#swap': bind(r.secondary ? 'primary' : 'backup'),
      '#charge': bind('charge'),
    }
    for (const [sel, label] of Object.entries(pairs)) {
      const el = this.root.querySelector<HTMLElement>(sel + ' kbd')
      if (el) setText(el, label)
    }
  }
  private fieldUpdate(r: Raid, view: View) {
    const f = this.fields,
      a = r.field
    if (this.actualTouch) this.touchDisplay?.update(r)
    const stance = [
      r.diving
        ? '飞扑'
        : r.vaulting
          ? '翻越'
          : r.proneActive
            ? '卧倒'
            : r.crouched
              ? '蹲姿'
              : r.sprinting
                ? '奔跑'
                : '',
      r.quiet ? '静步' : '',
      r.lean < -0.05 ? '左侧身' : r.lean > 0.05 ? '右侧身' : '',
      r.steady ? '屏息 ' + Math.ceil(r.breath * 100) + '%' : '',
      a.carrying ? '背扶 ' + a.carrying.name : '',
      a.boost ? '加速 ' + Math.ceil(a.boost) + 's' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    f.stance.hidden = !stance || r.dead
    if (stance) setText(f.stance, stance)
    const state = [
      r.role,
      ...a.beltCd.map(Math.ceil),
      Math.ceil(a.jobCd),
      a.budget,
      Math.ceil(a.supportCd),
      r.secondary,
    ].join('/')
    if (state !== this.kitState) {
      this.kitState = state
      f['kit-bar'].innerHTML = badges(r)
      setText(qs('kbd', f.swap), bind(r.secondary ? 'primary' : 'backup'))
    }
    const status = [
      a.melee ? '近战' : a.single ? '单次' : '连续',
      a.cell && !a.melee && !a.pocket ? cellNames[a.cell] : '',
      a.zoom === 2 ? '×2' : '',
      a.lamp ? '照明' : '',
      a.night ? '夜视' : '',
      a.order ? '分队指令 ' + Math.ceil(a.order.until - r.time) + 's' : '',
    ].filter(Boolean)
    setText(f['pc-info'], status.join(' · '))
    const range = f['range-display']
    range.hidden = !a.range || r.dead
    if (a.range) setText(range, Math.round(distance(r.player, a.rangedPoint())) + ' m')
    const pin = f.pin,
      m = a.marker
    pin.hidden = !m || r.dead
    if (m && !r.dead) {
      const pos = view.project(m.x, 2, m.z)
      const edge = !pos.inFront || pos.x < 0.11 || pos.x > 0.89
      const right = wrap(bearing(r.player, m) - r.yaw) > 0
      const route = m.route[1]
      const angle = route ? wrap(bearing(r.player, route) - r.yaw) : 0
      const icon = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round((angle * 4) / Math.PI) + 8) % 8]
      setText(pin, m.distance <= 1.6 ? '✓ ' + m.name : icon + ' ' + m.name + ' ' + Math.ceil(m.distance) + ' m')
      let x = edge ? (right ? 89 : 11) : pos.x * 100
      let y = edge ? 38 : clamp(pos.y * 100 - 14, 29, 64)
      if (this.actualTouch) {
        // Keep route cues above the thumb controls, clear of event notices and the pickup prompt.
        if (edge || x < 22 || x > 76) {
          x = right ? 70 : 26
          y = 37
        } else if (
          Math.abs(x - 50) < 17 &&
          ((y <= 37 && (!f.message.hidden || !f['threat-message'].hidden)) || y >= 43)
        ) {
          x = right ? 68 : 32
          y = 38
        }
      }
      pin.style.left = x + '%'
      pin.style.top = y + '%'
    }
    for (const [i, p] of a.stations.entries()) {
      const el = this.stations[i],
        d = distance(r.player, p)
      if (p.used || d < 2.65 || d > 18 || !visible(r.viewpoint, p, r.eyes, 1.15, r.layout)) {
        el.hidden = true
        continue
      }
      const mark = view.project(p.x, 1.55, p.z)
      projectMark(el, mark, 0.71)
      if (!el.hidden)
        setText(
          el.lastElementChild as HTMLElement,
          (p.type === 'relay' ? '中继' : '补给') + ' ' + Math.ceil(d) + 'm'
        )
    }
    const site = a.preferredSite
    const use = f['station-use']
    use.hidden = !site || !f.rescue.hidden || (!r.battle && !f.pickup.hidden) || r.dead
    if (site && !use.hidden)
      setText(
        use,
        (this.actualTouch ? '' : bind('pick') + '　') +
          site.name +
          (site.type === 'relay' ? ' · 扫描并刷新技能' : ' · 恢复包与能量')
      )
  }
  setTouch(touch: boolean) {
    this.viewport = ''
    this.actualTouch = touch
    this.root.classList.toggle('touch', touch)
    this.touchDisplay?.enable(touch)
    this.tutorial = ''
  }
  get stick() {
    return this.fields['move-stick']
  }
  get fire() {
    return this.fields.fire
  }
  get focus() {
    return this.fields.focus
  }
  message(text: string, time: number, threat = false) {
    if (threat) {
      this.alertUntil = time + 1.68
      setText(this.fields['threat-message'], text)
      this.fields['threat-message'].hidden = false
      return
    }
    this.notifyUntil = time + 1.68
    setText(this.fields.message, text)
    this.fields.message.hidden = false
  }
  update(r: Raid, view: View, locked: boolean) {
    const f = this.fields
    if (this.activeRole !== r.role) {
      const op = operators[r.role]
      this.activeRole = r.role
      this.refreshKeys(r)
      qs('.avatar', this.root).innerHTML = portrait(r.role)
      setText(f['local-role'], op.name)
      f.skill.setAttribute('aria-label', op.skill)
      qs('svg', f.skill).outerHTML = icon(skillIcon[r.role], 30)
      setText(f['skill-name'], op.skill)
    }
    f['motion-buttons'].classList.toggle('down', r.crouched)
    f.stance.hidden = !r.crouched || this.actualTouch
    setText(f.hp, Math.ceil(r.hp))
    setText(f.shield, r.shield)
    setWidth(f.hpbar, r.hp / 100)
    setWidth(f.spbar, r.shield / r.stats.shield)
    setText(f.meds, r.meds)
    setText(f.time, timer(r.remain))
    f.clock.classList.toggle('urgent', r.remain < 45)
    setText(f.used, r.battle ? r.kills + ' / ' + r.me.deaths : usedSlots(r.cargo) + '/' + r.stats.capacity)
    setText(f.device, r.field.currentName || (r.secondary ? '备用 · ' : '主装置 · ') + gear[r.device].name)
    setText(f.swapName, gear[r.secondary ? r.loadout.device : r.loadout.secondary].name)
    const max = r.field.pocket ? 8 : r.stats.energy
    setText(f['max-cell'], r.field.melee ? '' : '/ ' + max)
    setText(f.worthValue, credits(valueOf(r.cargo)))
    const goal = r.battle
      ? r.battle.rush
        ? (r.team ? '防守 ' : '推进 ') + r.battle.current.code + ' · ' + r.battle.current.name
        : r.battle.order >= 0
          ? '分队前往 ' + r.battle.zones[r.battle.order].code + ' 点'
          : '占领据点 · 240 分获胜'
      : r.inside
        ? r.evacuation.name
        : r.cargo.length
          ? r.mode === 'surge'
            ? '前往' + r.evacuation.name
            : '前往北岸撤离'
          : '回收至少 1 件货物'
    if (this.objective !== goal) {
      f.objective.innerHTML = icon(r.battle ? 'Swords' : r.cargo.length ? 'Radio' : 'Box', 16) + goal
      this.objective = goal
    }
    const wait = r.field.pocket ? r.field.pocketWait : r.reload,
      charge = wait > 0,
      energy = r.field.pocket ? r.field.reserve : r.energy
    setText(f.battery, r.field.melee ? '∞' : charge ? wait.toFixed(1) : String(energy).padStart(2, '0'))
    setWidth(
      f.powerbar,
      r.field.melee ? 1 : charge ? 1 - wait / (r.field.pocket ? 1.4 : r.stats.charge) : energy / max
    )
    f.power.classList.toggle('charging', charge)
    const active = r.active > 0
    f.skill.classList.toggle('cooling', r.cooldown > 0 && !active)
    f.skill.classList.toggle('active', active)
    setText(f.ready, active ? Math.ceil(r.active) + 's' : r.cooldown > 0 ? Math.ceil(r.cooldown) : '')
    f.heal.classList.toggle('cooling', !r.meds)
    f.scan.hidden = !r.scan
    f.message.hidden = r.time >= this.notifyUntil
    f['threat-message'].hidden = r.time >= this.alertUntil
    f.tint.style.opacity = String(
      Math.max(r.invulnerable ? 0.24 : 0, r.hurt * 1.75, r.healFx, r.hp < 26 ? 0.27 : 0)
    )
    f.tint.className = r.invulnerable ? 'guard' : r.healFx > 0 ? 'restoring' : ''
    f['hit-dir'].hidden = r.hurt <= 0
    if (r.hurt > 0) f['hit-dir'].style.transform = `translate(-50%,-50%) rotate(${r.hitFrom - r.yaw}rad)`
    f.reticle.classList.toggle('acquired', !!r.focusTarget)
    f.reticle.style.transform = `translate(-50%,-50%) scale(${1 + r.kick * 0.55 - r.aim * 0.28})`
    f.hitmark.hidden = r.hit <= 0
    if (r.time - this.lastMap > 0.06) {
      drawMap(f['mini-map'] as HTMLCanvasElement, r)
      this.lastMap = r.time
    }
    const az = (r.yaw * 180) / Math.PI
    setText(f.direction, angleName(az) + '  ' + String(Math.round(az + 360) % 360).padStart(3, '0'))
    const center = Math.round(az / 15) * 15
    this.ticks.forEach((t, i) => {
      const tick = center + (i - 6) * 15
      const relative = (tick - az) / 150
      t.style.left = 50 + relative * 100 + '%'
      t.hidden = Math.abs(relative) < 0.087 || Math.abs(relative) > 0.51
      setText(t, tick % 45 ? (tick + 360) % 360 : angleName(tick))
    })
    this.units(r, view)
    if (r.battle) {
      f.escape.hidden = true
      f['nearest-box'].hidden = true
      this.combat(r, view)
      this.fieldUpdate(r, view)
      return
    }
    this.markers(r, view)
    this.action(r, locked)
    if (r.escort) {
      setText(f['crew-mode'], escortNames[r.escortOrder])
      for (const [i, b] of r.crew.entries()) {
        const status = f['crew-' + i]
        setText(status, b.hp ? Math.ceil(b.hp) : b.respawn > 0 ? '+' + Math.ceil(b.respawn) : '离场')
        status.classList.toggle('critical', b.hp < 35)
      }
      if (this.aid(r) || r.dead) {
        f.pickup.hidden = true
        f.tutorial.hidden = true
        f['nearest-box'].hidden = true
      }
    }
    this.fieldUpdate(r, view)
  }
  private aid(r: Raid) {
    const f = this.fields
    f.rejoin.hidden = !r.dead
    f.reticle.hidden = r.dead
    const helping = r.rescue.local,
      patient = helping ? r.bots[helping.to] : r.rescue.nearby
    f.rescue.hidden = !patient || r.dead
    if (patient && !r.dead) {
      setText(
        f.rescueText,
        helping
          ? '救援中  ' + (helping.duration - helping.elapsed).toFixed(1) + ' s'
          : '救援 ' +
              patient.name +
              (this.actualTouch ? '' : '　' + bind('aux') + ' ' + (r.field.carrying ? '放下' : '背扶'))
      )
      setWidth(f.rescueFill, helping ? helping.elapsed / helping.duration : 0)
      f.evac.hidden = true
    }
    if (r.dead) {
      f['change-class'].hidden = !r.battle
      setText(f['down-options'], bind('fire') + ' 请求支援　·　' + bind('jump') + ' 放弃救援')
      const queued = r.queued
      setText(f.nextClass, queued ? '待部署 · ' + operators[queued.role].name : '重新整备')
      const helper = r.rescue.incoming(-1)
      setText(
        f.retry,
        helper?.started
          ? '队友救援中　' + Math.max(0, helper.duration - helper.elapsed).toFixed(1) + ' s'
          : Math.max(0, r.respawn).toFixed(1) + (r.battle ? ' s　重新部署' : ' s　等待队友救援')
      )
      setText(
        f.killer,
        helper
          ? '支援 AI · ' + r.bots[helper.from].name + (helper.started ? '' : ' 正在赶来')
          : r.defeatedBy
            ? '对手  AI · ' + r.defeatedBy
            : '巡逻机 · 信号中断'
      )
    }
    return patient
  }
  private units(r: Raid, view: View) {
    // Keep the reticle, minimap, score strip and previously placed labels clear.
    const width = innerWidth,
      height = innerHeight
    const viewport = width + '/' + height + '/' + this.objective
    if (this.viewport !== viewport) {
      this.viewport = viewport
      // Compute the new pad bounds before sampling protected rectangles on rotation.
      if (this.actualTouch) this.touchDisplay?.resize()
      this.reserved = Array.from(
        this.root.querySelectorAll(
          '.touch-plane [data-pad],.radar-wrap,.hud-right,#crew-control,#bearing,#clock,#combat-bar,#zones,#move-stick,#fire,#focus,#kit-bar,#power,#swap,.actions,.health-group'
        ),
        (n) => n.getBoundingClientRect()
      ).filter((b) => b.width && b.height)
    }
    // Labels are anchored at their bottom centre. Reserve the real control
    // rectangles (including display cutouts) rather than estimating a corner.
    const coversUI = (x: number, bottom: number, w: number, h: number) => {
      const right = x + w / 2,
        left = x - w / 2,
        top = bottom - h
      if (left < 3 || top < 3 || right > width - 3) return true
      if (Math.abs(x - width / 2) < w / 2 + 10 && bottom > height / 2 - 10 && top < height / 2 + 10) return true
      for (const box of this.reserved)
        if (right > box.left - 4 && left < box.right + 4 && bottom > box.top - 4 && top < box.bottom + 4)
          return true
      return false
    }
    const candidates: { id: number; x: number; y: number; score: number; close: boolean }[] = []
    // Reject occluded, offscreen and overlapping candidates without any
    // DOM writes. Previously a hidden label was laid out and hidden again
    // on every frame. Round the final translation to a half CSS pixel.
    const shown = this.shown
    shown.fill(0)
    const show = (id: number, x: number, y: number, aid: boolean) => {
      const node = this.people[id]
      shown[id] = 1
      if (node.hidden) node.hidden = false
      node.classList.toggle('needs-help', aid)
      const transform = `translate(${Math.round(x * 2) * 0.5}px,${Math.round(y * 2) * 0.5}px) translate(-50%, -100%)`
      if (node.style.transform !== transform) node.style.transform = transform
    }
    for (const b of r.bots) {
      const ally = b.team === r.team
      const d = distance(b, r.player)
      const revive = ally && !r.dead && !b.hp && d < 14 && d >= 2.9 && r.rescue.available(b.id)
      if (!revive && (!b.hp || d < 0.6 || (ally ? d > 38 : !r.scan && d > 28))) continue
      const pos = view.project(b.x, revive ? 1.53 : 2.03, b.z)
      if (!pos.inFront || pos.x < 0.045 || pos.x > 0.955 || pos.y < 0.095 || pos.y > (revive ? 0.82 : 0.71))
        continue
      const x = pos.x * width,
        y = pos.y * height
      if (revive) {
        if (!coversUI(x, y, 23, 23)) show(b.id, x, y, true)
        continue
      }
      if ((pos.y < 0.19 && r.battle) || coversUI(x, y, 13, 14)) continue
      if (!ally && !r.scan && !visible(r.viewpoint, b, r.eyes, 1.38, r.layout)) continue
      const close = d < 10 || b.flash > 0 || (!r.battle && d < 17)
      candidates.push({ id: b.id, x, y, score: (ally ? 32 : 0) + d + Math.abs(pos.x - 0.5) * 4, close })
    }
    const placed: { x: number; y: number; w: number; h: number }[] = []
    const maxNames = width < 960 ? 4 : 7
    let names = 0
    for (const c of candidates.sort((a, b) => a.score - b.score)) {
      const node = this.people[c.id],
        b = r.bots[c.id]
      const clashes = (w: number, h: number) =>
        placed.some((p) => Math.abs(c.x - p.x) < (p.w + w) * 0.5 && Math.abs(c.y - p.y) < (p.h + h) * 0.5)
      const w = width < 960 ? 76 : Math.max(84, width * 0.056)
      const close = c.close && names < maxNames && !clashes(w, 25) && !coversUI(c.x, c.y, w, 25)
      if (!close && clashes(13, 14)) continue
      show(c.id, c.x, c.y, false)
      if (close) names++
      placed.push({ x: c.x, y: c.y, w: close ? w : 13, h: close ? 25 : 14 })
      node.classList.toggle('close', close)
      node.classList.toggle('guarded', b.guard > 0)
      if (close)
        setWidth(
          node.lastElementChild!.firstElementChild as HTMLElement,
          (b.hp + b.shield) / (b.role === 'warden' ? 132 : 120)
        )
    }
    for (let i = 0; i < this.people.length; i++) {
      if (!shown[i] && !this.people[i].hidden) this.people[i].hidden = true
    }
  }
  private combat(r: Raid, view: View) {
    const m = r.battle!,
      f = this.fields
    const friendly = m.rush ? (r.team === 0 ? m.tickets : 3 - m.stage) : m.score[r.team]
    const enemy = m.rush ? (r.team === 0 ? 3 - m.stage : m.tickets) : m.score[1 - r.team]
    setText(f['friendly-count'], friendly)
    setText(f['hostile-count'], enemy)
    setText(f['friendly-title'], m.rush ? (r.team === 0 ? '我方增援' : '我方阵地') : '我方')
    setText(f['hostile-title'], m.rush ? (r.team === 0 ? '敌方阵地' : '敌方增援') : '敌方')
    let inZone = false
    for (let i = 0; i < 3; i++) {
      const z = m.zones[i],
        mark = this.areas[i],
        tag = this.zoneIcons[i]
      const active = m.open(i),
        d = distance(r.player, z)
      const color = z.contested
        ? 'contested'
        : z.owner === null
          ? 'neutral'
          : z.owner === r.team
            ? 'friendly'
            : 'hostile'
      tag.className = color + (active ? '' : ' locked') + (i === m.order ? ' ordered' : '')
      tag.style.setProperty('--progress', Math.abs(z.progress * 100).toFixed(1) + '%')
      if (!active || d <= z.radius) {
        mark.hidden = true
      } else {
        const pos = view.project(z.x, 4.4, z.z)
        projectMark(mark, { ...pos, y: clamp(pos.y - 0.045, 0.235, 0.65) })
        mark.className = 'point-tag ' + color
        setText(mark.lastElementChild as HTMLElement, Math.round(d) + ' m')
      }
      if (!r.dead && active && d <= z.radius) {
        inZone = true
        const progressing = m.rush ? z.progress : r.team === 0 ? z.progress : -z.progress
        const owned = z.owner === r.team
        const text = z.contested
          ? '争夺中'
          : m.rush
            ? r.team
              ? '正在防守'
              : '正在突破'
            : owned
              ? '我方控制'
              : z.owner === null
                ? '正在占领'
                : '正在解除控制'
        setText(f.stay, z.code + ' · ' + text)
        setText(f.hold, Math.round(Math.abs(progressing) * 100) + '%')
        setWidth(f.evacBar, Math.abs(progressing))
        f.evac.className = z.contested
          ? 'contested'
          : m.rush
            ? r.team
              ? 'hostile'
              : 'friendly'
            : progressing >= 0
              ? 'friendly'
              : 'hostile'
      }
    }
    f.evac.hidden = !inZone
    const patient = this.aid(r)
    const top = r.log.filter((e) => r.time - e.time < 4.25).slice(0, 3)
    const latest = top[0]?.time + '-' + top.length
    if (latest !== this.lastFeed) {
      this.lastFeed = latest
      f.feed.innerHTML = top
        .map((e) => `<div class="${e.team === r.team ? 'friendly' : 'hostile'}">${e.text}</div>`)
        .join('')
    }
    if (r.time < 8 && !inZone && !r.dead && !patient) {
      f.tutorial.hidden = false
      setText(
        f.tutorial,
        this.actualTouch
          ? '蓝色为己方　·　进入据点范围自动占领'
          : wasd() + ' 移动　·　进入圈内自动占领　·　' + bind('bag') + ' 计分板'
      )
    } else f.tutorial.hidden = true
  }
  private markers(r: Raid, view: View) {
    const exit = r.evacuation
    const f = this.fields
    r.drones.forEach((d, i) => {
      const e = this.enemies[i]
      if (!d.hp || (!r.scan && (distance(d, r.player) > 28 || !visible(r.viewpoint, d, r.eyes, d.y)))) {
        e.hidden = true
        return
      }
      const pos = view.project(d.x, d.y + 0.54, d.z)
      projectMark(e, pos)
      if (e.hidden) return
      e.classList.toggle('threat', d.alert)
      setWidth(e.lastElementChild!.firstElementChild as HTMLElement, d.hp / (r.mode === 'normal' ? 90 : 115))
    })
    const near = r.nearest
    for (const [i, c] of r.boxes.entries()) {
      const mark = this.scanBoxes[i]
      if (c.opened || !r.scan || c === near.box) {
        mark.hidden = true
        continue
      }
      projectMark(mark, view.project(c.x, 1.45, c.z))
    }
    const target = near.box
    if (target && !r.nearby && (near.dist < 15 || !r.cargo.length || r.scan)) {
      const pos = view.project(target.x, 1.41, target.z)
      f['nearest-box'].classList.toggle('salvage', !!target.pack)
      setText(f.nearText, (target.pack ? '物资包 ' : '') + Math.ceil(near.dist) + ' m')
      projectMark(f['nearest-box'], pos)
    } else f['nearest-box'].hidden = true
    const az = wrap(bearing(r.player, exit) - r.yaw)
    f.escape.hidden = r.inside
    if (!r.inside) {
      const dest = view.project(exit.x, 2.7, exit.z)
      const edge = !dest.inFront || dest.x < 0.095 || dest.x > 0.905
      const x = edge ? (az > 0 ? 0.912 : 0.088) : dest.x
      const y = edge ? 0.47 : clamp(dest.y - 0.095, 0.22, 0.62)
      f.escape.style.left = (x * 100).toFixed(2) + '%'
      f.escape.style.top = (y * 100).toFixed(2) + '%'
      f.escape.classList.toggle('edge', edge)
      ;(f.escape.firstElementChild as HTMLElement).style.transform =
        `rotate(${edge ? (az > 0 ? 45 : -135) : -45}deg)`
      setText(f.exitText, (r.cargo.length ? '撤离 ' : '') + Math.ceil(distance(r.player, exit)) + ' m')
    }
  }
  private action(r: Raid, locked: boolean) {
    const exit = r.evacuation
    const f = this.fields,
      near = r.field.preferredSite ? undefined : r.nearby
    f.evac.hidden = !r.inside
    if (r.inside) {
      setText(f.stay, r.cargo.length ? '正在撤离，请留在圈内' : '至少带回一件货物才能撤离')
      setText(f.hold, r.cargo.length ? Math.max(0, exit.hold - r.hold).toFixed(1) + 's' : '')
      setWidth(f.evacBar, Math.max(0, r.hold / exit.hold))
    }
    f.pickup.hidden = !near || (r.inside && !near.pack)
    if (near?.pack && r.inside) f.evac.hidden = true
    if (near) {
      const l = loot[near.item],
        full = l.size > r.free,
        content = near.item + full + (near.pack?.origins.length || 0)
      if (this.prevBox !== content) {
        this.prevBox = content
        f.pickup.innerHTML = `${pic(l.image)}<div><strong style="color:${l.color}">${l.name}</strong><span>${near.pack ? '物资包 · ' + near.pack.origins.length + ' 件　' : ''}${l.size} 格　${price(Math.round(l.price * modes[r.mode].factor))}</span></div><span class="pick-action">${key(bind(full ? 'bag' : 'pick'))}${full ? '整理背包' : '回收'}</span>`
        f.pickup.dataset.do = full ? 'inventory' : 'pick'
        f.pickup.dataset.full = String(full)
      }
    }
    let tutorial = ''
    if (r.time < 11 && !near && !r.cargo.length && !r.inside) {
      tutorial = this.actualTouch
        ? '左侧摇杆移动　右侧滑动转向'
        : locked
          ? wasd() + ' 移动　·　靠近黄箱按 ' + bind('pick') + ' 回收　·　' + bind('fire') + '脉冲'
          : wasd() + ' 移动　·　拖动转向　·　' + bind('pick') + ' 回收　·　' + bind('fire') + '脉冲'
    } else if (r.time < 13 && r.cargo.length && !near && !r.inside) {
      tutorial = this.actualTouch
        ? '绿色信标处撤离　·　长按右侧脉冲键对抗巡逻机'
        : '绿色信标处撤离　·　' + bind('skill') + ' 使用技能　·　' + bind('map') + ' 查看地图'
    }
    if (this.tutorial !== tutorial) {
      this.tutorial = tutorial
      setText(f.tutorial, tutorial)
    }
    f.tutorial.hidden = !tutorial
  }
}
