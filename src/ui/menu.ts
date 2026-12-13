import { bind } from '../platform/bindings'
import {
  contracts,
  credits,
  gear,
  gearIds,
  loot,
  modes,
  operators,
  scenarios,
  strengthNames,
  bySide,
  slotNames,
  slots,
  stats,
  timer,
  valueOf,
  type GearId,
  type Slot,
} from '../game/catalog'
import { type Outcome, type Profile, type Result, type RecordLine, contractProgress } from '../game/profile'
import {
  arrows,
  art,
  button,
  date,
  gearTile,
  icon,
  key,
  logo,
  pic,
  portrait,
  portraits,
  price,
  skillIcon,
  slashes,
  square,
  titleLine,
} from './parts'

const tabs = { lobby: '行动大厅', operators: '干员', gear: '战备', warehouse: '仓库', history: '战绩' }
export type Page = keyof typeof tabs
export type MenuState = {
  page: Page
  slot: Slot
  item: GearId
  cargoIndex: number
  full: boolean
  native: boolean
  touch: boolean
}
export const initialMenu = (): MenuState => ({
  page: 'lobby',
  slot: 'device',
  item: 'echo',
  cargoIndex: 0,
  full: false,
  native: location.hostname === 'local.breaktide.invalid',
  touch: false,
})
const outcomes: Record<Outcome, string> = {
  victory: '行动胜利',
  defeat: '行动失利',
  draw: '战局平分',
  extracted: '撤离成功',
  lost: '行动失败',
  timeout: '撤离超时',
  abandoned: '放弃行动',
}
function header(p: Profile, u: MenuState) {
  return `<header class="topbar">
    <button class="brand" data-do="page:lobby" aria-label="逆潮行动，返回大厅">${logo}<span>逆潮行动<small>BREAKTIDE</small></span></button>
    <nav aria-label="主要页面">${Object.entries(tabs)
      .map(
        ([id, title]) =>
          `<button data-do="page:${id}" ${id === u.page ? 'aria-current="page"' : ''}>${title}${id === 'warehouse' && p.warehouse.length ? '<i class="dot"></i>' : ''}</button>`
      )
      .join('')}</nav>
    <div class="utilities">
    <button type="button" class="balance" data-do="page:warehouse" title="可用信用点 · 查看仓库">${price(p.credits)}</button>
    <span class="divider"></span>
    ${square('sound', p.prefs.sound ? '关闭音效' : '开启音效', p.prefs.sound ? 'Volume2' : 'VolumeX', 'sound')}
    ${!u.native && document.fullscreenEnabled ? square('full', u.full ? '退出全屏' : '进入全屏', u.full ? 'Minimize' : 'Maximize', 'full') : ''}
    ${square('settings', '设置', 'Settings')}
    </div>
  </header>`
}
function backdrop(p: Profile, dim = false) {
  return `<div class="backdrop ${dim ? 'dim' : ''}" aria-hidden="true"><img class="hero" src="${art(p.role)}" alt="" draggable="false"><div class="vignette"></div><div class="embers">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 61) % 100}%;bottom:${(i * 17) % 45}%;animation-delay:-${i * 2.47}s;animation-duration:${6 + (i % 7)}s"></i>`).join('')}</div></div>`
}
function operatorBlock(p: Profile, full = false) {
  const op = operators[p.role]
  return `<div class="operator-block">
    <div class="eyebrow">${slashes}${op.job}干员</div>
    <button class="nameplate" data-do="page:operators" title="查看干员档案"><span>${op.name}</span><b>${op.en}</b></button>
    <div class="ability"><div class="skill-symbol">${icon(skillIcon[p.role], 29)}</div>
      <div><strong>${op.skill}</strong><p>${full ? op.effect : op.brief}</p></div>
    </div>
    ${portraits(p.role, full)}
    ${full ? '' : button('page:operators', '全部干员', 'ChevronRight', 'all-crew')}
  </div>`
}
function lobby(p: Profile, u: MenuState) {
  const mode = modes[p.mode],
    arena = p.scenario !== 'extract',
    mission = scenarios[p.scenario]
  return `<div class="lobby">
    <section class="lobby-left">
      ${operatorBlock(p)}
      <div class="loadout-preview">
        <button class="section-link" data-do="page:gear">${icon('BriefcaseBusiness', 19)}出战装备 <small>6 / 6</small>${icon('ChevronRight', 17)}</button>
        <div class="loadout-items">${[p.loadout.device, p.loadout.suit, p.loadout.bag].map(gearTile).join('')}</div>
      </div>
    </section>
    <section class="lobby-right">
      ${
        arena
          ? `<button class="contract-preview arena-preview" data-do="map-select">
        <span class="section-link">${icon('Swords', 19)}${mission.name}${icon('ChevronRight', 17)}</span>
        <span class="contract-row"><i></i>${p.scenario === 'rush' ? (p.team ? '阻止敌方突破三段' : '依次攻占 A、B、C') : '控制更多据点'}<b>${p.scenario === 'rush' ? p.scale * 6 + ' 增援' : '240 分'}</b></span>
        <span class="contract-row"><i></i>人机难度<b>${strengthNames[p.strength]}</b></span>
      </button>`
          : `<button class="contract-preview" data-do="contracts">
        <span class="section-link">${icon('FileCheck2', 19)}行动委托${icon('ChevronRight', 17)}</span>
        ${contracts.map((c, i) => `<span class="contract-row"><i></i>${i === 0 ? '携带 3 件货物撤离' : '清除 2 架巡逻机'}<b>0<span> / ${c.count}</span></b></span>`).join('')}
      </button>`
      }
      <div class="deployment">
        <div class="scenario-tabs" aria-label="行动模式">${Object.entries(scenarios)
          .map(
            ([id, sc]) =>
              `<button data-do="scenario:${id}" aria-pressed="${p.scenario === id}">${sc.name}</button>`
          )
          .join('')}</div>
        <button class="map-card" data-do="map-select" aria-label="${mission.map}，配置离线行动">
          <img src="${art(mission.art)}" alt="" draggable="false">
          <span class="map-tag ${arena ? '' : p.mode}">${arena ? bySide(p.scenario, p.team) : mode.name}</span>
          <span class="map-switch">${icon('SlidersHorizontal', 18)}</span>
          <span class="map-title">${icon('MapPin', 23)}${mission.map}</span>
          <span class="map-meta">${icon(arena || p.escort ? 'Users' : 'UserRound', 15)}${!arena && p.escort ? 'AI 小队' : '离线人机'}<i></i>${arena ? `<b>${p.scale} v ${p.scale}</b> · ${strengthNames[p.strength]}` : icon('Clock3', 15) + '<b>' + timer(mode.time) + '</b>'}</span>
        </button>
        <button class="primary start" data-do="start"><span>开始行动</span>${arrows}</button>
      </div>
    </section>
    <button class="guide-link" data-do="guide">${icon('BookOpen', 18)}行动指南${u.touch ? '' : key(bind('guide'))}</button>
  </div>`
}
function operatorScreen(p: Profile) {
  const op = operators[p.role]
  return `<div class="operator-screen">
  <section>${titleLine('干员档案', 'OPERATORS')}${operatorBlock(p, true)}</section>
  <aside class="intel panel">
    <div class="eyebrow">${slashes}干员情报</div>
    <h3>${op.name} <em> / ${op.trait}</em> <button class="portray" data-do="inspect" aria-label="3D 检视干员">${icon('Box', 16)} 3D</button></h3>
    <p class="story">${op.story}</p>
    <div class="passive"><small>被动特长</small><p>${op.passive}</p></div>
    <div class="brief-row"><span>技能冷却</span><b>${op.cooldown} 秒</b></div>
    <div class="brief-row"><span>持续时间</span><b>${op.duration ? op.duration + ' 秒' : '瞬时'}</b></div>
    ${button('page:lobby', '已选用 · 返回大厅', 'Check', 'primary')}
  </aside>
  </div>`
}
function gearScreen(p: Profile, u: MenuState) {
  const g = gear[u.item],
    unlocked = p.unlocked.includes(u.item),
    equipped = p.loadout[u.slot] === u.item
  const spare = u.slot === 'secondary'
  const current = stats(p.loadout, p.role, spare),
    preview = stats({ ...p.loadout, [u.slot]: u.item }, p.role, spare)
  const meters = {
    power: ['脉冲强度', 76, ''],
    energy: ['电量上限', 40, ''],
    interval: ['释放间隔', 0.5, 's'],
    shield: ['初始护盾', 125, ''],
    capacity: ['背包格数', 10, ''],
    speed: ['移动速度', 105, '%'],
    charge: ['充能时间', 1.65, 's'],
    radar: ['雷达感知', 30, 'm'],
    meds: ['恢复包', 5, ''],
  } as const
  type Meter = keyof typeof meters
  const config: Record<Slot, Meter[]> = {
    device: ['power', 'energy', 'interval', 'charge', 'shield'],
    secondary: ['power', 'energy', 'interval', 'charge', 'shield'],
    helmet: ['shield', 'radar', 'speed', 'meds', 'capacity'],
    suit: ['shield', 'speed', 'radar', 'meds', 'capacity'],
    bag: ['capacity', 'speed', 'meds', 'shield', 'radar'],
    vest: ['meds', 'energy', 'charge', 'speed', 'shield'],
  }
  const rows = config[u.slot].map((id) => {
    const [name, max, unit] = meters[id]
    const round = (v: number) => (unit === '%' ? Math.round(v * 100) : Math.round(v * 100) / 100)
    return [name, round(current[id]), round(preview[id]), max, unit] as const
  })
  return `<div class="screen">
    <div class="equipment-title">${titleLine('战备配置', 'LOADOUT')}${button('presets', '战备方案', 'Layers', 'preset-button')}</div>
    <div class="gear-page">
    <div class="slot-list">
      ${slots.map((s) => `<button class="slot-button ${s === u.slot ? 'selected' : ''}" data-do="slot:${s}">${pic(gear[p.loadout[s]].image)}<span><small>${slotNames[s]}</small>${gear[p.loadout[s]].name}</span>${icon('ChevronRight', 18)}</button>`).join('')}
    </div>
    <div class="display-case">
      <button class="display-main" data-do="inspect" aria-label="3D 检视${g.name}">${pic(g.image)}<b>${g.series}</b><span class="try-on">${icon('Box', 16)}<strong>3D 检视</strong></span></button>
      <div class="choices">${gearIds
        .filter((id) => gear[id].slot === u.slot)
        .map(
          (id) =>
            `<button data-do="item:${id}" class="choice ${id === u.item ? 'selected' : ''}">${pic(gear[id].image)}<span>${gear[id].name}</span>${p.loadout[u.slot] === id ? icon('Check', 17) : !p.unlocked.includes(id) ? icon('Lock', 15) : ''}</button>`
        )
        .join('')}</div>
    </div>
    <aside class="inspect panel">
      <span class="eyebrow">${slashes}${slotNames[u.slot]}</span>
      <h3>${g.name}</h3>
      <p>${g.desc}</p>
      <div class="stat-list">${rows.map(([name, v, n, max, unit]) => `<div><div class="stat-row"><span>${name}</span><b>${v !== n ? `<del>${v}</del><i class="${(unit === 's' ? n > v : n < v) ? 'negative' : ''}">${n}</i>` : n}${unit}</b></div><div class="meter"><i style="width:${(100 * n) / max}%"></i></div></div>`).join('')}</div>
      ${equipped ? button('page:lobby', '已装备 · 返回大厅', 'Check', 'primary') : unlocked ? button('equip', '装备', 'Check', 'primary') : p.credits < g.price ? `<button class="secondary" disabled>还差 ${price(g.price - p.credits)}</button>` : button('equip', '解锁并装备 ' + price(g.price), undefined, 'primary unlock')}
      <small class="hint">${unlocked ? '已解锁的装备可重复使用' : '永久解锁，行动失败也会保留'}</small>
    </aside></div>
  </div>`
}
function warehouse(p: Profile, u: MenuState) {
  const c = p.warehouse[u.cargoIndex],
    l = c ? loot[c.item] : null
  return `<div class="screen storage">
    ${titleLine('物资仓库', 'STORAGE')}
    ${
      !p.warehouse.length
        ? empty('PackageOpen', '仓库里还没有货物', '带上至少一件货物，在绿色信标内停留 4 秒即可带回。')
        : `<div class="stock">
      <div class="stock-left">
        <div class="stock-summary"><span>已入库 <b>${p.warehouse.length}</b> 件</span><span>总估值　${price(valueOf(p.warehouse))}</span></div>
        <div class="stock-grid">${p.warehouse.map((s, i) => `<button data-do="cargo:${i}" style="--rarity:${loot[s.item].color}" class="stock-item ${i === u.cargoIndex ? 'selected' : ''}">${pic(loot[s.item].image)}<span>${loot[s.item].name}</span>${price(s.value)}</button>`).join('')}</div>
      </div>
      ${
        l
          ? `<aside class="inspect panel"><span class="eyebrow" style="color:${l.color}">${slashes}${l.quality}货物</span>${pic(l.image)}<h3>${l.name}</h3><p>${l.desc}</p>
        ${button('sell', '出售 ' + price(c.value), undefined, 'primary unlock')}
        ${button('sell-all', '全部出售', 'Coins')}
      </aside>`
          : ''
      }
    </div>`
    }
  </div>`
}
function empty(ic: 'History' | 'PackageOpen', title: string, msg: string) {
  return `<div class="empty">${icon(ic, 60)}<h3>${title}</h3><p>${msg}</p>${button('page:lobby', '前往行动大厅', 'ArrowRight', 'primary')}</div>`
}
function history(p: Profile) {
  return `<div class="screen records">${titleLine('行动战绩', 'RECORDS')}
    ${
      p.sorties + p.matches
        ? `<div class="totals"><div>撤离率 · ${p.successes}/${p.sorties}<b>${p.sorties ? Math.round((p.successes / p.sorties) * 100) + '%' : '—'}</b></div><div>阵地胜率 · ${p.wins}/${p.matches}<b>${p.matches ? Math.round((p.wins / p.matches) * 100) + '%' : '—'}</b></div><div>阵地贡献<b>${credits(p.points)}</b></div><div>累计收益<b>${credits(p.earned)}</b></div></div>
    <div class="log"><div class="log-row labels"><span>最近 30 局</span><span>干员</span><span>行动结果</span><span>用时</span><span>压制</span><span>带回 / 占点</span><span>总收益</span></div>
    ${p.history.map((r) => `<div class="log-row"><span>${date(r.at)}</span><span>${portrait(r.role)}${operators[r.role].name}</span><strong class="${r.outcome === 'extracted' || r.outcome === 'victory' ? 'positive' : 'negative'}">${outcomes[r.outcome]} <small>${r.battle ? scenarios[r.battle.scenario].name : modes[r.mode].name + (r.squad ? '小队' : '')}</small></strong><b>${timer(r.duration)}</b><b>${r.kills}</b><b>${r.battle?.captures ?? r.count}</b>${price(r.value + r.bonus)}</div>`).join('')}</div>`
        : empty('History', '还没有行动记录', '完成第一局后，这里会显示你的撤离率和行动收益。')
    }
  </div>`
}
export function menuHTML(p: Profile, u: MenuState) {
  const pages = { lobby, operators: operatorScreen, gear: gearScreen, warehouse, history }
  return `${header(p, u)}<div class="stage page-${u.page}">${backdrop(p, !['lobby', 'operators'].includes(u.page))}${pages[u.page](p, u)}${u.page !== 'lobby' ? button('page:lobby', '返回大厅', 'ArrowLeft', 'back-button') : ''}</div>`
}
export function reportHTML(result: Result, line: RecordLine) {
  if (result.battle) {
    const b = result.battle,
      win = result.outcome === 'victory',
      quit = result.outcome === 'abandoned'
    const score =
      b.scenario === 'rush'
        ? `已突破 ${b.score[0]} / 3 段　·　攻方剩余增援 ${b.score[1]}`
        : `我方 ${b.score[b.team]}　∶　${b.score[1 - b.team]} 敌方`
    return `<div class="report ${!win && result.outcome !== 'draw' ? 'failed' : ''}"><img src="${art('front')}" class="report-bg" alt=""><div class="report-content">
      <div class="eyebrow">${slashes}${scenarios[b.scenario].name}　/　${bySide(b.scenario, b.team)}　/　${b.scale}v${b.scale}　${strengthNames[b.strength]} AI</div>
      <h1>${outcomes[result.outcome]}</h1><p>${score}</p>
      <div class="totals"><div>压制 / 倒地<b>${result.kills} / ${b.deaths}</b></div><div>助攻 / 救援 / 占领<b>${b.assists} / ${b.revives || 0} / ${b.captures}</b></div><div>贡献分<b>${credits(b.points)}</b></div><div>信用点<b>+${credits(line.bonus)}</b></div></div>
      <div class="report-checks"><span>${icon('Clock3', 17)}${timer(result.duration)}</span><span>${icon('Trophy', 17)}队内第 ${b.rank} 名</span><span>${quit ? '提前离场，无奖励' : '奖励已入账'}</span></div>
      <div class="buttons">${button('page:lobby', '返回大厅', 'ArrowLeft')}${button('page:history', '战绩', 'History')}${button('start', '再次行动', 'RotateCcw', 'primary')}</div>
    </div></div>`
  }
  const ok = result.outcome === 'extracted'
  const progress = contractProgress(result.kills - (result.rivals || 0), result.cargo)
  const reason = {
    victory: '',
    defeat: '',
    draw: '',
    extracted: line.bonus ? '货物已入库，委托奖励已到账' : '货物已存入仓库，出售后可获得信用点',
    timeout: '封潮时间已到，本局货物遗失',
    lost: '生命值耗尽，本局货物遗失',
    abandoned: '本局货物已放弃，已解锁战备保留',
  }[result.outcome]
  return `<div class="report ${ok ? '' : 'failed'}"><img src="${art('port')}" class="report-bg" alt=""><div class="report-content">
    <div class="eyebrow">${slashes}雾港船坞　/　${modes[result.mode].name}　/　${operators[result.role].name}${result.squad ? '　/　三人小队' : ''}</div>
    <h1>${outcomes[result.outcome]}</h1><p>${reason}${result.squad ? '　·　存活 ' + result.squad.standing + '/3　小队救援 ' + result.squad.rescues + ' 次' : ''}</p>
    <div class="totals"><div>行动用时<b>${timer(line.duration)}</b></div><div>巡逻机 / 对手<b>${line.kills - (line.rivals || 0)} / ${line.rivals || 0}</b></div><div>入库估值<b>${credits(line.value)}</b></div><div>委托奖励<b>+${credits(line.bonus)}</b></div></div>
    <div class="result-loot">${result.cargo.map((c) => `<div class="stock-item" style="--rarity:${loot[c.item].color}">${pic(loot[c.item].image)}<span>${loot[c.item].name}</span>${ok ? price(c.value) : '<small>遗失</small>'}</div>`).join('') || '<p>本局未回收货物</p>'}</div>
    <div class="report-checks">${contracts.map((c, i) => `<span>${icon(ok && progress[i] === c.count ? 'CircleCheck' : 'Square', 17)}${c.name}　${progress[i]}/${c.count}</span>`).join('')}</div>
    <div class="buttons">${button('page:lobby', '返回大厅', 'ArrowLeft')}${ok ? button('page:warehouse', '前往仓库', 'Archive') : ''}${button('start', '再次行动', 'RotateCcw', 'primary')}</div>
  </div></div>`
}
